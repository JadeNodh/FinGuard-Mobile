"""
Lets the FinGuard server use the budget model:

    uvicorn service:app --app-dir AIModel --port 8000

It keeps no data and has no login, so it must only be reachable by the server.
"""
import os
from datetime import date
from typing import Literal

import numpy as np
import pandas as pd
import requests
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from AIModel import PersonalizedBudgetRecommender

MIN_MONTHS = 3
OLLAMA_URL = os.environ.get("OLLAMA_URL", "")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "llama3")

app = FastAPI(title="FinGuard budget model")


class DayTotal(BaseModel):
    """What was spent, or earned, in one category on one day."""
    type: Literal["income", "expense"]
    category: str
    date: date
    amount: float = Field(gt=0)


class PlanRequest(BaseModel):
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    totals: list[DayTotal]


def monthly_table(rows):
    """One row per month, in the columns the model reads."""
    # The prefix stops a category called "income" from replacing the income column
    column = np.where(rows["type"] == "income", "income_lkr", "spent on " + rows["category"] + "_lkr")
    table = rows.assign(column=column).pivot_table(
        index="period", columns="column", values="amount", aggfunc="sum", fill_value=0.0
    )
    if "income_lkr" not in table:
        table["income_lkr"] = 0.0
    table["year"] = table.index // 12
    table["month_num"] = table.index % 12 + 1
    return table.reset_index(drop=True)


def week_shares(rows):
    """How this person's own spending spreads over days 1-7, 8-14, 15-21 and 22 onwards."""
    week = ((rows["date"].dt.day - 1) // 7).clip(upper=3)
    totals = rows.groupby(week)["amount"].sum().reindex(range(4), fill_value=0.0)
    return totals.tolist() if totals.sum() > 0 else [0.25] * 4


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/plan")
def plan(request: PlanRequest):
    """Forecast a month from the months before it, and suggest a budget for it."""
    period = request.year * 12 + request.month - 1
    rows = pd.DataFrame(
        [r.model_dump() for r in request.totals], columns=["type", "category", "date", "amount"]
    )
    rows["date"] = pd.to_datetime(rows["date"])
    rows["period"] = rows["date"].dt.year * 12 + rows["date"].dt.month - 1
    rows = rows[rows["period"] < period]
    # A month without spending was most likely not recorded, so it says nothing
    spent = rows[rows["type"] == "expense"]
    rows = rows[rows["period"].isin(spent["period"])]

    months = spent["period"].nunique()
    if months < MIN_MONTHS:
        return {"ready": False, "months_used": months, "months_needed": MIN_MONTHS}

    model = PersonalizedBudgetRecommender()
    essential = spent["category"].map(lambda c: model._matches(c, "essential_categories"))
    model.config["essential_week_shares"] = week_shares(spent[essential])
    model.config["discretionary_week_shares"] = week_shares(spent[~essential])
    model.category_names = {f"spent on {c}_lkr": c for c in spent["category"].unique()}

    model.load_and_prepare_data(monthly_table(rows))
    model.build_predictive_models()
    forecast = model.predict_budget(period)
    advice = model.generate_recommendations()
    situation = advice["current_situation"]

    return {
        "ready": True,
        "forecast": {
            "total": forecast["predicted_expenses"],
            "essential": forecast["predicted_essential"],
            "other": forecast["predicted_discretionary"],
            "average_miss": forecast["average_miss"],
            "weeks": forecast["weekly_breakdown"],
            "method": forecast["method"],
            "months_used": forecast["months_used"],
        },
        "budget": {
            "income": situation["avg_monthly_income"],
            "current": situation["avg_monthly_expenses"],
            "planned": advice["planned_expenses"],
            "target_savings_rate": situation["target_savings_rate"],
            "shortfall": advice["shortfall"],
            "categories": sorted(
                (
                    {"category": name, "current": entry["current"], "suggested": entry["recommended"]}
                    for name, entry in advice["monthly_budget_plan"].items()
                    if entry["current"] > 0
                ),
                key=lambda c: -c["current"],
            ),
        },
        "steps": advice["actionable_steps"],
    }


class SummaryRequest(BaseModel):
    income: float
    current: float
    planned: float
    steps: list[str]


@app.post("/summary")
def summary(request: SummaryRequest):
    """A few friendly sentences about the plan, written by a local Llama model."""
    if not OLLAMA_URL:
        return {"text": None}
    advice = {
        "current_situation": {
            "avg_monthly_income": request.income,
            "avg_monthly_expenses": request.current,
        },
        "planned_expenses": request.planned,
        "actionable_steps": request.steps,
    }
    try:
        text = PersonalizedBudgetRecommender().friendly_summary(advice, OLLAMA_MODEL, OLLAMA_URL)
    except requests.RequestException as error:
        raise HTTPException(502, "The language model did not answer") from error
    return {"text": text}

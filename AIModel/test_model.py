"""Run with: python -m pytest AIModel"""
import pandas as pd
import pytest
import requests
from fastapi.testclient import TestClient

import service
from AIModel import PersonalizedBudgetRecommender

client = TestClient(service.app)


def months(n, start=(2026, 1), income=100_000, **spending):
    first = start[0] * 12 + start[1] - 1
    data = {"year": [], "month_num": []}
    for p in range(first, first + n):
        data["year"].append(p // 12)
        data["month_num"].append(p % 12 + 1)
    return pd.DataFrame({**data, "income_lkr": income, **{f"{k}_lkr": v for k, v in spending.items()}})


def model_for(table, **config):
    model = PersonalizedBudgetRecommender(config)
    model.load_and_prepare_data(table)
    return model


def day(category, date, amount, type="expense"):
    return {"type": type, "category": category, "date": date, "amount": amount}


def ask(totals, year=2026, month=12):
    response = client.post("/plan", json={"year": year, "month": month, "totals": totals})
    assert response.status_code == 200, response.text
    return response.json()


def test_months_stay_in_order_across_a_new_year():
    model = model_for(months(3, start=(2025, 11), food=[100, 200, 900]))
    model.build_predictive_models()
    forecast = model.predict_budget()
    assert (forecast["year"], forecast["month"]) == (2026, 2)
    assert model.generate_recommendations(month="latest")["current_situation"]["avg_monthly_expenses"] == 900


def test_a_forecast_only_uses_earlier_months():
    features = PersonalizedBudgetRecommender._features([10.0, 20.0, 30.0, 40.0], 24_000)
    assert features[2:] == [40.0, 30.0]


def test_the_forest_is_used_only_where_it_beat_the_average():
    # Spending jumps every other month, which an average cannot follow
    model = model_for(months(18, food=[50_000, 90_000] * 9))
    model.build_predictive_models()
    assert model.backtest["forest"] < model.backtest["average"]
    assert model.predict_budget()["method"] == "forest"
    # Steady spending has nothing to learn
    model = model_for(months(8, food=50_000))
    model.build_predictive_models()
    assert model.predict_budget()["method"] == "average"


def test_the_parts_and_weeks_add_up_to_the_forecast():
    model = model_for(months(4, food=[10, 20, 30, 40], shopping=[5, 5, 9, 9]))
    model.build_predictive_models()
    f = model.predict_budget()
    assert f["predicted_essential"] + f["predicted_discretionary"] == pytest.approx(f["predicted_expenses"])
    assert sum(f["weekly_breakdown"]) == pytest.approx(f["predicted_expenses"])


@pytest.mark.parametrize("category,kind", [
    ("Rent", "fixed"), ("loan_payment", "fixed"), ("Food & Dining", "essential"), ("Transportation", "essential"),
    ("Groceries", "essential"), ("Phone & Internet", "essential"), ("Healthcare", "essential"),
    ("Parents", "discretionary"), ("Headphones", "discretionary"), ("Shopping", "discretionary"),
])
def test_categories_are_matched_as_whole_words(category, kind):
    assert PersonalizedBudgetRecommender()._kind(category) == kind


def test_nothing_is_cut_when_the_target_is_already_met():
    advice = model_for(months(3, food=30_000, shopping=10_000)).generate_recommendations()
    assert advice["planned_expenses"] == 40_000
    assert "already within" in advice["actionable_steps"][0]


def test_the_plan_reaches_the_target_from_discretionary_spending_first():
    advice = model_for(months(3, rent=40_000, food=20_000, shopping=30_000)).generate_recommendations()
    plan = advice["monthly_budget_plan"]
    assert advice["planned_expenses"] == pytest.approx(80_000)
    assert plan["Shopping"]["reduction"] == pytest.approx(9_000)  # 30%, the most allowed
    assert plan["Rent"]["reduction"] == 0
    assert plan["Food"]["reduction"] == pytest.approx(1_000)  # the rest
    assert advice["shortfall"] == pytest.approx(0)


def test_the_plan_says_when_the_target_is_out_of_reach():
    advice = model_for(months(3, rent=90_000, shopping=10_000)).generate_recommendations()
    assert advice["shortfall"] == pytest.approx(17_000)
    assert "short of the target" in advice["actionable_steps"][-1]


def test_family_cuts_follow_roles_and_keep_a_minimum():
    table = pd.DataFrame({
        "month_num": [5, 5], "member_id": ["M1", "M2"], "member_role": ["Adult", "Child"],
        "income_lkr": [100_000, 0], "rent_lkr": [60_000, 0], "shopping_lkr": [20_000, 20_000],
    })
    advice = model_for(table, account_type="family").generate_recommendations()
    adult, child = advice["member_summaries"]
    assert adult["allocated_reduction_monthly"] == pytest.approx(12_500)  # needs 20,000, weighted 1 to 0.6
    assert child["allocated_reduction_monthly"] == pytest.approx(7_500)
    assert advice["planned_expenses"] == pytest.approx(80_000)


def test_the_service_waits_for_three_past_months():
    totals = [day("Rent", f"2026-{m}-01", 100) for m in ("10", "11", "12")]
    assert ask(totals) == {"ready": False, "months_used": 2, "months_needed": 3}
    assert ask([]) == {"ready": False, "months_used": 0, "months_needed": 3}
    assert ask(totals, 2027, 1)["ready"]


def test_the_service_plans_from_daily_totals():
    totals = []
    for m in ("09", "10", "11"):
        totals += [
            day("Salary", f"2026-{m}-25", 1_000, "income"),
            day("Rent", f"2026-{m}-01", 500),
            day("income", f"2026-{m}-30", 400),  # an awkward name for an expense
        ]
    plan = ask(totals)
    assert plan["forecast"]["total"] == pytest.approx(900)
    assert plan["forecast"]["weeks"] == pytest.approx([500, 0, 0, 400])
    assert plan["budget"]["income"] == 1_000
    assert plan["budget"]["categories"] == [
        {"category": "Rent", "current": 500, "suggested": 500},
        {"category": "income", "current": 400, "suggested": pytest.approx(300)},
    ]


def test_people_without_income_still_get_a_plan():
    plan = ask([day("Shopping", f"2026-{m}-05", 1_000) for m in ("09", "10", "11")])
    assert plan["budget"]["planned"] == pytest.approx(900)


SUMMARY = {"income": 100, "current": 90, "planned": 80, "steps": ["Reduce Shopping by 10 LKR."]}


def test_the_written_summary_is_optional(monkeypatch):
    monkeypatch.setattr(service, "OLLAMA_URL", "")
    assert client.post("/summary", json=SUMMARY).json() == {"text": None}


def test_the_written_summary_comes_from_ollama(monkeypatch):
    sent = {}

    class Answer:
        def raise_for_status(self): pass
        def json(self): return {"response": " Well done! "}

    def post(url, json, timeout):
        sent.update(json, url=url)
        return Answer()

    monkeypatch.setattr(service, "OLLAMA_URL", "http://llama")
    monkeypatch.setattr(requests, "post", post)
    assert client.post("/summary", json=SUMMARY).json() == {"text": "Well done!"}
    assert sent["url"] == "http://llama/api/generate"
    assert "Reduce Shopping by 10 LKR." in sent["prompt"]


def test_a_stopped_ollama_is_reported(monkeypatch):
    def refuse(*args, **kwargs):
        raise requests.ConnectionError("refused")

    monkeypatch.setattr(service, "OLLAMA_URL", "http://llama")
    monkeypatch.setattr(requests, "post", refuse)
    assert client.post("/summary", json=SUMMARY).status_code == 502

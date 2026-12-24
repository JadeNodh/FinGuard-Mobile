# AIModel.py
import os
import logging
import re
from datetime import datetime
import json
import numpy as np
import pandas as pd

from sklearn.ensemble import RandomForestRegressor

import joblib
import requests


def generate_local_llm_response(prompt: str, model: str = "llama3", host: str = "http://localhost:11434"):
    """Ask a model running in Ollama. Raises an error when it cannot be reached."""
    resp = requests.post(
        f"{host}/api/generate",
        json={"model": model, "prompt": prompt, "stream": False},
        timeout=60,
    )
    resp.raise_for_status()
    return resp.json()["response"].strip()


class PersonalizedBudgetRecommender:
    """
    Monthly-aggregate recommender (single or family).
    - Input: monthly totals (one row per month for single, or per member+month for family).
    - Models: RandomForest regressors for essential / discretionary spending. The
      total is their sum. The forest is only used where it beat a plain 3-month
      average on the household's own past months.
    - Forecasts: next month, split into the four weeks of the month.
    - LLaMA (Ollama) friendly summary helper included.
    """

    DEFAULT_CONFIG = {
        # Objectives & preprocessing
        "target_savings_rate": 0.20,
        "default_currency": "LKR",
        "min_months_for_training": 6,  # below this, forecasts are a 3-month average
        "backtest_months": 6,          # how many past months to test forecasts on

        # Categories, matched as whole words. "transport*" also matches "transportation".
        "essential_categories": [
            "rent", "food", "grocer*", "utilit*", "transport*", "fuel", "health*", "phone", "internet",
        ],
        "non_adjustable_categories": ["rent", "insurance", "loan*", "education"],

        # Largest cuts the plan may suggest, as a share of the category
        "max_discretionary_cut": 0.30,
        "max_essential_cut": 0.05,

        # Family plan
        "account_type": "single",      # 'single' | 'family'
        "shared_credit_limit": None,   # monthly cap
        "member_min_floor_pct": 0.15,  # min % of member’s discretionary kept
        "member_role_weights": {
            "Adult": 1.0,
            "Child": 0.6,
            "Dependent": 0.8,
        },

        # Share of the month spent on days 1-7, 8-14, 15-21 and 22 onwards. These are
        # guesses for monthly files. Pass real shares when the dates are known.
        "essential_week_shares": [0.25, 0.25, 0.25, 0.25],
        "discretionary_week_shares": [0.23, 0.24, 0.24, 0.29],
    }

    def __init__(self, config=None):
        self.config = {**self.DEFAULT_CONFIG, **(config or {})}
        self.logger = self._setup_logger()

        # Runtime holders
        self.df = None                        # raw normalized input (monthly granularity)
        self.household_monthly = None         # household-per-month (aggregated)
        self.models = {}
        self.backtest = {}
        self.recommendations = {}
        self.category_names = {}              # column -> name to show, when tidying it would be wrong

        self.currency = self.config.get("default_currency", "LKR")
        self.currency_suffix = f"_{self.currency.lower()}"
        self.account_type = self.config.get("account_type", "single")

    # --------------------------------------------------------- #
    # Logger
    # --------------------------------------------------------- #
    def _setup_logger(self):
        logging.basicConfig(level=logging.INFO)
        return logging.getLogger(__name__)

    # --------------------------------------------------------- #
    # Categories
    # --------------------------------------------------------- #
    def _matches(self, category, key):
        text = category.lower().replace("_", " ")
        return any(
            re.search(rf"\b{re.escape(word.rstrip('*'))}" + ("" if word.endswith("*") else r"\b"), text)
            for word in self.config[key]
        )

    def _kind(self, category):
        if self._matches(category, "non_adjustable_categories"):
            return "fixed"
        return "essential" if self._matches(category, "essential_categories") else "discretionary"

    def _name(self, column):
        tidy = column.removesuffix(self.currency_suffix).replace("_", " ").title()
        return self.category_names.get(column, tidy)

    # --------------------------------------------------------- #
    # DATA LOADING (monthly inputs)
    # --------------------------------------------------------- #
    def load_and_prepare_data(self, data_or_path, user_profile=None):
        """
        Load **monthly** expense and income data.
        Accepts either a CSV path or a pandas DataFrame.

        Expected columns (single account):
          - month_num (1..12)
          - income_lkr
          - <category>_lkr (rent_lkr, food_lkr, utilities_lkr, transport_lkr, ...)
          - year (optional, needed when the months cross a new year)

        Family (optional):
          - member_id (e.g., M1, M2)
          - member_role (Adult|Child|Dependent)
        """
        # Load
        if isinstance(data_or_path, pd.DataFrame):
            df = data_or_path.copy()
        else:
            path = str(data_or_path)
            if not os.path.exists(path):
                raise ValueError("Invalid file path")
            if not path.lower().endswith(".csv"):
                raise ValueError("Only CSV files are supported")
            self.logger.info(f"Loading data from {path}")
            df = pd.read_csv(path)

        # month_num required
        if "month_num" not in df.columns:
            if "month" in df.columns and pd.api.types.is_integer_dtype(df["month"]):
                df = df.rename(columns={"month": "month_num"})
            else:
                raise ValueError("CSV/DataFrame must include an integer 'month_num' column (1..12).")

        if not df["month_num"].between(1, 12).all():
            raise ValueError("'month_num' must be from 1 to 12.")
        if "year" not in df.columns:
            df["year"] = datetime.now().year
        # Counts months without restarting each January, so they always sort in order
        df["period"] = df["year"] * 12 + df["month_num"] - 1

        # Require income, coerce numeric category columns
        required = ["month_num", f"income{self.currency_suffix}"]
        missing = [c for c in required if c not in df.columns]
        if missing:
            raise ValueError(f"Missing required columns: {missing}")

        # Normalize family columns
        if self.account_type == "family":
            if "member_id" not in df.columns:
                self.logger.warning("Family account without 'member_id'; treating as one household row per month.")
                df["member_id"] = "H1"
            if "member_role" not in df.columns:
                df["member_role"] = "Adult"
            df["member_role"] = df["member_role"].fillna("Adult").astype(str)
        else:
            df["member_id"] = "H1"
            df["member_role"] = "Adult"

        # Money columns
        income_col = f"income{self.currency_suffix}"
        money_cols = [c for c in df.columns if c.endswith(self.currency_suffix)]
        if income_col not in money_cols:
            raise ValueError(f"Missing '{income_col}' column.")
        expense_cols = [c for c in money_cols if c != income_col]
        if not expense_cols:
            raise ValueError(f"No expense columns ending with '{self.currency_suffix}' (besides income).")

        # Coerce numeric for all *_lkr columns
        num_cols = [c for c in df.columns if c.endswith(self.currency_suffix)]
        df[num_cols] = df[num_cols].apply(pd.to_numeric, errors="coerce").fillna(0.0)

        # Totals per row
        df["total_monthly_expenses"] = df[expense_cols].sum(axis=1)
        ess_mask_cols = [c for c in expense_cols if self._matches(c.removesuffix(self.currency_suffix), "essential_categories")]
        df["essential_expenses"] = df[ess_mask_cols].sum(axis=1) if ess_mask_cols else 0.0
        df["non_essential_expenses"] = df["total_monthly_expenses"] - df["essential_expenses"]

        # Savings per row
        df["monthly_savings"] = df[income_col] - df["total_monthly_expenses"]
        df["savings_rate"] = np.where(df[income_col] > 0, df["monthly_savings"] / df[income_col], 0.0)

        # Persist raw
        self.df = df.copy()

        # Household monthly aggregate
        self.household_monthly = (
            df.groupby("period")[[income_col, "total_monthly_expenses", "essential_expenses", "non_essential_expenses"] + expense_cols]
              .sum()
              .sort_index()
        )

        self.logger.info(f"Data loaded successfully. Shape: {self.df.shape}")
        return self.df

    # --------------------------------------------------------- #
    # ANALYSIS
    # --------------------------------------------------------- #
    def analyze_spending_patterns(self):
        if self.df is None:
            raise ValueError("Data not loaded. Call load_and_prepare_data first.")
        income_col = f"income{self.currency_suffix}"
        expense_cols = [c for c in self.df.columns if c.endswith(self.currency_suffix) and c != income_col]
        return {
            "monthly_stats": self.household_monthly.copy(),
            "category_breakdown": self.df[expense_cols].sum().sort_values(ascending=False),
            "savings_analysis": {
                "mean_savings_rate": float(self.df["savings_rate"].mean()),
                "months_negative_savings": int((self.df["monthly_savings"] < 0).sum()),
            },
        }

    # --------------------------------------------------------- #
    # FORECASTING (month-level)
    # --------------------------------------------------------- #
    TARGETS = {"essential": "essential_expenses", "discretionary": "non_essential_expenses"}
    AVERAGE_MONTHS = 3

    @staticmethod
    def _features(history, period):
        """What is known before `period` starts. `history` holds only earlier months."""
        month = period % 12
        return [
            np.sin(2 * np.pi * month / 12),  # December sits next to January
            np.cos(2 * np.pi * month / 12),
            history[-1],
            np.mean(history[-3:]),
        ]

    def _fit_forest(self, periods, values):
        X = [self._features(values[:i], periods[i]) for i in range(1, len(values))]
        return RandomForestRegressor(n_estimators=120, random_state=42).fit(X, values[1:])

    def _forecast(self, method, periods, values, period, forest=None):
        if method == "average":
            return float(np.mean(values[-self.AVERAGE_MONTHS:]))
        forest = forest or self._fit_forest(periods, values)
        return float(forest.predict([self._features(values, period)])[0])

    def build_predictive_models(self):
        """
        Forecast each recent month using only the months before it, and keep the
        method that came closest. The average miss becomes the forecast's margin.
        """
        if self.df is None:
            raise ValueError("Data not loaded. Call load_and_prepare_data first.")
        hm = self.household_monthly
        periods = hm.index.to_numpy()
        series = {name: hm[col].to_numpy(dtype=float) for name, col in self.TARGETS.items()}
        actual = hm["total_monthly_expenses"].to_numpy(dtype=float)
        n = len(hm)
        if n < 2:
            raise ValueError("At least 2 months of data are needed.")

        enough = n >= self.config["min_months_for_training"]
        # The forest needs a few months to learn from before its first test
        first = max(self.AVERAGE_MONTHS if enough else 1, n - self.config["backtest_months"])
        self.backtest = {}
        for method in ["average", "forest"] if enough else ["average"]:
            misses = [
                abs(actual[i] - sum(self._forecast(method, periods[:i], v[:i], periods[i]) for v in series.values()))
                for i in range(first, n)
            ]
            self.backtest[method] = float(np.mean(misses))

        method = min(self.backtest, key=self.backtest.get)
        self.models = {
            "method": method,
            "mae": self.backtest[method],
            "forests": {name: self._fit_forest(periods, v) for name, v in series.items()} if method == "forest" else {},
        }
        self.logger.info("Average miss on past months: %s. Using: %s", self.backtest, method)

    # --------------------------------------------------------- #
    # PREDICT: next month, in total and by week
    # --------------------------------------------------------- #
    def predict_budget(self, period=None):
        """
        Predict household spending for the month after the data ends, or for `period`
        (year * 12 + month - 1). low and high are the prediction +/- the average miss.
        """
        if not self.models:
            raise ValueError("Models not trained. Call build_predictive_models first.")
        hm = self.household_monthly
        periods = hm.index.to_numpy()
        period = int(period if period is not None else periods[-1] + 1)

        parts = {
            name: self._forecast(
                self.models["method"], periods, hm[col].to_numpy(dtype=float), period, self.models["forests"].get(name)
            )
            for name, col in self.TARGETS.items()
        }
        total = sum(parts.values())
        weekly = sum(
            parts[name] * np.array(self.config[f"{name}_week_shares"]) / sum(self.config[f"{name}_week_shares"])
            for name in parts
        )
        return {
            "month": period % 12 + 1,
            "year": period // 12,
            "method": self.models["method"],
            "months_used": len(hm),
            "average_miss": self.models["mae"],
            "predicted_expenses": total,
            "predicted_essential": parts["essential"],
            "predicted_discretionary": parts["discretionary"],
            "low": max(0.0, total - self.models["mae"]),
            "high": total + self.models["mae"],
            "weekly_breakdown": weekly.tolist(),
        }

    # --------------------------------------------------------- #
    # RECOMMENDATIONS
    # --------------------------------------------------------- #
    def _plan_entry(self, amount, kind, discretionary_cut, essential_cut):
        cut = {"fixed": 0.0, "essential": essential_cut, "discretionary": discretionary_cut}[kind]
        priority = {"fixed": "Non-adjustable", "essential": "Low", "discretionary": "High"}[kind]
        return {
            "current": amount,
            "recommended": amount * (1 - cut),
            "reduction": amount * cut,
            "priority": priority,
        }

    def generate_recommendations(self, target_savings_rate=None, month="recent"):
        """
        Suggest a budget that reaches the savings target.
        month: 'recent' averages the last 3 months, 'latest' uses the last one, and
        a number (year * 12 + month - 1) picks one month.
        Cuts come from discretionary spending first, then essentials, never fixed costs.
        """
        if self.df is None:
            raise ValueError("Data not loaded. Call load_and_prepare_data first.")
        if target_savings_rate is None:
            target_savings_rate = float(self.config["target_savings_rate"])

        hm = self.household_monthly
        if month == "recent":
            selected = list(hm.index[-self.AVERAGE_MONTHS:])
        else:
            selected = [int(hm.index[-1]) if month == "latest" else int(month)]
            if selected[0] not in hm.index:
                raise ValueError(f"No data for {month}. Available: {list(hm.index)}")
        typical = hm.loc[selected].mean()

        income_col = f"income{self.currency_suffix}"
        expense_cols = [c for c in hm.columns if c.endswith(self.currency_suffix) and c != income_col]
        kinds = {c: self._kind(c.removesuffix(self.currency_suffix)) for c in expense_cols}
        income = float(typical[income_col])
        expenses = float(typical["total_monthly_expenses"])

        # Without an income there is no savings rate, so aim to spend 10% less
        limit = income * (1 - target_savings_rate) if income > 0 else expenses * 0.90
        cap = self.config.get("shared_credit_limit")
        if cap is not None:
            limit = min(limit, float(cap))
        needed = max(0.0, expenses - limit)

        def total_of(kind):
            return float(sum(typical[c] for c in expense_cols if kinds[c] == kind))

        def share(part, whole, largest):
            return min(largest, part / whole) if whole > 0 else 0.0

        if self.account_type == "family":
            plan, summaries, from_discretionary = self._family_plan(selected, expense_cols, kinds, needed)
        else:
            discretionary_cut = share(needed, total_of("discretionary"), self.config["max_discretionary_cut"])
            from_discretionary = discretionary_cut * total_of("discretionary")
        essential_cut = share(
            needed - from_discretionary, total_of("essential"), self.config["max_essential_cut"]
        )

        if self.account_type == "family":
            for member in plan.values():
                for column, entry in member.items():
                    if kinds[column] == "essential":
                        member[column] = self._plan_entry(entry["current"], "essential", 0.0, essential_cut)
            household = {
                c: {
                    key: sum(member[c][key] for member in plan.values())
                    for key in ("current", "recommended", "reduction")
                } | {"priority": "Mixed"}
                for c in expense_cols
            }
            plan["household:aggregate"] = household
            monthly_plan = {
                who: {self._name(c): entry for c, entry in entries.items()} for who, entries in plan.items()
            }
        else:
            household = {
                c: self._plan_entry(float(typical[c]), kinds[c], discretionary_cut, essential_cut)
                for c in expense_cols
            }
            monthly_plan = {self._name(c): entry for c, entry in household.items()}

        planned = sum(entry["recommended"] for entry in household.values())
        shortfall = max(0.0, planned - limit)

        opportunities = [
            {
                "category": self._name(c),
                "current_spending": float(typical[c]),
                "percentage_of_total": float(typical[c]) / expenses * 100.0,
                "potential_monthly_savings": household[c]["reduction"],
            }
            for c in sorted(expense_cols, key=lambda c: -household[c]["reduction"])
            if household[c]["reduction"] > 0
        ]

        if needed == 0:
            steps = [f"You are already within your limit of {limit:,.0f} {self.currency}. Keep it up."]
        else:
            steps = [f"Keep monthly spending under {planned:,.0f} {self.currency}."]
            steps += [
                f"Reduce {o['category']} by {o['potential_monthly_savings']:,.0f} {self.currency}."
                for o in opportunities[:3]
            ]
            if shortfall >= 1:
                steps.append(
                    f"These cuts are {shortfall:,.0f} {self.currency} short of the target. "
                    "Reaching it needs a lower fixed cost or more income."
                )

        self.recommendations = {
            "current_situation": {
                "months_used": len(selected),
                "avg_monthly_expenses": expenses,
                "avg_monthly_income": income,
                "current_savings_rate": (income - expenses) / income if income > 0 else 0.0,
                "target_savings_rate": float(target_savings_rate),
            },
            "optimization_opportunities": opportunities,
            "monthly_budget_plan": monthly_plan,
            "planned_expenses": planned,
            "spending_limit": limit,
            "shortfall": shortfall,
            "actionable_steps": steps,
        }
        if self.account_type == "family":
            self.recommendations["member_summaries"] = summaries
        return self.recommendations

    def _family_plan(self, selected, expense_cols, kinds, needed):
        """Share the cut between members by role and by how much they can cut."""
        rows = self.df[self.df["period"].isin(selected)]
        spending = rows.groupby("member_id")[expense_cols].sum() / len(selected)
        roles = rows.groupby("member_id")["member_role"].first()
        flexible = spending[[c for c in expense_cols if kinds[c] == "discretionary"]].sum(axis=1)
        weights = flexible * roles.map(lambda r: self.config["member_role_weights"].get(r, 1.0))
        reductions = needed * weights / (weights.sum() or 1.0)

        largest = 1 - self.config["member_min_floor_pct"]
        plan, summaries = {}, []
        for member, row in spending.iterrows():
            cut = min(largest, reductions[member] / flexible[member]) if flexible[member] > 0 else 0.0
            plan[f"member:{member}"] = {
                c: self._plan_entry(float(row[c]), kinds[c], cut, 0.0) for c in expense_cols
            }
            summaries.append({
                "member_id": member,
                "role": roles[member],
                "historical_discretionary_monthly": float(flexible[member]),
                "planned_discretionary_monthly": float(flexible[member] * (1 - cut)),
                "allocated_reduction_monthly": float(flexible[member] * cut),
            })
        return plan, summaries, sum(m["allocated_reduction_monthly"] for m in summaries)

    # --------------------------------------------------------- #
    # FRIENDLY SUMMARY (LLaMA)
    # --------------------------------------------------------- #
    def friendly_summary(
        self, recommendations: dict, model_name: str = "llama3", host: str = "http://localhost:11434"
    ) -> str:
        """Use the local LLaMA via Ollama to explain the plan. Raises when it is not running."""
        situation = recommendations["current_situation"]
        # Rounded amounts are easier for the model to repeat correctly
        facts = {
            "monthly_income": f"{situation['avg_monthly_income']:,.0f} {self.currency}",
            "monthly_spending_now": f"{situation['avg_monthly_expenses']:,.0f} {self.currency}",
            "monthly_spending_planned": f"{recommendations['planned_expenses']:,.0f} {self.currency}",
            "steps": recommendations["actionable_steps"],
        }
        prompt = (
            "Write a short, friendly summary of this budget plan for a Sri Lankan household. Be encouraging."
            " Avoid jargon. 4 short sentences at most, as plain text. Only use the numbers given here."
            f"\n\n{json.dumps(facts, indent=2)}"
        )
        return generate_local_llm_response(prompt, model=model_name, host=host)

    # --------------------------------------------------------- #
    # PERSISTENCE
    # --------------------------------------------------------- #
    def save_models(self, filepath: str):
        if not self.models:
            raise ValueError("No models available. Run build_predictive_models() first.")
        joblib.dump({"models": self.models, "config": self.config}, filepath)
        self.logger.info(f"Models saved successfully to {filepath}")

    def load_models(self, filepath: str):
        data = joblib.load(filepath)
        self.models = data.get("models", {})
        cfg = data.get("config")
        if cfg:
            self.config = cfg
        self.logger.info(f"Models loaded successfully from {filepath}")

    # --------------------------------------------------------- #
    # REPORT (CLI-friendly)
    # --------------------------------------------------------- #
    def print_recommendations_report(self):
        if not self.recommendations:
            raise ValueError("No recommendations available. Run generate_recommendations() first.")

        current = self.recommendations["current_situation"]
        print("=" * 60)
        print("PERSONALIZED BUDGET RECOMMENDATIONS REPORT")
        print("=" * 60)
        print("\n📊 CURRENT FINANCIAL SITUATION:")
        print(f"Monthly Expenses: {current['avg_monthly_expenses']:,.0f} {self.currency}")
        if current["avg_monthly_income"] > 0:
            print(f"Monthly Income  : {current['avg_monthly_income']:,.0f} {self.currency}")
            print(f"Savings Rate    : {current['current_savings_rate']*100:.1f}%")
            print(f"Target Savings  : {current['target_savings_rate']*100:.1f}%")

        print("\n🎯 OPTIMIZATION OPPORTUNITIES:")
        for opp in self.recommendations["optimization_opportunities"]:
            print(f"• {opp['category']}: {opp['current_spending']:,.0f} ({opp['percentage_of_total']:.1f}%) → cut {opp['potential_monthly_savings']:,.0f}")

        print("\n💰 RECOMMENDED MONTHLY BUDGET:")
        plan = self.recommendations["monthly_budget_plan"]
        for cat, det in plan.get("household:aggregate", plan).items():
            if det["current"] > 0:
                print(f"• {cat}: {det['current']:,.0f} → {det['recommended']:,.0f} ({(det['current']-det['recommended']):,.0f} saved)")

        print("\n✅ ACTIONABLE STEPS:")
        for i, step in enumerate(self.recommendations["actionable_steps"], 1):
            print(f"{i}. {step}")

        print("\n" + "=" * 60)


# Example usage (dev/test)
def main():
    # Choose SINGLE or FAMILY file below for a quick test
    csv_path = "single_monthly.csv"  # or "family_monthly.csv"

    cfg = {
        "account_type": "single",       # 'single' or 'family'
        "target_savings_rate": 0.25,
        "default_currency": "LKR",
    }
    model = PersonalizedBudgetRecommender(cfg)

    try:
        print("Loading and preparing data...")
        model.load_and_prepare_data(csv_path)

        print("Building predictive models...")
        model.build_predictive_models()

        print("Predicting next month...")
        print(json.dumps(model.predict_budget(), indent=2))

        print("Generating personalized recommendations...")
        rec = model.generate_recommendations()
        model.print_recommendations_report()

        print("\n🤖 AI Insight (LLaMA):")
        try:
            print(model.friendly_summary(rec, model_name="llama3"))
        except requests.RequestException:
            print("Not available. Start Ollama with the llama3 model to see it.")

    except ValueError as e:
        print(f"❌ Error: {e}")
        print("Make sure your CSV uses monthly totals and ends columns with '_lkr'.")


if __name__ == "__main__":
    main()

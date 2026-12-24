// Turns a month of spending into short tips. These are plain rules, not machine
// learning. The 20% saving target, the 12.5% share and the fixed categories
// follow PersonalizedBudgetRecommender in ../../../AIModel/AIModel.py.

const TARGET_SAVINGS_RATE = 0.2;
const LARGE_SHARE = 0.125;
const SUGGESTED_CUT = 0.2;
const NEAR_LIMIT = 0.8;
const BIG_CHANGE = 0.2;

// Needs and fixed costs, which are hard to cut
const NOT_ADJUSTABLE =
  /rent|insurance|loan|education|food|grocer|utilit|transport|fuel|health|phone|internet/i;

const lkr = (value) => `LKR ${Math.round(value).toLocaleString('en-US')}`;
const percent = (ratio) => `${Math.round(ratio * 100)}%`;

export function buildInsights({ income, expenses, previousExpenses, categories, budgets }) {
  if (expenses === 0) {
    return [{ type: 'info', text: 'Add this month’s expenses to see tips based on your spending.' }];
  }
  const insights = [];

  for (const { category, limit_amount, spent } of budgets) {
    if (spent > limit_amount) {
      insights.push({ type: 'warning', text: `${category} is ${lkr(spent - limit_amount)} over budget.` });
    } else if (spent >= limit_amount * NEAR_LIMIT) {
      insights.push({ type: 'warning', text: `${category} has used ${percent(spent / limit_amount)} of its budget.` });
    }
  }

  if (income > 0) {
    const rate = (income - expenses) / income;
    if (rate < 0) {
      insights.push({ type: 'warning', text: `You spent ${lkr(expenses - income)} more than you earned this month.` });
    } else if (rate < TARGET_SAVINGS_RATE) {
      const needed = expenses - income * (1 - TARGET_SAVINGS_RATE);
      insights.push({
        type: 'suggestion',
        text: `You are keeping ${percent(rate)} of your income. Spend ${lkr(needed)} less to reach ${percent(TARGET_SAVINGS_RATE)}.`,
      });
    } else {
      insights.push({ type: 'success', text: `You are keeping ${percent(rate)} of your income this month.` });
    }
  }

  const cut = categories.find((c) => !NOT_ADJUSTABLE.test(c.category) && c.total / expenses > LARGE_SHARE);
  if (cut) {
    insights.push({
      type: 'suggestion',
      text: `${cut.category} is ${percent(cut.total / expenses)} of your spending. Cutting it by ${percent(SUGGESTED_CUT)} would save ${lkr(cut.total * SUGGESTED_CUT)}.`,
    });
  }

  if (previousExpenses > 0) {
    const change = (expenses - previousExpenses) / previousExpenses;
    if (change > BIG_CHANGE) {
      insights.push({ type: 'warning', text: `Spending is already up ${percent(change)} on last month.` });
    }
  }

  if (insights.length === 0) {
    insights.push({
      type: 'info',
      text: `Your largest category is ${categories[0].category}, at ${lkr(categories[0].total)}.`,
    });
  }
  return insights.slice(0, 5);
}

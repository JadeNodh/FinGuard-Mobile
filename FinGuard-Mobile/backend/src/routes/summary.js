import { Router } from 'express';
import pool from '../db.js';
import { buildInsights } from '../insights.js';
import { monthInQuery, validate } from '../middleware/validate.js';
import { budgetsWithSpending } from './budgets.js';

const router = Router();

// GET /api/summary?month=12&year=2026
// Everything the dashboard and budget screens show for one month
router.get('/', validate(...monthInQuery), async (req, res) => {
  const firstDay = `${Number(req.query.year)}-${String(Number(req.query.month)).padStart(2, '0')}-01`;

  const [balance, categories, history, budgets] = await Promise.all([
    pool.query(
      `SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END), 0) AS balance
       FROM transactions WHERE user_id = $1`,
      [req.user.id]
    ),
    pool.query(
      // "fuel" and "Fuel" count as one category, spelled the way it was first typed
      `SELECT type, (ARRAY_AGG(category ORDER BY id))[1] AS category, SUM(amount) AS total
       FROM transactions
       WHERE user_id = $1 AND date >= $2::date AND date < $2::date + INTERVAL '1 month'
       GROUP BY type, LOWER(category)
       ORDER BY total DESC, category`,
      [req.user.id, firstDay]
    ),
    pool.query(
      `SELECT EXTRACT(MONTH FROM m)::int AS month,
              EXTRACT(YEAR FROM m)::int AS year,
              COALESCE((SELECT SUM(amount) FROM transactions
                        WHERE user_id = $1 AND type = 'expense'
                          AND date >= m AND date < m + INTERVAL '1 month'), 0) AS spent,
              COALESCE((SELECT SUM(limit_amount) FROM budgets
                        WHERE user_id = $1 AND month = EXTRACT(MONTH FROM m)
                          AND year = EXTRACT(YEAR FROM m)), 0) AS budget
       FROM generate_series($2::date - INTERVAL '5 months', $2::date, INTERVAL '1 month') AS m
       ORDER BY m`,
      [req.user.id, firstDay]
    ),
    budgetsWithSpending(req.user.id, Number(req.query.month), Number(req.query.year)),
  ]);

  const byType = (type) =>
    categories.rows.filter((r) => r.type === type).map(({ category, total }) => ({ category, total }));
  // Add in cents, so 0.1 + 0.2 does not become 0.30000000000000004
  const sum = (rows) => rows.reduce((cents, r) => cents + Math.round(r.total * 100), 0) / 100;

  const incomeCategories = byType('income');
  const expenseCategories = byType('expense');
  const income = sum(incomeCategories);
  const expenses = sum(expenseCategories);
  res.json({
    balance: balance.rows[0].balance,
    income,
    expenses,
    incomeCategories,
    expenseCategories,
    history: history.rows,
    budgets,
    insights: buildInsights({
      income,
      expenses,
      previousExpenses: history.rows.at(-2).spent,
      categories: expenseCategories,
      budgets,
    }),
  });
});

export default router;

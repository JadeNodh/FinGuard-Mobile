import { Router } from 'express';
import pool from '../db.js';
import { monthInQuery, validate } from '../middleware/validate.js';

const router = Router();
const HISTORY = '24 months';

class ModelUnavailable extends Error {}

// The budget model runs as a separate Python service, see AIModel/service.py
async function askModel(path, body, timeout) {
  const base = process.env.AI_MODEL_URL || 'http://127.0.0.1:8000';
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    if (res.ok) return await res.json();
  } catch (err) {
    throw new ModelUnavailable(err.message);
  }
  throw new ModelUnavailable(`${path} answered ${res.status}: ${await res.text()}`);
}

// Only totals are sent: no names, descriptions or user ids
async function getPlan(userId, { month, year }) {
  const firstDay = `${Number(year)}-${String(Number(month)).padStart(2, '0')}-01`;
  const { rows: totals } = await pool.query(
    `SELECT type, category, date, SUM(amount) AS amount
     FROM (SELECT type, date, amount,
                  FIRST_VALUE(category) OVER (PARTITION BY type, LOWER(category) ORDER BY id) AS category
           FROM transactions
           WHERE user_id = $1 AND date >= $2::date - $3::interval AND date < $2::date) AS t
     GROUP BY type, category, date
     ORDER BY date`,
    [userId, firstDay, HISTORY]
  );
  return askModel('/plan', { month: Number(month), year: Number(year), totals }, 14_000);
}

const handle = (route) => async (req, res) => {
  try {
    res.json(await route(req));
  } catch (err) {
    if (!(err instanceof ModelUnavailable)) throw err;
    console.error('Budget model:', err.message);
    res.status(503).json({ error: 'The AI plan is not available right now.' });
  }
};

// GET /api/plan?month=12&year=2026
// A forecast for the month and a suggested budget, from the months before it
router.get('/', validate(...monthInQuery), handle((req) => getPlan(req.user.id, req.query)));

// GET /api/plan/summary?month=12&year=2026
// The plan in friendly words, or null text when no language model is set up
router.get(
  '/summary',
  validate(...monthInQuery),
  handle(async (req) => {
    const plan = await getPlan(req.user.id, req.query);
    if (!plan.ready) return { text: null };
    const { income, current, planned } = plan.budget;
    return askModel('/summary', { income, current, planned, steps: plan.steps }, 65_000);
  })
);

export default router;

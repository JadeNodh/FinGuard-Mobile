import { Router } from 'express';
import { body } from 'express-validator';
import pool from '../db.js';
import { amount, id, monthInBody, text, validate } from '../middleware/validate.js';

const router = Router();

// Each limit for the month, with what was spent against it
export async function budgetsWithSpending(userId, month, year) {
  const { rows } = await pool.query(
    `SELECT b.id, b.category, b.limit_amount, COALESCE(SUM(t.amount), 0) AS spent
     FROM budgets b
     LEFT JOIN transactions t
       ON t.user_id = b.user_id
      AND t.type = 'expense'
      AND LOWER(t.category) = LOWER(b.category)
      AND t.date >= make_date(b.year, b.month, 1)
      AND t.date < make_date(b.year, b.month, 1) + INTERVAL '1 month'
     WHERE b.user_id = $1 AND b.month = $2 AND b.year = $3
     GROUP BY b.id
     ORDER BY b.category`,
    [userId, month, year]
  );
  return rows;
}

// POST /api/budgets   Setting a category again changes its limit
router.post(
  '/',
  validate(text('category', 'Category', 50), amount('limit_amount', 'Limit'), ...monthInBody),
  async (req, res) => {
    const { category, limit_amount, month, year } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO budgets (user_id, category, limit_amount, month, year)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, category, month, year)
       DO UPDATE SET limit_amount = EXCLUDED.limit_amount
       RETURNING id, category, limit_amount, month, year`,
      [req.user.id, category, limit_amount, month, year]
    );
    res.status(201).json(rows[0]);
  }
);

// PUT /api/budgets   Sets several categories at once, leaving other budgets alone
router.put(
  '/',
  validate(
    body('budgets').isArray({ min: 1, max: 100 }).withMessage('Budgets must be a list of 1 to 100'),
    text('budgets.*.category', 'Category', 50),
    amount('budgets.*.limit_amount', 'Limit'),
    ...monthInBody
  ),
  async (req, res) => {
    const { budgets, month, year } = req.body;
    const categories = budgets.map((b) => b.category);
    const limits = budgets.map((b) => b.limit_amount);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Also replaces "fuel" when the new budget says "Fuel"
      await client.query(
        `DELETE FROM budgets
         WHERE user_id = $1 AND month = $2 AND year = $3
           AND LOWER(category) IN (SELECT LOWER(c) FROM UNNEST($4::text[]) AS c)`,
        [req.user.id, month, year, categories]
      );
      await client.query(
        `INSERT INTO budgets (user_id, month, year, category, limit_amount)
         SELECT $1, $2, $3, * FROM UNNEST($4::text[], $5::numeric[])
         ON CONFLICT (user_id, category, month, year) DO UPDATE SET limit_amount = EXCLUDED.limit_amount`,
        [req.user.id, month, year, categories, limits]
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    res.json({ ok: true });
  }
);

// DELETE /api/budgets/:id
router.delete('/:id', validate(id), async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM budgets WHERE id = $1 AND user_id = $2', [
    req.params.id,
    req.user.id,
  ]);
  if (rowCount === 0) return res.status(404).json({ error: 'Budget not found' });
  res.json({ ok: true });
});

export default router;

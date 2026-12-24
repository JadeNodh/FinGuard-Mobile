import { Router } from 'express';
import { body, query } from 'express-validator';
import pool from '../db.js';
import { amount, date, id, text, validate } from '../middleware/validate.js';

const router = Router();
const COLUMNS = 'id, type, category, amount, date, description';

// GET /api/transactions?type=expense&limit=50
router.get(
  '/',
  validate(
    query('type').optional().isIn(['income', 'expense']).withMessage('Type must be income or expense'),
    query('limit').default(50).isInt({ min: 1, max: 10000 }).withMessage('Limit must be from 1 to 10000').toInt()
  ),
  async (req, res) => {
    // Express 5 does not let validators change req.query, so read the values again
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM transactions
       WHERE user_id = $1 AND ($2::text IS NULL OR type = $2)
       ORDER BY date DESC, id DESC
       LIMIT $3`,
      [req.user.id, req.query.type ?? null, Number(req.query.limit ?? 50)]
    );
    res.json(rows);
  }
);

// GET /api/transactions/:id
router.get('/:id', validate(id), async (req, res) => {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM transactions WHERE id = $1 AND user_id = $2`, [
    req.params.id,
    req.user.id,
  ]);
  if (rows.length === 0) return res.status(404).json({ error: 'Transaction not found' });
  res.json(rows[0]);
});

const transactionRules = [
  body('type').isIn(['income', 'expense']).withMessage('Type must be income or expense'),
  text('category', 'Category', 50),
  amount('amount', 'Amount'),
  date('date', 'Date'),
  body('description')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description can be up to 500 characters'),
];
const valuesOf = (t) => [t.type, t.category, t.amount, t.date, t.description || null];

// POST /api/transactions
router.post('/', validate(...transactionRules), async (req, res) => {
  const { rows } = await pool.query(
    `INSERT INTO transactions (user_id, type, category, amount, date, description)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${COLUMNS}`,
    [req.user.id, ...valuesOf(req.body)]
  );
  res.status(201).json(rows[0]);
});

// PUT /api/transactions/:id
router.put('/:id', validate(id, ...transactionRules), async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE transactions SET type = $3, category = $4, amount = $5, date = $6, description = $7
     WHERE id = $1 AND user_id = $2
     RETURNING ${COLUMNS}`,
    [req.params.id, req.user.id, ...valuesOf(req.body)]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Transaction not found' });
  res.json(rows[0]);
});

// DELETE /api/transactions/:id
router.delete('/:id', validate(id), async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM transactions WHERE id = $1 AND user_id = $2', [
    req.params.id,
    req.user.id,
  ]);
  if (rowCount === 0) return res.status(404).json({ error: 'Transaction not found' });
  res.json({ ok: true });
});

export default router;

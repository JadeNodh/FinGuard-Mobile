import { Router } from 'express';
import pool from '../db.js';
import { amount, text, validate } from '../middleware/validate.js';

const router = Router();

// GET /api/goal   The savings goal, or null when none is set
router.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT name, target, saved FROM savings_goals WHERE user_id = $1', [
    req.user.id,
  ]);
  res.json(rows[0] ?? null);
});

// PUT /api/goal
router.put(
  '/',
  validate(text('name', 'Name', 36), amount('target', 'Target'), amount('saved', 'Saved', 0)),
  async (req, res) => {
    const { name, target, saved } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO savings_goals (user_id, name, target, saved) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE SET name = $2, target = $3, saved = $4
       RETURNING name, target, saved`,
      [req.user.id, name, target, saved]
    );
    res.json(rows[0]);
  }
);

export default router;

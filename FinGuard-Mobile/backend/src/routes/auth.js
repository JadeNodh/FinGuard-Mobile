import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { body } from 'express-validator';
import pool from '../db.js';
import { createToken, requireAuth } from '../middleware/auth.js';
import { date, validate } from '../middleware/validate.js';

const router = Router();
const BCRYPT_ROUNDS = 10;
const PUBLIC_COLUMNS = 'id, email, username, full_name, created_at';

const email = body('email').isEmail().withMessage('Enter a valid email').toLowerCase();

const registerRules = validate(
  email,
  body('username')
    .matches(/^[A-Za-z0-9_]{3,20}$/)
    .withMessage('Username must be 3 to 20 letters, numbers or underscores'),
  body('password')
    .isString()
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters'),
  body('full_name')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Full name must be 2 to 100 characters'),
  date('dob', 'Date of birth').optional({ values: 'falsy' })
);

const loginRules = validate(
  email,
  body('password').isString().notEmpty().withMessage('Password is required')
);

// POST /api/auth/register
router.post('/register', registerRules, async (req, res) => {
  const { username, password, full_name, dob } = req.body;
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  // The database's unique rules decide, so two sign-ups at once cannot both win
  const { rows } = await pool.query(
    `INSERT INTO users (email, username, password_hash, full_name, dob)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT DO NOTHING
     RETURNING ${PUBLIC_COLUMNS}`,
    [req.body.email, username, hash, full_name || null, dob || null]
  );
  if (rows.length === 0) {
    return res.status(409).json({ error: 'Email or username already in use' });
  }
  res.status(201).json({ user: rows[0], token: createToken(rows[0]) });
});

// POST /api/auth/login
router.post('/login', loginRules, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE email = $1`,
    [req.body.email]
  );
  const { password_hash, ...user } = rows[0] ?? {};
  if (!password_hash || !(await bcrypt.compare(req.body.password, password_hash))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  res.json({ user, token: createToken(user) });
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await pool.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [req.user.id]);
  if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ user: rows[0] });
});

export default router;

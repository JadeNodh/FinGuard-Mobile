import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import pool from './db.js';
import { requireAuth } from './middleware/auth.js';
import authRouter from './routes/auth.js';
import budgetsRouter from './routes/budgets.js';
import goalRouter from './routes/goal.js';
import planRouter from './routes/plan.js';
import summaryRouter from './routes/summary.js';
import transactionsRouter from './routes/transactions.js';

const app = express();

// Only browsers send an Origin. The phone app is not affected by this list.
const origins = (process.env.CORS_ORIGINS || 'http://localhost:8081').split(',').map((o) => o.trim());

app.use(helmet());
app.use(cors({ origin: origins }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'healthy' });
});

app.use('/api/auth', authRouter);
app.use('/api/transactions', requireAuth, transactionsRouter);
app.use('/api/summary', requireAuth, summaryRouter);
app.use('/api/budgets', requireAuth, budgetsRouter);
app.use('/api/goal', requireAuth, goalRouter);
app.use('/api/plan', requireAuth, planRouter);

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// Express 5 sends errors from async routes here too
app.use((err, _req, res, _next) => {
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'The request could not be read' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

export default app;

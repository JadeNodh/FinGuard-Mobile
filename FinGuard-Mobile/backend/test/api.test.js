// Runs the real API against a real PostgreSQL database:
//   TEST_DATABASE_URL=postgres://... npm test
// The database is emptied first, so never point this at one you want to keep.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';

if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to an empty test database');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = 'test-secret';
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { default: pool } = await import('../src/db.js');

let server, base, ann;

async function call(method, path, body, token) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const signUp = async (username) =>
  (await call('POST', '/auth/register', { username, email: `${username}@example.com`, password: 'password1' })).body.token;
const add = (token, type, category, amount, date) =>
  call('POST', '/transactions', { type, category, amount, date }, token);
const december = (token) => call('GET', '/summary?month=12&year=2026', null, token).then((r) => r.body);

before(async () => {
  await pool.query('DROP TABLE IF EXISTS savings_goals, budgets, transactions, users');
  const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
  await pool.query(schema); // must be safe to run twice
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}/api`;
});
beforeEach(async () => {
  await pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
  ann = await signUp('ann');
});
after(async () => {
  server.close();
  await pool.end();
});

test('a new user can log in and save a transaction', async () => {
  const login = await call('POST', '/auth/login', { email: 'ANN@example.com', password: 'password1' });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.password_hash, undefined);

  const saved = await add(login.body.token, 'expense', 'Rent', 1500.5, '2026-12-01');
  assert.equal(saved.status, 201);
  const list = await call('GET', '/transactions', null, login.body.token);
  assert.deepEqual(list.body, [
    { id: 1, type: 'expense', category: 'Rent', amount: 1500.5, date: '2026-12-01', description: null },
  ]);
});

test('wrong logins, duplicates and bad sign-ups are refused', async () => {
  for (const [email, password] of [['ann@example.com', 'wrong'], ['nobody@example.com', 'password1']]) {
    assert.equal((await call('POST', '/auth/login', { email, password })).status, 401);
  }
  const base = { username: 'ben', email: 'ben@example.com', password: 'password1' };
  assert.equal((await call('POST', '/auth/register', { ...base, email: 'Ann@Example.com' })).status, 409);
  assert.equal((await call('POST', '/auth/register', { ...base, username: 'ann' })).status, 409);
  for (const bad of [{ password: 'short' }, { username: 'a b' }, { email: 'x' }, { dob: '2001-02-30' }]) {
    assert.equal((await call('POST', '/auth/register', { ...base, ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await call('POST', '/auth/register', { ...base, dob: '', full_name: '' })).status, 201);
});

test('every data route needs a valid token', async () => {
  for (const path of ['/transactions', '/summary?month=1&year=2026', '/plan?month=1&year=2026', '/goal', '/auth/me']) {
    assert.equal((await call('GET', path)).status, 401, path);
    assert.equal((await call('GET', path, null, 'nonsense')).status, 401, path);
  }
  assert.equal((await call('GET', '/auth/me', null, ann)).body.user.username, 'ann');
});

test('bad transactions are refused', async () => {
  const good = { type: 'expense', category: 'Rent', amount: 1, date: '2026-12-01' };
  for (const bad of [{ type: 'gift' }, { category: ' ' }, { amount: 0 }, { amount: -5 }, { amount: 'abc' }, { date: '2026-02-30' }, { date: '1 Dec' }]) {
    const res = await call('POST', '/transactions', { ...good, ...bad }, ann);
    assert.equal(res.status, 400, JSON.stringify(bad));
    assert.ok(res.body.error);
  }
  assert.equal((await call('GET', '/transactions?limit=0', null, ann)).status, 400);
});

test('transactions can be filtered and limited', async () => {
  await add(ann, 'income', 'Salary', 10, '2026-12-01');
  await add(ann, 'expense', 'Rent', 5, '2026-12-03');
  await add(ann, 'expense', 'Fuel', 5, '2026-12-02');
  const get = async (q) => (await call('GET', `/transactions${q}`, null, ann)).body.map((t) => t.category);
  assert.deepEqual(await get(''), ['Rent', 'Fuel', 'Salary']);
  assert.deepEqual(await get('?type=income'), ['Salary']);
  assert.deepEqual(await get('?limit=1'), ['Rent']);
});

test('the summary covers the chosen month and an all-time balance', async () => {
  await add(ann, 'income', 'Salary', 1000, '2026-11-30');
  await add(ann, 'income', 'Salary', 2000, '2026-12-01');
  await add(ann, 'expense', 'Rent', 0.1, '2026-12-01');
  await add(ann, 'expense', 'Fuel', 0.2, '2026-12-31');
  await add(ann, 'expense', 'Fuel', 50, '2027-01-01');

  const s = await december(ann);
  assert.equal(s.income, 2000);
  assert.equal(s.expenses, 0.3);
  assert.equal(s.balance, 2949.7);
  assert.deepEqual(s.expenseCategories, [{ category: 'Fuel', total: 0.2 }, { category: 'Rent', total: 0.1 }]);
  assert.deepEqual(s.history.map((h) => h.month), [7, 8, 9, 10, 11, 12]);
  assert.equal(s.history.at(-1).spent, 0.3);
  assert.equal((await call('GET', '/summary?month=13&year=2026', null, ann)).status, 400);
});

test('budgets track spending in their own month and can be changed', async () => {
  const set = (limit_amount) => call('POST', '/budgets', { category: 'Fuel', limit_amount, month: 12, year: 2026 }, ann);
  await set(100);
  assert.equal((await set(200)).status, 201);
  await add(ann, 'expense', 'fuel', 250, '2026-12-31');
  await add(ann, 'expense', 'Fuel', 99, '2026-11-30');

  const s = await december(ann);
  assert.deepEqual(s.budgets, [{ id: 1, category: 'Fuel', limit_amount: 200, spent: 250 }]);
  assert.equal(s.history.at(-1).budget, 200);
  assert.ok(s.insights.some((i) => i.text === 'Fuel is LKR 50 over budget.'));
  assert.equal((await call('DELETE', '/budgets/1', null, ann)).status, 200);
  assert.deepEqual((await december(ann)).budgets, []);
});

test('the savings goal is saved', async () => {
  assert.equal((await call('GET', '/goal', null, ann)).body, null);
  const goal = { name: 'Emergency Fund', target: 5000, saved: 0 };
  assert.equal((await call('PUT', '/goal', goal, ann)).status, 200);
  await call('PUT', '/goal', { ...goal, saved: 1500 }, ann);
  assert.deepEqual((await call('GET', '/goal', null, ann)).body, { ...goal, saved: 1500 });
  assert.equal((await call('PUT', '/goal', { ...goal, target: 0 }, ann)).status, 400);
});

test('users cannot see or delete each other’s data', async () => {
  await add(ann, 'expense', 'Rent', 10, '2026-12-01');
  await call('POST', '/budgets', { category: 'Rent', limit_amount: 5, month: 12, year: 2026 }, ann);
  const ben = await signUp('ben');
  assert.deepEqual((await call('GET', '/transactions', null, ben)).body, []);
  assert.equal((await december(ben)).balance, 0);
  assert.equal((await call('DELETE', '/transactions/1', null, ben)).status, 404);
  assert.equal((await call('DELETE', '/budgets/1', null, ben)).status, 404);
  assert.equal((await call('DELETE', '/transactions/1', null, ann)).status, 200);
});

test('a transaction can be corrected, but only by its owner', async () => {
  await add(ann, 'expense', 'Rent', 10, '2026-12-01');
  const fixed = { type: 'income', category: 'Refund', amount: 12.5, date: '2026-12-02', description: 'Deposit' };
  assert.equal((await call('PUT', '/transactions/1', { ...fixed, amount: 0 }, ann)).status, 400);
  assert.equal((await call('PUT', '/transactions/1', fixed, ann)).status, 200);
  assert.deepEqual((await call('GET', '/transactions/1', null, ann)).body, { id: 1, ...fixed });
  const ben = await signUp('ben');
  assert.equal((await call('GET', '/transactions/1', null, ben)).status, 404);
  assert.equal((await call('PUT', '/transactions/1', fixed, ben)).status, 404);
});

test('one category typed two ways is counted once', async () => {
  await add(ann, 'expense', 'Fuel', 10, '2026-12-01');
  await add(ann, 'expense', 'fuel', 5, '2026-12-02');
  assert.deepEqual((await december(ann)).expenseCategories, [{ category: 'Fuel', total: 15 }]);
});

test('several budgets can be set at once', async () => {
  const month = { month: 12, year: 2026 };
  for (const category of ['fuel', 'Rent']) await call('POST', '/budgets', { category, limit_amount: 5, ...month }, ann);
  const budgets = [{ category: 'Fuel', limit_amount: 70 }, { category: 'Food', limit_amount: 80.5 }];
  assert.equal((await call('PUT', '/budgets', { budgets, ...month }, ann)).status, 200);
  const limits = (await december(ann)).budgets.map((b) => [b.category, b.limit_amount]);
  assert.deepEqual(limits, [['Food', 80.5], ['Fuel', 70], ['Rent', 5]]);
  for (const bad of [[], [{ category: '', limit_amount: 5 }], [{ category: 'Fuel', limit_amount: 0 }], 'x']) {
    assert.equal((await call('PUT', '/budgets', { budgets: bad, ...month }, ann)).status, 400);
  }
});

test('the plan sends the model past totals only, and passes on its answer', async (t) => {
  const received = [];
  const model = createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => (text += chunk));
    req.on('end', () => {
      received.push({ path: req.url, body: JSON.parse(text) });
      const plan = { ready: true, budget: { income: 1, current: 2, planned: 3 }, steps: ['Save'] };
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(req.url === '/plan' ? plan : { text: 'Well done' }));
    });
  });
  await new Promise((resolve) => model.listen(0, resolve));
  process.env.AI_MODEL_URL = `http://localhost:${model.address().port}`;
  t.after(() => model.close());

  await add(ann, 'expense', 'Fuel', 10, '2026-11-30');
  await add(ann, 'expense', 'fuel', 5, '2026-11-30');
  await add(ann, 'expense', 'Fuel', 99, '2026-12-01'); // this month is what gets forecast
  await add(ann, 'expense', 'Fuel', 99, '2024-11-30'); // too long ago
  await add(await signUp('ben'), 'expense', 'Rent', 99, '2026-11-30');

  const plan = await call('GET', '/plan?month=12&year=2026', null, ann);
  assert.equal(plan.status, 200);
  assert.equal(plan.body.ready, true);
  assert.deepEqual(received[0].body, {
    month: 12, year: 2026,
    totals: [{ type: 'expense', category: 'Fuel', date: '2026-11-30', amount: 15 }],
  });

  const summary = await call('GET', '/plan/summary?month=12&year=2026', null, ann);
  assert.deepEqual(summary.body, { text: 'Well done' });
  assert.deepEqual(received.at(-1).body, { income: 1, current: 2, planned: 3, steps: ['Save'] });
});

test('the rest of the app keeps working when the model is stopped', async () => {
  process.env.AI_MODEL_URL = 'http://localhost:1';
  const res = await call('GET', '/plan?month=12&year=2026', null, ann);
  assert.equal(res.status, 503);
  assert.ok(res.body.error);
  assert.equal((await call('GET', '/summary?month=12&year=2026', null, ann)).status, 200);
});

test('unreadable and unknown requests get clear errors', async () => {
  const res = await fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops',
  });
  assert.equal(res.status, 400);
  assert.equal((await call('GET', '/nothing')).status, 404);
});

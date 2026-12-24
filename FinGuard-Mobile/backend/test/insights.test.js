import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildInsights } from '../src/insights.js';

const month = { income: 0, expenses: 0, previousExpenses: 0, categories: [], budgets: [] };
const texts = (changes) => buildInsights({ ...month, ...changes }).map((i) => i.text);

test('asks for data when there is none', () => {
  assert.match(texts({})[0], /^Add this month/);
});

test('works out the savings rate', () => {
  const categories = [{ category: 'Rent', total: 900 }];
  assert.deepEqual(texts({ income: 1000, expenses: 900, categories }), [
    'You are keeping 10% of your income. Spend LKR 100 less to reach 20%.',
  ]);
  assert.deepEqual(texts({ income: 1000, expenses: 500, categories }), ['You are keeping 50% of your income this month.']);
  assert.deepEqual(texts({ income: 1000, expenses: 1200, categories }), ['You spent LKR 200 more than you earned this month.']);
});

test('only suggests cutting large categories that can be cut', () => {
  const categories = [{ category: 'Rent', total: 700 }, { category: 'Shopping', total: 200 }, { category: 'Travel', total: 100 }];
  assert.deepEqual(texts({ expenses: 1000, categories }), [
    'Shopping is 20% of your spending. Cutting it by 20% would save LKR 40.',
  ]);
});

test('warns near a budget limit and when spending jumps', () => {
  const result = texts({
    expenses: 130, previousExpenses: 100,
    categories: [{ category: 'Rent', total: 130 }],
    budgets: [{ category: 'Rent', limit_amount: 150, spent: 130 }, { category: 'Fuel', limit_amount: 50, spent: 0 }],
  });
  assert.deepEqual(result, ['Rent has used 87% of its budget.', 'Spending is already up 30% on last month.']);
});

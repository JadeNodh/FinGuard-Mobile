# FinGuard

A budgeting app for Sri Lanka. Record what you earn and spend, set a monthly
limit for each category, save towards a goal, and see where the money goes.

| Dashboard | Budget | AI plan | Transactions |
| --- | --- | --- | --- |
| ![Dashboard](docs/dashboard.png) | ![Budget](docs/budget.png) | ![AI plan](docs/plan.png) | ![Transactions](docs/transactions.png) |

- **App:** Expo (React Native), in `FinGuard-Mobile/`
- **Server:** Express and PostgreSQL, in `FinGuard-Mobile/backend/`
- **AI model:** Python, scikit-learn and FastAPI, in `AIModel/`. It forecasts the
  month and suggests a budget.

## Run it

You need Node.js 22.13 or newer, PostgreSQL, and Python 3.11 or newer for the AI plan.

1. Create an empty database called `finguard`.
2. Start the server:

   ```bash
   cd FinGuard-Mobile/backend
   npm install
   cp .env.example .env     # then fill in DATABASE_URL and JWT_SECRET
   npm run db:setup
   npm run dev
   ```

3. In another terminal, start the AI model. The rest of the app works without it.

   ```bash
   pip install -r AIModel/requirements.txt
   uvicorn service:app --app-dir AIModel --port 8000
   ```

4. In another terminal, start the app:

   ```bash
   cd FinGuard-Mobile
   npm install
   npx expo start
   ```

   Press `w` for the browser, or scan the code with Expo Go. A phone must be on
   the same Wi-Fi as the computer. If the app cannot find the server, set its
   address as shown in `FinGuard-Mobile/.env.example`.

## Tests

The server tests use a real database and clear it, so give them an empty one:

```bash
cd FinGuard-Mobile/backend
TEST_DATABASE_URL=postgres://postgres:your-password@localhost:5432/finguard_test npm test
```

For the AI model:

```bash
pip install -r AIModel/requirements-dev.txt
python -m pytest AIModel
```

`npm run lint` in `FinGuard-Mobile/` checks the app's code.

## The AI model

`PersonalizedBudgetRecommender` in `AIModel/AIModel.py` does two things.

**It forecasts the month.** It needs three past months. With six or more, it
trains random forests on the person's own months and compares them with a plain
three-month average, forecasting each recent month from only the months before
it. It uses whichever was closer, and the app shows how far off that was on
average.

**It suggests a budget** that saves 20% of income. Cuts come from flexible
spending first (at most 30%), then essentials (at most 5%). Rent, insurance,
loans and education are never cut. When that is not enough, the plan says so.

The server sends it only daily totals for each category, without names or
descriptions. The service has no login, so do not expose it to the internet.

Try it without the app on the small files in this folder, which also cover its
family mode. The app uses only the single-person mode.

```bash
python AIModel/AIModel.py
```

**Optional: advice in plain words.** With [Ollama](https://ollama.com) running
and the `llama3` model pulled, start the service with
`OLLAMA_URL=http://localhost:11434` and the plan screen adds a short summary.

The short tips on the Budget screen are fixed rules, in
`FinGuard-Mobile/backend/src/insights.js`.

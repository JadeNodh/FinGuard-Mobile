# FinGuard

A budgeting app for Sri Lanka. Record what you earn and spend, set a monthly
limit for each category, save towards a goal, and see where the money goes.

| Dashboard | Budget | Recent transactions |
| --- | --- | --- |
| ![Dashboard](docs/dashboard.png) | ![Budget](docs/budget.png) | ![Transactions](docs/transactions.png) |

- **App:** Expo (React Native), in `FinGuard-Mobile/`
- **Server:** Express and PostgreSQL, in `FinGuard-Mobile/backend/`
- **Budget model:** Python and scikit-learn, in `AIModel/` (separate, see below)

## Run it

You need Node.js 20 or newer and PostgreSQL.

1. Create an empty database called `finguard`.
2. Start the server:

   ```bash
   cd FinGuard-Mobile/backend
   npm install
   cp .env.example .env     # then fill in DATABASE_URL and JWT_SECRET
   npm run db:setup
   npm run dev
   ```

3. In another terminal, start the app:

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

`npm run lint` in `FinGuard-Mobile/` checks the app's code.

## The budget model

`AIModel/` is an experiment that is not connected to the app. It trains on the
small sample files in this folder, so treat its forecasts as a demonstration.
The insights shown in the app come from fixed rules in
`FinGuard-Mobile/backend/src/insights.js`.

```bash
pip install -r AIModel/requirements.txt
python AIModel/AIModel.py
```

Its written summary also needs [Ollama](https://ollama.com) running with the
`llama3` model. The rest works without it.

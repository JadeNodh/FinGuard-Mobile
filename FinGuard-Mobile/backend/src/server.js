import app from './app.js';

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`FinGuard API is running on http://localhost:${port}/api`));

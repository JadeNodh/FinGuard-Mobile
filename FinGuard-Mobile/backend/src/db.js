import 'dotenv/config';
import pg from 'pg';

// Give the app plain numbers and plain YYYY-MM-DD dates. By default pg returns
// NUMERIC as text, and turns a DATE into a timestamp that can shift by a day.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.INT8, Number);
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

// Without DATABASE_URL, pg reads PGHOST, PGUSER, PGPASSWORD and PGDATABASE itself.
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || undefined,
  ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : undefined,
});

pool.on('error', (err) => console.error('Database connection error:', err.message));

export default pool;

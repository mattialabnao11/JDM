const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.error('ERRORE: la variabile DATABASE_URL non è impostata. Controlla il file .env.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  console.error('Errore inatteso dal pool Postgres:', err);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};

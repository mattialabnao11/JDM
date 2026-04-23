-- Migrazione 001 — aggiunge la tabella del listino auto.
-- Lancia questo nello SQL Editor di Neon (una volta sola).

CREATE TABLE IF NOT EXISTS cars (
    id              SERIAL PRIMARY KEY,
    model           TEXT UNIQUE NOT NULL,
    price           NUMERIC(12, 2) NOT NULL,
    notes           TEXT,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cars_model_idx ON cars(model);

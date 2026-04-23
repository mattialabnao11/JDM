-- JDM Concessionario - schema Neon Postgres
-- Esegui tutto questo file una volta sola nell'SQL Editor di Neon.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id              SERIAL PRIMARY KEY,
    username        TEXT UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('director', 'employee', 'staffer')),
    full_name       TEXT NOT NULL,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales (
    id              SERIAL PRIMARY KEY,
    employee_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    buyer_name      TEXT NOT NULL,
    sale_value      NUMERIC(12, 2) NOT NULL,
    car_model       TEXT NOT NULL,
    sold_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes           TEXT
);

CREATE INDEX IF NOT EXISTS sales_employee_idx ON sales(employee_id);
CREATE INDEX IF NOT EXISTS sales_sold_at_idx  ON sales(sold_at DESC);

-- Listino auto del concessionario (solo modello + prezzo).
CREATE TABLE IF NOT EXISTS cars (
    id              SERIAL PRIMARY KEY,
    model           TEXT UNIQUE NOT NULL,
    price           NUMERIC(12, 2) NOT NULL,
    notes           TEXT,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cars_model_idx ON cars(model);

-- Dopo aver eseguito questo file, crea il primo direttore:
-- INSERT INTO users (username, password_hash, role, full_name)
-- VALUES ('direttore', crypt('CambiaQuestaPassword!', gen_salt('bf')), 'director', 'Direttore');

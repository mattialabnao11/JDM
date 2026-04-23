-- Migrazione 002 — aggiunge il ruolo "staffer".
-- Lancia questo nello SQL Editor di Neon (una volta sola).

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('director', 'employee', 'staffer'));

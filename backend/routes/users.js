const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const { authenticate, requireDirector } = require('../middleware/auth');

const router = express.Router();

// Tutte le rotte di users sono riservate al direttore
router.use(authenticate, requireDirector);

// Lista dipendenti (+ direttori)
router.get('/', async (_req, res) => {
  try {
    const { rows } = await db.query(`
      SELECT u.id, u.username, u.role, u.full_name, u.active, u.created_at,
             COALESCE((SELECT COUNT(*) FROM sales s WHERE s.employee_id = u.id), 0)::int AS sales_count
      FROM users u
      ORDER BY u.active DESC, u.role DESC, u.created_at DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Errore GET /users:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// Crea nuovo utente
router.post('/', async (req, res) => {
  const { username, password, full_name, role } = req.body || {};
  if (!username || !password || !full_name) {
    return res.status(400).json({ error: 'username, password e full_name obbligatori' });
  }
  if (role && !['director', 'employee', 'staffer'].includes(role)) {
    return res.status(400).json({ error: 'role deve essere director, employee o staffer' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'La password deve avere almeno 6 caratteri' });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await db.query(
      `INSERT INTO users (username, password_hash, role, full_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, role, full_name, active, created_at`,
      [username.trim().toLowerCase(), hash, role || 'employee', full_name.trim()]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Username già esistente' });
    }
    console.error('Errore POST /users:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// Attiva / disattiva utente
router.patch('/:id', async (req, res) => {
  const { active, full_name, role } = req.body || {};
  const updates = [];
  const params = [];

  if (typeof active === 'boolean') {
    params.push(active);
    updates.push(`active = $${params.length}`);
  }
  if (full_name) {
    params.push(String(full_name).trim());
    updates.push(`full_name = $${params.length}`);
  }
  if (role && ['director', 'employee', 'staffer'].includes(role)) {
    params.push(role);
    updates.push(`role = $${params.length}`);
  }
  if (!updates.length) return res.status(400).json({ error: 'Nessun campo da aggiornare' });

  params.push(Number(req.params.id));
  try {
    const { rows } = await db.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${params.length}
       RETURNING id, username, role, full_name, active`,
      params
    );
    if (!rows.length) return res.status(404).json({ error: 'Utente non trovato' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Errore PATCH /users/:id:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// Reset password
router.post('/:id/password', async (req, res) => {
  const { password } = req.body || {};
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: 'La password deve avere almeno 6 caratteri' });
  }
  try {
    const hash = await bcrypt.hash(password, 10);
    const { rowCount } = await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
      hash,
      Number(req.params.id),
    ]);
    if (!rowCount) return res.status(404).json({ error: 'Utente non trovato' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Errore POST /users/:id/password:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

module.exports = router;

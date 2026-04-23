const express = require('express');
const db = require('../db');
const { authenticate, requireDirector } = require('../middleware/auth');

const router = express.Router();

// GET /api/cars — tutti gli utenti autenticati possono consultare il listino
router.get('/', authenticate, async (req, res) => {
  const onlyActive = req.query.all === '1' ? '' : 'WHERE active = TRUE';
  try {
    const { rows } = await db.query(`
      SELECT id, model, price, notes, active, created_at
      FROM cars ${onlyActive}
      ORDER BY model ASC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Errore GET /cars:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// POST /api/cars — solo direttore
router.post('/', authenticate, requireDirector, async (req, res) => {
  const { model, price, notes } = req.body || {};
  if (!model || price == null) {
    return res.status(400).json({ error: 'model e price sono obbligatori' });
  }
  const p = Number(price);
  if (!Number.isFinite(p) || p < 0) {
    return res.status(400).json({ error: 'price deve essere un numero >= 0' });
  }
  try {
    const { rows } = await db.query(
      `INSERT INTO cars (model, price, notes) VALUES ($1, $2, $3)
       RETURNING id, model, price, notes, active, created_at`,
      [String(model).trim(), p, notes ? String(notes).trim() : null]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Modello già presente nel listino' });
    }
    console.error('Errore POST /cars:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// PATCH /api/cars/:id — solo direttore (modello, prezzo, note, stato)
router.patch('/:id', authenticate, requireDirector, async (req, res) => {
  const { model, price, notes, active } = req.body || {};
  const updates = [];
  const params = [];

  if (model != null) {
    params.push(String(model).trim());
    updates.push(`model = $${params.length}`);
  }
  if (price != null) {
    const p = Number(price);
    if (!Number.isFinite(p) || p < 0) return res.status(400).json({ error: 'price non valido' });
    params.push(p);
    updates.push(`price = $${params.length}`);
  }
  if (notes !== undefined) {
    params.push(notes ? String(notes).trim() : null);
    updates.push(`notes = $${params.length}`);
  }
  if (typeof active === 'boolean') {
    params.push(active);
    updates.push(`active = $${params.length}`);
  }
  if (!updates.length) return res.status(400).json({ error: 'Nessun campo da aggiornare' });

  params.push(Number(req.params.id));
  try {
    const { rows } = await db.query(
      `UPDATE cars SET ${updates.join(', ')} WHERE id = $${params.length}
       RETURNING id, model, price, notes, active, created_at`,
      params
    );
    if (!rows.length) return res.status(404).json({ error: 'Auto non trovata' });
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Modello già presente nel listino' });
    }
    console.error('Errore PATCH /cars/:id:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// DELETE /api/cars/:id — solo direttore
router.delete('/:id', authenticate, requireDirector, async (req, res) => {
  try {
    const { rowCount } = await db.query('DELETE FROM cars WHERE id = $1', [Number(req.params.id)]);
    if (!rowCount) return res.status(404).json({ error: 'Auto non trovata' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Errore DELETE /cars/:id:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

module.exports = router;

const express = require('express');
const db = require('../db');
const { authenticate, requireDirector } = require('../middleware/auth');

const router = express.Router();

// Crea una nuova vendita (dipendente o direttore; staffer bloccato)
router.post('/', authenticate, async (req, res) => {
  if (req.user.role === 'staffer') {
    return res.status(403).json({ error: 'Gli staffer non possono registrare vendite' });
  }
  const { buyer_name, sale_value, car_model, notes } = req.body || {};

  if (!buyer_name || !car_model || sale_value == null) {
    return res.status(400).json({ error: 'buyer_name, sale_value e car_model sono obbligatori' });
  }
  const value = Number(sale_value);
  if (!Number.isFinite(value) || value < 0) {
    return res.status(400).json({ error: 'sale_value deve essere un numero >= 0' });
  }

  try {
    const { rows } = await db.query(
      `INSERT INTO sales (employee_id, buyer_name, sale_value, car_model, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, employee_id, buyer_name, sale_value, car_model, notes, sold_at`,
      [req.user.id, String(buyer_name).trim(), value, String(car_model).trim(), notes ? String(notes).trim() : null]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Errore POST /sales:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// Lista vendite:
//  - dipendente -> solo le proprie
//  - direttore  -> tutte, con filtri opzionali ?employee_id=&from=&to=
router.get('/', authenticate, async (req, res) => {
  const params = [];
  const where = [];

  if (req.user.role === 'director') {
    if (req.query.employee_id) {
      params.push(Number(req.query.employee_id));
      where.push(`s.employee_id = $${params.length}`);
    }
  } else if (req.user.role === 'staffer') {
    // Lo staffer vede SOLO le vendite con prezzo 0 (omaggi/regali), da qualunque dipendente.
    where.push('s.sale_value = 0');
    if (req.query.employee_id) {
      params.push(Number(req.query.employee_id));
      where.push(`s.employee_id = $${params.length}`);
    }
  } else {
    // Dipendente: solo le proprie.
    params.push(req.user.id);
    where.push(`s.employee_id = $${params.length}`);
  }

  if (req.query.from) {
    params.push(req.query.from);
    where.push(`s.sold_at >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    where.push(`s.sold_at <= $${params.length}`);
  }

  const sql = `
    SELECT s.id, s.employee_id, u.full_name AS employee_name, u.username AS employee_username,
           s.buyer_name, s.sale_value, s.car_model, s.notes, s.sold_at
    FROM sales s
    JOIN users u ON u.id = s.employee_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY s.sold_at DESC
    LIMIT 500
  `;

  try {
    const { rows } = await db.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error('Errore GET /sales:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// Statistiche (solo direttore)
router.get('/stats', authenticate, requireDirector, async (_req, res) => {
  try {
    const totals = await db.query(`
      SELECT
        COUNT(*)::int AS total_sales,
        COALESCE(SUM(sale_value), 0)::numeric AS total_revenue,
        COALESCE(AVG(sale_value), 0)::numeric AS avg_value
      FROM sales
    `);

    const byEmployee = await db.query(`
      SELECT u.id, u.full_name, u.username,
             COUNT(s.id)::int AS sales_count,
             COALESCE(SUM(s.sale_value), 0)::numeric AS total_value
      FROM users u
      LEFT JOIN sales s ON s.employee_id = u.id
      WHERE u.active = TRUE AND u.role <> 'staffer'
      GROUP BY u.id
      ORDER BY total_value DESC
    `);

    const byCar = await db.query(`
      SELECT car_model,
             COUNT(*)::int AS count,
             COALESCE(SUM(sale_value), 0)::numeric AS total_value
      FROM sales
      GROUP BY car_model
      ORDER BY count DESC
      LIMIT 10
    `);

    const byDay = await db.query(`
      SELECT date_trunc('day', sold_at)::date AS day,
             COUNT(*)::int AS count,
             COALESCE(SUM(sale_value), 0)::numeric AS total_value
      FROM sales
      WHERE sold_at >= NOW() - INTERVAL '30 days'
      GROUP BY day
      ORDER BY day ASC
    `);

    res.json({
      totals: totals.rows[0],
      by_employee: byEmployee.rows,
      by_car: byCar.rows,
      by_day: byDay.rows,
    });
  } catch (err) {
    console.error('Errore GET /sales/stats:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// Elimina una vendita (solo direttore)
router.delete('/:id', authenticate, requireDirector, async (req, res) => {
  try {
    const { rowCount } = await db.query('DELETE FROM sales WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Vendita non trovata' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Errore DELETE /sales/:id:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

module.exports = router;

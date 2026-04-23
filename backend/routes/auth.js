const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');

const router = express.Router();

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username e password obbligatori' });
  }

  try {
    const { rows } = await db.query(
      'SELECT id, username, password_hash, role, full_name, active FROM users WHERE username = $1',
      [username.trim().toLowerCase()]
    );

    const user = rows[0];
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Credenziali non valide' });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Credenziali non valide' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role, full_name: user.full_name },
      process.env.JWT_SECRET,
      { expiresIn: '12h' }
    );

    res.json({
      token,
      user: { id: user.id, username: user.username, role: user.role, full_name: user.full_name },
    });
  } catch (err) {
    console.error('Errore /login:', err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

module.exports = router;

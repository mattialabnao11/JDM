const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Token mancante' });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload; // { id, username, role, full_name }
    next();
  } catch (_err) {
    return res.status(401).json({ error: 'Token non valido o scaduto' });
  }
}

function requireDirector(req, res, next) {
  if (!req.user || req.user.role !== 'director') {
    return res.status(403).json({ error: 'Operazione riservata al direttore' });
  }
  next();
}

module.exports = { authenticate, requireDirector };

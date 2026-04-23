require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const authRouter = require('./routes/auth');
const salesRouter = require('./routes/sales');
const usersRouter = require('./routes/users');
const carsRouter = require('./routes/cars');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// API
app.use('/api/auth', authRouter);
app.use('/api/sales', salesRouter);
app.use('/api/users', usersRouter);
app.use('/api/cars', carsRouter);

app.get('/api/health', (_req, res) => res.json({ ok: true, now: new Date().toISOString() }));

// Static frontend (serve /web come sito)
const webDir = path.resolve(__dirname, '..', 'web');
app.use(express.static(webDir));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(webDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`JDM API in ascolto su http://localhost:${PORT}`);
});

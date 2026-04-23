# JDM Concessionario — Gestione vendite FiveM

Applicazione web + desktop per registrare e monitorare le vendite del concessionario
auto in un server FiveM. Due ruoli: **direttore** e **dipendente**.

## Funzionalità

- **Login** con 2 ruoli:
  - *Dipendente*: registra nuove vendite, vede solo le proprie.
  - *Direttore*: vede tutte le vendite, dashboard con statistiche/classifiche, crea/disattiva dipendenti, resetta password.
- **OCR gratuito via Tesseract.js**: il dipendente incolla (Ctrl+V), trascina o carica lo screenshot della schermata di vendita nel gioco; i 3 campi (acquirente, prezzo, auto) vengono compilati automaticamente.
- **App desktop Electron**: in più ha il pulsante **Cattura schermata** (e la scorciatoia globale **Ctrl+Alt+V**) che cattura lo schermo senza passare per gli appunti.
- **Database** Neon Postgres (gratis, serverless).

## Avvio rapido

1. Segui [`SETUP.md`](./SETUP.md) per creare Neon, schema e primo account direttore.
2. Avvia il backend (`cd backend && npm install && npm start`).
3. Apri <http://localhost:3000>, fai login.

## Struttura

```
backend/        API Node.js + Express (auth, sales, users, stats)
  schema.sql    da eseguire una volta su Neon
  server.js     entry point
  routes/       /api/auth, /api/sales, /api/users
web/            Frontend statico (servito dal backend stesso)
  index.html    login
  app.html      dashboard dipendente
  admin.html    dashboard direttore
  js/ocr.js     wrapper Tesseract.js
desktop/        Wrapper Electron con cattura schermata nativa
SETUP.md        guida passo-passo in italiano
```

## Sicurezza

- Password hashate con bcrypt (cost 10).
- Autenticazione JWT (durata 12h).
- Connessione a Neon in SSL.
- Il direttore è l'unico a poter creare/modificare utenti e cancellare vendite.

## Note sull'OCR

Tesseract.js è gratuito ma non perfetto. L'app assume che le 3 righe della schermata
di vendita siano, nell'ordine: nome acquirente, prezzo, modello auto. Per precisione
massima, il dipendente può ritagliare lo screenshot solo alle 3 righe prima di
incollarlo. I campi sono sempre modificabili a mano prima del salvataggio.

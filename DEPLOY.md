# Deploy in produzione

Due deliverable distinti:

- **Backend + sito web** → deploy su Render (URL pubblico tipo `https://jdm-concessionario.onrender.com`).
- **App desktop** → installer Windows `.exe` da distribuire ai dipendenti.

---

## 1) Backend + sito su Render

Il backend serve sia le API (`/api/*`) sia il frontend statico (`/`, `/admin.html`, ecc.)
dalla stessa URL: basta un unico servizio.

### A) Metti il progetto su un repo git

1. Crea un repo vuoto su GitHub (o GitLab).
2. Nella cartella `C:\Users\Administrator\Desktop\JDM app\`:
   ```powershell
   git init
   git add .
   git commit -m "first"
   git branch -M main
   git remote add origin https://github.com/tuo-utente/jdm-concessionario.git
   git push -u origin main
   ```
   Il file `.gitignore` in `backend/` esclude già `.env` e `node_modules/`: **controlla che non venga pushato il file `.env` reale**.

### B) Crea il servizio su Render

Ci sono 2 modi, quello rapido è via Blueprint (il file `render.yaml` è già pronto):

1. Vai su <https://dashboard.render.com/blueprints> → **New Blueprint Instance**.
2. Seleziona il repo appena pushato.
3. Render legge `render.yaml` e ti propone un servizio `jdm-concessionario`.
4. Nel passaggio "Environment variables" incolla `DATABASE_URL` con la stessa connection string che hai nel `.env` locale (quella di Neon).
5. `JWT_SECRET` viene generato automaticamente, `NODE_VERSION` è già 20.
6. Clicca **Apply** / **Create**. In 2-3 minuti il servizio è online.

Alla fine hai un URL tipo `https://jdm-concessionario.onrender.com`. Aprilo nel browser: è il tuo sito di produzione.

### C) Note sul piano Free

- Il servizio **va in sleep dopo 15 minuti di inattività**. La prima richiesta successiva impiega ~30 s per svegliarlo.
- Non c'è scadenza, ma se vuoi che resti sveglio h24 ti conviene il piano **Starter** (7 $/mese).
- Alternativa gratuita per tenerlo sveglio: usare un "ping" ogni 10 min da un servizio come UptimeRobot sul path `/api/health`.

### D) Aggiornamenti futuri

Ogni `git push` sul branch `main` fa scattare un redeploy automatico su Render.

---

## 2) App desktop Windows (`.exe`)

L'installer Windows è generato da `electron-builder` e contiene l'intero frontend
in locale: al login l'utente inserisce l'URL del server Render una volta sola e
viene salvato.

### Build

```powershell
cd "C:\Users\Administrator\Desktop\JDM app\desktop"
npm install
npm run build
```

Al termine trovi l'installer in `desktop\dist\`:
- `JDM Concessionario Setup 1.0.0.exe` → installer NSIS standard (consigliato)

Se preferisci un exe portable (senza installazione):
```powershell
npm run build:portable
```
→ produce `JDM Concessionario 1.0.0.exe` che si avvia direttamente senza installare nulla.

### Distribuzione ai dipendenti

1. Carica l'installer su Google Drive / Discord / cartella condivisa.
2. I dipendenti lo scaricano ed eseguono.
3. Al primo avvio:
   - **URL server**: `https://jdm-concessionario.onrender.com` (la tua URL Render)
   - **Username / Password**: quelli che hai creato per loro nel pannello direttore
4. URL e credenziali (tramite cookie JWT) restano salvati: i successivi avvii vanno dritti alla dashboard.

### Scorciatoie dell'app desktop

- **Ctrl+Alt+V** (globale, funziona anche mentre sei nel gioco): cattura lo schermo e lo manda a JDM Concessionario. L'app auto-ritaglia la zona del POS e lancia l'OCR.
- Pulsante **Cattura schermata** nella scheda "Nuova vendita": stessa cosa da dentro l'app.

---

## 3) Ordine consigliato per arrivare in produzione

1. Finisci di configurare e testare **in locale** (`npm start` nel backend, browser su `http://localhost:3000`).
2. Applica tutte le **migrazioni** sul DB Neon (files in `backend/migrations/`).
3. Push del codice su GitHub.
4. **Deploy su Render** tramite Blueprint (punto 1-B).
5. Testa che la login funzioni aprendo l'URL Render dal browser.
6. **Build `.exe`** (punto 2) e distribuiscilo ai dipendenti.

## 4) Sicurezza prima del primo deploy pubblico

- **Ruota la password Neon**: se l'hai condivisa durante lo sviluppo, vai nel dashboard Neon → Settings → Reset password del ruolo, poi aggiorna `DATABASE_URL` sia nel `.env` locale che nelle env vars di Render.
- Controlla che il file `.env` **NON** sia committato nel repo (usa `git status` prima del `git add .`).
- Cambia la password dell'account `direttore` con una robusta.

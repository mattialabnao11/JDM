# JDM Concessionario — Guida completa di setup

Questa guida ti porta da zero al sistema funzionante.

---

## 1) Crea il database Neon (gratis)

1. Vai su <https://neon.tech> e fai **Sign up** (puoi usare GitHub o Google).
2. Clicca **Create project**:
   - **Project name**: `jdm-concessionario`
   - **Postgres version**: lascia quella di default
   - **Region**: scegli **Europe (Frankfurt)** per minore latenza dall'Italia.
3. Appena il progetto è creato, Neon ti mostra la **Connection string**. È simile a:
   ```
   postgresql://utente:password@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require
   ```
   **Copiala subito** (ti servirà al punto 3).

## 2) Crea le tabelle

1. Nel pannello Neon clicca **SQL Editor** (icona nella barra laterale).
2. Apri il file `backend/schema.sql` di questo progetto, copia tutto il contenuto e incollalo nello SQL Editor.
3. Clicca **Run**. Dovresti vedere "Success".
4. Nello stesso SQL Editor incolla **questo comando** per creare il primo account direttore (sostituisci la password):
   ```sql
   INSERT INTO users (username, password_hash, role, full_name)
   VALUES ('direttore', crypt('CambiaQuestaPassword!', gen_salt('bf')), 'director', 'Direttore');
   ```
   Premi **Run**.

## 3) Configura il backend

1. Installa **Node.js 20+** da <https://nodejs.org> se non ce l'hai.
2. Apri il terminale (PowerShell) dentro la cartella `backend/`:
   ```powershell
   cd "C:\Users\Administrator\Desktop\JDM app\backend"
   npm install
   ```
3. Copia `.env.example` in `.env`:
   ```powershell
   copy .env.example .env
   ```
4. Apri `.env` con Blocco Note e incolla la connection string di Neon al posto del placeholder. Cambia anche `JWT_SECRET` con una stringa casuale lunga.
5. Avvia il server:
   ```powershell
   npm start
   ```
   Dovresti vedere: `JDM API in ascolto su http://localhost:3000`.

## 4) Prova l'app web

1. Apri il browser su <http://localhost:3000>.
2. Login con `direttore` / la password che hai messo al punto 2.4.
3. Dalla dashboard direttore crea gli account dei dipendenti.
4. Ogni dipendente userà lo stesso URL per loggarsi col proprio account.

## 5) (Opzionale) App desktop Electron

Per avere un'app con icona sul desktop:

```powershell
cd "C:\Users\Administrator\Desktop\JDM app\desktop"
npm install
npm start
```

Per creare un installer `.exe` da distribuire ai dipendenti:
```powershell
npm run build
```
Troverai l'installer in `desktop\dist\`.

Nell'app desktop devi impostare l'URL del tuo server (quello del punto 3) nella schermata di login.

## 6) Esposizione del server ai dipendenti

Finché il server gira solo sul tuo PC (`localhost`), solo tu puoi usarlo. Due opzioni per renderlo accessibile ai dipendenti:

**Opzione A — Tunnel rapido (gratis, per test)**
Installa e lancia [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) oppure `ngrok`:
```powershell
ngrok http 3000
```
Ti darà un URL tipo `https://xyz.ngrok.app` da dare ai dipendenti.

**Opzione B — Hosting permanente**
Deploy del backend su Railway, Render, o Fly.io (tutti hanno piano gratuito). Il file `backend/package.json` è già pronto.

## 7) Workflow del dipendente

1. Apre l'app (web o desktop).
2. Fa login.
3. Clicca **Nuova vendita**.
4. Incolla (Ctrl+V) lo screenshot del gioco, oppure trascina il file immagine, oppure (desktop) preme il tasto di cattura.
5. L'OCR compila automaticamente: acquirente, prezzo, auto.
6. Controlla, corregge se serve, clicca **Salva**.

---

## Struttura del progetto

```
JDM app/
├── backend/        # API Node.js + Neon Postgres
├── web/            # Interfaccia web (servita dal backend)
├── desktop/        # Wrapper Electron
├── SETUP.md        # Questa guida
└── README.md
```

## Problemi comuni

- **"password authentication failed"** → rileggi la connection string; deve finire con `?sslmode=require`.
- **"JWT malformed"** dopo aver cambiato `JWT_SECRET` → cancella cookie / svuota localStorage del browser e rifai login.
- **OCR sbagliato** → ritaglia lo screenshot solo alle 3 righe prima di incollarlo; Tesseract è più preciso con meno "rumore".

const { app, BrowserWindow, ipcMain, desktopCapturer, screen, globalShortcut } = require('electron');
const path = require('path');

// Il frontend è incluso nella build come "extraResource" (vedi package.json).
// In dev, puntiamo alla cartella ../web del repo.
const WEB_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'web')
  : path.join(__dirname, '..', 'web');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'JDM Concessionario',
    backgroundColor: '#0b0d12',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Carichiamo sempre la pagina di login da file locale.
  // L'utente imposta l'URL del server (es. https://jdm.onrender.com) nella login,
  // e il valore viene salvato in localStorage per le sessioni successive.
  mainWindow.loadFile(path.join(WEB_DIR, 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  // Scorciatoia globale: Ctrl+Alt+V cattura l'intero schermo e la invia al renderer.
  globalShortcut.register('Control+Alt+V', async () => {
    try {
      const dataUrl = await captureScreen();
      if (mainWindow && dataUrl) mainWindow.webContents.send('jdm:capture-ready', dataUrl);
    } catch (err) {
      console.error('Cattura fallita:', err);
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => globalShortcut.unregisterAll());

async function captureScreen() {
  const primary = screen.getPrimaryDisplay();
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: primary.size.width, height: primary.size.height },
  });
  const source = sources.find((s) => s.display_id === String(primary.id)) || sources[0];
  if (!source) throw new Error('Nessuna sorgente schermo disponibile');
  return source.thumbnail.toDataURL();
}

ipcMain.handle('jdm:capture', async () => captureScreen());

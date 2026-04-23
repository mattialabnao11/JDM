const { contextBridge, ipcRenderer } = require('electron');

// Esponiamo al renderer un'API sicura per catturare la schermata.
// Usabile dal frontend come: await window.JdmDesktop.capture()
contextBridge.exposeInMainWorld('JdmDesktop', {
  capture: () => ipcRenderer.invoke('jdm:capture'),
  onGlobalCapture: (cb) => {
    ipcRenderer.on('jdm:capture-ready', (_evt, dataUrl) => cb(dataUrl));
  },
});

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gangRecDesktop', {
  isDesktop: true,
  detectGame: () => ipcRenderer.invoke('gangrec:detect-game'),
});

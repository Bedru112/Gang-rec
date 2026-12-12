const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gangRecDesktop', {
  isDesktop: true,
  detectGame: () => ipcRenderer.invoke('gangrec:detect-game'),
  reloadApp: () => ipcRenderer.invoke('gangrec:reload-app'),
  getVersion: () => ipcRenderer.invoke('gangrec:get-version'),
});

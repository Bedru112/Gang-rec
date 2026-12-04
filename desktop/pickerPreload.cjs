const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gangRecPicker', {
  onSources: (cb) => ipcRenderer.on('gangrec:picker-sources', (_event, data) => cb(data)),
  selectSource: (payload) => ipcRenderer.send('gangrec:picker-select', payload),
});

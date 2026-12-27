const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('noctellia', {
  readLocation: () => ipcRenderer.invoke('location:read'),
  openLocationSettings: () => ipcRenderer.invoke('location:settings'),
});

const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('noctellia', {
  platform: process.platform,
  readLocation: () => ipcRenderer.invoke('location:read'),
  openLocationSettings: () => ipcRenderer.invoke('location:settings'),
  openWidget: () => ipcRenderer.invoke('widget:open'),
  closeWidget: () => ipcRenderer.invoke('widget:close'),
  widgetPinned: () => ipcRenderer.invoke('widget:pinned'),
  pinWidget: (on) => ipcRenderer.invoke('widget:pin', !!on),
  onWidgetHover: (f) => ipcRenderer.on('widget:hover', (_e, on) => f(!!on)),
  quit: () => ipcRenderer.invoke('app:quit'),
});

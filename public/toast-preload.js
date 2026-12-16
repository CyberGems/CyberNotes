'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lockToast', {
  onShow: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('toast:show', handler);
    return () => ipcRenderer.removeListener('toast:show', handler);
  },
  hidden: () => ipcRenderer.send('toast:hidden'),
  cancelPreview: () => ipcRenderer.send('toast:cancel-preview'),
  openSettings: () => ipcRenderer.send('toast:open-settings'),
  setInteractive: (interactive) => ipcRenderer.send('toast:set-interactive', !!interactive),
  onHover: (callback) => {
    const handler = (_event, hovered) => callback(!!hovered);
    ipcRenderer.on('toast:hover', handler);
    return () => ipcRenderer.removeListener('toast:hover', handler);
  },
});

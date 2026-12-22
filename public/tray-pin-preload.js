'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('trayPinTip', {
  getState: () => ipcRenderer.invoke('tray-pin-tip:get-state'),
  onState: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('tray-pin-tip-state', handler);
    return () => ipcRenderer.removeListener('tray-pin-tip-state', handler);
  },
  ready: (height) => ipcRenderer.send('tray-pin-tip:ready', height),
  resize: (height) => ipcRenderer.send('tray-pin-tip:resize', height),
  dismiss: (dontShow) => ipcRenderer.invoke('tray-pin-tip:dismiss', dontShow),
  openSettings: (dontShow) => ipcRenderer.invoke('tray-pin-tip:open-settings', dontShow),
});

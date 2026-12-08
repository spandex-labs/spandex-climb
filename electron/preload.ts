/** The only things the page may ask of the desktop app. The secret goes in and never comes back. */
import { contextBridge, ipcRenderer } from 'electron';
import type { Desktop } from '../src/desktop.ts';

const desktop: Desktop = {
  strava: () => ipcRenderer.invoke('strava:get'),
  saveStrava: (clientId, clientSecret) => ipcRenderer.invoke('strava:save', clientId, clientSecret),
  onDevices: (listener) => {
    ipcRenderer.on('bluetooth:devices', (_event, devices) => listener(devices));
  },
  chooseDevice: (id) => ipcRenderer.send('bluetooth:choose', id),
};

contextBridge.exposeInMainWorld('desktop', desktop);

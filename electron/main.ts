/** Desktop app: starts the local server, shows it in one window and picks Bluetooth devices. */
import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { readKeys, readPort, writeKeys } from './config.ts';
import { startAppServer, type AppServer } from './server.ts';

app.setName('Spandex Climb');
// Media keys stay with whatever app is playing the rider's own music.
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling');

let window: BrowserWindow | null = null;
let server: AppServer | null = null;
/** Answers the Bluetooth request that is waiting for a choice. */
let choose: ((deviceId: string) => void) | null = null;

const answer = (deviceId: string) => {
  choose?.(deviceId);
  choose = null;
};

async function start(): Promise<void> {
  const data = app.getPath('userData');
  const port = readPort(data);
  const origin = `http://localhost:${port}`;
  try {
    server = await startAppServer({ dist: join(app.getAppPath(), 'dist'), data, port });
  } catch {
    dialog.showErrorBox(
      'Spandex Climb cannot start',
      `Port ${port} is in use by another program. Quit that program and try again.\n\n`
        + `You can set another port in ${join(data, 'config.json')}, but rides saved so far are only shown on port ${port}.`,
    );
    app.quit();
    return;
  }

  /** Only our own page may use the bridge. */
  const ours = (event: IpcMainEvent | IpcMainInvokeEvent) => event.senderFrame?.url.startsWith(`${origin}/`) ?? false;
  ipcMain.handle('strava:get', (event) => {
    if (!ours(event)) return null;
    // The ID is not secret; the secret stays here.
    return { clientId: readKeys(data)?.clientId ?? '', configured: !!readKeys(data) };
  });
  ipcMain.handle('strava:save', (event, clientId, clientSecret) => {
    if (!ours(event)) return 'Not allowed';
    try {
      const problem = writeKeys(data, clientId, clientSecret);
      if (!problem) server?.reload();
      return problem;
    } catch {
      return 'The keys could not be written to disk.';
    }
  });
  ipcMain.on('bluetooth:choose', (event, deviceId) => {
    if (ours(event)) answer(typeof deviceId === 'string' ? deviceId : '');
  });

  window = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 800,
    minHeight: 450,
    useContentSize: true,
    backgroundColor: '#140a2e',
    autoHideMenuBar: true,
    title: 'Spandex Climb',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // A ride must keep counting with the window hidden or minimised.
      backgroundThrottling: false,
    },
  });
  const page = window.webContents;

  // Chromium has no chooser of its own here: the page draws one from this list.
  page.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    choose = callback;
    page.send('bluetooth:devices', devices.map((d) => ({ id: d.deviceId, name: d.deviceName })));
  });
  page.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) answer('');
  });

  // Strava sign-in and activity links open in the normal browser, where you are already signed in.
  const outside = (url: string) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
  };
  page.setWindowOpenHandler(({ url }) => {
    outside(url);
    return { action: 'deny' };
  });
  page.on('will-navigate', (event, url) => {
    if (url.startsWith(`${origin}/`)) return;
    event.preventDefault();
    outside(url);
  });

  // The page refuses to unload during a ride; ask instead of silently ignoring the close.
  page.on('will-prevent-unload', (event) => {
    const picked = dialog.showMessageBoxSync(window!, {
      type: 'question',
      buttons: ['Keep riding', 'Quit'],
      defaultId: 0,
      cancelId: 0,
      message: 'A ride is in progress. Quit anyway?',
    });
    if (picked === 1) event.preventDefault();
  });

  window.on('closed', () => (window = null));
  await window.loadURL(`${origin}/`);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  // Without its window the app has nothing to do, on every system.
  app.on('window-all-closed', () => app.quit());
  app.on('quit', () => server?.close());
  void app.whenReady().then(start);
}

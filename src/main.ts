import { app, BrowserWindow, screen, shell, dialog } from 'electron';
import os from 'os';
import path from 'path';
import { appContext } from './app-context';
import { createAppMenu } from './app-menu';
import { createAppWindow, createSplashscreenWindow } from './app-window';
import { parseArgs } from './utils/app.helpers';
import { appLogger } from './app-logger';
import { preferLinuxLibsecretPasswordStore } from './os-password-store';
import { appUpdater } from './app-updater';
import { appFileDownload } from './app-file-download';
import { appWebsitePublish } from './app-website-publish';
import { appFirmware } from './app-firmware';
import { appIso } from './app-iso';
import { appDevices } from './app-devices';
import { appSettings } from './app-settings';
import { appAuth, MAX_AUTH_ATTEMPTS } from './app-auth';
import { appVault } from './app-vault';
import { appDeveloper } from './app-developer';
import { appWebsiteAuth } from './app-website-auth';
import { appNewsCache } from './app-news-cache';
import { handleInvoke, ipcOk, onRendererSend, sendToRenderer } from './ipc/ipc-main';

// Register news-cache IPC handlers (singleton side effect).
void appNewsCache;

const isE2e = process.env.CLEEPDESKTOP_E2E === '1';

if (isE2e) {
  // Isolate settings/cache from the developer profile during Playwright runs.
  app.setPath('userData', path.join(os.tmpdir(), `cleep-desktop-e2e-${process.pid}`));
}

// Before ready: fix Electron Linux password-store detection (e.g. MATE → basic_text).
preferLinuxLibsecretPasswordStore();

// Dynamic import keeps chokidar (devDependency) out of the packaged app graph.
if (!isE2e && !app.isPackaged) {
  void import('./utils/dev-reloader').then(({ setupDevReloader }) => setupDevReloader());
}

let mainWindow: BrowserWindow;
let splashScreenWindow: BrowserWindow;

appSettings.configure(app);
appVault.configure(app);
appDeveloper.configure();
appContext.configure();

app.on('will-quit', function () {
  appLogger.debug('Kill core');
  appDevices.stop();
});

// quit when all windows are closed.
app.on('window-all-closed', function () {
  // On OS X it is common for applications and their menu bar
  // to stay active until the user quits explicitly with Cmd + Q
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// allow self signed certificate
app.on('certificate-error', (event, _webContents, _url, _error, certificate, callback) => {
  // appLogger.debug('Certificate error, always allow', { certificate });
  event.preventDefault();

  callback(certificate?.subjectName === 'Cleep' && certificate?.issuerName === 'Cleep');
});

app.on('login', (event, webContents, _request, authInfo, callback) => {
  appLogger.debug('Auth requested', { authInfo });
  const host = authInfo.host;
  event.preventDefault();

  void (async () => {
    const { getGatewayWebviewBinding } = await import('./utils/gateway');
    const binding = getGatewayWebviewBinding(webContents.id);
    const device = binding?.deviceUuid
      ? appDevices.getDevice(binding.deviceUuid)
      : appDevices.findByHost(host);
    const auth = await appAuth.resolveAuth(host, device?.uuid ?? binding?.deviceUuid);

    if (!auth) {
      appLogger.warn('No auth found for the device', { host });
      appAuth.resetAuthAttempts(host);
      callback();
      return;
    }

    if (auth.attempts >= MAX_AUTH_ATTEMPTS) {
      appLogger.debug('Max auth attempts reached');
      appAuth.resetAuthAttempts(host);
      sendToRenderer(mainWindow, 'auth-error', { ip: host, errorCode: 'INVALID_AUTH' });
      callback();
      return;
    }

    appLogger.debug('Found auth', { url: host, account: auth.account });
    callback(auth.account, auth.password);
  })();
});

app.on('web-contents-created', (_event: Electron.Event, webContents: Electron.WebContents) => {
  appLogger.debug('New Cleep device webview created');
  webContents.setWindowOpenHandler((details: Electron.HandlerDetails) => {
    appLogger.debug('Open modal from webview', { url: details.url });
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        show: false,
        focusable: true,
        alwaysOnTop: false,
        title: 'Cleep device dialog',
      },
    };
  });
});

app.on('activate', function () {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (mainWindow === null) {
    mainWindow = createAppWindow(splashScreenWindow);
  }
});

app.on('ready', async function () {
  appLogger.info(`========== cleep-desktop started ${appContext.isDev ? '[DEV MODE]' : ''}==========`);
  appLogger.info('Platform: ' + process.platform);
  const display = screen.getPrimaryDisplay();
  appLogger.info('Display: ' + display.size.width + 'x' + display.size.height);
  appLogger.info('Version: ' + appContext.version);
  if (appContext.isDev) {
    appLogger.info('App dir: ' + app.getPath('userData'));
    appLogger.info('Logs dir: ' + app.getPath('logs'));
    appLogger.info('Temp dir: ' + app.getPath('temp'));
  }
  appLogger.info(`Crash report ${appContext.crashReportEnabled ? 'enabled' : 'disabled'}`);

  // splashscreen asap
  splashScreenWindow = createSplashscreenWindow(mainWindow);

  // handle command line args
  const args = parseArgs(process.argv.slice(1));
  appLogger.setLogLevel(args);

  try {
    mainWindow = createAppWindow(splashScreenWindow);
    createAppMenu(mainWindow);

    // configure modules
    appAuth.configure(mainWindow);
    appVault.setWindow(mainWindow);
    appDeveloper.setWindow(mainWindow);
    appWebsiteAuth.configure(mainWindow);
    appWebsitePublish.configure(mainWindow);
    appUpdater.configure(mainWindow);
    appFileDownload.configure(mainWindow);
    appFirmware.configure(mainWindow);
    appIso.configure(mainWindow);
    appDevices.configure(mainWindow);
  } catch (error) {
    appLogger.error(
      `Unable to launch application: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }
});

onRendererSend('open-url-in-browser', (_event, url) => {
  appLogger.info('Opening external url', { url });
  shell.openExternal(url);
});

handleInvoke('open-dialog', (_event, dialogOptions) => {
  const result = dialog.showOpenDialogSync(dialogOptions);
  return ipcOk(result || []);
});

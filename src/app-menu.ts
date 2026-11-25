import { app, BrowserWindow, Menu, MenuItemConstructorOptions, shell } from 'electron';
import { appContext } from './app-context';
import { sendToRenderer } from './ipc/ipc-main';

const GITHUB_SPONSORS_URL = 'https://github.com/sponsors/CleepDevice';

export function createAppMenu(window: BrowserWindow): void {
  const subMenuFile: MenuItemConstructorOptions = {
    label: 'File',
    submenu: [
      {
        label: 'Updates',
        click: () => {
          sendToRenderer(window, 'open-page', { page: 'updates' });
        },
      },
      {
        label: 'Preferences',
        click: () => {
          sendToRenderer(window, 'open-modal', {
            controller: 'preferencesController',
            template: 'js/preferences/preferences-dialog.html',
          });
        },
      },
      {
        type: 'separator',
      },
      {
        label: 'Quit',
        accelerator: 'CmdOrCtrl+Q',
        click: () => {
          app.quit();
        },
      },
    ],
  };

  const subMenuEdit: MenuItemConstructorOptions = {
    label: 'Edit',
    submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
  };

  // const subMenuDevice: MenuItemConstructorOptions = {
  //     label: 'Device',
  //     submenu: Menu.buildFromTemplate([
  //         {
  //             label: 'Install',
  //             click: () => {
  //                 window.webContents.send('open-page', { page: 'installAuto' });
  //             }
  //         }, {
  //             type: 'separator'
  //         }, {
  //             label: 'Monitoring',
  //             click: () => {
  //                 window.webContents.send('open-page', { page: 'monitoring' });
  //             }
  //         }
  //     ])
  // };

  const subMenuHelp: MenuItemConstructorOptions = {
    label: 'Help',
    submenu: Menu.buildFromTemplate([
      {
        label: 'Application help',
        click: () => {
          sendToRenderer(window, 'open-page', { page: 'help' });
        },
      },
      {
        type: 'separator',
      },
      {
        label: 'Get support',
        click: () => {
          sendToRenderer(window, 'open-page', { page: 'support' });
        },
      },
      {
        label: 'Sponsor Cleep',
        click: () => {
          void shell.openExternal(GITHUB_SPONSORS_URL);
        },
      },
      {
        type: 'separator',
      },
      {
        label: 'About',
        click: () => {
          sendToRenderer(window, 'open-page', { page: 'about' });
        },
      },
    ]),
  };

  const subMenuView: MenuItemConstructorOptions = {
    label: 'View',
    submenu: [
      { role: 'reload' },
      { role: 'forceReload' },
      { role: 'toggleDevTools' },
      { type: 'separator' },
      { role: 'resetZoom' },
      { role: 'zoomIn' },
      { role: 'zoomOut' },
      { type: 'separator' },
      { role: 'togglefullscreen' },
    ],
  };

  const subMenuDev: MenuItemConstructorOptions = {
    label: 'Dev',
    submenu: [
      {
        label: 'Playground',
        click: () => {
          sendToRenderer(window, 'open-page', { page: 'devPlayground' });
        },
      },
      { type: 'separator' },
      { role: 'reload' },
      { role: 'forceReload' },
      { role: 'toggleDevTools' },
    ],
  };

  const isMac = process.platform === 'darwin';
  const template: MenuItemConstructorOptions[] = [
    subMenuFile,
    ...(isMac ? [subMenuEdit] : []),
    subMenuHelp,
    ...(appContext.isDev ? [subMenuDev] : []),
    ...(appContext.isDev ? [subMenuView] : []),
  ];
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

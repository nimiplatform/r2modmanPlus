import { ipcMain, dialog, App, BrowserWindow } from 'electron';
import os from 'os';
import { fileURLToPath } from 'url';
import path from 'path';

let browserWindow: BrowserWindow | null = null;
let app: App;
let registered = false;
const anyGlobal: any = global;

export class Listeners {
    constructor(window: BrowserWindow, electronApp: App) {
        browserWindow = window;
        app = electronApp;
        if (!registered) {
            registered = true;
            registerListeners();
        }
    }
}

function registerListeners() {
    ipcMain.on('get-browser-window', () => {
        if (browserWindow && !browserWindow.isDestroyed()) {
            browserWindow.webContents.send('receive-browser-window', browserWindow);
        }
    });

    ipcMain.on('update-app', () => {
        // Updates are managed by Nimi Desktop / Catalog for installed native apps.
    });

    ipcMain.on('install-via-thunderstore', (_event, installString) => {
        const payload = typeof installString === 'string' ? installString : _event;
        if (browserWindow && !browserWindow.isDestroyed()) {
            browserWindow.webContents.send('install-from-thunderstore-string', payload);
        }
    });

    ipcMain.handle('get-appData-directory', () => {
        return app.getPath('appData');
    });

    ipcMain.handle('get-is-portable', async () => {
        let isPortable = false;
        switch (process.platform) {
            case 'win32':
                isPortable = process.execPath.startsWith(os.tmpdir());
                break;
            case 'linux':
                isPortable = typeof process.env.APPIMAGE === 'undefined';
                break;
        }
        return isPortable;
    });

    ipcMain.on('restart', () => {
        app.relaunch();
        app.exit();
    });

    ipcMain.on('get-assets-path', () => {
        if (!browserWindow || browserWindow.isDestroyed()) return;
        if (process.env.PROD) {
            browserWindow.webContents.send('receive-assets-path', anyGlobal.__statics);
        } else {
            browserWindow.webContents.send('receive-assets-path', 'src/statics/');
        }
    });

    ipcMain.handle('show-open-dialog', (_event, fileOpts) => {
        if (!browserWindow || browserWindow.isDestroyed()) {
            return dialog.showOpenDialog(fileOpts);
        }
        return dialog.showOpenDialog(browserWindow, fileOpts);
    });

    ipcMain.on('get-process-platform', (event) => {
        event.returnValue = process.platform;
    });

    ipcMain.on('get-statics-directory', (event) => {
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = path.dirname(__filename);
        event.returnValue = __dirname;
    });
}

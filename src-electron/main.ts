import fs from 'node:fs';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, BrowserWindow, ipcMain, Menu, protocol, session, webContents } from 'electron';
import { configureNimiElectronAppHostProfile } from '@nimiplatform/kit/shell/electron/host-profile';
import { hookIpc } from './ipc/init-ipc';
import { Listeners } from './ipcListeners';
import { Persist } from './window-state-persist';

declare const __NIMI_ELECTRON_PRODUCTION__: boolean;

// Must execute before any session, window, or whenReady setup.
try {
  configureNimiElectronAppHostProfile(app);
} catch (error) {
  process.stderr.write(`[nimi-app-host-profile] ${error instanceof Error ? error.message : String(error)}\n`);
  app.exit(78);
  throw error;
}

const {
  createNimiElectronAppChromeHost,
  isAllowedElectronRendererUrl,
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
  registerNimiElectronAppBridge,
} = await import('@nimiplatform/kit/shell/electron/main');

const APP_ID = 'io.github.nimiplatform.r2modmanplus';
const NATIVE_BUNDLE_IDENTIFIER = 'io.github.nimiplatform.r2modmanplus';
const APP_TITLE = 'r2modmanPlus';
const APP_VERSION = '3.2.22';
const IS_PRODUCTION_BUNDLE = typeof __NIMI_ELECTRON_PRODUCTION__ !== 'undefined' && __NIMI_ELECTRON_PRODUCTION__;

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(currentDir, '..');
const appIconPath = path.join(
  currentDir,
  process.platform === 'win32'
    ? 'app-icon.ico'
    : process.platform === 'darwin'
      ? 'app-icon-macos.png'
      : 'app-icon.png',
);
if (IS_PRODUCTION_BUNDLE && !existsSync(appIconPath)) {
  throw new Error('Packaged App icon is missing.');
}
const windowIcon = existsSync(appIconPath) ? appIconPath : undefined;
const preloadPath = path.join(currentDir, 'preload.cjs');
const productionRendererUrl = pathToFileURL(path.join(appRoot, 'dist', 'renderer', 'index.html')).toString();
const developmentRendererUrl = readDevelopmentRendererUrl();
const rendererUrl = developmentRendererUrl || productionRendererUrl;
const allowedRendererUrls = [rendererUrl];

const anyGlobal: Record<string, unknown> = globalThis as unknown as Record<string, unknown>;
if (IS_PRODUCTION_BUNDLE) {
  anyGlobal.__statics = path.join(appRoot, 'dist', 'renderer').replace(/\\/g, '\\\\');
  anyGlobal.__assets = path.join(appRoot, 'dist', 'renderer', 'assets').replace(/\\/g, '\\\\');
}

let mainWindow: BrowserWindow | null = null;
let resettingRenderer = false;
let quitting = false;

app.setName(APP_TITLE);
if (process.platform === 'win32') {
  app.setAppUserModelId(IS_PRODUCTION_BUNDLE ? NATIVE_BUNDLE_IDENTIFIER : `ai.nimi.dev.apps.${APP_ID}`);
}

const chromeHost = createNimiElectronAppChromeHost({
  metadata: { name: APP_TITLE, version: APP_VERSION },
  allowedRendererUrls,
  app,
  titleBarStyle: 'native',
  appCommands: [{ id: 'app.nimi-account', menu: 'file', labels: { en: 'Nimi account', zh: 'Nimi 账号' } }],
  menu: {
    buildFromTemplate: (template) => Menu.buildFromTemplate(template as Electron.MenuItemConstructorOptions[]),
    setApplicationMenu: (menu) => Menu.setApplicationMenu(menu as Electron.Menu | null),
  },
});

// Single registerSchemesAsPrivileged call composing upstream `public://` with Kit asset protocol.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'public',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
    },
  },
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
]);

const extractInstallUrl = (argv: string[]): string | null =>
  argv.find((arg) => arg.toLowerCase().includes('ror2mm://')) ?? null;

function dispatchInstallUrl(url: string | null): void {
  if (!url || !mainWindow || mainWindow.isDestroyed()) return;
  const { webContents: contents } = mainWindow;
  if (contents.isLoading()) {
    contents.once('did-finish-load', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('install-from-thunderstore-string', url);
      }
    });
  } else {
    contents.send('install-from-thunderstore-string', url);
  }
}

void app.whenReady().then(async () => {
  if (process.platform === 'darwin' && !IS_PRODUCTION_BUNDLE && windowIcon) {
    app.dock?.setIcon(windowIcon);
  }

  // Allow Thunderstore public CDN/API requests from the desktop renderer without disabling global webSecurity.
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: ['https://*.thunderstore.io/*', 'https://thunderstore.io/*', 'https://raw.githubusercontent.com/*'] },
    (details, callback) => {
      const headers = { ...(details.responseHeaders || {}) };
      headers['access-control-allow-origin'] = ['*'];
      callback({ responseHeaders: headers });
    },
  );

  // Serve upstream public:// assets (game art, icons, static resources).
  protocol.handle('public', async (req) => {
    const publicFolder = IS_PRODUCTION_BUNDLE
      ? path.join(appRoot, 'dist', 'renderer')
      : path.join(appRoot, 'public');
    let relPath = req.url.substring('public://'.length).replace(/\\/g, path.sep);
    if (relPath.endsWith(path.sep)) {
      relPath = relPath.slice(0, -1);
    }
    const resolvedRoot = path.resolve(publicFolder);
    const targetPath = path.resolve(publicFolder, relPath);
    if (targetPath !== resolvedRoot && !targetPath.startsWith(resolvedRoot + path.sep)) {
      return new Response(null, { status: 403 });
    }
    try {
      const content = await fs.promises.readFile(targetPath);
      return new Response(content);
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return new Response(null, { status: 404 });
      }
      throw error;
    }
  });

  registerNimiElectronAppBridge({
    chromeHost,
    appId: APP_ID,
    allowedRendererUrls,
    assetMediaPlatform: { protocol, webRequest: session.defaultSession.webRequest, webContents },
    ipcMain,
    onSessionInvalidated: resetAccountScopedRenderer,
  });

  await createMainWindow();
  dispatchInstallUrl(extractInstallUrl(process.argv));

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('second-instance', (_event, argv) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
  dispatchInstallUrl(extractInstallUrl(argv));
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !resettingRenderer && BrowserWindow.getAllWindows().length === 0) {
    app.quit();
  }
});

app.on('before-quit', () => {
  quitting = true;
});

function resetAccountScopedRenderer(): void {
  const windows = BrowserWindow.getAllWindows();
  if (quitting || windows.length === 0) return;
  resettingRenderer = true;
  try {
    for (const window of windows) window.destroy();
    mainWindow = null;
    void createMainWindow().catch((error: unknown) => {
      process.stderr.write(`[nimi-app-session-reset] ${error instanceof Error ? error.message : String(error)}\n`);
    });
  } finally {
    resettingRenderer = false;
  }
}

async function createMainWindow(): Promise<void> {
  const windowSize = Persist.getSize(app, {
    defaultWidth: 1220,
    defaultHeight: 780,
  });

  const window = new BrowserWindow({
    width: windowSize.width,
    height: windowSize.height,
    minWidth: 820,
    minHeight: 580,
    useContentSize: true,
    title: APP_TITLE,
    icon: windowIcon,
    autoHideMenuBar: IS_PRODUCTION_BUNDLE,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = window;
  chromeHost.bindWindow(window);
  hookIpc(window);
  new Listeners(window, app);
  Persist.handle(window, app);

  if (windowSize.maximized) {
    window.maximize();
  }

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedElectronRendererUrl(url, allowedRendererUrls)) {
      event.preventDefault();
    }
  });

  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  try {
    await window.loadURL(rendererUrl);
  } catch (error) {
    if (!window.isDestroyed()) throw error;
  }
}

function readDevelopmentRendererUrl(): string {
  const flag = '--nimi-dev-renderer-url';
  const index = process.argv.indexOf(flag);
  if (index >= 0 && typeof process.argv[index + 1] === 'string' && process.argv[index + 1].trim().length > 0) {
    return process.argv[index + 1].trim();
  }
  const inline = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  if (inline) {
    return inline.slice(flag.length + 1).trim();
  }
  return '';
}

app.setAsDefaultProtocolClient('ror2mm', process.execPath);

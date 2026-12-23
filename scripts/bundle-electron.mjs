import { build } from 'esbuild';
import { prepareElectronIcons } from './app-icons.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
prepareElectronIcons(appRoot);

await build({
  entryPoints: [path.join(appRoot, 'src-electron/main.ts')],
  outfile: path.join(appRoot, 'dist-electron/main.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  external: [
    'electron',
    'original-fs',
    'sharp',
    '@nimiplatform/kit',
    '@nimiplatform/kit/*',
    '@nimiplatform/kit-protected-local-win32-x64',
    '@nimiplatform/kit-protected-local-darwin-arm64',
  ],
  banner: {
    js: "import { createRequire as __nimiCreateRequire } from 'node:module'; const require = __nimiCreateRequire(import.meta.url);",
  },
  define: { __NIMI_ELECTRON_PRODUCTION__: 'false' },
  logLevel: 'silent',
});

const preloadResult = await build({
  entryPoints: [path.join(appRoot, 'src-electron/preload.cts')],
  outfile: path.join(appRoot, 'dist-electron/preload.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron', 'electron/renderer'],
  metafile: true,
  logLevel: 'silent',
});

for (const output of Object.values(preloadResult.metafile?.outputs || {})) {
  for (const imp of output.imports || []) {
    if (imp.external && imp.path.startsWith('@nimiplatform/')) {
      throw new Error(`Electron preload bundle must not retain external Nimi import: ${imp.path}`);
    }
  }
}

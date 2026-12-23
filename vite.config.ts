import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { nimiAppVitePlugin } from '@nimiplatform/app-tools/vite';
import { quasar, transformAssetUrls } from '@quasar/vite-plugin';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

const repoRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: repoRoot,
  base: './',
  cacheDir: path.resolve(repoRoot, '.vite'),
  define: {
    'process.env.VUE_ROUTER_BASE': JSON.stringify('/'),
    'process.env.DEV': JSON.stringify(process.env.NODE_ENV !== 'production'),
    'process.env.PROD': JSON.stringify(process.env.NODE_ENV === 'production'),
  },
  plugins: [
    nimiAppVitePlugin({ root: repoRoot }),
    vue({
      template: {
        transformAssetUrls,
        compilerOptions: {
          isCustomElement: (tag: string) =>
            ['strike', 'nimi-shell', 'nimi-model-pill'].includes(tag),
        },
      },
    }),
    quasar(),
  ],
  resolve: {
    alias: {
      src: path.resolve(repoRoot, 'src'),
      pages: path.resolve(repoRoot, 'src/pages'),
      components: path.resolve(repoRoot, 'src/components'),
      layouts: path.resolve(repoRoot, 'src/layouts'),
      assets: path.resolve(repoRoot, 'src/assets'),
      boot: path.resolve(repoRoot, 'src/boot'),
      '@r2': path.resolve(repoRoot, 'src'),
    },
  },
  build: {
    outDir: path.resolve(repoRoot, 'dist/renderer'),
    emptyOutDir: true,
    sourcemap: false,
    cssMinify: 'esbuild',
    minify: 'esbuild',
    chunkSizeWarningLimit: 2000,
  },
  server: {
    host: '127.0.0.1',
    port: 4521,
    strictPort: true,
    watch: {
      ignored: [
        '**/dist/**',
        '**/dist-electron/**',
        '**/dist-electron-package/**',
        '**/.nimi/local/**',
      ],
    },
  },
});

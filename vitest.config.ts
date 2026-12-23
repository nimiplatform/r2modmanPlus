import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

const repoRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag: string) =>
            ['strike', 'nimi-shell', 'nimi-model-pill'].includes(tag),
        },
      },
    }),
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
  test: {
    globals: true,
    environment: 'node',
    include: [
      'test/vitest/tests/**/*.spec.ts',
      'test/vitest/tests/**/*.test.ts',
      'src/nimi/__tests__/**/*.test.ts',
    ],
    exclude: ['node_modules', 'dist', 'dist-electron', 'dist-electron-package'],
  },
});

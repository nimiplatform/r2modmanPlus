import '@nimiplatform/app-shell/runtime';
import '@quasar/extras/roboto-font/roboto-font.css';
import '@quasar/extras/material-icons/material-icons.css';
import 'floating-vue/dist/style.css';
import './css/app.scss';

import FloatingVue from 'floating-vue';
import { Quasar } from 'quasar';
import { createApp } from 'vue';
import AppWrapper from './AppWrapper.vue';
import { i18n } from './i18n/instance';
import FsProvider from './providers/generic/file/FsProvider';
import { NodeFsImplementation } from './providers/node/fs/NodeFsImplementation';
import path, { providePathImplementation } from './providers/node/path/path';
import { NodePathImplementation } from './providers/node/path/NodePathImplementation';
import { updateEcosystemReactives } from './r2mm/ecosystem/EcosystemSchema';
import PathResolver from './r2mm/manager/PathResolver';
import Router from './router';
import baseStore from './store';

async function bootstrap() {
  const win = typeof window !== 'undefined'
    ? (window as unknown as {
        node?: { fs?: unknown; path?: unknown };
        app?: { getAppDataDirectory?: () => Promise<string> };
      })
    : null;

  if (win?.node?.fs && win.node.path) {
    providePathImplementation(() => NodePathImplementation);
    FsProvider.provide(() => NodeFsImplementation);
    if (win.app?.getAppDataDirectory) {
      try {
        const appData = await win.app.getAppDataDirectory();
        if (appData) {
          PathResolver.APPDATA_DIR = path.join(appData, 'r2modmanPlus-local');
          PathResolver.ROOT = PathResolver.APPDATA_DIR;
          await FsProvider.instance.mkdirs(PathResolver.ROOT);
        }
      } catch {
        // Proceed with bundled schema if appData directory cannot be probed yet.
      }
    }
    try {
      await updateEcosystemReactives();
    } catch {
      // Ecosystem schema falls back to bundled static schema when offline or on first run.
    }
    FsProvider.provide(() => undefined as unknown as FsProvider);
  }

  const app = createApp(AppWrapper);
  app.use(Quasar, { plugins: {} });
  app.use(i18n);
  app.use(FloatingVue);
  app.use(baseStore);
  app.use(Router);
  app.mount('#q-app');
}

void bootstrap();

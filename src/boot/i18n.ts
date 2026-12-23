import { i18n } from '../i18n/instance';

export default function registerI18n(app: { use: (plugin: unknown) => unknown }) {
  app.use(i18n);
}

export { i18n };

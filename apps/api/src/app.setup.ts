import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_VERSION_PREFIX } from '@srb/contracts';
import helmet from 'helmet';
import { AppConfig } from './shared/config/app-config.js';

/** HTTP-level setup shared by main.ts and the e2e tests, so tests exercise the real pipeline. */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get(AppConfig);

  app.setGlobalPrefix(API_VERSION_PREFIX.replace(/^\//, ''));
  app.use(helmet());
  // Express would add weak ETags (and 304s) to every JSON response; only the atlas gets one, explicitly.
  app.set('etag', false);
  if (config.corsOrigins.length > 0) {
    app.enableCors({ origin: [...config.corsOrigins], credentials: false });
  }
  app.enableShutdownHooks();
}

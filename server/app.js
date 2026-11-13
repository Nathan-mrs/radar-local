// Monta o app Express a partir do container de serviços.
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { requestLogger } from './middlewares/logger.js';
import { apiNotFound, errorHandler } from './middlewares/errors.js';
import { placesRoutes } from './routes/places.js';
import { systemRoutes } from './routes/system.js';
import { leadsRoutes } from './routes/leads.js';
import { settingsRoutes, authRoutes } from './routes/settings.js';

export function createApp(c) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback, linklocal, uniquelocal'); // cookie Secure atrás de proxy (Render, Railway…)
  app.use(requestLogger(c.log));
  app.use(express.json({ limit: '2mb' }));
  app.use(c.auth.middleware());

  app.use('/api/auth', authRoutes(c));
  app.use('/api', systemRoutes(c));
  app.use('/api', placesRoutes(c));
  app.use('/api/leads', leadsRoutes(c));
  app.use('/api/settings', settingsRoutes(c));
  app.use('/api', apiNotFound);

  // Em produção (npm run build && npm start) o próprio servidor entrega o front.
  const dist = path.join(c.config.root, 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler(c.log));
  return app;
}

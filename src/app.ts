import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SqliteDatabase } from './database/database.js';
import { createApiRouter, errorHandler } from './api/routes.js';
import { RouletteService } from './services/rouletteService.js';

export function createApp(db: SqliteDatabase) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', createApiRouter(new RouletteService(db)));

  // Serve the production Vite build when web-dist exists. During development,
  // Vite runs separately on port 5173 and proxies /api to this server.
  const webDist = resolve(process.cwd(), 'web-dist');
  if (existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(resolve(webDist, 'index.html'));
    });
  }

  app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use(errorHandler);
  return app;
}

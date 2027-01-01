import express from 'express';
import cors from 'cors';
import type { SqliteDatabase } from './database/database.js';
import { createApiRouter, errorHandler } from './api/routes.js';
import { RouletteService } from './services/rouletteService.js';

export function createApp(db: SqliteDatabase) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', createApiRouter(new RouletteService(db)));
  app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use(errorHandler);
  return app;
}

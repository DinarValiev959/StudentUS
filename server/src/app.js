import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth } from './auth.js';
import { authRoutes } from './routes/auth.js';
import { dataRoutes } from './routes/data.js';
import { fileRoutes } from './routes/files.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function createApp(pool, config) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' });
    if (config.corsOrigin) {
      res.set({
        'Access-Control-Allow-Origin': config.corsOrigin,
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        Vary: 'Origin',
      });
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  });

  app.get('/api/health', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use('/api/auth', express.json({ limit: '10kb' }), authRoutes(pool, config));
  app.use('/api/files', requireAuth(pool), fileRoutes(pool, config));
  app.use('/api', requireAuth(pool), express.json({ limit: '10mb' }), dataRoutes(pool));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Не найдено', code: 'not_found' }));

  // Готовая сборка фронтенда (npm run build) — отдаём тем же сервером.
  const dist = path.join(root, 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(dist, 'index.html')) : next()));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Слишком большой запрос', code: 'too_large' });
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Некорректный JSON', code: 'bad_request' });
    if (err && err.status && err.status < 500) return res.status(err.status).json({ error: err.message, code: err.code || 'bad_request', details: err.details });
    console.error('[server]', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера', code: 'internal' });
  });
  return app;
}

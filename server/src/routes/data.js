import { Router } from 'express';
import { applySync, HttpError, loadState, validatePayload } from '../state.js';

export function dataRoutes(pool) {
  const router = Router();

  router.get('/state', async (req, res, next) => {
    try {
      res.json({ state: await loadState(pool, req.user.id) });
    } catch (e) {
      next(e);
    }
  });

  router.post('/sync', async (req, res, next) => {
    try {
      const payload = validatePayload(req.body);
      await applySync(pool, req.user.id, payload);
      res.json({ ok: true });
    } catch (e) {
      next(translateDbError(e));
    }
  });

  return router;
}

/** Переводит ошибки PostgreSQL на человеческий язык. */
export function translateDbError(e) {
  if (e instanceof HttpError) return e;
  if (e && e.code === '23505') return new HttpError(409, 'Такая запись уже есть', 'conflict');
  if (e && e.code === '23503') return new HttpError(409, 'Связанная запись не найдена (возможно, её удалили на другом устройстве)', 'conflict');
  if (e && e.code === '23514') return new HttpError(422, 'Данные не прошли проверку базы', 'validation');
  return e;
}

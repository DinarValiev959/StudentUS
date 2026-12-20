import express, { Router } from 'express';
import { fileSchema, validateWith } from '../../../src/lib/schema.js';
import { MAX_FILE_SIZE } from '../../../src/lib/constants.js';
import { HttpError } from '../state.js';
import { translateDbError } from './data.js';

export function fileRoutes(pool, config) {
  const router = Router();
  const raw = express.raw({ type: () => true, limit: MAX_FILE_SIZE + 1024 });

  // Загрузка: тело запроса = байты файла, остальное — в query (?name=…&subjectId=…).
  router.put('/:id', raw, async (req, res, next) => {
    try {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!body.length) throw new HttpError(422, 'Файл пустой', 'validation');
      if (body.length > MAX_FILE_SIZE) throw new HttpError(413, 'Файл слишком большой', 'too_large');
      const q = req.query;
      const r = validateWith(fileSchema, {
        id: req.params.id,
        name: typeof q.name === 'string' ? q.name : '',
        size: body.length,
        mime: typeof q.mime === 'string' ? q.mime : '',
        subjectId: typeof q.subjectId === 'string' ? q.subjectId : null,
        homeworkId: typeof q.homeworkId === 'string' ? q.homeworkId : null,
        createdAt: Date.now(),
      });
      if (!r.ok || r.data.id.length > 100) throw new HttpError(422, Object.values(r.errors || { _: 'Неверные данные файла' })[0], 'validation');
      const f = r.data;
      const used = (await pool.query('SELECT coalesce(sum(size), 0)::bigint AS s FROM files WHERE user_id = $1 AND id <> $2', [req.user.id, f.id])).rows[0].s;
      if (Number(used) + body.length > config.maxUserFilesMb * 1048576) {
        throw new HttpError(413, `Превышен лимит хранилища (${config.maxUserFilesMb} МБ)`, 'quota');
      }
      await pool.query(
        `INSERT INTO files (user_id, id, subject_id, homework_id, name, size, mime, content, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8, to_timestamp($9::double precision / 1000.0))
         ON CONFLICT (user_id, id) DO UPDATE SET name=EXCLUDED.name, size=EXCLUDED.size, mime=EXCLUDED.mime, content=EXCLUDED.content`,
        [req.user.id, f.id, f.subjectId, f.homeworkId, f.name, f.size, f.mime, body, f.createdAt],
      );
      res.status(201).json({ ok: true });
    } catch (e) {
      next(translateDbError(e));
    }
  });

  router.get('/:id/content', async (req, res, next) => {
    try {
      const { rows } = await pool.query('SELECT content FROM files WHERE user_id = $1 AND id = $2', [req.user.id, req.params.id]);
      if (!rows[0]) throw new HttpError(404, 'Файл не найден', 'not_found');
      // Всегда как «просто байты»: браузер не должен пытаться выполнить загруженный файл как страницу.
      res.set({ 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
      res.send(rows[0].content);
    } catch (e) {
      next(e);
    }
  });

  return router;
}

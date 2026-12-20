import { Router } from 'express';
import { z } from 'zod';
import { createLimiter, createSession, destroySession, hashPassword, requireAuth, verifyPassword } from '../auth.js';
import { withTransaction } from '../db.js';
import { HttpError } from '../state.js';

const credentials = z.object({
  email: z.string({ required_error: 'Введите почту' }).trim().toLowerCase().email('Введите корректную почту').max(200),
  password: z.string({ required_error: 'Введите пароль' }).min(8, 'Пароль — не короче 8 символов').max(200, 'Слишком длинный пароль'),
  name: z.string().trim().max(60).optional(),
});

function parse(body) {
  const r = credentials.safeParse(body);
  if (!r.success) throw new HttpError(422, r.error.issues[0].message, 'validation');
  return r.data;
}

export function authRoutes(pool, config) {
  const router = Router();
  const limiter = createLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
  setInterval(() => limiter.sweep(), 10 * 60 * 1000).unref();
  const guard = (req, email) => {
    if (!limiter.hit(`${req.ip}|${email}`)) throw new HttpError(429, 'Слишком много попыток. Подождите 15 минут.', 'rate_limited');
  };

  router.post('/register', async (req, res, next) => {
    try {
      const { email, password, name } = parse(req.body);
      guard(req, email);
      const hash = await hashPassword(password);
      let user;
      try {
        user = await withTransaction(pool, async (c) => {
          const u = (await c.query('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email', [email, hash])).rows[0];
          await c.query('INSERT INTO profiles (user_id, name) VALUES ($1, $2)', [u.id, name || '']);
          await c.query('INSERT INTO user_settings (user_id) VALUES ($1)', [u.id]);
          return u;
        });
      } catch (e) {
        if (e.code === '23505') throw new HttpError(409, 'Эта почта уже зарегистрирована', 'email_taken');
        throw e;
      }
      const token = await createSession(pool, user.id, config.sessionDays);
      res.status(201).json({ token, user });
    } catch (e) {
      next(e);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const { email, password } = parse(req.body);
      guard(req, email);
      const { rows } = await pool.query('SELECT id, email, password_hash FROM users WHERE lower(email) = $1', [email]);
      // Одинаковый ответ для «нет такой почты» и «неверный пароль» — чтобы нельзя было выяснять, кто зарегистрирован.
      const ok = rows[0] ? await verifyPassword(password, rows[0].password_hash) : (await hashPassword(password), false);
      if (!ok) throw new HttpError(401, 'Неверная почта или пароль', 'bad_credentials');
      await pool.query('DELETE FROM sessions WHERE expires_at < now()');
      const token = await createSession(pool, rows[0].id, config.sessionDays);
      res.json({ token, user: { id: rows[0].id, email: rows[0].email } });
    } catch (e) {
      next(e);
    }
  });

  router.get('/me', requireAuth(pool), (req, res) => res.json({ user: req.user }));

  router.post('/logout', requireAuth(pool), async (req, res, next) => {
    try {
      await destroySession(pool, req.token);
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });

  return router;
}

import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);

/** Пароль в базе не хранится. Хранится «соль + отпечаток» (scrypt) — обратно пароль не восстановить. */
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyPassword(password, stored) {
  const [kind, saltB64, hashB64] = String(stored).split('$');
  if (kind !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64url');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64url'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(pool, userId, days) {
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + ($3 || ' days')::interval)`,
    [sha256(token), userId, String(days)],
  );
  return token;
}

export async function destroySession(pool, token) {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
}

export function bearerToken(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(h);
  return m ? m[1] : null;
}

/** Middleware: пускает дальше только с действующей сессией, кладёт req.user и req.token. */
export function requireAuth(pool) {
  return async (req, res, next) => {
    try {
      const token = bearerToken(req);
      if (!token) return res.status(401).json({ error: 'Требуется вход', code: 'unauthorized' });
      const { rows } = await pool.query(
        `SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [sha256(token)],
      );
      if (!rows[0]) return res.status(401).json({ error: 'Сессия истекла, войдите снова', code: 'unauthorized' });
      req.user = rows[0];
      req.token = token;
      next();
    } catch (e) {
      next(e);
    }
  };
}

/** Простейшее ограничение частоты попыток (защита от подбора пароля). Хранится в памяти процесса. */
export function createLimiter({ max, windowMs }) {
  const hits = new Map();
  return {
    hit(key, now = Date.now()) {
      const rec = hits.get(key);
      if (!rec || rec.reset <= now) {
        hits.set(key, { count: 1, reset: now + windowMs });
        return true;
      }
      rec.count += 1;
      return rec.count <= max;
    },
    clear(key) {
      hits.delete(key);
    },
    sweep(now = Date.now()) {
      for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    },
  };
}

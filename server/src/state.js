import { SCHEMAS, profileSchema, settingsSchema, validateEntity, validateWith, emptyState } from '../../src/lib/schema.js';
import { withTransaction } from './db.js';
import { SPECS, UPSERT_ORDER, selectSql, upsertQuery } from './tables.js';

export class HttpError extends Error {
  constructor(status, message, code = 'bad_request', details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const MAX_ITEMS = 2000;

/** Полное состояние пользователя — в том же виде, в каком его ждёт приложение. */
export async function loadState(pool, userId) {
  return withTransaction(
    pool,
    async (c) => {
      const state = emptyState();
      const p = await c.query('SELECT name, university, faculty, program, group_name AS "group", course FROM profiles WHERE user_id = $1', [userId]);
      if (p.rows[0]) state.profile = p.rows[0];
      const s = await c.query(
        'SELECT reminders_enabled AS "remindersEnabled", browser_notifications AS "browserNotifications", hw_remind_hours AS "hwRemindHours" FROM user_settings WHERE user_id = $1',
        [userId],
      );
      if (s.rows[0]) state.settings = s.rows[0];
      for (const name of Object.keys(SPECS)) {
        state[name] = (await c.query(selectSql(name), [userId])).rows;
      }
      const cm = await c.query(
        `SELECT id, debt_id, body AS text, round(extract(epoch FROM created_at) * 1000)::double precision AS "createdAt"
           FROM debt_comments WHERE user_id = $1 ORDER BY created_at, id`,
        [userId],
      );
      const byDebt = new Map();
      for (const r of cm.rows) {
        if (!byDebt.has(r.debt_id)) byDebt.set(r.debt_id, []);
        byDebt.get(r.debt_id).push({ id: r.id, text: r.text, createdAt: r.createdAt });
      }
      state.debts = state.debts.map((d) => ({ ...d, comments: byDebt.get(d.id) || [] }));
      return state;
    },
    'ISOLATION LEVEL REPEATABLE READ READ ONLY',
  );
}

/** Проверяет присланные изменения целиком ДО обращения к базе. */
export function validatePayload(body) {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Пустой запрос');
  const out = { upserts: {}, deletes: {}, profile: null, settings: null };
  for (const [coll, ids] of Object.entries(body.deletes || {})) {
    if (!SPECS[coll]) throw new HttpError(400, `Неизвестный раздел: ${coll}`);
    if (!Array.isArray(ids) || ids.length > MAX_ITEMS || ids.some((i) => typeof i !== 'string' || !i || i.length > 100)) {
      throw new HttpError(400, 'Неверный список удаления');
    }
    out.deletes[coll] = ids;
  }
  for (const [coll, items] of Object.entries(body.upserts || {})) {
    if (!SPECS[coll]) throw new HttpError(400, `Неизвестный раздел: ${coll}`);
    if (!Array.isArray(items) || items.length > MAX_ITEMS) throw new HttpError(400, 'Неверный список изменений');
    out.upserts[coll] = items.map((raw) => {
      const res = validateEntity(coll, raw);
      if (!res.ok) throw new HttpError(422, Object.values(res.errors)[0] || 'Данные не прошли проверку', 'validation', res.errors);
      if (res.data.id.length > 100) throw new HttpError(422, 'Слишком длинный идентификатор', 'validation');
      return res.data;
    });
  }
  if (body.profile != null) {
    const r = validateWith(profileSchema, body.profile);
    if (!r.ok) throw new HttpError(422, Object.values(r.errors)[0], 'validation', r.errors);
    out.profile = r.data;
  }
  if (body.settings != null) {
    const r = validateWith(settingsSchema, body.settings);
    if (!r.ok) throw new HttpError(422, Object.values(r.errors)[0], 'validation', r.errors);
    out.settings = r.data;
  }
  return out;
}

/** Применяет пачку изменений одной транзакцией: всё или ничего. */
export async function applySync(pool, userId, payload) {
  return withTransaction(pool, async (c) => {
    // 1. удаления (каскады и SET NULL делает сама база)
    for (const [coll, ids] of Object.entries(payload.deletes)) {
      if (ids.length) await c.query(`DELETE FROM ${SPECS[coll].table} WHERE user_id = $1 AND id = ANY($2::text[])`, [userId, ids]);
    }
    // 2. вставки/обновления — родители раньше детей
    for (const coll of UPSERT_ORDER) {
      for (const item of payload.upserts[coll] || []) {
        if (coll === 'files') {
          // файл должен быть загружен через /api/files; здесь только правим имя и привязки
          await c.query('UPDATE files SET name = $3, subject_id = $4, homework_id = $5 WHERE user_id = $1 AND id = $2', [
            userId,
            item.id,
            item.name,
            item.subjectId,
            item.homeworkId,
          ]);
          continue;
        }
        const q = upsertQuery(coll, userId, item);
        await c.query(q.sql, q.params);
        if (coll === 'debts') {
          const ids = item.comments.map((x) => x.id);
          await c.query('DELETE FROM debt_comments WHERE user_id = $1 AND debt_id = $2 AND NOT (id = ANY($3::text[]))', [userId, item.id, ids]);
          for (const cm of item.comments) {
            await c.query(
              `INSERT INTO debt_comments (user_id, id, debt_id, body, created_at)
               VALUES ($1, $2, $3, $4, to_timestamp($5::double precision / 1000.0))
               ON CONFLICT (user_id, id) DO UPDATE SET body = EXCLUDED.body`,
              [userId, cm.id, item.id, cm.text, cm.createdAt],
            );
          }
        }
      }
    }
    if (payload.profile) {
      const p = payload.profile;
      await c.query(
        `INSERT INTO profiles (user_id, name, university, faculty, program, group_name, course)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (user_id) DO UPDATE SET name=EXCLUDED.name, university=EXCLUDED.university,
           faculty=EXCLUDED.faculty, program=EXCLUDED.program, group_name=EXCLUDED.group_name, course=EXCLUDED.course`,
        [userId, p.name, p.university, p.faculty, p.program, p.group, p.course],
      );
    }
    if (payload.settings) {
      const s = payload.settings;
      await c.query(
        `INSERT INTO user_settings (user_id, reminders_enabled, browser_notifications, hw_remind_hours)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (user_id) DO UPDATE SET reminders_enabled=EXCLUDED.reminders_enabled,
           browser_notifications=EXCLUDED.browser_notifications, hw_remind_hours=EXCLUDED.hw_remind_hours`,
        [userId, s.remindersEnabled, s.browserNotifications, s.hwRemindHours],
      );
    }
  });
}

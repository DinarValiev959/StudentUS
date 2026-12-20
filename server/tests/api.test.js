// Интеграционные тесты: настоящий сервер + настоящий PostgreSQL (тестовая база studentos_test).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { buildDemoState } from '../../src/lib/demo.js';
import { diffStates } from '../../src/lib/diff.js';
import { emptyState } from '../../src/lib/schema.js';

const url = process.env.TEST_DATABASE_URL || 'postgresql://studentos:studentos@localhost:5432/studentos_test';
let pool, server, base;
const config = { ...loadConfig({}), databaseUrl: url, maxUserFilesMb: 1 };

async function call(path, { method = 'GET', token, body, raw, headers = {} } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, body: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}
async function register(email) {
  const r = await call('/api/auth/register', { method: 'POST', body: { email, password: 'password123' } });
  return r.body.token;
}
const sync = (token, payload) => call('/api/sync', { method: 'POST', token, body: payload });
const getState = async (token) => (await call('/api/state', { token })).body.state;

beforeAll(async () => {
  pool = createPool(url);
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool, () => {});
  server = createApp(pool, config).listen(0);
  base = `http://localhost:${server.address().port}`;
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
  await pool.end();
});

describe('авторизация', () => {
  it('регистрация, вход, me, выход', async () => {
    const reg = await call('/api/auth/register', { method: 'POST', body: { email: 'Ivan@Mail.ru', password: 'password123', name: 'Иван' } });
    expect(reg.status).toBe(201);
    expect(reg.body.user.email).toBe('ivan@mail.ru');
    const me = await call('/api/auth/me', { token: reg.body.token });
    expect(me.body.user.email).toBe('ivan@mail.ru');
    const st = await getState(reg.body.token);
    expect(st.profile.name).toBe('Иван');
    const login = await call('/api/auth/login', { method: 'POST', body: { email: 'IVAN@mail.ru', password: 'password123' } });
    expect(login.status).toBe(200);
    await call('/api/auth/logout', { method: 'POST', token: login.body.token });
    expect((await call('/api/auth/me', { token: login.body.token })).status).toBe(401);
  });
  it('дубликат почты, слабый пароль, неверный пароль', async () => {
    expect((await call('/api/auth/register', { method: 'POST', body: { email: 'ivan@mail.ru', password: 'password123' } })).status).toBe(409);
    expect((await call('/api/auth/register', { method: 'POST', body: { email: 'x@y.ru', password: '123' } })).status).toBe(422);
    expect((await call('/api/auth/login', { method: 'POST', body: { email: 'ivan@mail.ru', password: 'wrongpass1' } })).status).toBe(401);
    expect((await call('/api/auth/login', { method: 'POST', body: { email: 'nobody@mail.ru', password: 'wrongpass1' } })).status).toBe(401);
  });
  it('без токена данных не дают', async () => {
    expect((await call('/api/state')).status).toBe(401);
    expect((await call('/api/state', { token: 'x'.repeat(43) })).status).toBe(401);
  });
  it('пароль в базе не хранится открытым', async () => {
    const { rows } = await pool.query('SELECT password_hash FROM users');
    for (const r of rows) {
      expect(r.password_hash.startsWith('scrypt$')).toBe(true);
      expect(r.password_hash).not.toContain('password123');
    }
  });
});

describe('данные', () => {
  it('демо-состояние записывается и читается без потерь', async () => {
    const token = await register('demo@mail.ru');
    const demo = buildDemoState(new Date('2026-12-19T10:00:00'));
    const payload = diffStates(emptyState(), demo);
    const r = await sync(token, payload);
    expect(r.status).toBe(200);
    const back = await getState(token);
    expect(back.subjects).toEqual(demo.subjects);
    expect(back.lessons).toEqual(demo.lessons);
    expect(back.homework).toEqual(demo.homework);
    expect(back.events).toEqual(demo.events);
    expect(back.debts).toEqual(demo.debts);
    expect(back.notes).toEqual(demo.notes);
    expect(back.bookmarks).toEqual(demo.bookmarks);
    // повторная синхронизация того же — идемпотентна
    expect((await sync(token, payload)).status).toBe(200);
    expect(await getState(token)).toEqual(back);
  });

  it('удаление предмета каскадно чистит базу', async () => {
    const token = await register('cascade@mail.ru');
    const demo = buildDemoState(new Date('2026-12-19T10:00:00'));
    await sync(token, diffStates(emptyState(), demo));
    const sid = demo.subjects[0].id;
    expect((await sync(token, { deletes: { subjects: [sid] } })).status).toBe(200);
    const st = await getState(token);
    expect(st.subjects.find((s) => s.id === sid)).toBeUndefined();
    expect(st.lessons.some((l) => l.subjectId === sid)).toBe(false);
    expect(st.homework.some((h) => h.subjectId === sid)).toBe(false);
    expect(st.debts.some((d) => d.subjectId === sid)).toBe(false);
    for (const coll of ['events', 'notes', 'bookmarks']) expect(st[coll].some((x) => x.subjectId === sid)).toBe(false);
  });

  it('пользователи изолированы друг от друга', async () => {
    const a = await register('a@mail.ru');
    const b = await register('b@mail.ru');
    const subject = { id: 's1', name: 'Физика', color: 'blue', teacher: '', teacherContacts: '', createdAt: 1 };
    await sync(a, { upserts: { subjects: [subject] } });
    expect((await getState(b)).subjects).toEqual([]);
    // тот же id у другого пользователя — отдельная запись
    expect((await sync(b, { upserts: { subjects: [{ ...subject, name: 'Химия' }] } })).status).toBe(200);
    expect((await getState(a)).subjects[0].name).toBe('Физика');
    // чужой предмет прицепить нельзя
    const hw = { id: 'h1', subjectId: 'nope', title: 'X', dueDate: '2026-12-20', createdAt: 1 };
    expect((await sync(b, { upserts: { homework: [hw] } })).status).toBe(409);
    // удалить чужое нельзя
    await sync(b, { deletes: { subjects: ['s1'] } });
    expect((await getState(a)).subjects.length).toBe(1);
  });

  it('невалидные данные отклоняются, транзакция откатывается целиком', async () => {
    const token = await register('bad@mail.ru');
    const good = { id: 'g', name: 'Хороший', color: 'blue', createdAt: 1 };
    const bad = { id: 'b', name: '', color: 'blue', createdAt: 1 };
    expect((await sync(token, { upserts: { subjects: [good, bad] } })).status).toBe(422);
    expect((await getState(token)).subjects).toEqual([]);
    expect((await sync(token, { upserts: { nonsense: [] } })).status).toBe(400);
    expect((await sync(token, { upserts: { subjects: [{ ...good, color: 'pink' }, { id: 'd', name: 'хороший', color: 'red', createdAt: 2 }] } })).status).toBe(409);
    expect((await getState(token)).subjects).toEqual([]);
  });

  it('SQL-инъекции в тексте — просто текст', async () => {
    const token = await register('sql@mail.ru');
    const evil = "Робот'); DROP TABLE users;--";
    expect((await sync(token, { upserts: { subjects: [{ id: "x'; DROP TABLE users;--", name: evil, color: 'blue', createdAt: 1 }] } })).status).toBe(200);
    expect((await getState(token)).subjects[0].name).toBe(evil);
    expect((await pool.query('SELECT count(*)::int AS n FROM users')).rows[0].n).toBeGreaterThan(0);
  });

  it('профиль и настройки сохраняются', async () => {
    const token = await register('prof@mail.ru');
    const profile = { name: 'Анна', university: 'МГУ', faculty: '', program: '', group: 'Б-12', course: '1' };
    const settings = { remindersEnabled: false, browserNotifications: true, hwRemindHours: 48 };
    expect((await sync(token, { profile, settings })).status).toBe(200);
    const st = await getState(token);
    expect(st.profile).toEqual(profile);
    expect(st.settings).toEqual(settings);
  });
});

describe('файлы', () => {
  it('загрузка, скачивание, лимит, удаление вместе с заданием', async () => {
    const token = await register('files@mail.ru');
    await sync(token, {
      upserts: {
        subjects: [{ id: 's', name: 'Т', color: 'blue', createdAt: 1 }],
        homework: [{ id: 'h', subjectId: 's', title: 'ДЗ', dueDate: '2026-12-25', createdAt: 1 }],
      },
    });
    const bytes = Buffer.from('привет, файл');
    const up = await call('/api/files/f1?name=' + encodeURIComponent('конспект.txt') + '&mime=text/plain&homeworkId=h&subjectId=s', { method: 'PUT', token, raw: bytes, headers: { 'Content-Type': 'application/octet-stream' } });
    expect(up.status).toBe(201);
    const st = await getState(token);
    expect(st.files[0]).toMatchObject({ id: 'f1', name: 'конспект.txt', size: bytes.length, homeworkId: 'h' });
    const dl = await call('/api/files/f1/content', { token });
    expect(dl.body.equals(bytes)).toBe(true);
    // другой пользователь не видит чужой файл
    const other = await register('files2@mail.ru');
    expect((await call('/api/files/f1/content', { token: other })).status).toBe(404);
    // лимит 1 МБ
    const big = Buffer.alloc(1048576 + 10, 1);
    expect((await call('/api/files/f2?name=big.bin', { method: 'PUT', token, raw: big, headers: { 'Content-Type': 'application/octet-stream' } })).status).toBe(413);
    // удаляем задание — файл уходит каскадом
    await sync(token, { deletes: { homework: ['h'] } });
    expect((await getState(token)).files).toEqual([]);
    expect((await call('/api/files/f1/content', { token })).status).toBe(404);
  });
  it('загрузка к несуществующему заданию отклоняется', async () => {
    const token = await register('files3@mail.ru');
    const r = await call('/api/files/x?name=a.txt&homeworkId=ghost', { method: 'PUT', token, raw: Buffer.from('a'), headers: { 'Content-Type': 'application/octet-stream' } });
    expect(r.status).toBe(409);
  });
});

describe('миграции', () => {
  it('повторный запуск ничего не меняет', async () => {
    expect(await migrate(pool, () => {})).toBe(0);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { diffStates } from '../src/lib/diff.js';
import { createSyncPersister } from '../src/lib/syncPersister.js';
import { createAppStore } from '../src/lib/store.js';
import { emptyState } from '../src/lib/schema.js';
import { ApiError } from '../src/lib/api.js';

const manual = () => {
  const tasks = [];
  return { setTimer: (fn) => tasks.push(fn) && tasks.length, clearTimer: () => {}, run: () => tasks.splice(0).forEach((f) => f()) };
};
const subject = (name) => ({ name, color: 'blue' });

describe('diffStates', () => {
  it('нет изменений — null', () => {
    const s = emptyState();
    expect(diffStates(s, s)).toBeNull();
  });
  it('находит добавленные, изменённые и удалённые записи', () => {
    const store = createAppStore();
    const a = store.save('subjects', subject('Физика')).item;
    const base = store.getState();
    store.save('subjects', { ...a, teacher: 'Иванов' });
    store.save('subjects', subject('Химия'));
    const d = diffStates(base, store.getState());
    expect(d.upserts.subjects).toHaveLength(2);
    store.remove('subjects', a.id);
    const d2 = diffStates(base, store.getState());
    expect(d2.deletes.subjects).toEqual([a.id]);
  });
  it('профиль и настройки', () => {
    const store = createAppStore();
    const base = store.getState();
    store.updateProfile({ name: 'Анна' });
    store.updateSettings({ hwRemindHours: 48 });
    const d = diffStates(base, store.getState());
    expect(d.profile.name).toBe('Анна');
    expect(d.settings.hwRemindHours).toBe(48);
  });
});

describe('syncPersister', () => {
  function setup(apiOver = {}) {
    const t = manual();
    const api = { sync: vi.fn().mockResolvedValue({ ok: true }), getState: vi.fn(), ...apiOver };
    const onStatus = vi.fn();
    const onRejected = vi.fn();
    const onRemote = vi.fn();
    const persister = createSyncPersister({ api, base: emptyState(), onStatus, onRejected, onRemote, ...t });
    const store = createAppStore({ persister });
    return { api, persister, store, onStatus, onRejected, onRemote, t };
  }

  it('несколько правок уходят одной пачкой', async () => {
    const { api, store, t } = setup();
    store.save('subjects', subject('А'));
    store.save('subjects', subject('Б'));
    t.run();
    await store.flush();
    expect(api.sync).toHaveBeenCalledTimes(1);
    expect(api.sync.mock.calls[0][0].upserts.subjects).toHaveLength(2);
  });

  it('flush отправляет сразу и возвращает true', async () => {
    const { api, store } = setup();
    store.save('subjects', subject('А'));
    expect(await store.flush()).toBe(true);
    expect(api.sync).toHaveBeenCalledTimes(1);
    expect(await store.flush()).toBe(true);
    expect(api.sync).toHaveBeenCalledTimes(1); // нечего отправлять
  });

  it('нет связи: данные не теряются, повтор после восстановления', async () => {
    const { api, store, onStatus, t } = setup();
    api.sync.mockRejectedValueOnce(new ApiError('x', { network: true }));
    store.save('subjects', subject('А'));
    expect(await store.flush()).toBe(false);
    expect(onStatus).toHaveBeenLastCalledWith(expect.stringContaining('Нет связи'));
    t.run(); // сработал таймер повтора
    await store.flush();
    expect(api.sync).toHaveBeenCalledTimes(2);
    expect(onStatus).toHaveBeenLastCalledWith(null);
  });

  it('сервер отклонил — вызывается onRejected', async () => {
    const { api, store, onRejected } = setup();
    api.sync.mockRejectedValueOnce(new ApiError('Такой предмет уже есть', { status: 409 }));
    store.save('subjects', subject('А'));
    expect(await store.flush()).toBe(false);
    expect(onRejected).toHaveBeenCalledWith('Такой предмет уже есть');
  });

  it('правка во время отправки не теряется', async () => {
    let release;
    const { api, store } = setup();
    api.sync.mockImplementationOnce(() => new Promise((r) => (release = r)));
    store.save('subjects', subject('А'));
    const p = store.flush();
    store.save('subjects', subject('Б'));
    release({ ok: true });
    await p;
    await store.flush();
    const sent = api.sync.mock.calls.flatMap((c) => c[0].upserts.subjects.map((s) => s.name));
    expect(sent).toEqual(['А', 'Б']);
  });

  it('pull: чужие изменения применяются только если своих нет', async () => {
    const { api, persister, store, onRemote } = setup();
    const remote = { ...emptyState(), subjects: [{ id: 'r', name: 'С сервера', color: 'blue', teacher: '', teacherContacts: '', createdAt: 1 }] };
    api.getState.mockResolvedValue(remote);
    expect(await persister.pull()).toBe(true);
    expect(onRemote).toHaveBeenCalledWith(remote);
    store.applyExternal(remote);
    store.save('subjects', subject('Моя')); // есть неотправленная правка
    expect(await persister.pull()).toBe(false);
  });
});

describe('загрузка файла', () => {
  it('перед загрузкой дожидается синхронизации и передаёт метаданные', async () => {
    const order = [];
    const persister = { schedule() {}, flush: async () => (order.push('flush'), true) };
    const blobs = { put: async (id, f, meta) => order.push(['put', meta.name]), get: async () => null, remove: async () => {} };
    const store = createAppStore({ persister, blobs });
    const res = await store.addFile(new File(['abc'], 'a.txt', { type: 'text/plain' }));
    expect(res.ok).toBe(true);
    expect(order).toEqual(['flush', ['put', 'a.txt']]);
  });
  it('нет связи — файл не загружается', async () => {
    const store = createAppStore({ persister: { schedule() {}, flush: async () => false }, blobs: { put: vi.fn(), get: vi.fn(), remove: vi.fn() } });
    const res = await store.addFile(new File(['abc'], 'a.txt'));
    expect(res.ok).toBe(false);
  });
});

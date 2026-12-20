import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore } from '../src/lib/store.js';
import { createPersister, loadFromStorage } from '../src/lib/persist.js';
import { buildDemoState } from '../src/lib/demo.js';
import { STORAGE_KEY } from '../src/lib/constants.js';

const fakeStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
};
const fakeBlobs = () => {
  const m = new Map();
  return { put: async (id, b) => void m.set(id, b), get: async (id) => m.get(id), remove: async (id) => void m.delete(id), _m: m };
};
const file = (name, size = 10) => ({ name, size, type: 'application/pdf' });

let store;
let blobs;
beforeEach(() => {
  blobs = fakeBlobs();
  store = createAppStore({ blobs });
});

const addSubject = (name = 'Физика') => store.save('subjects', { name, color: 'orange', teacher: 'Орлов' }).item;

describe('предметы', () => {
  it('создаёт, не допускает дубли и пустые названия', () => {
    expect(addSubject().name).toBe('Физика');
    expect(store.save('subjects', { name: 'физика', color: 'blue' })).toMatchObject({ ok: false, errors: { name: 'Такой предмет уже есть' } });
    expect(store.save('subjects', { name: '  ', color: 'blue' }).ok).toBe(false);
    expect(store.getState().subjects).toHaveLength(1);
  });

  it('редактирование сохраняет id и дату создания', () => {
    const s = addSubject();
    const res = store.save('subjects', { id: s.id, name: 'Физика 2', color: 'blue' });
    expect(res.ok).toBe(true);
    expect(res.item.id).toBe(s.id);
    expect(res.item.createdAt).toBe(s.createdAt);
    expect(store.getState().subjects).toHaveLength(1);
  });

  it('удаление предмета каскадно чистит связанное и не трогает заметки', async () => {
    const s = addSubject();
    const other = addSubject('История');
    store.save('lessons', { subjectId: s.id, weekday: 1, pair: 1, start: '08:30', end: '10:00' });
    const hw = store.save('homework', { subjectId: s.id, title: 'ДЗ', dueDate: '2026-12-20' }).item;
    store.save('debts', { subjectId: s.id, type: 'lab' });
    store.save('events', { type: 'exam', title: 'Экзамен', date: '2026-12-25', subjectId: s.id });
    store.save('notes', { subjectId: s.id, title: 'Заметка' });
    await store.addFile(file('a.pdf'), { subjectId: s.id, homeworkId: hw.id });
    await store.addFile(file('b.pdf'), { subjectId: s.id });
    store.save('lessons', { subjectId: other.id, weekday: 2, pair: 1, start: '08:30', end: '10:00' });

    store.remove('subjects', s.id);
    const st = store.getState();
    expect(st.subjects.map((x) => x.id)).toEqual([other.id]);
    expect(st.lessons).toHaveLength(1);
    expect(st.homework).toHaveLength(0);
    expect(st.debts).toHaveLength(0);
    expect(st.events[0].subjectId).toBeNull();
    expect(st.notes[0].subjectId).toBeNull();
    expect(st.files).toHaveLength(1); // файл-материал остался без предмета
    expect(st.files[0].subjectId).toBeNull();
    await Promise.resolve();
    expect(blobs._m.size).toBe(1); // файл задания удалён, байты тоже
  });
});

describe('занятия и задания', () => {
  it('не создаёт запись для несуществующего предмета', () => {
    const r = store.save('homework', { subjectId: 'нет', title: 'X', dueDate: '2026-12-20' });
    expect(r.ok).toBe(false);
    expect(r.errors.subjectId).toBeTruthy();
  });

  it('статус «выполнено» ставит completedAt, возврат — сбрасывает', () => {
    const s = addSubject();
    const hw = store.save('homework', { subjectId: s.id, title: 'ДЗ', dueDate: '2026-12-20' }).item;
    expect(hw.completedAt).toBeNull();
    const done = store.setHomeworkStatus(hw.id, 'done').item;
    expect(done.completedAt).toBeGreaterThan(0);
    const again = store.save('homework', { ...done, title: 'ДЗ 2' }).item;
    expect(again.completedAt).toBe(done.completedAt); // не перезаписывается при правке
    expect(store.setHomeworkStatus(hw.id, 'pending').item.completedAt).toBeNull();
    expect(store.setHomeworkStatus('нет', 'done').ok).toBe(false);
  });

  it('удаление задания удаляет его файлы', async () => {
    const s = addSubject();
    const hw = store.save('homework', { subjectId: s.id, title: 'ДЗ', dueDate: '2026-12-20' }).item;
    await store.addFile(file('x.pdf'), { homeworkId: hw.id });
    expect(blobs._m.size).toBe(1);
    store.remove('homework', hw.id);
    await Promise.resolve();
    expect(store.getState().files).toHaveLength(0);
    expect(blobs._m.size).toBe(0);
  });
});

describe('долги', () => {
  it('статусы, closedAt и комментарии', () => {
    const s = addSubject();
    const d = store.save('debts', { subjectId: s.id, type: 'lab', reason: 'Пропуск' }).item;
    expect(d.status).toBe('open');
    expect(store.addDebtComment(d.id, '  Договорился ').ok).toBe(true);
    expect(store.addDebtComment(d.id, '   ').ok).toBe(false);
    const closed = store.setDebtStatus(d.id, 'closed').item;
    expect(closed.closedAt).toBeGreaterThan(0);
    expect(closed.comments).toHaveLength(1);
    expect(closed.comments[0].text).toBe('Договорился');
    expect(store.removeDebtComment(d.id, closed.comments[0].id).item.comments).toHaveLength(0);
    expect(store.setDebtStatus(d.id, 'open').item.closedAt).toBeNull();
  });
});

describe('файлы', () => {
  it('отклоняет пустые и слишком большие файлы, и не создаёт записей', async () => {
    expect((await store.addFile(file('z.pdf', 0))).ok).toBe(false);
    expect((await store.addFile(file('big.pdf', 16 * 1024 * 1024))).ok).toBe(false);
    expect((await store.addFile(null)).ok).toBe(false);
    expect(store.getState().files).toHaveLength(0);
  });

  it('если запись в хранилище упала — записи в состоянии нет', async () => {
    const failing = createAppStore({ blobs: { put: async () => { throw new Error('Не хватает места'); }, remove: async () => {} } });
    const r = await failing.addFile(file('a.pdf'));
    expect(r).toMatchObject({ ok: false, error: 'Не хватает места' });
    expect(failing.getState().files).toHaveLength(0);
  });

  it('закладка на файл теряет ссылку при удалении файла, а пустая закладка удаляется', async () => {
    const f = (await store.addFile(file('a.pdf'))).item;
    store.save('bookmarks', { title: 'Файл', fileId: f.id, url: '' });
    store.save('bookmarks', { title: 'Файл и ссылка', fileId: f.id, url: 'https://example.com' });
    store.remove('files', f.id);
    const bms = store.getState().bookmarks;
    expect(bms).toHaveLength(1);
    expect(bms[0].fileId).toBeNull();
  });
});

describe('резервная копия', () => {
  it('экспорт → импорт возвращает те же данные (без файлов)', () => {
    store.replaceAll(buildDemoState(new Date(2026, 11, 18)));
    const json = store.exportData();
    const other = createAppStore();
    const res = other.importData(json);
    expect(res.ok).toBe(true);
    expect(other.getState().subjects).toEqual(store.getState().subjects);
    expect(other.getState().homework).toEqual(store.getState().homework);
  });

  it('мусор и чужие файлы не ломают приложение', () => {
    store.replaceAll(buildDemoState(new Date(2026, 11, 18)));
    const before = store.getState();
    expect(store.importData('это не json').ok).toBe(false);
    expect(store.importData('42').ok).toBe(false);
    expect(store.importData('null').ok).toBe(false);
    expect(store.getState()).toBe(before);
  });
});

describe('сохранение', () => {
  it('записывает в хранилище и читает обратно', () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const persister = createPersister(storage);
    const s = createAppStore({ persister });
    s.save('subjects', { name: 'Химия', color: 'teal' });
    s.save('subjects', { name: 'Биология', color: 'green' });
    expect(storage._m.has(STORAGE_KEY)).toBe(false); // ещё не записано (debounce)
    vi.advanceTimersByTime(200);
    const loaded = loadFromStorage(storage);
    expect(loaded.state.subjects.map((x) => x.name)).toEqual(['Химия', 'Биология']);
    vi.useRealTimers();
  });

  it('повреждённый JSON не стирается, а копируется', () => {
    const storage = fakeStorage();
    storage.setItem(STORAGE_KEY, '{оборванный json');
    const loaded = loadFromStorage(storage);
    expect(loaded.recovered).toBe(true);
    expect(loaded.error).toBeTruthy();
    expect(loaded.state.subjects).toEqual([]);
    expect(storage.getItem(`${STORAGE_KEY}.corrupt`)).toBe('{оборванный json');
  });

  it('переполнение хранилища показывается как ошибка, а не падение', () => {
    const errors = [];
    const full = { getItem: () => null, setItem: () => { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } };
    const persister = createPersister(full, { onError: (m) => errors.push(m), delay: 0 });
    persister.schedule({ a: 1 });
    persister.flush();
    expect(errors.at(-1)).toMatch(/переполнена/);
  });
});

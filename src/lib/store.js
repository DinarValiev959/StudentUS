import { reducer } from './reducer.js';
import { emptyState, profileSchema, sanitizeState, settingsSchema, validateEntity, validateWith } from './schema.js';
import { MAX_FILE_SIZE, STATE_VERSION } from './constants.js';

export function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const SUBJECT_REQUIRED = ['lessons', 'homework', 'debts'];
const SUBJECT_OPTIONAL = ['events', 'notes', 'bookmarks', 'files'];

/** Проверка ссылок между записями (предмет существует, файл существует…). */
function checkRefs(state, collection, item) {
  const errors = {};
  const hasSubject = (id) => state.subjects.some((s) => s.id === id);
  if (SUBJECT_REQUIRED.includes(collection) && !hasSubject(item.subjectId)) errors.subjectId = 'Выбранный предмет не найден';
  if (SUBJECT_OPTIONAL.includes(collection) && item.subjectId && !hasSubject(item.subjectId)) errors.subjectId = 'Выбранный предмет не найден';
  if (collection === 'bookmarks' && item.fileId && !state.files.some((f) => f.id === item.fileId)) errors.url = 'Выбранный файл не найден';
  if (collection === 'files' && item.homeworkId && !state.homework.some((h) => h.id === item.homeworkId)) errors.homeworkId = 'Задание не найдено';
  if (collection === 'subjects') {
    const name = item.name.toLowerCase();
    if (state.subjects.some((s) => s.id !== item.id && s.name.toLowerCase() === name)) errors.name = 'Такой предмет уже есть';
  }
  return errors;
}

/**
 * Хранилище приложения (без привязки к React — поэтому его легко тестировать).
 * Все методы изменения возвращают { ok, ... } и никогда не бросают исключения наружу.
 */
export function createAppStore({ initial = emptyState(), persister = null, blobs = null, notice = null } = {}) {
  let state = initial;
  let status = { persistError: null, notice };
  const listeners = new Set();
  const emit = () => listeners.forEach((l) => l());

  const setStatus = (patch) => {
    const next = { ...status, ...patch };
    if (next.persistError === status.persistError && next.notice === status.notice) return;
    status = next;
    emit();
  };

  function collectGarbage(prev, next) {
    if (!blobs || prev.files === next.files) return;
    const alive = new Set(next.files.map((f) => f.id));
    for (const f of prev.files) {
      if (!alive.has(f.id)) Promise.resolve(blobs.remove(f.id)).catch(() => {});
    }
  }

  function dispatch(action, { persist = true } = {}) {
    const prev = state;
    const next = reducer(prev, action);
    if (next === prev) return false;
    state = next;
    emit();
    if (persist && persister) persister.schedule(next);
    collectGarbage(prev, next);
    return true;
  }

  const api = {
    getState: () => state,
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setPersistError: (message) => setStatus({ persistError: message }),
    dismissNotice: () => setStatus({ notice: null }),
    setNotice: (message) => setStatus({ notice: message }),
    flush: () => persister?.flush(),

    /** Создаёт или обновляет запись. input без id — новая запись. */
    save(collection, input) {
      const list = state[collection];
      if (!Array.isArray(list)) return { ok: false, errors: { _: 'Неизвестный раздел' } };
      const existing = input && input.id ? list.find((x) => x.id === input.id) : null;
      const now = Date.now();
      const draft = {
        ...(existing || {}),
        ...input,
        id: existing ? existing.id : input.id || newId(),
        createdAt: existing ? existing.createdAt : now,
      };
      if (collection === 'notes') draft.updatedAt = now;
      if (collection === 'homework') {
        draft.completedAt = draft.status === 'done' ? (existing && existing.status === 'done' && existing.completedAt) || now : null;
      }
      if (collection === 'debts') {
        draft.closedAt = draft.status === 'closed' ? (existing && existing.status === 'closed' && existing.closedAt) || now : null;
      }
      const res = validateEntity(collection, draft);
      if (!res.ok) return res;
      const refErrors = checkRefs(state, collection, res.data);
      if (Object.keys(refErrors).length) return { ok: false, errors: refErrors };
      dispatch({ type: 'upsert', collection, item: res.data });
      return { ok: true, item: res.data };
    },

    remove(collection, id) {
      return { ok: dispatch({ type: 'remove', collection, id }) };
    },

    setHomeworkStatus(id, status) {
      const hw = state.homework.find((h) => h.id === id);
      if (!hw) return { ok: false, errors: { _: 'Задание не найдено' } };
      return api.save('homework', { ...hw, status });
    },

    setDebtStatus(id, status) {
      const debt = state.debts.find((d) => d.id === id);
      if (!debt) return { ok: false, errors: { _: 'Задолженность не найдена' } };
      return api.save('debts', { ...debt, status });
    },

    addDebtComment(id, text) {
      const debt = state.debts.find((d) => d.id === id);
      if (!debt) return { ok: false, errors: { _: 'Задолженность не найдена' } };
      const comment = { id: newId(), text: String(text ?? ''), createdAt: Date.now() };
      return api.save('debts', { ...debt, comments: [...debt.comments, comment] });
    },

    removeDebtComment(id, commentId) {
      const debt = state.debts.find((d) => d.id === id);
      if (!debt) return { ok: false, errors: { _: 'Задолженность не найдена' } };
      return api.save('debts', { ...debt, comments: debt.comments.filter((c) => c.id !== commentId) });
    },

    updateProfile(patch) {
      const res = validateWith(profileSchema, { ...state.profile, ...patch });
      if (!res.ok) return res;
      dispatch({ type: 'setProfile', profile: res.data });
      return res;
    },

    updateSettings(patch) {
      const res = validateWith(settingsSchema, { ...state.settings, ...patch });
      if (!res.ok) return res;
      dispatch({ type: 'setSettings', settings: res.data });
      return res;
    },

    /** Загружает файл: сначала байты в IndexedDB, потом запись в состояние. */
    async addFile(file, meta = {}) {
      if (!file || typeof file.size !== 'number') return { ok: false, error: 'Файл не выбран' };
      const name = file.name || 'Без названия';
      if (file.size === 0) return { ok: false, error: `Файл «${name}» пустой` };
      if (file.size > MAX_FILE_SIZE) return { ok: false, error: `Файл «${name}» больше ${Math.round(MAX_FILE_SIZE / 1048576)} МБ` };
      if (!blobs) return { ok: false, error: 'Хранилище файлов недоступно' };
      const draft = {
        id: newId(),
        subjectId: meta.subjectId || null,
        homeworkId: meta.homeworkId || null,
        name,
        size: file.size,
        mime: file.type || '',
        createdAt: Date.now(),
      };
      const res = validateEntity('files', draft);
      if (!res.ok) return { ok: false, error: Object.values(res.errors)[0] };
      const refErrors = checkRefs(state, 'files', res.data);
      if (Object.keys(refErrors).length) return { ok: false, error: Object.values(refErrors)[0] };
      try {
        // запись-владелец (например, задание) должна уже быть на сервере, прежде чем грузить к ней файл
        if (persister && typeof persister.flush === 'function') {
          const synced = await persister.flush();
          if (synced === false) return { ok: false, error: 'Нет связи с сервером — файл не загружен' };
        }
        await blobs.put(res.data.id, file, res.data);
      } catch (e) {
        return { ok: false, error: (e && e.message) || 'Не удалось сохранить файл' };
      }
      // пока писали байты, запись-владелец могла исчезнуть
      if (res.data.homeworkId && !state.homework.some((h) => h.id === res.data.homeworkId)) {
        Promise.resolve(blobs.remove(res.data.id)).catch(() => {});
        return { ok: false, error: 'Задание было удалено' };
      }
      dispatch({ type: 'upsert', collection: 'files', item: res.data });
      return { ok: true, item: res.data };
    },

    async getFileBlob(id) {
      if (!blobs) return null;
      try {
        return (await blobs.get(id)) || null;
      } catch {
        return null;
      }
    },

    exportData() {
      return JSON.stringify({ app: 'student-os', version: STATE_VERSION, exportedAt: new Date().toISOString(), data: state }, null, 2);
    },

    /** Заменяет все данные содержимым резервной копии. Файлы в копию не входят. */
    importData(text) {
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return { ok: false, error: 'Это не файл резервной копии Student OS (не удалось прочитать)' };
      }
      const raw = parsed && typeof parsed === 'object' && parsed.app === 'student-os' && parsed.data ? parsed.data : parsed;
      const { state: clean, dropped, valid } = sanitizeState(raw);
      if (!valid) return { ok: false, error: 'В файле нет данных Student OS' };
      let lostBookmarks = 0;
      const bookmarks = [];
      for (const b of clean.bookmarks) {
        if (!b.url) lostBookmarks += 1;
        else bookmarks.push(b.fileId ? { ...b, fileId: null } : b);
      }
      dispatch({ type: 'replace', state: { ...clean, files: [], bookmarks } });
      return { ok: true, dropped: dropped + lostBookmarks };
    },

    replaceAll(next) {
      dispatch({ type: 'replace', state: next });
    },

    /** Состояние пришло из другой вкладки — применяем, но не пишем обратно. */
    applyExternal(next) {
      dispatch({ type: 'replace', state: next }, { persist: false });
    },

    resetAll() {
      dispatch({ type: 'replace', state: emptyState() });
    },
  };
  return api;
}

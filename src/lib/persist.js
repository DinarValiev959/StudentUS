import { STORAGE_KEY } from './constants.js';
import { emptyState, sanitizeState } from './schema.js';

const memoryStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
  };
};

export function getDefaultStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probe = '__studentos_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return window.localStorage;
    }
  } catch {
    /* приватный режим / запрещено — работаем в памяти */
  }
  return memoryStorage();
}

/** Читает состояние. Повреждённые данные не теряются: копия кладётся в ключ ".corrupt". */
export function loadFromStorage(storage = getDefaultStorage()) {
  let raw = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { state: emptyState(), dropped: 0, recovered: false, error: 'Не удалось прочитать сохранённые данные' };
  }
  if (raw === null) return { state: emptyState(), dropped: 0, recovered: false, error: null };
  try {
    const parsed = JSON.parse(raw);
    const { state, dropped, valid } = sanitizeState(parsed);
    if (!valid) throw new Error('bad shape');
    return { state, dropped, recovered: dropped > 0, error: null };
  } catch {
    try {
      storage.setItem(`${STORAGE_KEY}.corrupt`, raw);
    } catch {
      /* ничего: копию сделать не удалось */
    }
    return {
      state: emptyState(),
      dropped: 0,
      recovered: true,
      error: 'Сохранённые данные оказались повреждены. Копия сохранена, приложение начато с чистого листа.',
    };
  }
}

export function serializeState(state) {
  return JSON.stringify(state);
}

/** Отложенная запись (debounce), чтобы не писать на каждое нажатие клавиши. */
export function createPersister(storage = getDefaultStorage(), { onError, delay = 150 } = {}) {
  let timer = null;
  let pending = null;
  const write = () => {
    timer = null;
    if (pending === null) return;
    const data = pending;
    pending = null;
    try {
      storage.setItem(STORAGE_KEY, serializeState(data));
      onError?.(null);
    } catch (e) {
      const quota = e && (e.name === 'QuotaExceededError' || e.code === 22);
      onError?.(quota ? 'Не удалось сохранить: память браузера переполнена' : 'Не удалось сохранить данные');
    }
  };
  return {
    schedule(state) {
      pending = state;
      if (timer === null) timer = setTimeout(write, delay);
    },
    flush() {
      if (timer !== null) clearTimeout(timer);
      write();
    },
    storageKey: STORAGE_KEY,
  };
}

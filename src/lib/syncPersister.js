import { diffStates } from './diff.js';

function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

/**
 * Отправляет изменения на сервер. Интерфейс тот же, что у локального сохранения: schedule(state) и flush().
 *  - изменения собираются (debounce) и уходят одной пачкой;
 *  - если сервер недоступен — повторяет с паузой, данные не теряются, пока вкладка открыта;
 *  - если сервер ОТКЛОНИЛ изменения (ошибка 4xx) — вызывает onRejected, и приложение перезагружает данные с сервера.
 */
export function createSyncPersister({ api, base, onStatus = () => {}, onRejected = () => {}, onRemote = () => {}, debounceMs = 300, retryMs = 4000, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let confirmed = base; // то, что точно есть на сервере
  let latest = base; // то, что сейчас в приложении
  let timer = null;
  let retryTimer = null;
  let running = null;
  let stopped = false;

  const busy = () => timer !== null || running !== null || latest !== confirmed;

  async function drain() {
    clearTimer(timer);
    timer = null;
    while (!stopped) {
      const snapshot = latest;
      const payload = diffStates(confirmed, snapshot);
      if (!payload) {
        onStatus(null);
        return true;
      }
      try {
        await api.sync(payload);
        confirmed = snapshot;
        onStatus(null);
      } catch (e) {
        if (e.network) {
          onStatus('Нет связи с сервером. Изменения отправятся, как только связь появится.');
          clearTimer(retryTimer);
          retryTimer = setTimer(() => {
            retryTimer = null;
            run();
          }, retryMs);
          return false;
        }
        if (e.status === 401) return false; // выход обработает верхний уровень
        // сервер не принял — откатываемся к серверной версии
        onRejected(e.message);
        return false;
      }
    }
    return false;
  }

  function run() {
    if (!running) running = drain().finally(() => (running = null));
    return running;
  }

  return {
    schedule(state) {
      latest = state;
      clearTimer(timer);
      timer = setTimer(() => {
        timer = null;
        run();
      }, debounceMs);
    },
    /** Отправляет всё накопленное прямо сейчас. Возвращает true, если на сервере теперь актуальные данные. */
    async flush() {
      clearTimer(timer);
      timer = null;
      if (running) await running;
      return run();
    },
    /** Подтягивает свежие данные с сервера (с другого устройства), если у нас нет неотправленных правок. */
    async pull() {
      if (busy() || stopped) return false;
      let remote;
      try {
        remote = await api.getState();
      } catch {
        return false;
      }
      if (busy() || stopped) return false;
      if (stable(remote) === stable(confirmed)) return false;
      confirmed = remote;
      latest = remote;
      onRemote(remote);
      return true;
    },
    /** После отклонения: принять серверную версию как базу. */
    reset(state) {
      clearTimer(timer);
      timer = null;
      confirmed = state;
      latest = state;
    },
    stop() {
      stopped = true;
      clearTimer(timer);
      clearTimer(retryTimer);
    },
    isBusy: busy,
  };
}

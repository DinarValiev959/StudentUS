import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';

const Ctx = createContext(null);

export function StoreProvider({ store, children }) {
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error('StoreProvider не найден');
  return store;
}

/** Текущее состояние данных; компонент перерисуется при любом изменении. */
export function useAppState() {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export function useStatus() {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getStatus, store.getStatus);
}

/** «Сейчас» с автообновлением — чтобы «ещё 38 минут» и «Сегодня» не застывали. */
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [intervalMs]);
  return now;
}

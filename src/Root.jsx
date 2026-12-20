import { useCallback, useEffect, useRef, useState } from 'react';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import Auth from './pages/Auth.jsx';
import { Button } from './components/ui.jsx';
import { StoreProvider } from './store/StoreContext.jsx';
import { AuthProvider } from './store/AuthContext.jsx';
import { createApi, createServerBlobs, getToken, setToken } from './lib/api.js';
import { createSyncPersister } from './lib/syncPersister.js';
import { createAppStore } from './lib/store.js';

const PULL_EVERY_MS = 20000;

/** Собирает «сессию»: хранилище данных, привязанное к серверу, для вошедшего пользователя. */
function startSession(api, user, state) {
  let store = null;
  const persister = createSyncPersister({
    api,
    base: state,
    onStatus: (message) => store && store.setPersistError(message),
    onRemote: (remote) => store && store.applyExternal(remote),
    onRejected: async (message) => {
      // сервер не принял изменения — берём у него актуальные данные
      try {
        const fresh = await api.getState();
        persister.reset(fresh);
        store.applyExternal(fresh);
        store.setPersistError(null);
        store.setNotice(`Сервер не принял последнее изменение: ${message}. Данные обновлены с сервера.`);
      } catch {
        store.setPersistError('Не удалось синхронизироваться с сервером');
      }
    },
  });
  store = createAppStore({ initial: state, persister, blobs: createServerBlobs(api) });
  return { store, persister, user };
}

export default function Root() {
  const [phase, setPhase] = useState('loading'); // loading | anon | ready | offline
  const [session, setSession] = useState(null);
  const sessionRef = useRef(null);
  const apiRef = useRef(null);

  const open = useCallback(async (api, user) => {
    const state = await api.getState();
    const s = startSession(api, user, state);
    sessionRef.current = s;
    setSession(s);
    setPhase('ready');
  }, []);

  const close = useCallback(() => {
    sessionRef.current?.persister.stop();
    sessionRef.current = null;
    setSession(null);
    setToken(null);
    setPhase('anon');
  }, []);

  if (!apiRef.current) apiRef.current = createApi({ onUnauthorized: () => close() });
  const api = apiRef.current;

  const boot = useCallback(async () => {
    setPhase('loading');
    if (!getToken()) return setPhase('anon');
    try {
      const { user } = await api.me();
      await open(api, user);
    } catch (e) {
      if (e.status === 401) close();
      else setPhase('offline');
    }
  }, [api, open, close]);

  useEffect(() => {
    boot();
  }, [boot]);

  // Сохраняем при сворачивании/закрытии и подтягиваем изменения с других устройств.
  useEffect(() => {
    if (!session) return undefined;
    const { persister } = session;
    const onHide = () => persister.flush();
    const onVisible = () => {
      if (document.visibilityState === 'hidden') persister.flush();
      else persister.pull();
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisible);
    const id = setInterval(() => document.visibilityState === 'visible' && persister.pull(), PULL_EVERY_MS);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(id);
    };
  }, [session]);

  const submit = async (mode, form) => {
    try {
      const res = mode === 'register' ? await api.register(form.email, form.password, form.name) : await api.login(form.email, form.password);
      setToken(res.token);
      await open(api, res.user);
      return '';
    } catch (e) {
      setToken(null);
      return e.network ? 'Нет связи с сервером. Проверьте, что он запущен.' : e.message;
    }
  };

  const logout = async () => {
    const s = sessionRef.current;
    if (s) await s.persister.flush();
    try {
      await api.logout();
    } catch {
      /* сессия и так будет удалена локально */
    }
    close();
  };

  if (phase === 'loading') return <div className="splash">Загрузка…</div>;
  if (phase === 'offline') {
    return (
      <div className="splash">
        <div className="splash-box">
          <div>Не удаётся связаться с сервером</div>
          <Button variant="primary" onClick={boot}>Повторить</Button>
        </div>
      </div>
    );
  }
  if (phase === 'anon' || !session) return <Auth onSubmit={submit} />;
  return (
    <AuthProvider value={{ user: session.user, logout }}>
      <StoreProvider store={session.store}>
        <HashRouter>
          <App />
        </HashRouter>
      </StoreProvider>
    </AuthProvider>
  );
}

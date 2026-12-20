import { useEffect } from 'react';
import { useAppState, useStore } from '../store/StoreContext.jsx';
import { getReminders } from './reminders.js';

const KEY = 'studentos.notified';

function readNotified() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}
function writeNotified(set) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...set].slice(-300)));
  } catch {
    /* не критично */
  }
}

/** Системные уведомления браузера (пока приложение открыто). Каждое напоминание показывается один раз. */
export function useBrowserNotifications() {
  const store = useStore();
  const enabled = useAppState().settings.browserNotifications;

  useEffect(() => {
    if (!enabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') return undefined;
    const check = () => {
      const notified = readNotified();
      let changed = false;
      for (const r of getReminders(store.getState(), new Date())) {
        if (notified.has(r.key)) continue;
        try {
          new Notification(r.title, { body: r.text });
        } catch {
          /* некоторые браузеры запрещают конструктор — тогда будет только баннер в приложении */
        }
        notified.add(r.key);
        changed = true;
      }
      if (changed) writeNotified(notified);
    };
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, [enabled, store]);
}

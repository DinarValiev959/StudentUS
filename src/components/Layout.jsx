import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon } from './icons.jsx';
import { Banner } from './ui.jsx';
import { useStatus, useStore } from '../store/StoreContext.jsx';
import { useBrowserNotifications } from '../lib/useBrowserNotifications.js';

const TABS = [
  { to: '/', label: 'Главная', icon: 'home', end: true },
  { to: '/schedule', label: 'Расписание', icon: 'clock' },
  { to: '/homework', label: 'Задания', icon: 'check' },
  { to: '/calendar', label: 'Календарь', icon: 'calendar' },
];
const MORE_LINKS = [
  { to: '/subjects', label: 'Мои предметы', icon: 'graduation' },
  { to: '/debts', label: 'Задолженности', icon: 'alert' },
  { to: '/notes', label: 'Заметки', icon: 'note' },
  { to: '/bookmarks', label: 'Закладки', icon: 'bookmark' },
  { to: '/files', label: 'Файлы', icon: 'file' },
  { to: '/stats', label: 'Статистика', icon: 'chart' },
  { to: '/profile', label: 'Профиль и настройки', icon: 'settings' },
];
const MORE_PREFIXES = ['/more', ...MORE_LINKS.map((l) => l.to)];

export default function Layout() {
  const { pathname } = useLocation();
  const status = useStatus();
  const store = useStore();
  useBrowserNotifications();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const moreActive = MORE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Разделы">
        <div className="sidebar-brand">
          <span>
            <Icon name="tick" size={20} stroke={3} />
          </span>
          Student OS
        </div>
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}>
            <Icon name={t.icon} /> {t.label}
          </NavLink>
        ))}
        <div className="side-sep" />
        {MORE_LINKS.map((t) => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}>
            <Icon name={t.icon} /> {t.label}
          </NavLink>
        ))}
      </aside>

      <main className="main">
        <div className="page" style={{ paddingBottom: 0, paddingTop: status.persistError || status.notice ? 12 : 0, gap: 8 }}>
          {status.persistError ? <Banner tone="danger">{status.persistError}</Banner> : null}
          {status.notice ? <Banner tone="info" onClose={() => store.dismissNotice()}>{status.notice}</Banner> : null}
        </div>
        <Outlet />
      </main>

      <nav className="tabbar" aria-label="Основная навигация">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
            <Icon name={t.icon} />
            {t.label}
          </NavLink>
        ))}
        <NavLink to="/more" className={`tab${moreActive ? ' active' : ''}`} aria-current={moreActive ? 'page' : undefined}>
          <Icon name="more" />
          Ещё
        </NavLink>
      </nav>
    </div>
  );
}

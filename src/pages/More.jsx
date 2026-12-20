import { Link } from 'react-router-dom';
import { PageHeader, colorVars } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { useAppState } from '../store/StoreContext.jsx';
import { activeDebts } from '../lib/selectors.js';

export default function More() {
  const state = useAppState();
  const items = [
    { to: '/subjects', icon: 'graduation', title: 'Мои предметы', hint: `${state.subjects.length} шт.`, color: 'blue' },
    { to: '/debts', icon: 'alert', title: 'Задолженности', hint: `Текущих: ${activeDebts(state).length}`, color: 'red' },
    { to: '/notes', icon: 'note', title: 'Заметки', hint: `${state.notes.length} шт.`, color: 'yellow' },
    { to: '/bookmarks', icon: 'bookmark', title: 'Закладки', hint: `${state.bookmarks.length} шт.`, color: 'pink' },
    { to: '/files', icon: 'file', title: 'Файлы', hint: `${state.files.length} шт.`, color: 'teal' },
    { to: '/stats', icon: 'chart', title: 'Статистика', hint: 'Прогресс по учёбе', color: 'green' },
    { to: '/profile', icon: 'settings', title: 'Профиль и настройки', hint: state.profile.name || 'Данные студента', color: 'purple' },
  ];
  return (
    <div className="page">
      <PageHeader caption="Все разделы" title="Ещё" />
      <div className="menu-grid">
        {items.map((it) => (
          <Link key={it.to} to={it.to} className="menu-item">
            <div className="sq" style={colorVars(it.color)}><Icon name={it.icon} size={22} /></div>
            <div>
              <b>{it.title}</b>
              <br />
              <span className="small">{it.hint}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

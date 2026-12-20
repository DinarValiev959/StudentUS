import { useMemo, useState } from 'react';
import { Button, EmptyState, IconButton, PageHeader, Select } from '../components/ui.jsx';
import { NoteCard } from '../components/items.jsx';
import { NoteSheet } from '../components/forms.jsx';
import { useAppState } from '../store/StoreContext.jsx';

export default function Notes() {
  const state = useAppState();
  const [query, setQuery] = useState('');
  const [subjectId, setSubjectId] = useState('all');
  const [sheet, setSheet] = useState(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...state.notes]
      .filter((n) => (subjectId === 'all' ? true : subjectId === 'none' ? !n.subjectId : n.subjectId === subjectId))
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [state.notes, query, subjectId]);

  const options = [{ value: 'all', label: 'Все предметы' }, { value: 'none', label: 'Без предмета' }, ...state.subjects.map((s) => ({ value: s.id, label: s.name }))];

  return (
    <div className="page">
      <PageHeader caption={`Всего: ${state.notes.length}`} title="Заметки" back="/more" actions={<IconButton icon="plus" label="Новая заметка" variant="primary" onClick={() => setSheet({})} />} />

      {state.notes.length > 0 ? (
        <div className="filters">
          <input className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по заметкам" aria-label="Поиск по заметкам" style={{ flex: '2 1 200px' }} />
          <Select label="Предмет" value={subjectId} onChange={setSubjectId} options={options} />
        </div>
      ) : null}

      {list.length ? (
        <div className="stack">
          {list.map((n) => (
            <NoteCard key={n.id} note={n} onOpen={() => setSheet({ note: n })} />
          ))}
        </div>
      ) : state.notes.length ? (
        <EmptyState icon="search" title="Ничего не найдено" text="Измените запрос или фильтр." />
      ) : (
        <EmptyState icon="note" title="Заметок пока нет" text="Записывайте мысли, конспекты и напоминания — их можно привязать к предметам." action={<Button onClick={() => setSheet({})}>Создать заметку</Button>} />
      )}

      {sheet ? <NoteSheet note={sheet.note} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

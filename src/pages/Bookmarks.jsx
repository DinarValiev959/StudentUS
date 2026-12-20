import { useState } from 'react';
import { Button, EmptyState, IconButton, PageHeader } from '../components/ui.jsx';
import { BookmarkRow } from '../components/items.jsx';
import { BookmarkSheet } from '../components/forms.jsx';
import { useAppState } from '../store/StoreContext.jsx';

export default function Bookmarks() {
  const state = useAppState();
  const [sheet, setSheet] = useState(null);

  const groups = [
    ...state.subjects.map((s) => ({ key: s.id, title: s.name, items: state.bookmarks.filter((b) => b.subjectId === s.id) })),
    { key: 'none', title: 'Без предмета', items: state.bookmarks.filter((b) => !b.subjectId) },
  ].filter((g) => g.items.length);

  return (
    <div className="page">
      <PageHeader caption={`Всего: ${state.bookmarks.length}`} title="Закладки" back="/more" actions={<IconButton icon="plus" label="Новая закладка" variant="primary" onClick={() => setSheet({})} />} />

      {groups.length ? (
        groups.map((g) => (
          <section key={g.key} className="stack" style={{ gap: 6 }}>
            <div className="section-title"><h2>{g.title}</h2></div>
            <div className="card flush">
              {g.items.map((b) => (
                <BookmarkRow key={b.id} bookmark={b} onEdit={() => setSheet({ bookmark: b })} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <EmptyState icon="bookmark" title="Закладок пока нет" text="Сохраняйте полезные ссылки и документы, чтобы быстро находить их." action={<Button onClick={() => setSheet({})}>Добавить закладку</Button>} />
      )}

      {sheet ? <BookmarkSheet bookmark={sheet.bookmark} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

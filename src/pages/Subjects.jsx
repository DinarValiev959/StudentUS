import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, EmptyState, IconButton, PageHeader, SubjectTile } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { SubjectSheet } from '../components/forms.jsx';
import { useAppState } from '../store/StoreContext.jsx';
import { plural } from '../lib/dates.js';

export default function Subjects() {
  const state = useAppState();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(false);

  return (
    <div className="page">
      <PageHeader caption={`Всего: ${state.subjects.length}`} title="Мои предметы" back="/more" actions={<IconButton icon="plus" label="Добавить предмет" variant="primary" onClick={() => setSheet(true)} />} />

      {state.subjects.length === 0 ? (
        <EmptyState icon="graduation" title="Предметов пока нет" text="Добавьте дисциплины, которые изучаете в этом семестре." action={<Button onClick={() => setSheet(true)}>Добавить предмет</Button>} />
      ) : (
        <div className="card flush">
          {state.subjects.map((s) => {
            const open = state.homework.filter((h) => h.subjectId === s.id && h.status !== 'done').length;
            const debts = state.debts.filter((d) => d.subjectId === s.id && d.status !== 'closed').length;
            return (
              <Link key={s.id} to={`/subjects/${s.id}`} className="row">
                <SubjectTile color={s.color}>{s.name.charAt(0).toUpperCase()}</SubjectTile>
                <div className="grow">
                  <div className="row-title">{s.name}</div>
                  <div className="row-sub">
                    {[s.teacher, open ? `${open} ${plural(open, 'задание', 'задания', 'заданий')}` : '', debts ? `${debts} ${plural(debts, 'долг', 'долга', 'долгов')}` : ''].filter(Boolean).join(' · ') || 'Нет заданий'}
                  </div>
                </div>
                <Icon name="right" size={20} />
              </Link>
            );
          })}
        </div>
      )}

      {sheet ? <SubjectSheet onClose={(saved) => { setSheet(false); if (saved) navigate(`/subjects/${saved.id}`); }} /> : null}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Chips, EmptyState, IconButton, PageHeader, Select } from '../components/ui.jsx';
import { HomeworkRow } from '../components/items.jsx';
import { HomeworkSheet } from '../components/forms.jsx';
import { useAppState, useNow } from '../store/StoreContext.jsx';
import { TERMS, filterHomework, sortHomework } from '../lib/selectors.js';
import { HW_STATUS } from '../lib/constants.js';

const STATUS_OPTIONS = [{ value: 'all', label: 'Все' }, ...Object.entries(HW_STATUS).map(([value, label]) => ({ value, label }))];

export default function Homework() {
  const state = useAppState();
  const now = useNow();
  const [status, setStatus] = useState('all');
  const [subjectId, setSubjectId] = useState('all');
  const [term, setTerm] = useState('all');
  const [sheet, setSheet] = useState(null);

  const minuteKey = Math.floor(now.getTime() / 60000);
  const list = useMemo(
    () => sortHomework(filterHomework(state.homework, { status, subjectId, term }, now)),
    // пересчёт раз в минуту — чтобы «просрочено» обновлялось
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.homework, status, subjectId, term, minuteKey],
  );
  const open = state.homework.filter((h) => h.status !== 'done').length;
  const filtered = status !== 'all' || subjectId !== 'all' || term !== 'all';
  const noSubjects = state.subjects.length === 0;

  const subjectOptions = [{ value: 'all', label: 'Все предметы' }, ...state.subjects.map((s) => ({ value: s.id, label: s.name }))];
  const termOptions = Object.entries(TERMS).map(([value, label]) => ({ value, label }));

  return (
    <div className="page">
      <PageHeader
        caption={`${open} не выполнено`}
        title="Задания"
        actions={!noSubjects ? <IconButton icon="plus" label="Добавить задание" variant="primary" onClick={() => setSheet({})} /> : null}
      />

      {noSubjects ? (
        <EmptyState
          icon="graduation"
          title="Сначала добавьте предмет"
          text="Каждое задание относится к учебной дисциплине."
          action={<Link to="/subjects" className="btn">Перейти к предметам</Link>}
        />
      ) : (
        <>
          <Chips label="Статус" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
          <div className="filters">
            <Select label="Предмет" value={subjectId} onChange={setSubjectId} options={subjectOptions} />
            <Select label="Срок" value={term} onChange={setTerm} options={termOptions} />
          </div>

          {list.length ? (
            <div className="stack">
              {list.map((h) => (
                <HomeworkRow key={h.id} hw={h} now={now} onOpen={() => setSheet({ homework: h })} />
              ))}
            </div>
          ) : filtered ? (
            <EmptyState
              icon="search"
              title="Ничего не найдено"
              text="Попробуйте убрать часть фильтров."
              action={<Button variant="ghost" onClick={() => { setStatus('all'); setSubjectId('all'); setTerm('all'); }}>Сбросить фильтры</Button>}
            />
          ) : (
            <EmptyState icon="check" title="Заданий пока нет" text="Добавьте первое домашнее задание." action={<Button onClick={() => setSheet({})}>Добавить задание</Button>} />
          )}
          {list.length ? <Button block onClick={() => setSheet({})}>Добавить задание</Button> : null}
        </>
      )}

      {sheet ? <HomeworkSheet homework={sheet.homework} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

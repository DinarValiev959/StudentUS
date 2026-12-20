import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EmptyState, IconButton, PageHeader, useConfirm, useToast } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { BookmarkRow, DebtCard, FileRow, HomeworkRow, LessonRow, NoteCard } from '../components/items.jsx';
import { BookmarkSheet, DebtSheet, HomeworkSheet, LessonSheet, NoteSheet, SubjectSheet } from '../components/forms.jsx';
import { useAppState, useNow, useStore } from '../store/StoreContext.jsx';
import { activeDebts, byId, closedDebts, sortHomework, sortLessons } from '../lib/selectors.js';
import { WEEKDAYS_FULL } from '../lib/dates.js';
import { FILE_ACCEPT } from '../lib/files.js';

function Section({ title, action, children }) {
  return (
    <section className="stack" style={{ gap: 6 }}>
      <div className="section-title">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function SubjectPage() {
  const { id } = useParams();
  const state = useAppState();
  const store = useStore();
  const now = useNow();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef(null);
  const subject = byId(state.subjects, id);

  if (!subject) {
    return (
      <div className="page">
        <PageHeader title="Предмет" back="/subjects" />
        <EmptyState icon="graduation" title="Предмет не найден" text="Возможно, он был удалён." action={<Link to="/subjects" className="btn">К списку предметов</Link>} />
      </div>
    );
  }

  const lessons = sortLessons(state.lessons.filter((l) => l.subjectId === id)).sort((a, b) => a.weekday - b.weekday);
  const homework = sortHomework(state.homework.filter((h) => h.subjectId === id));
  const active = activeDebts({ debts: state.debts.filter((d) => d.subjectId === id) });
  const closed = closedDebts({ debts: state.debts.filter((d) => d.subjectId === id) });
  const materials = state.files.filter((f) => f.subjectId === id && !f.homeworkId);
  const notes = state.notes.filter((n) => n.subjectId === id);
  const bookmarks = state.bookmarks.filter((b) => b.subjectId === id);

  const upload = async (e) => {
    const picked = [...e.target.files];
    e.target.value = '';
    if (!picked.length) return;
    setBusy(true);
    const errors = [];
    for (const f of picked) {
      const r = await store.addFile(f, { subjectId: id });
      if (!r.ok) errors.push(r.error);
    }
    setBusy(false);
    toast(errors.length ? errors.join('; ') : `Загружено файлов: ${picked.length}`);
  };
  const removeFile = async (f) => {
    if (await confirm({ title: 'Удалить файл?', text: f.name })) store.remove('files', f.id);
  };

  return (
    <div className="page">
      <PageHeader
        caption="Предмет"
        title={subject.name}
        back="/subjects"
        actions={<IconButton icon="edit" label="Редактировать предмет" onClick={() => setSheet({ type: 'subject' })} />}
      />

      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, '--c-dot': 'var(--primary)' }}>
        <div className="sq" style={{ '--c-bg': 'var(--primary-tint)', '--c-fg': 'var(--primary)' }}><Icon name="user" size={22} /></div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row-title">{subject.teacher || 'Преподаватель не указан'}</div>
          {subject.teacherContacts ? <div className="row-sub">{subject.teacherContacts}</div> : <div className="row-sub">Контакты можно добавить в настройках предмета</div>}
        </div>
      </div>

      <Section title="Расписание" action={<button type="button" className="link-btn" onClick={() => setSheet({ type: 'lesson', defaults: { subjectId: id } })}>Добавить</button>}>
        {lessons.length ? (
          <div className="card flush">
            {lessons.map((l) => (
              <LessonRow key={l.id} lesson={{ ...l }} subject={subject} showWeekday onClick={() => setSheet({ type: 'lesson', item: l })} />
            ))}
          </div>
        ) : (
          <div className="card muted small">Занятий по этому предмету пока нет.</div>
        )}
        {lessons.length ? <div className="small muted" style={{ padding: '0 4px' }}>{[...new Set(lessons.map((l) => WEEKDAYS_FULL[l.weekday - 1]))].join(', ')}</div> : null}
      </Section>

      <Section title="Домашние задания" action={<button type="button" className="link-btn" onClick={() => setSheet({ type: 'hw', defaults: { subjectId: id } })}>Добавить</button>}>
        {homework.length ? (
          <div className="stack">
            {homework.map((h) => (
              <HomeworkRow key={h.id} hw={h} now={now} showSubject={false} onOpen={() => setSheet({ type: 'hw', item: h })} />
            ))}
          </div>
        ) : (
          <div className="card muted small">Заданий по предмету нет.</div>
        )}
      </Section>

      <Section title="Задолженности" action={<Link to="/debts" className="link-btn">Все долги</Link>}>
        {active.length || closed.length ? (
          <div className="stack">
            {active.map((d) => (
              <DebtCard key={d.id} debt={d} now={now} onEdit={() => setSheet({ type: 'debt', item: d })} />
            ))}
            {closed.length ? <div className="small muted" style={{ padding: '0 4px' }}>Закрытых долгов: {closed.length}</div> : null}
          </div>
        ) : (
          <div className="card muted small">Долгов по предмету нет.</div>
        )}
      </Section>

      <Section
        title="Лекции и материалы"
        action={
          <button type="button" className="link-btn" disabled={busy} onClick={() => fileInput.current?.click()}>
            {busy ? 'Загрузка…' : 'Загрузить'}
          </button>
        }
      >
        <input ref={fileInput} type="file" multiple accept={FILE_ACCEPT} hidden onChange={upload} />
        {materials.length ? (
          <div className="card flush">
            {materials.map((f) => (
              <FileRow key={f.id} file={f} showSubject={false} onDelete={removeFile} />
            ))}
          </div>
        ) : (
          <div className="card muted small">Загрузите конспекты, лекции и презентации (PDF, DOCX, PPTX).</div>
        )}
      </Section>

      <Section title="Заметки" action={<button type="button" className="link-btn" onClick={() => setSheet({ type: 'note', defaults: { subjectId: id } })}>Добавить</button>}>
        {notes.length ? <div className="stack">{notes.map((n) => <NoteCard key={n.id} note={n} onOpen={() => setSheet({ type: 'note', item: n })} />)}</div> : <div className="card muted small">Заметок нет.</div>}
      </Section>

      <Section title="Закладки" action={<button type="button" className="link-btn" onClick={() => setSheet({ type: 'bookmark', defaults: { subjectId: id } })}>Добавить</button>}>
        {bookmarks.length ? (
          <div className="card flush">
            {bookmarks.map((b) => (
              <BookmarkRow key={b.id} bookmark={b} onEdit={() => setSheet({ type: 'bookmark', item: b })} />
            ))}
          </div>
        ) : (
          <div className="card muted small">Закладок нет.</div>
        )}
      </Section>

      {sheet?.type === 'subject' ? <SubjectSheet subject={subject} onClose={() => setSheet(null)} onDeleted={() => navigate('/subjects')} /> : null}
      {sheet?.type === 'lesson' ? <LessonSheet lesson={sheet.item} defaults={sheet.defaults} onClose={() => setSheet(null)} /> : null}
      {sheet?.type === 'hw' ? <HomeworkSheet homework={sheet.item} defaults={sheet.defaults} onClose={() => setSheet(null)} /> : null}
      {sheet?.type === 'debt' ? <DebtSheet debt={sheet.item} onClose={() => setSheet(null)} /> : null}
      {sheet?.type === 'note' ? <NoteSheet note={sheet.item} defaults={sheet.defaults} onClose={() => setSheet(null)} /> : null}
      {sheet?.type === 'bookmark' ? <BookmarkSheet bookmark={sheet.item} defaults={sheet.defaults} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

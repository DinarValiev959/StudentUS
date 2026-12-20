import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, CheckCircle, SubjectTile, colorVars, useConfirm, useToast } from './ui.jsx';
import { Icon } from './icons.jsx';
import { useAppState, useStore } from '../store/StoreContext.jsx';
import { DEBT_STATUS, DEBT_TYPES, HW_STATUS } from '../lib/constants.js';
import { daysBetween, formatShort, relativeDay, toDateStr } from '../lib/dates.js';
import { isOverdue, subjectById } from '../lib/selectors.js';
import { downloadStoredFile, formatSize, hostOf } from '../lib/files.js';

const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const NEXT_STATUS = { pending: 'in_progress', in_progress: 'done', done: 'pending' };
const STATUS_TONE = { pending: undefined, in_progress: 'info', done: 'ok' };

export function dueLabel(dueDate, dueTime, today) {
  const rel = relativeDay(dueDate, today);
  return dueTime ? `${rel}, ${dueTime}` : rel;
}

// ---------- занятие ----------
export function LessonRow({ lesson, subject, highlight, onClick, showWeekday }) {
  const teacher = lesson.teacher || subject?.teacher;
  const sub = [showWeekday ? WEEKDAY_SHORT[lesson.weekday - 1] : '', teacher, lesson.room ? `ауд. ${lesson.room}` : ''].filter(Boolean).join(' · ');
  const body = (
    <>
      <SubjectTile color={subject?.color}>{lesson.pair}</SubjectTile>
      <div className="grow">
        <div className="row-title">{subject?.name ?? 'Предмет удалён'}</div>
        {sub ? <div className="row-sub">{sub}</div> : null}
      </div>
      <div className="small bold muted" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
        {lesson.start}
        <br />
        {lesson.end}
      </div>
    </>
  );
  const style = highlight ? { background: 'var(--primary-tint)' } : undefined;
  return onClick ? (
    <button type="button" className="row" style={style} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="row" style={style}>
      {body}
    </div>
  );
}

// ---------- домашнее задание ----------
export function HomeworkRow({ hw, now, onOpen, showSubject = true }) {
  const store = useStore();
  const state = useAppState();
  const toast = useToast();
  const subject = subjectById(state, hw.subjectId);
  const done = hw.status === 'done';
  const overdue = isOverdue(hw, now.getTime());
  const files = state.files.filter((f) => f.homeworkId === hw.id).length;
  const today = toDateStr(now);

  const setStatus = (status) => {
    const res = store.setHomeworkStatus(hw.id, status);
    if (!res.ok) toast('Не удалось изменить статус');
  };

  return (
    <article className="card" style={{ display: 'flex', gap: 12, padding: '14px 16px' }}>
      <CheckCircle checked={done} label={done ? `Вернуть в работу: ${hw.title}` : `Отметить выполненным: ${hw.title}`} onChange={(v) => setStatus(v ? 'done' : 'pending')} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <button type="button" className="plain-btn row-title" style={done ? { color: 'var(--muted)', textDecoration: 'line-through' } : undefined} onClick={onOpen}>
            {hw.title}
          </button>
          <button
            type="button"
            className={`badge status-btn${STATUS_TONE[hw.status] ? ` b-${STATUS_TONE[hw.status]}` : ''}`}
            onClick={() => setStatus(NEXT_STATUS[hw.status])}
            aria-label={`Статус: ${HW_STATUS[hw.status]}. Нажмите, чтобы сменить`}
          >
            {HW_STATUS[hw.status]}
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 }} className="small muted">
          {showSubject && subject ? <Badge color={subject.color}>{subject.name}</Badge> : null}
          {overdue ? <Badge tone="danger">Просрочено</Badge> : null}
          <span>{done && hw.completedAt ? `сдано ${formatShort(toDateStr(new Date(hw.completedAt)))}` : dueLabel(hw.dueDate, hw.dueTime, today)}</span>
          {files ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Icon name="clip" size={14} /> {files}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

// ---------- задолженность ----------
export function DebtCard({ debt, now, onEdit }) {
  const store = useStore();
  const state = useAppState();
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const subject = subjectById(state, debt.subjectId);
  const today = toDateStr(now);
  const overdue = debt.status !== 'closed' && debt.dueDate && daysBetween(today, debt.dueDate) < 0;
  const tone = { open: 'danger', in_progress: 'warn', closed: 'ok' }[debt.status];

  const setStatus = (s) => {
    if (!store.setDebtStatus(debt.id, s).ok) toast('Не удалось изменить статус');
  };
  const addComment = (e) => {
    e.preventDefault();
    const res = store.addDebtComment(debt.id, draft);
    if (!res.ok) return setError(res.errors?.comments || 'Введите комментарий');
    setDraft('');
    setError('');
  };
  const removeComment = async (id) => {
    if (await confirm({ title: 'Удалить комментарий?' })) store.removeDebtComment(debt.id, id);
  };

  return (
    <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <Badge>{DEBT_TYPES[debt.type]}</Badge>
        <Badge tone={tone}>{DEBT_STATUS[debt.status]}</Badge>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ fontSize: 17, fontWeight: 800 }}>{subject?.name ?? 'Предмет удалён'}</h3>
          {debt.teacher ? <div className="row-sub">{debt.teacher}</div> : null}
        </div>
        <button type="button" className="icon-btn flat" aria-label="Редактировать" style={{ marginTop: -6, marginRight: -8 }} onClick={onEdit}>
          <Icon name="edit" size={20} />
        </button>
      </div>
      {debt.reason ? <div className="small" style={{ overflowWrap: 'anywhere' }}>Причина: {debt.reason}</div> : null}
      <div className="small bold muted" style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        {debt.status === 'closed' && debt.closedAt ? (
          <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}><Icon name="tick" size={16} /> Закрыта {formatShort(toDateStr(new Date(debt.closedAt)))}</span>
        ) : debt.dueDate ? (
          <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center', color: overdue ? 'var(--danger)' : undefined }}>
            <Icon name="calendar" size={16} /> {overdue ? 'Срок прошёл: ' : 'Закрыть до '}
            {formatShort(debt.dueDate)}
          </span>
        ) : (
          <span>Срок не указан</span>
        )}
        <button type="button" className="plain-btn small bold muted" onClick={() => setOpen((v) => !v)} aria-expanded={open} style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
          <Icon name="note" size={16} /> Комментарии: {debt.comments.length}
        </button>
      </div>

      {open ? (
        <div className="stack" style={{ gap: 8 }}>
          {debt.comments.map((c) => (
            <div className="comment" key={c.id}>
              <div className="grow">
                {c.text}
                <div className="muted small">{formatShort(toDateStr(new Date(c.createdAt)))}</div>
              </div>
              <button type="button" className="icon-btn flat" style={{ width: 32, height: 32 }} aria-label="Удалить комментарий" onClick={() => removeComment(c.id)}>
                <Icon name="x" size={16} />
              </button>
            </div>
          ))}
          <form onSubmit={addComment} style={{ display: 'flex', gap: 8 }}>
            <input className="input" value={draft} onChange={(e) => { setDraft(e.target.value); setError(''); }} placeholder="Новый комментарий" aria-label="Новый комментарий" maxLength={1000} />
            <Button type="submit" size="sm" variant="soft">Добавить</Button>
          </form>
          {error ? <div className="form-error">{error}</div> : null}
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {debt.status === 'open' ? (
          <>
            <Button size="sm" variant="soft" onClick={() => setStatus('in_progress')}>Начал закрывать</Button>
            <Button size="sm" onClick={() => setStatus('closed')}>Закрыта</Button>
          </>
        ) : null}
        {debt.status === 'in_progress' ? (
          <>
            <Button size="sm" onClick={() => setStatus('closed')}>Закрыта</Button>
            <Button size="sm" variant="ghost" onClick={() => setStatus('open')}>Не закрыта</Button>
          </>
        ) : null}
        {debt.status === 'closed' ? <Button size="sm" variant="ghost" onClick={() => setStatus('open')}>Вернуть в работу</Button> : null}
      </div>
    </article>
  );
}

// ---------- заметка ----------
export function NoteCard({ note, onOpen }) {
  const state = useAppState();
  const subject = subjectById(state, note.subjectId);
  return (
    <button type="button" className="card plain-btn" style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }} onClick={onOpen}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
        <span className="row-title" style={{ fontSize: 16 }}>{note.title || 'Без заголовка'}</span>
        {subject ? <Badge color={subject.color}>{subject.name}</Badge> : null}
      </div>
      {note.body ? <div className="note-body clamp">{note.body}</div> : null}
      <div className="small muted">{formatShort(toDateStr(new Date(note.updatedAt)))}</div>
    </button>
  );
}

// ---------- файл ----------
export function FileRow({ file, onDelete, showSubject = true }) {
  const store = useStore();
  const state = useAppState();
  const toast = useToast();
  const subject = subjectById(state, file.subjectId);
  const hw = file.homeworkId ? state.homework.find((h) => h.id === file.homeworkId) : null;
  const open = async () => {
    if (!(await downloadStoredFile(store, file))) toast('Не удалось открыть файл — его нет в хранилище браузера');
  };
  return (
    <div className="row">
      <div className="sq" style={colorVars(subject?.color)}><Icon name="file" size={22} /></div>
      <div className="grow">
        <div className="row-title">{file.name}</div>
        <div className="row-sub" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>{formatSize(file.size)}</span>
          {showSubject && subject ? <Badge color={subject.color}>{subject.name}</Badge> : null}
          {hw ? <span>к заданию «{hw.title}»</span> : null}
        </div>
      </div>
      <button type="button" className="icon-btn flat" aria-label={`Скачать ${file.name}`} onClick={open}>
        <Icon name="download" size={20} />
      </button>
      {onDelete ? (
        <button type="button" className="icon-btn flat" aria-label={`Удалить ${file.name}`} onClick={() => onDelete(file)}>
          <Icon name="trash" size={20} />
        </button>
      ) : null}
    </div>
  );
}

// ---------- закладка ----------
export function BookmarkRow({ bookmark, onEdit }) {
  const store = useStore();
  const state = useAppState();
  const toast = useToast();
  const subject = subjectById(state, bookmark.subjectId);
  const file = bookmark.fileId ? state.files.find((f) => f.id === bookmark.fileId) : null;
  const sub = bookmark.url ? hostOf(bookmark.url) : file ? `Файл: ${file.name}` : '';
  const openFile = async () => {
    if (file && !(await downloadStoredFile(store, file))) toast('Не удалось открыть файл');
  };
  return (
    <div className="row">
      <div className="sq" style={colorVars(subject?.color)}><Icon name={bookmark.url ? 'link' : 'file'} size={22} /></div>
      {bookmark.url ? (
        <a className="grow" href={bookmark.url} target="_blank" rel="noopener noreferrer">
          <div className="row-title">{bookmark.title}</div>
          <div className="row-sub">{sub}</div>
        </a>
      ) : (
        <button type="button" className="grow plain-btn" style={{ textAlign: 'left' }} onClick={openFile}>
          <div className="row-title">{bookmark.title}</div>
          <div className="row-sub">{sub}</div>
        </button>
      )}
      {subject ? <Badge color={subject.color}>{subject.name}</Badge> : null}
      <button type="button" className="icon-btn flat" aria-label={`Изменить закладку ${bookmark.title}`} onClick={onEdit}>
        <Icon name="edit" size={20} />
      </button>
    </div>
  );
}

export function SubjectLink({ subject, children }) {
  return (
    <Link to={`/subjects/${subject.id}`} className="row">
      {children}
    </Link>
  );
}

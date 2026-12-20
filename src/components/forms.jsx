import { useRef, useState } from 'react';
import { Button, ColorPicker, FormError, SelectField, Sheet, TextAreaField, TextField, useConfirm, useToast } from './ui.jsx';
import { Icon } from './icons.jsx';
import { useAppState, useStore } from '../store/StoreContext.jsx';
import {
  COLOR_KEYS, DEBT_STATUS, DEBT_TYPES, EVENT_TYPES, HW_STATUS, PAIRS, PAIR_TIMES, REMIND_OPTIONS, SUBJECT_COLORS,
} from '../lib/constants.js';
import { FILE_ACCEPT, formatSize } from '../lib/files.js';
import { WEEKDAYS_FULL, addDays, toDateStr } from '../lib/dates.js';
import { findOverlap, subjectById } from '../lib/selectors.js';

function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const set = (key) => (value) => {
    setValues((s) => ({ ...s, [key]: value }));
    setErrors((e) => (e[key] || e._ ? { ...e, [key]: undefined, _: undefined } : e));
  };
  return { values, setValues, errors, setErrors, set };
}

const subjectOptions = (state) => state.subjects.map((s) => ({ value: s.id, label: s.name }));

function Actions({ onCancel, onDelete, busy, submitLabel = 'Сохранить' }) {
  return (
    <div className="form-actions">
      {onDelete ? (
        <Button variant="danger" onClick={onDelete} aria-label="Удалить" disabled={busy}>
          <Icon name="trash" size={20} />
        </Button>
      ) : (
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Отмена
        </Button>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? 'Сохранение…' : submitLabel}
      </Button>
    </div>
  );
}

// ---------- предмет ----------
export function SubjectSheet({ subject, onClose, onDeleted }) {
  const store = useStore();
  const state = useAppState();
  const confirm = useConfirm();
  const used = new Set(state.subjects.map((s) => s.color));
  const { values, set, errors, setErrors } = useForm({
    name: subject?.name ?? '',
    color: subject?.color ?? COLOR_KEYS.find((c) => !used.has(c)) ?? COLOR_KEYS[0],
    teacher: subject?.teacher ?? '',
    teacherContacts: subject?.teacherContacts ?? '',
  });

  const submit = (e) => {
    e.preventDefault();
    const res = store.save('subjects', { ...(subject ? { id: subject.id } : {}), ...values });
    if (!res.ok) return setErrors(res.errors);
    onClose(res.item);
  };

  const remove = async () => {
    const lessons = state.lessons.filter((l) => l.subjectId === subject.id).length;
    const hw = state.homework.filter((h) => h.subjectId === subject.id).length;
    const debts = state.debts.filter((d) => d.subjectId === subject.id).length;
    const ok = await confirm({
      title: `Удалить «${subject.name}»?`,
      text: `Вместе с предметом удалятся занятия (${lessons}), задания (${hw}) и долги (${debts}) по нему. Заметки, закладки и файлы останутся без предмета.`,
    });
    if (!ok) return;
    store.remove('subjects', subject.id);
    onClose();
    onDeleted?.();
  };

  return (
    <Sheet title={subject ? 'Предмет' : 'Новый предмет'} onClose={() => onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <TextField label="Название" value={values.name} onChange={set('name')} error={errors.name} maxLength={80} placeholder="Например, Высшая математика" />
        <ColorPicker value={values.color} onChange={set('color')} colors={SUBJECT_COLORS} error={errors.color} />
        <TextField label="Преподаватель" value={values.teacher} onChange={set('teacher')} error={errors.teacher} maxLength={80} placeholder="Фамилия И. О." />
        <TextField label="Контакты преподавателя" value={values.teacherContacts} onChange={set('teacherContacts')} error={errors.teacherContacts} maxLength={200} placeholder="Почта, кафедра, кабинет" />
        <Actions onCancel={() => onClose()} onDelete={subject ? remove : null} />
      </form>
    </Sheet>
  );
}

// ---------- занятие ----------
export function LessonSheet({ lesson, defaults = {}, onClose }) {
  const store = useStore();
  const state = useAppState();
  const confirm = useConfirm();
  const onlySubject = state.subjects.length === 1 ? state.subjects[0].id : '';
  const initialPair = String(lesson?.pair ?? defaults.pair ?? 1);
  const { values, setValues, set, errors, setErrors } = useForm({
    subjectId: lesson?.subjectId ?? defaults.subjectId ?? onlySubject,
    weekday: String(lesson?.weekday ?? defaults.weekday ?? 1),
    pair: initialPair,
    start: lesson?.start ?? PAIR_TIMES[initialPair]?.[0] ?? '08:30',
    end: lesson?.end ?? PAIR_TIMES[initialPair]?.[1] ?? '10:00',
    room: lesson?.room ?? '',
    teacher: lesson?.teacher ?? '',
  });
  const timesEdited = useRef(Boolean(lesson && (lesson.start !== PAIR_TIMES[lesson.pair]?.[0] || lesson.end !== PAIR_TIMES[lesson.pair]?.[1])));

  const onPair = (pair) => {
    setValues((s) => {
      const t = PAIR_TIMES[pair];
      return { ...s, pair, ...(t && !timesEdited.current ? { start: t[0], end: t[1] } : {}) };
    });
  };
  const onTime = (key) => (v) => {
    timesEdited.current = true;
    set(key)(v);
  };

  const subject = subjectById(state, values.subjectId);
  const overlap = findOverlap(state.lessons, { id: lesson?.id, weekday: values.weekday, start: values.start, end: values.end });
  const overlapSubject = overlap ? subjectById(state, overlap.subjectId) : null;

  const submit = (e) => {
    e.preventDefault();
    const res = store.save('lessons', { ...(lesson ? { id: lesson.id } : {}), ...values });
    if (!res.ok) return setErrors(res.errors);
    onClose(res.item);
  };
  const remove = async () => {
    if (await confirm({ title: 'Удалить занятие?', text: 'Оно пропадёт из расписания на каждую неделю.' })) {
      store.remove('lessons', lesson.id);
      onClose();
    }
  };

  return (
    <Sheet title={lesson ? 'Занятие' : 'Новое занятие'} onClose={() => onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <SelectField label="Предмет" value={values.subjectId} onChange={set('subjectId')} options={subjectOptions(state)} placeholder="Выберите предмет" error={errors.subjectId} />
        <div className="grid2">
          <SelectField label="День недели" value={values.weekday} onChange={set('weekday')} options={WEEKDAYS_FULL.map((n, i) => ({ value: String(i + 1), label: n }))} error={errors.weekday} />
          <SelectField label="Номер пары" value={values.pair} onChange={onPair} options={PAIRS.map((p) => ({ value: String(p), label: `${p} пара` }))} error={errors.pair} />
        </div>
        <div className="grid2">
          <TextField label="Начало" type="time" value={values.start} onChange={onTime('start')} error={errors.start} />
          <TextField label="Конец" type="time" value={values.end} onChange={onTime('end')} error={errors.end} />
        </div>
        <div className="grid2">
          <TextField label="Аудитория" value={values.room} onChange={set('room')} error={errors.room} maxLength={20} placeholder="214" />
          <TextField label="Преподаватель" value={values.teacher} onChange={set('teacher')} error={errors.teacher} maxLength={80} placeholder={subject?.teacher || 'Как у предмета'} />
        </div>
        {overlap ? (
          <div className="form-warn">
            В это время уже стоит «{overlapSubject?.name ?? 'другое занятие'}» ({overlap.start}–{overlap.end}). Сохранить всё равно можно.
          </div>
        ) : null}
        <Actions onCancel={() => onClose()} onDelete={lesson ? remove : null} />
      </form>
    </Sheet>
  );
}

// ---------- домашнее задание ----------
export function HomeworkSheet({ homework, defaults = {}, onClose }) {
  const store = useStore();
  const state = useAppState();
  const confirm = useConfirm();
  const toast = useToast();
  const onlySubject = state.subjects.length === 1 ? state.subjects[0].id : '';
  const { values, set, errors, setErrors } = useForm({
    subjectId: homework?.subjectId ?? defaults.subjectId ?? onlySubject,
    title: homework?.title ?? '',
    description: homework?.description ?? '',
    dueDate: homework?.dueDate ?? defaults.dueDate ?? addDays(toDateStr(new Date()), 1),
    dueTime: homework?.dueTime ?? '',
    status: homework?.status ?? 'pending',
  });
  const [newFiles, setNewFiles] = useState([]);
  const [removed, setRemoved] = useState([]);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef(null);
  const existing = homework ? state.files.filter((f) => f.homeworkId === homework.id && !removed.includes(f.id)) : [];

  const pickFiles = (e) => {
    const picked = [...e.target.files];
    e.target.value = '';
    setNewFiles((l) => [...l, ...picked]);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const res = store.save('homework', { ...(homework ? { id: homework.id } : {}), ...values });
    if (!res.ok) return setErrors(res.errors);
    removed.forEach((id) => store.remove('files', id));
    const failures = [];
    if (newFiles.length) {
      setBusy(true);
      for (const f of newFiles) {
        const r = await store.addFile(f, { subjectId: res.item.subjectId, homeworkId: res.item.id });
        if (!r.ok) failures.push(r.error);
      }
      setBusy(false);
    }
    if (failures.length) toast(`Задание сохранено, но файлы загрузились не все: ${failures.join('; ')}`);
    onClose(res.item);
  };

  const remove = async () => {
    if (await confirm({ title: 'Удалить задание?', text: 'Вместе с ним удалятся прикреплённые файлы.' })) {
      store.remove('homework', homework.id);
      onClose();
    }
  };

  return (
    <Sheet title={homework ? 'Задание' : 'Новое задание'} onClose={() => onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <SelectField label="Предмет" value={values.subjectId} onChange={set('subjectId')} options={subjectOptions(state)} placeholder="Выберите предмет" error={errors.subjectId} />
        <TextField label="Название" value={values.title} onChange={set('title')} error={errors.title} maxLength={120} placeholder="Например, Лабораторная №4" />
        <TextAreaField label="Описание" value={values.description} onChange={set('description')} error={errors.description} rows={3} maxLength={3000} />
        <div className="grid2">
          <TextField label="Срок" type="date" value={values.dueDate} onChange={set('dueDate')} error={errors.dueDate} />
          <TextField label="Время (необязательно)" type="time" value={values.dueTime} onChange={set('dueTime')} error={errors.dueTime} />
        </div>
        <SelectField label="Статус" value={values.status} onChange={set('status')} options={Object.entries(HW_STATUS).map(([value, label]) => ({ value, label }))} error={errors.status} />

        <div className="field">
          <span className="label">Файлы</span>
          {existing.map((f) => (
            <div className="attach" key={f.id}>
              <Icon name="file" size={18} />
              <span className="grow">
                {f.name} <span className="muted small">{formatSize(f.size)}</span>
              </span>
              <button type="button" className="icon-btn flat" style={{ width: 36, height: 36 }} aria-label={`Убрать файл ${f.name}`} onClick={() => setRemoved((l) => [...l, f.id])}>
                <Icon name="x" size={18} />
              </button>
            </div>
          ))}
          {newFiles.map((f, i) => (
            <div className="attach" key={`${f.name}-${i}`}>
              <Icon name="clip" size={18} />
              <span className="grow">
                {f.name} <span className="muted small">{formatSize(f.size)}</span>
              </span>
              <button type="button" className="icon-btn flat" style={{ width: 36, height: 36 }} aria-label={`Убрать файл ${f.name}`} onClick={() => setNewFiles((l) => l.filter((_, j) => j !== i))}>
                <Icon name="x" size={18} />
              </button>
            </div>
          ))}
          <input ref={fileInput} type="file" multiple accept={FILE_ACCEPT} onChange={pickFiles} hidden />
          <Button variant="ghost" size="sm" onClick={() => fileInput.current?.click()} disabled={busy}>
            <Icon name="clip" size={18} /> Прикрепить файл
          </Button>
        </div>

        <Actions onCancel={() => onClose()} onDelete={homework ? remove : null} busy={busy} />
      </form>
    </Sheet>
  );
}

// ---------- событие календаря ----------
export function EventSheet({ event, defaults = {}, onClose }) {
  const store = useStore();
  const state = useAppState();
  const confirm = useConfirm();
  const { values, set, errors, setErrors } = useForm({
    type: event?.type ?? defaults.type ?? 'personal',
    title: event?.title ?? '',
    date: event?.date ?? defaults.date ?? toDateStr(new Date()),
    time: event?.time ?? '',
    subjectId: event?.subjectId ?? '',
    remindBefore: event?.remindBefore === null || event?.remindBefore === undefined ? '' : String(event.remindBefore),
    note: event?.note ?? '',
  });

  const submit = (e) => {
    e.preventDefault();
    const res = store.save('events', { ...(event ? { id: event.id } : {}), ...values });
    if (!res.ok) return setErrors(res.errors);
    onClose(res.item);
  };
  const remove = async () => {
    if (await confirm({ title: 'Удалить событие?', text: event.title })) {
      store.remove('events', event.id);
      onClose();
    }
  };

  return (
    <Sheet title={event ? 'Событие' : 'Новое событие'} onClose={() => onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <SelectField label="Тип" value={values.type} onChange={set('type')} options={Object.entries(EVENT_TYPES).map(([value, label]) => ({ value, label }))} error={errors.type} />
        <TextField label="Название" value={values.title} onChange={set('title')} error={errors.title} maxLength={120} placeholder="Например, Экзамен по физике" />
        <div className="grid2">
          <TextField label="Дата" type="date" value={values.date} onChange={set('date')} error={errors.date} />
          <TextField label="Время (необязательно)" type="time" value={values.time} onChange={set('time')} error={errors.time} />
        </div>
        <SelectField label="Предмет" value={values.subjectId} onChange={set('subjectId')} options={subjectOptions(state)} placeholder="Без предмета" error={errors.subjectId} />
        <SelectField label="Напоминание" value={values.remindBefore} onChange={set('remindBefore')} options={REMIND_OPTIONS} error={errors.remindBefore} />
        <TextAreaField label="Заметка" value={values.note} onChange={set('note')} error={errors.note} rows={2} maxLength={1000} />
        <Actions onCancel={() => onClose()} onDelete={event ? remove : null} />
      </form>
    </Sheet>
  );
}

// ---------- задолженность ----------
export function DebtSheet({ debt, onClose }) {
  const store = useStore();
  const state = useAppState();
  const confirm = useConfirm();
  const onlySubject = state.subjects.length === 1 ? state.subjects[0].id : '';
  const { values, setValues, set, errors, setErrors } = useForm({
    subjectId: debt?.subjectId ?? onlySubject,
    teacher: debt?.teacher ?? '',
    type: debt?.type ?? 'lab',
    reason: debt?.reason ?? '',
    dueDate: debt?.dueDate ?? '',
    status: debt?.status ?? 'open',
    comment: '',
  });

  const onSubject = (id) => {
    setValues((s) => ({ ...s, subjectId: id, teacher: s.teacher || subjectById(state, id)?.teacher || '' }));
    setErrors((e) => ({ ...e, subjectId: undefined }));
  };

  const submit = (e) => {
    e.preventDefault();
    const { comment, ...data } = values;
    const res = store.save('debts', { ...(debt ? { id: debt.id } : {}), ...data });
    if (!res.ok) return setErrors(res.errors);
    if (!debt && comment.trim()) store.addDebtComment(res.item.id, comment);
    onClose(res.item);
  };
  const remove = async () => {
    if (await confirm({ title: 'Удалить задолженность?', text: 'Запись исчезнет и из истории.' })) {
      store.remove('debts', debt.id);
      onClose();
    }
  };

  return (
    <Sheet title={debt ? 'Задолженность' : 'Новая задолженность'} onClose={() => onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <SelectField label="Предмет" value={values.subjectId} onChange={onSubject} options={subjectOptions(state)} placeholder="Выберите предмет" error={errors.subjectId} />
        <SelectField label="Тип задолженности" value={values.type} onChange={set('type')} options={Object.entries(DEBT_TYPES).map(([value, label]) => ({ value, label }))} error={errors.type} />
        <TextField label="Преподаватель" value={values.teacher} onChange={set('teacher')} error={errors.teacher} maxLength={80} />
        <TextAreaField label="Причина" value={values.reason} onChange={set('reason')} error={errors.reason} rows={2} maxLength={1000} placeholder="Почему возник долг" />
        <div className="grid2">
          <TextField label="Закрыть до" type="date" value={values.dueDate} onChange={set('dueDate')} error={errors.dueDate} />
          <SelectField label="Статус" value={values.status} onChange={set('status')} options={Object.entries(DEBT_STATUS).map(([value, label]) => ({ value, label }))} error={errors.status} />
        </div>
        {!debt ? <TextAreaField label="Комментарий" value={values.comment} onChange={set('comment')} rows={2} maxLength={1000} /> : null}
        <Actions onCancel={() => onClose()} onDelete={debt ? remove : null} />
      </form>
    </Sheet>
  );
}

// ---------- заметка ----------
export function NoteSheet({ note, defaults = {}, onClose }) {
  const store = useStore();
  const state = useAppState();
  const confirm = useConfirm();
  const { values, set, errors, setErrors } = useForm({
    subjectId: note?.subjectId ?? defaults.subjectId ?? '',
    title: note?.title ?? '',
    body: note?.body ?? '',
  });
  const submit = (e) => {
    e.preventDefault();
    const res = store.save('notes', { ...(note ? { id: note.id } : {}), ...values });
    if (!res.ok) return setErrors(res.errors);
    onClose(res.item);
  };
  const remove = async () => {
    if (await confirm({ title: 'Удалить заметку?' })) {
      store.remove('notes', note.id);
      onClose();
    }
  };
  return (
    <Sheet title={note ? 'Заметка' : 'Новая заметка'} onClose={() => onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <TextField label="Заголовок" value={values.title} onChange={set('title')} error={errors.title} maxLength={120} />
        <TextAreaField label="Текст" value={values.body} onChange={set('body')} error={errors.body} rows={7} maxLength={20000} />
        <SelectField label="Предмет" value={values.subjectId} onChange={set('subjectId')} options={subjectOptions(state)} placeholder="Без предмета" error={errors.subjectId} />
        <Actions onCancel={() => onClose()} onDelete={note ? remove : null} />
      </form>
    </Sheet>
  );
}

// ---------- закладка ----------
export function BookmarkSheet({ bookmark, defaults = {}, onClose }) {
  const store = useStore();
  const state = useAppState();
  const confirm = useConfirm();
  const { values, set, errors, setErrors } = useForm({
    subjectId: bookmark?.subjectId ?? defaults.subjectId ?? '',
    title: bookmark?.title ?? '',
    url: bookmark?.url ?? '',
    fileId: bookmark?.fileId ?? '',
  });
  const submit = (e) => {
    e.preventDefault();
    const res = store.save('bookmarks', { ...(bookmark ? { id: bookmark.id } : {}), ...values });
    if (!res.ok) return setErrors(res.errors);
    onClose(res.item);
  };
  const remove = async () => {
    if (await confirm({ title: 'Удалить закладку?' })) {
      store.remove('bookmarks', bookmark.id);
      onClose();
    }
  };
  return (
    <Sheet title={bookmark ? 'Закладка' : 'Новая закладка'} onClose={() => onClose()}>
      <form className="form" onSubmit={submit} noValidate>
        <TextField label="Название" value={values.title} onChange={set('title')} error={errors.title} maxLength={120} />
        <TextField label="Ссылка" type="url" inputMode="url" value={values.url} onChange={set('url')} error={errors.url} placeholder="https://…" autoCapitalize="none" />
        <SelectField label="Или файл из раздела «Файлы»" value={values.fileId} onChange={set('fileId')} options={state.files.map((f) => ({ value: f.id, label: f.name }))} placeholder="Без файла" />
        <SelectField label="Предмет" value={values.subjectId} onChange={set('subjectId')} options={subjectOptions(state)} placeholder="Без предмета" error={errors.subjectId} />
        <FormError>{errors._}</FormError>
        <Actions onCancel={() => onClose()} onDelete={bookmark ? remove : null} />
      </form>
    </Sheet>
  );
}

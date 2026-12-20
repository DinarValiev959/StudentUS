import { z } from 'zod';
import { isValidDateStr, isValidTimeStr, timeToMinutes } from './dates.js';
import { COLOR_KEYS, COURSES, DEBT_STATUS, DEBT_TYPES, EVENT_TYPES, HW_STATUS, STATE_VERSION } from './constants.js';

// ---------- вспомогательные куски ----------
const text = (max) => z.string().trim().max(max, `Не больше ${max} символов`).default('');
const idStr = z.string().min(1);
const timestamp = z.number().finite();
const reqId = (msg) => z.string({ required_error: msg, invalid_type_error: msg }).min(1, msg);
const optId = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => v || null);

const dateStr = z
  .string({ required_error: 'Укажите дату', invalid_type_error: 'Укажите дату' })
  .refine(isValidDateStr, 'Укажите корректную дату');
const optDate = z
  .string()
  .default('')
  .refine((s) => s === '' || isValidDateStr(s), 'Укажите корректную дату');
const timeStr = z
  .string({ required_error: 'Укажите время', invalid_type_error: 'Укажите время' })
  .refine(isValidTimeStr, 'Укажите время в формате ЧЧ:ММ');
const optTime = z
  .string()
  .default('')
  .refine((s) => s === '' || isValidTimeStr(s), 'Укажите время в формате ЧЧ:ММ');

/** Приводит ссылку к виду https://… ; опасные схемы (javascript:, data:) не пропускает. */
export function normalizeUrl(input) {
  const s = String(input ?? '').trim();
  if (!s) return '';
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : s;
  } catch {
    return s;
  }
}
const isHttpUrl = (s) => {
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

// ---------- сущности ----------
export const subjectSchema = z.object({
  id: idStr,
  name: z.string({ required_error: 'Введите название предмета' }).trim().min(1, 'Введите название предмета').max(80, 'Не больше 80 символов'),
  color: z.enum(COLOR_KEYS, { errorMap: () => ({ message: 'Выберите цвет' }) }),
  teacher: text(80),
  teacherContacts: text(200),
  createdAt: timestamp,
});

export const lessonSchema = z
  .object({
    id: idStr,
    subjectId: reqId('Выберите предмет'),
    weekday: z.coerce.number({ invalid_type_error: 'Выберите день' }).int().min(1, 'Выберите день').max(7, 'Выберите день'),
    pair: z.coerce.number({ invalid_type_error: 'Выберите пару' }).int().min(1, 'Выберите пару').max(12, 'Выберите пару'),
    start: timeStr,
    end: timeStr,
    room: text(20),
    teacher: text(80),
    createdAt: timestamp,
  })
  .superRefine((v, ctx) => {
    if (isValidTimeStr(v.start) && isValidTimeStr(v.end) && timeToMinutes(v.start) >= timeToMinutes(v.end)) {
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'Конец пары должен быть позже начала' });
    }
  });

export const homeworkSchema = z.object({
  id: idStr,
  subjectId: reqId('Выберите предмет'),
  title: z.string({ required_error: 'Введите название задания' }).trim().min(1, 'Введите название задания').max(120, 'Не больше 120 символов'),
  description: text(3000),
  dueDate: dateStr,
  dueTime: optTime,
  status: z.enum(Object.keys(HW_STATUS), { errorMap: () => ({ message: 'Выберите статус' }) }).default('pending'),
  completedAt: timestamp.nullable().default(null),
  createdAt: timestamp,
});

export const eventSchema = z.object({
  id: idStr,
  type: z.enum(Object.keys(EVENT_TYPES), { errorMap: () => ({ message: 'Выберите тип' }) }),
  title: z.string({ required_error: 'Введите название' }).trim().min(1, 'Введите название').max(120, 'Не больше 120 символов'),
  date: dateStr,
  time: optTime,
  subjectId: optId,
  note: text(1000),
  remindBefore: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(0).max(10080).nullable(),
  ),
  createdAt: timestamp,
});

const commentSchema = z.object({
  id: idStr,
  text: z.string().trim().min(1, 'Введите комментарий').max(1000, 'Не больше 1000 символов'),
  createdAt: timestamp,
});

export const debtSchema = z.object({
  id: idStr,
  subjectId: reqId('Выберите предмет'),
  teacher: text(80),
  reason: text(1000),
  type: z.enum(Object.keys(DEBT_TYPES), { errorMap: () => ({ message: 'Выберите тип' }) }),
  dueDate: optDate,
  status: z.enum(Object.keys(DEBT_STATUS), { errorMap: () => ({ message: 'Выберите статус' }) }).default('open'),
  closedAt: timestamp.nullable().default(null),
  comments: z.array(commentSchema).default([]),
  createdAt: timestamp,
});

export const noteSchema = z
  .object({
    id: idStr,
    subjectId: optId,
    title: text(120),
    body: text(20000),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .superRefine((v, ctx) => {
    if (!v.title && !v.body) ctx.addIssue({ code: 'custom', path: ['title'], message: 'Введите заголовок или текст заметки' });
  });

export const bookmarkSchema = z
  .object({
    id: idStr,
    subjectId: optId,
    title: z.string({ required_error: 'Введите название' }).trim().min(1, 'Введите название').max(120, 'Не больше 120 символов'),
    url: z.preprocess((v) => normalizeUrl(v), z.string().max(2000, 'Слишком длинная ссылка')).default(''),
    fileId: optId,
    createdAt: timestamp,
  })
  .superRefine((v, ctx) => {
    if (!v.url && !v.fileId) ctx.addIssue({ code: 'custom', path: ['url'], message: 'Укажите ссылку или выберите файл' });
    else if (v.url && !isHttpUrl(v.url)) ctx.addIssue({ code: 'custom', path: ['url'], message: 'Нужна ссылка вида https://…' });
  });

export const fileSchema = z.object({
  id: idStr,
  subjectId: optId,
  homeworkId: optId,
  name: z.string().trim().min(1).max(255),
  size: z.number().int().min(0),
  mime: z.string().max(200).default(''),
  createdAt: timestamp,
});

export const profileSchema = z.object({
  name: text(60),
  university: text(120),
  faculty: text(120),
  program: text(120),
  group: text(30),
  course: z
    .string()
    .default('')
    .refine((v) => v === '' || COURSES.includes(v), 'Выберите курс'),
});

export const settingsSchema = z.object({
  remindersEnabled: z.boolean().default(true),
  browserNotifications: z.boolean().default(false),
  hwRemindHours: z.number().int().min(1).max(168).default(24),
});

export const SCHEMAS = {
  subjects: subjectSchema,
  lessons: lessonSchema,
  homework: homeworkSchema,
  events: eventSchema,
  debts: debtSchema,
  notes: noteSchema,
  bookmarks: bookmarkSchema,
  files: fileSchema,
};
export const COLLECTIONS = Object.keys(SCHEMAS);

/** Проверяет данные по схеме. Возвращает { ok, data } или { ok:false, errors:{поле: сообщение} }. */
export function validateWith(schema, input) {
  const res = schema.safeParse(input);
  if (res.success) return { ok: true, data: res.data };
  const errors = {};
  for (const issue of res.error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : '_';
    if (!errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

export function validateEntity(collection, input) {
  const schema = SCHEMAS[collection];
  if (!schema) return { ok: false, errors: { _: 'Неизвестный раздел' } };
  return validateWith(schema, input);
}

// ---------- целое состояние ----------
export function emptyState() {
  return {
    version: STATE_VERSION,
    profile: profileSchema.parse({}),
    settings: settingsSchema.parse({}),
    subjects: [],
    lessons: [],
    homework: [],
    events: [],
    debts: [],
    notes: [],
    bookmarks: [],
    files: [],
  };
}

/**
 * Приводит любые загруженные данные к корректному состоянию:
 * битые записи выбрасываются, «висячие» ссылки чистятся. Никогда не бросает исключение.
 */
export function sanitizeState(raw) {
  const state = emptyState();
  let dropped = 0;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { state, dropped: 0, valid: false };

  const p = profileSchema.safeParse(raw.profile ?? {});
  if (p.success) state.profile = p.data;
  const s = settingsSchema.safeParse(raw.settings ?? {});
  if (s.success) state.settings = s.data;

  for (const name of COLLECTIONS) {
    const list = Array.isArray(raw[name]) ? raw[name] : [];
    const seen = new Set();
    for (const item of list) {
      const r = SCHEMAS[name].safeParse(item);
      if (r.success && !seen.has(r.data.id)) {
        seen.add(r.data.id);
        state[name].push(r.data);
      } else {
        dropped += 1;
      }
    }
  }

  const subjectIds = new Set(state.subjects.map((x) => x.id));
  const keep = (x) => subjectIds.has(x.subjectId);
  for (const name of ['lessons', 'homework', 'debts']) {
    const before = state[name].length;
    state[name] = state[name].filter(keep);
    dropped += before - state[name].length;
  }
  const clearSubject = (x) => (x.subjectId && !subjectIds.has(x.subjectId) ? { ...x, subjectId: null } : x);
  for (const name of ['events', 'notes', 'bookmarks', 'files']) state[name] = state[name].map(clearSubject);

  const hwIds = new Set(state.homework.map((x) => x.id));
  state.files = state.files.map((f) => (f.homeworkId && !hwIds.has(f.homeworkId) ? { ...f, homeworkId: null } : f));
  const fileIds = new Set(state.files.map((x) => x.id));
  state.bookmarks = state.bookmarks
    .map((b) => (b.fileId && !fileIds.has(b.fileId) ? { ...b, fileId: null } : b))
    .filter((b) => {
      const ok = Boolean(b.url || b.fileId);
      if (!ok) dropped += 1;
      return ok;
    });

  return { state, dropped, valid: true };
}

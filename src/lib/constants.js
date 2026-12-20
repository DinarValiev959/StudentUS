export const STORAGE_KEY = 'studentos.v1';
export const STATE_VERSION = 1;

export const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 МБ на файл (лимит браузерного хранилища)

/** Цвета предметов: bg — фон плитки, fg — текст на нём, dot — акцент. */
export const SUBJECT_COLORS = {
  blue: { label: 'Синий', bg: '#DBEAFE', fg: '#1E40AF', dot: '#2563EB' },
  green: { label: 'Зелёный', bg: '#DCFCE7', fg: '#166534', dot: '#16A34A' },
  orange: { label: 'Оранжевый', bg: '#FFEDD5', fg: '#9A3412', dot: '#EA580C' },
  purple: { label: 'Фиолетовый', bg: '#F3E8FF', fg: '#6B21A8', dot: '#9333EA' },
  pink: { label: 'Розовый', bg: '#FCE7F3', fg: '#9D174D', dot: '#DB2777' },
  teal: { label: 'Бирюзовый', bg: '#CCFBF1', fg: '#115E59', dot: '#0D9488' },
  red: { label: 'Красный', bg: '#FEE2E2', fg: '#991B1B', dot: '#DC2626' },
  yellow: { label: 'Жёлтый', bg: '#FEF9C3', fg: '#854D0E', dot: '#CA8A04' },
};
export const COLOR_KEYS = Object.keys(SUBJECT_COLORS);

/** Типичная сетка пар; время можно поменять в самом занятии. */
export const PAIR_TIMES = {
  1: ['08:30', '10:00'],
  2: ['10:10', '11:40'],
  3: ['12:10', '13:40'],
  4: ['13:50', '15:20'],
  5: ['15:30', '17:00'],
  6: ['17:10', '18:40'],
  7: ['18:50', '20:20'],
  8: ['20:30', '22:00'],
};
export const PAIRS = Object.keys(PAIR_TIMES).map(Number);

export const HW_STATUS = {
  pending: 'Ожидает',
  in_progress: 'В процессе',
  done: 'Выполнено',
};
export const HW_STATUS_ORDER = ['pending', 'in_progress', 'done'];

export const DEBT_TYPES = {
  lab: 'Несданная лабораторная',
  practice: 'Практическая работа',
  test: 'Контрольная',
  credit: 'Незачёт',
  other: 'Другая задолженность',
};
export const DEBT_STATUS = {
  open: 'Не закрыта',
  in_progress: 'В процессе закрытия',
  closed: 'Закрыта',
};

export const EVENT_TYPES = {
  test: 'Контрольная',
  credit: 'Зачёт',
  exam: 'Экзамен',
  personal: 'Личное',
};
export const EVENT_COLORS = {
  test: { bg: '#FEF3C7', fg: '#92400E', dot: '#D97706' },
  credit: { bg: '#CCFBF1', fg: '#115E59', dot: '#0D9488' },
  exam: { bg: '#FEE2E2', fg: '#991B1B', dot: '#DC2626' },
  personal: { bg: '#E0E7FF', fg: '#3730A3', dot: '#4F46E5' },
};

export const REMIND_OPTIONS = [
  { value: '', label: 'Без напоминания' },
  { value: '0', label: 'В момент события' },
  { value: '15', label: 'За 15 минут' },
  { value: '60', label: 'За 1 час' },
  { value: '1440', label: 'За 1 день' },
];

export const COURSES = ['1', '2', '3', '4', '5', '6'];

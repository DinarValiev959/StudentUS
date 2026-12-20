import { addDays, toDateStr } from './dates.js';
import { PAIR_TIMES } from './constants.js';
import { sanitizeState } from './schema.js';

/** Демо-данные относительно сегодняшней даты — чтобы сразу увидеть приложение «живым». */
export function buildDemoState(now = new Date()) {
  const today = toDateStr(now);
  const t0 = now.getTime();
  const DAY = 86400000;
  const subj = (id, name, color, teacher) => ({ id, name, color, teacher, teacherContacts: '', createdAt: t0 });
  const subjects = [
    subj('demo-math', 'Высшая математика', 'blue', 'Петров С. И.'),
    subj('demo-prog', 'Программирование', 'green', 'Смирнова Е. В.'),
    subj('demo-phys', 'Физика', 'orange', 'Орлов Д. К.'),
    subj('demo-hist', 'История', 'purple', 'Лебедев А. М.'),
    subj('demo-eng', 'Английский язык', 'pink', 'Козлова Н. А.'),
  ];

  const plan = {
    1: [['demo-math', 1, '214'], ['demo-prog', 2, '412'], ['demo-phys', 3, '108']],
    2: [['demo-hist', 2, '301'], ['demo-eng', 3, '205']],
    3: [['demo-math', 1, '214'], ['demo-prog', 2, '412']],
    4: [['demo-phys', 1, '108'], ['demo-eng', 2, '205'], ['demo-hist', 3, '301']],
    5: [['demo-math', 1, '214'], ['demo-prog', 2, '412'], ['demo-phys', 3, '108'], ['demo-hist', 4, '301']],
  };
  const lessons = [];
  for (const [weekday, items] of Object.entries(plan)) {
    for (const [subjectId, pair, room] of items) {
      lessons.push({
        id: `demo-l-${weekday}-${pair}`,
        subjectId,
        weekday: Number(weekday),
        pair,
        start: PAIR_TIMES[pair][0],
        end: PAIR_TIMES[pair][1],
        room,
        teacher: '',
        createdAt: t0,
      });
    }
  }

  const hw = (id, subjectId, title, description, offset, status, doneDaysAgo, dueTime = '') => ({
    id,
    subjectId,
    title,
    description,
    dueDate: addDays(today, offset),
    dueTime,
    status,
    completedAt: status === 'done' ? t0 - doneDaysAgo * DAY : null,
    createdAt: t0 - 10 * DAY,
  });
  const homework = [
    hw('demo-h1', 'demo-phys', 'Лабораторная работа №4', 'Оформить отчёт по лабораторной и подготовить выводы.', 1, 'in_progress', 0, '23:59'),
    hw('demo-h2', 'demo-math', 'Задачи 12–18', 'Раздел «Пределы», задачи из сборника.', 3, 'pending', 0),
    hw('demo-h3', 'demo-hist', 'Реферат по реформам', 'Объём 8–10 страниц, источники по ГОСТу.', 4, 'pending', 0),
    hw('demo-h4', 'demo-eng', 'Выучить слова Unit 5', '', 2, 'pending', 0),
    hw('demo-h5', 'demo-prog', 'Практическая №7', 'Работа с массивами и функциями.', -3, 'done', 3),
    hw('demo-h6', 'demo-math', 'Домашняя контрольная', '', -6, 'done', 5),
    hw('demo-h7', 'demo-phys', 'Конспект главы 5', '', -9, 'done', 8),
    hw('demo-h8', 'demo-prog', 'Задание по циклам', '', -1, 'pending', 0),
  ];

  const ev = (id, type, title, offset, time, subjectId, remindBefore) => ({
    id,
    type,
    title,
    date: addDays(today, offset),
    time,
    subjectId,
    note: '',
    remindBefore,
    createdAt: t0,
  });
  const events = [
    ev('demo-e1', 'test', 'Контрольная по математике', 5, '10:10', 'demo-math', 60),
    ev('demo-e2', 'exam', 'Экзамен по истории', 21, '09:00', 'demo-hist', 1440),
    ev('demo-e3', 'personal', 'Встреча с куратором', 1, '15:00', null, 15),
  ];

  const debts = [
    {
      id: 'demo-d1', subjectId: 'demo-phys', teacher: 'Орлов Д. К.', reason: 'Пропущено занятие', type: 'lab',
      dueDate: addDays(today, 7), status: 'open', closedAt: null,
      comments: [{ id: 'demo-c1', text: 'Договориться о времени пересдачи', createdAt: t0 - DAY }], createdAt: t0 - 5 * DAY,
    },
    {
      id: 'demo-d2', subjectId: 'demo-math', teacher: 'Петров С. И.', reason: 'Не сдана в срок', type: 'test',
      dueDate: addDays(today, 10), status: 'in_progress', closedAt: null, comments: [], createdAt: t0 - 8 * DAY,
    },
    {
      id: 'demo-d3', subjectId: 'demo-prog', teacher: 'Смирнова Е. В.', reason: '', type: 'practice',
      dueDate: addDays(today, -5), status: 'closed', closedAt: t0 - 4 * DAY, comments: [], createdAt: t0 - 20 * DAY,
    },
  ];

  const notes = [
    { id: 'demo-n1', subjectId: 'demo-math', title: 'Формулы пределов', body: 'Первый замечательный предел: sin(x)/x → 1 при x → 0.', createdAt: t0, updatedAt: t0 },
    { id: 'demo-n2', subjectId: null, title: 'Идеи на каникулы', body: 'Повторить прошлые темы и закрыть долги.', createdAt: t0, updatedAt: t0 },
  ];
  const bookmarks = [
    { id: 'demo-b1', subjectId: 'demo-prog', title: 'Документация по JavaScript (MDN)', url: 'https://developer.mozilla.org/ru/docs/Web/JavaScript', fileId: null, createdAt: t0 },
    { id: 'demo-b2', subjectId: 'demo-eng', title: 'Словарь Cambridge', url: 'https://dictionary.cambridge.org/', fileId: null, createdAt: t0 },
  ];

  const { state } = sanitizeState({
    profile: { name: 'Студент', university: '', faculty: '', program: '', group: '', course: '1' },
    settings: { remindersEnabled: true, browserNotifications: false, hwRemindHours: 24 },
    subjects, lessons, homework, events, debts, notes, bookmarks, files: [],
  });
  return state;
}

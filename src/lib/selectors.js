import { addDays, daysBetween, timeToMinutes, toDateStr, toTimestamp, weekdayOf, weekDates } from './dates.js';

export const byId = (list, id) => list.find((x) => x.id === id) || null;
export const subjectById = (state, id) => (id ? byId(state.subjects, id) : null);

// ---------- расписание ----------
export function sortLessons(list) {
  return [...list].sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start) || a.pair - b.pair);
}

export const lessonsForWeekday = (state, weekday) => sortLessons(state.lessons.filter((l) => l.weekday === weekday));
export const lessonsForDate = (state, dateStr) => lessonsForWeekday(state, weekdayOf(dateStr));

/** Находит занятие в тот же день, которое пересекается по времени (для предупреждения в форме). */
export function findOverlap(lessons, candidate) {
  const s = timeToMinutes(candidate.start);
  const e = timeToMinutes(candidate.end);
  if (s === null || e === null) return null;
  return (
    lessons.find((l) => {
      if (l.id === candidate.id || l.weekday !== Number(candidate.weekday)) return false;
      return s < timeToMinutes(l.end) && timeToMinutes(l.start) < e;
    }) || null
  );
}

/** Что сейчас: идёт пара / следующая пара / пары закончились / сегодня нет пар. */
export function currentLessonInfo(state, now = new Date()) {
  const today = toDateStr(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const lessons = lessonsForDate(state, today);
  if (!lessons.length) return { kind: 'none', lessons };
  const current = lessons.find((l) => timeToMinutes(l.start) <= minutes && minutes < timeToMinutes(l.end));
  if (current) return { kind: 'now', lesson: current, minutesLeft: timeToMinutes(current.end) - minutes, lessons };
  const next = lessons.find((l) => timeToMinutes(l.start) > minutes);
  if (next) return { kind: 'next', lesson: next, minutesUntil: timeToMinutes(next.start) - minutes, lessons };
  return { kind: 'finished', lessons };
}

// ---------- домашние задания ----------
export const hwDue = (hw) => toTimestamp(hw.dueDate, hw.dueTime);
export const isOverdue = (hw, nowMs) => hw.status !== 'done' && hwDue(hw) < nowMs;

export function compareDue(a, b) {
  return a.dueDate.localeCompare(b.dueDate) || (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99');
}

/** Невыполненные — по сроку, потом выполненные — свежие сверху. */
export function sortHomework(list) {
  const open = list.filter((h) => h.status !== 'done').sort(compareDue);
  const done = list.filter((h) => h.status === 'done').sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  return [...open, ...done];
}

export const openHomework = (state) => state.homework.filter((h) => h.status !== 'done');

export function upcomingHomework(state, limit = 5) {
  return openHomework(state).sort(compareDue).slice(0, limit);
}

export const TERMS = {
  all: 'Любой срок',
  overdue: 'Просрочено',
  today: 'Сегодня',
  week: 'Ближайшие 7 дней',
  later: 'Позже',
};

export function filterHomework(list, { status = 'all', subjectId = 'all', term = 'all' }, now = new Date()) {
  const today = toDateStr(now);
  const nowMs = now.getTime();
  return list.filter((h) => {
    if (status !== 'all' && h.status !== status) return false;
    if (subjectId !== 'all' && h.subjectId !== subjectId) return false;
    if (term === 'all') return true;
    if (term === 'overdue') return isOverdue(h, nowMs);
    const diff = daysBetween(today, h.dueDate);
    if (term === 'today') return diff === 0;
    if (term === 'week') return diff >= 0 && diff <= 6;
    if (term === 'later') return diff > 6;
    return true;
  });
}

// ---------- долги ----------
export const activeDebts = (state) => state.debts.filter((d) => d.status !== 'closed');
export const closedDebts = (state) => state.debts.filter((d) => d.status === 'closed').sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));

export function sortActiveDebts(list) {
  return [...list].sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99') || a.createdAt - b.createdAt);
}

// ---------- календарь ----------
export const sortEvents = (list) => [...list].sort((a, b) => (a.time || '').localeCompare(b.time || '') || a.createdAt - b.createdAt);

export function itemsForDate(state, dateStr) {
  return {
    lessons: lessonsForDate(state, dateStr),
    homework: state.homework.filter((h) => h.dueDate === dateStr).sort(compareDue),
    events: sortEvents(state.events.filter((e) => e.date === dateStr)),
  };
}

/** Сводка для точек в сетке календаря. */
export function dayMarkers(state, dateStr) {
  const { lessons, homework, events } = itemsForDate(state, dateStr);
  return {
    lessons: lessons.length,
    homework: homework.length,
    homeworkOpen: homework.some((h) => h.status !== 'done'),
    events: [...new Set(events.map((e) => e.type))],
  };
}

export function weekItems(state, dateStr) {
  return weekDates(dateStr).map((date) => ({ date, ...itemsForDate(state, date) }));
}

// ---------- счётчики и статистика ----------
export function getCounts(state, now = new Date()) {
  const nowMs = now.getTime();
  const open = openHomework(state);
  return {
    openTasks: open.length,
    overdue: open.filter((h) => isOverdue(h, nowMs)).length,
    debts: activeDebts(state).length,
    homeworkDone: state.homework.length - open.length,
    homeworkTotal: state.homework.length,
  };
}

export function computeStats(state, now = new Date(), days = 14) {
  const nowMs = now.getTime();
  const today = toDateStr(now);
  const hwTotal = state.homework.length;
  const hwDone = state.homework.filter((h) => h.status === 'done').length;
  const inProgress = state.homework.filter((h) => h.status === 'in_progress').length;
  const pending = state.homework.filter((h) => h.status === 'pending').length;
  const overdue = state.homework.filter((h) => isOverdue(h, nowMs)).length;
  const doneLate = state.homework.filter((h) => h.status === 'done' && h.completedAt && h.completedAt > hwDue(h)).length;

  const debts = {
    open: state.debts.filter((d) => d.status === 'open').length,
    in_progress: state.debts.filter((d) => d.status === 'in_progress').length,
    closed: state.debts.filter((d) => d.status === 'closed').length,
    total: state.debts.length,
  };

  const perDay = new Map();
  for (const h of state.homework) {
    if (h.status === 'done' && h.completedAt) {
      const key = toDateStr(new Date(h.completedAt));
      perDay.set(key, (perDay.get(key) || 0) + 1);
    }
  }
  const history = Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - (days - 1));
    return { date, done: perDay.get(date) || 0 };
  });

  const bySubject = state.subjects
    .map((s) => {
      const hw = state.homework.filter((h) => h.subjectId === s.id);
      return {
        subject: s,
        total: hw.length,
        done: hw.filter((h) => h.status === 'done').length,
        debts: state.debts.filter((d) => d.subjectId === s.id && d.status !== 'closed').length,
      };
    })
    .filter((x) => x.total > 0 || x.debts > 0);

  const all = hwTotal + debts.total;
  const progress = all === 0 ? 0 : Math.round(((hwDone + debts.closed) / all) * 100);

  return { hwTotal, hwDone, inProgress, pending, overdue, doneLate, debts, history, bySubject, progress };
}

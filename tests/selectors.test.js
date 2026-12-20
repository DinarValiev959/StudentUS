import { describe, expect, it } from 'vitest';
import { buildDemoState } from '../src/lib/demo.js';
import {
  computeStats, currentLessonInfo, dayMarkers, filterHomework, findOverlap, getCounts, itemsForDate, sortHomework, upcomingHomework,
} from '../src/lib/selectors.js';
import { getReminders } from '../src/lib/reminders.js';

// Пятница, 18 декабря 2026
const at = (h, m = 0) => new Date(2026, 11, 18, h, m);
const state = buildDemoState(at(12));

describe('расписание', () => {
  it('определяет текущую и следующую пару', () => {
    expect(currentLessonInfo(state, at(10, 30))).toMatchObject({ kind: 'now', minutesLeft: 70 });
    expect(currentLessonInfo(state, at(10, 30)).lesson.pair).toBe(2);
    const next = currentLessonInfo(state, at(10, 5));
    expect(next.kind).toBe('next');
    expect(next.lesson.pair).toBe(2);
    expect(next.minutesUntil).toBe(5);
    expect(currentLessonInfo(state, at(20)).kind).toBe('finished');
    expect(currentLessonInfo(state, new Date(2026, 11, 19, 10)).kind).toBe('none'); // суббота
  });

  it('граница пары: в момент конца пара уже закончилась', () => {
    expect(currentLessonInfo(state, at(10, 0)).kind).toBe('next'); // 1 пара 08:30–10:00 закончилась, следующая в 10:10
    expect(currentLessonInfo(state, at(8, 30)).kind).toBe('now');
  });

  it('находит пересечение занятий', () => {
    const l = state.lessons.find((x) => x.weekday === 5 && x.pair === 2);
    expect(findOverlap(state.lessons, { id: 'new', weekday: 5, start: '11:00', end: '12:00' })).toMatchObject({ id: l.id });
    expect(findOverlap(state.lessons, { id: 'new', weekday: 5, start: '11:40', end: '12:10' })).toBeNull();
    expect(findOverlap(state.lessons, { id: l.id, weekday: 5, start: l.start, end: l.end })).toBeNull(); // себя не считаем
    expect(findOverlap(state.lessons, { id: 'new', weekday: 5, start: 'мусор', end: '12:00' })).toBeNull();
  });
});

describe('задания', () => {
  const now = at(12);
  it('счётчики', () => {
    const c = getCounts(state, now);
    expect(c.openTasks).toBe(5);
    expect(c.homeworkDone).toBe(3);
    expect(c.overdue).toBe(1); // «Задание по циклам» — срок был вчера
    expect(c.debts).toBe(2);
  });

  it('сортировка: сначала по сроку, выполненные в конце', () => {
    const sorted = sortHomework(state.homework);
    expect(sorted.slice(0, 5).every((h) => h.status !== 'done')).toBe(true);
    expect(sorted.slice(5).every((h) => h.status === 'done')).toBe(true);
    expect(sorted[0].title).toBe('Задание по циклам');
    expect(upcomingHomework(state, 2)).toHaveLength(2);
  });

  it('фильтры по статусу, предмету и сроку', () => {
    expect(filterHomework(state.homework, { status: 'done' }, now)).toHaveLength(3);
    expect(filterHomework(state.homework, { subjectId: 'demo-math' }, now)).toHaveLength(2);
    expect(filterHomework(state.homework, { term: 'overdue' }, now)).toHaveLength(1);
    expect(filterHomework(state.homework, { term: 'week' }, now).length).toBeGreaterThan(0);
    expect(filterHomework(state.homework, { status: 'done', subjectId: 'demo-eng' }, now)).toHaveLength(0);
  });

  it('просрочка с временем: в 23:59 дня срока ещё не просрочено, в полночь — просрочено', () => {
    const hw = state.homework.find((h) => h.id === 'demo-h1'); // срок завтра 23:59
    const s = { ...state, homework: [hw] };
    expect(getCounts(s, new Date(2026, 11, 19, 23, 58)).overdue).toBe(0);
    expect(getCounts(s, new Date(2026, 11, 20, 0, 1)).overdue).toBe(1);
  });
});

describe('календарь и статистика', () => {
  it('элементы дня и маркеры', () => {
    const items = itemsForDate(state, '2026-12-18');
    expect(items.lessons).toHaveLength(4);
    const m = dayMarkers(state, '2026-12-19');
    expect(m.events).toContain('personal');
    expect(m.homework).toBe(1);
  });

  it('статистика согласована со списками', () => {
    const s = computeStats(state, at(12));
    expect(s.hwTotal).toBe(8);
    expect(s.hwDone + s.pending + s.inProgress).toBe(s.hwTotal);
    expect(s.debts).toMatchObject({ open: 1, in_progress: 1, closed: 1, total: 3 });
    expect(s.history).toHaveLength(14);
    expect(s.history.at(-1).date).toBe('2026-12-18');
    expect(s.history.reduce((a, b) => a + b.done, 0)).toBe(3);
    expect(s.progress).toBe(Math.round(((3 + 1) / (8 + 3)) * 100));
  });

  it('статистика на пустых данных не делит на ноль', () => {
    const s = computeStats({ homework: [], debts: [], subjects: [] }, at(12));
    expect(s.progress).toBe(0);
    expect(s.bySubject).toEqual([]);
  });
});

describe('напоминания', () => {
  it('долг со сроком в ближайшие два дня попадает в напоминания, дальний — нет', () => {
    expect(getReminders(state, at(12)).filter((r) => r.kind === 'debt')).toEqual([]); // сроки долгов через 7 и 10 дней
    const soon = { ...state, debts: state.debts.map((d) => (d.id === 'demo-d1' ? { ...d, dueDate: '2026-12-19' } : d)) };
    const debts = getReminders(soon, at(12)).filter((r) => r.kind === 'debt');
    expect(debts).toHaveLength(1);
    expect(debts[0].refId).toBe('demo-d1');
    const closed = { ...soon, debts: soon.debts.map((d) => ({ ...d, status: 'closed' })) };
    expect(getReminders(closed, at(12)).filter((r) => r.kind === 'debt')).toEqual([]);
  });

  it('учитывает окно напоминания и выключатель', () => {
    const early = getReminders(state, at(12));
    expect(early.find((r) => r.refId === 'demo-h1')).toBeUndefined(); // до срока больше 24 часов
    const later = getReminders(state, new Date(2026, 11, 19, 12));
    expect(later.find((r) => r.refId === 'demo-h1')).toBeDefined();
    const off = { ...state, settings: { ...state.settings, remindersEnabled: false } };
    expect(getReminders(off, new Date(2026, 11, 19, 12))).toEqual([]);
  });

  it('событие напоминает за указанное время и не раньше', () => {
    // встреча завтра 15:00, напоминание за 15 минут
    expect(getReminders(state, new Date(2026, 11, 19, 14, 40)).find((r) => r.refId === 'demo-e3')).toBeUndefined();
    expect(getReminders(state, new Date(2026, 11, 19, 14, 50)).find((r) => r.refId === 'demo-e3')).toBeDefined();
    expect(getReminders(state, new Date(2026, 11, 19, 17, 0)).find((r) => r.refId === 'demo-e3')).toBeUndefined(); // давно прошло
  });

  it('выполненные задания не напоминают', () => {
    const done = { ...state, homework: state.homework.map((h) => ({ ...h, status: 'done' })) };
    expect(getReminders(done, new Date(2026, 11, 19, 12)).filter((r) => r.kind === 'homework')).toEqual([]);
  });
});

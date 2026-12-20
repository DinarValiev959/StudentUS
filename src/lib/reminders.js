import { daysBetween, formatShort, relativeDay, toDateStr, toTimestamp } from './dates.js';
import { EVENT_TYPES } from './constants.js';

const HOUR = 3600 * 1000;
const DEFAULT_EVENT_TIME = '09:00'; // событие без времени напоминаем в 9 утра

/**
 * Список активных напоминаний на момент now.
 * Функция чистая: она ничего не показывает, а только считает — так её легко проверить тестами.
 */
export function getReminders(state, now = new Date()) {
  if (!state.settings.remindersEnabled) return [];
  const nowMs = now.getTime();
  const today = toDateStr(now);
  const out = [];

  for (const h of state.homework) {
    if (h.status === 'done') continue;
    const due = toTimestamp(h.dueDate, h.dueTime);
    if (due >= nowMs && due - nowMs <= state.settings.hwRemindHours * HOUR) {
      out.push({
        key: `hw:${h.id}:${h.dueDate}:${h.dueTime}`,
        kind: 'homework',
        title: h.title,
        text: `Срок сдачи: ${relativeDay(h.dueDate, today).toLowerCase()}${h.dueTime ? ` в ${h.dueTime}` : ''}`,
        at: due,
        refId: h.id,
      });
    }
  }

  for (const e of state.events) {
    if (e.remindBefore === null || e.remindBefore === undefined) continue;
    const start = toTimestamp(e.date, e.time || DEFAULT_EVENT_TIME, false);
    const trigger = start - e.remindBefore * 60000;
    if (nowMs >= trigger && nowMs <= start + HOUR) {
      out.push({
        key: `ev:${e.id}:${e.date}:${e.time}:${e.remindBefore}`,
        kind: 'event',
        title: e.title,
        text: `${EVENT_TYPES[e.type]} · ${relativeDay(e.date, today).toLowerCase()}${e.time ? ` в ${e.time}` : ''}`,
        at: start,
        refId: e.id,
      });
    }
  }

  for (const d of state.debts) {
    if (d.status === 'closed' || !d.dueDate) continue;
    const diff = daysBetween(today, d.dueDate);
    if (diff >= 0 && diff <= 2) {
      const subject = state.subjects.find((s) => s.id === d.subjectId);
      out.push({
        key: `debt:${d.id}:${d.dueDate}`,
        kind: 'debt',
        title: `Долг: ${subject ? subject.name : 'предмет'}`,
        text: `Закрыть до ${formatShort(d.dueDate)}`,
        at: toTimestamp(d.dueDate, ''),
        refId: d.id,
      });
    }
  }

  return out.sort((a, b) => a.at - b.at);
}

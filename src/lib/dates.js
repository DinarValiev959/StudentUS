// Все даты в приложении — строки без часового пояса:
//   дата  'YYYY-MM-DD', время 'HH:MM'.
// Так нет сдвигов из-за часовых поясов и перехода на летнее/зимнее время.

export const MONTHS = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
];
export const MONTHS_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WEEKDAYS_FULL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

export const pad = (n) => String(n).padStart(2, '0');

export function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toTimeStr(d) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 'YYYY-MM-DD' -> локальная Date (00:00) или null, если строка некорректна. */
export function parseDateStr(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof s === 'string' ? s : '');
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}

export const isValidDateStr = (s) => parseDateStr(s) !== null;
export const isValidTimeStr = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** 'HH:MM' -> минуты от начала суток. */
export function timeToMinutes(t) {
  if (!isValidTimeStr(t)) return null;
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
}

export function minutesToTime(min) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function addDays(dateStr, n) {
  const d = parseDateStr(dateStr);
  if (!d) return dateStr;
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

/** Разница в днях b - a (целое, без влияния перехода на летнее время). */
export function daysBetween(a, b) {
  const da = parseDateStr(a);
  const db = parseDateStr(b);
  if (!da || !db) return NaN;
  return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
}

/** День недели: 1 = понедельник … 7 = воскресенье. */
export function weekdayOf(dateStr) {
  const d = parseDateStr(dateStr);
  if (!d) return 1;
  return ((d.getDay() + 6) % 7) + 1;
}

export function startOfWeek(dateStr) {
  return addDays(dateStr, -(weekdayOf(dateStr) - 1));
}

export function weekDates(dateStr) {
  const start = startOfWeek(dateStr);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Сетка месяца: 6 недель × 7 дней, начиная с понедельника. month: 0..11 */
export function monthGrid(year, month) {
  const first = toDateStr(new Date(year, month, 1));
  const start = startOfWeek(first);
  return Array.from({ length: 6 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d);
      const dt = parseDateStr(date);
      return { date, inMonth: dt.getMonth() === month };
    }),
  );
}

export function addMonths(year, month, delta) {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/** '2026-12-21' -> '21 дек' */
export function formatShort(dateStr) {
  const d = parseDateStr(dateStr);
  if (!d) return '';
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()].slice(0, 3)}`;
}

/** '2026-12-18' -> 'Пятница, 18 декабря' */
export function formatLong(dateStr) {
  const d = parseDateStr(dateStr);
  if (!d) return '';
  return `${WEEKDAYS_FULL[weekdayOf(dateStr) - 1]}, ${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
}

export function formatMonthTitle(year, month) {
  const t = MONTHS[month];
  return `${t.charAt(0).toUpperCase()}${t.slice(1)} ${year}`;
}

/** Человеческая подпись: Сегодня / Завтра / Вчера / через N дн. / N дн. назад / дата. */
export function relativeDay(dateStr, today) {
  const diff = daysBetween(today, dateStr);
  if (Number.isNaN(diff)) return '';
  if (diff === 0) return 'Сегодня';
  if (diff === 1) return 'Завтра';
  if (diff === -1) return 'Вчера';
  if (diff > 1 && diff <= 6) return `Через ${diff} ${plural(diff, 'день', 'дня', 'дней')}`;
  if (diff < -1 && diff >= -6) return `${-diff} ${plural(-diff, 'день', 'дня', 'дней')} назад`;
  return formatShort(dateStr);
}

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

/** Текущие дата и время как строки. */
export function nowParts(now = new Date()) {
  return { date: toDateStr(now), time: toTimeStr(now), minutes: now.getHours() * 60 + now.getMinutes() };
}

/** Момент в миллисекундах для даты (+ время). Без времени — конец дня. */
export function toTimestamp(dateStr, timeStr, endOfDayIfNoTime = true) {
  const d = parseDateStr(dateStr);
  if (!d) return NaN;
  if (isValidTimeStr(timeStr)) {
    d.setHours(Number(timeStr.slice(0, 2)), Number(timeStr.slice(3, 5)), 0, 0);
  } else if (endOfDayIfNoTime) {
    d.setHours(23, 59, 59, 999);
  }
  return d.getTime();
}

export function formatDuration(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} ч ${r} мин` : `${h} ч`;
}

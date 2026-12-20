import { describe, expect, it } from 'vitest';
import {
  addDays, daysBetween, formatLong, formatShort, isValidDateStr, isValidTimeStr, monthGrid,
  parseDateStr, plural, relativeDay, startOfWeek, timeToMinutes, toDateStr, toTimestamp, weekdayOf,
} from '../src/lib/dates.js';

describe('даты', () => {
  it('проверяет корректность дат и времени', () => {
    expect(isValidDateStr('2026-12-18')).toBe(true);
    expect(isValidDateStr('2026-02-30')).toBe(false);
    expect(isValidDateStr('2026-13-01')).toBe(false);
    expect(isValidDateStr('18.12.2026')).toBe(false);
    expect(isValidDateStr(null)).toBe(false);
    expect(isValidTimeStr('23:59')).toBe(true);
    expect(isValidTimeStr('24:00')).toBe(false);
    expect(isValidTimeStr('9:00')).toBe(false);
  });

  it('учитывает високосный год', () => {
    expect(isValidDateStr('2028-02-29')).toBe(true);
    expect(isValidDateStr('2027-02-29')).toBe(false);
  });

  it('addDays переходит через границы месяцев и годов', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('daysBetween не ломается на переходе времени', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-12-18', '2026-12-18')).toBe(0);
    expect(daysBetween('2026-12-18', '2026-12-10')).toBe(-8);
  });

  it('день недели: понедельник = 1, воскресенье = 7', () => {
    expect(weekdayOf('2026-12-18')).toBe(5); // пятница
    expect(weekdayOf('2026-12-21')).toBe(1);
    expect(weekdayOf('2026-12-20')).toBe(7);
    expect(startOfWeek('2026-12-18')).toBe('2026-12-14');
  });

  it('сетка месяца всегда 6 недель по 7 дней и начинается с понедельника', () => {
    const grid = monthGrid(2026, 11);
    expect(grid).toHaveLength(6);
    grid.forEach((w) => expect(w).toHaveLength(7));
    expect(weekdayOf(grid[0][0].date)).toBe(1);
    expect(grid.flat().filter((c) => c.inMonth)).toHaveLength(31);
  });

  it('форматирует даты по-русски', () => {
    expect(formatShort('2026-12-21')).toBe('21 дек');
    expect(formatLong('2026-12-18')).toBe('Пятница, 18 декабря');
    expect(formatShort('мусор')).toBe('');
  });

  it('relativeDay', () => {
    expect(relativeDay('2026-12-18', '2026-12-18')).toBe('Сегодня');
    expect(relativeDay('2026-12-19', '2026-12-18')).toBe('Завтра');
    expect(relativeDay('2026-12-17', '2026-12-18')).toBe('Вчера');
    expect(relativeDay('2026-12-21', '2026-12-18')).toBe('Через 3 дня');
    expect(relativeDay('2026-12-13', '2026-12-18')).toBe('5 дней назад');
    expect(relativeDay('2027-01-20', '2026-12-18')).toBe('20 янв');
  });

  it('plural', () => {
    expect(plural(1, 'день', 'дня', 'дней')).toBe('день');
    expect(plural(2, 'день', 'дня', 'дней')).toBe('дня');
    expect(plural(5, 'день', 'дня', 'дней')).toBe('дней');
    expect(plural(11, 'день', 'дня', 'дней')).toBe('дней');
    expect(plural(21, 'день', 'дня', 'дней')).toBe('день');
  });

  it('toTimestamp: без времени — конец дня', () => {
    const endOfDay = new Date(toTimestamp('2026-12-18', ''));
    expect(endOfDay.getHours()).toBe(23);
    expect(toDateStr(endOfDay)).toBe('2026-12-18');
    const t = new Date(toTimestamp('2026-12-18', '08:30'));
    expect(t.getHours()).toBe(8);
    expect(t.getMinutes()).toBe(30);
    expect(Number.isNaN(toTimestamp('xx', ''))).toBe(true);
  });

  it('timeToMinutes и parseDateStr на мусоре', () => {
    expect(timeToMinutes('10:10')).toBe(610);
    expect(timeToMinutes('abc')).toBeNull();
    expect(parseDateStr(undefined)).toBeNull();
  });
});

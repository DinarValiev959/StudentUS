import { describe, expect, it } from 'vitest';
import { emptyState, normalizeUrl, sanitizeState, validateEntity } from '../src/lib/schema.js';

const base = { id: 'x1', createdAt: 1 };

describe('проверка записей', () => {
  it('предмет: нужен непустой trimmed-название и цвет', () => {
    expect(validateEntity('subjects', { ...base, name: '  Физика ', color: 'blue' }).data.name).toBe('Физика');
    expect(validateEntity('subjects', { ...base, name: '   ', color: 'blue' }).errors.name).toBeTruthy();
    expect(validateEntity('subjects', { ...base, name: 'A', color: 'нет-такого' }).errors.color).toBeTruthy();
    expect(validateEntity('subjects', { ...base, name: 'A'.repeat(81), color: 'blue' }).ok).toBe(false);
  });

  it('занятие: конец позже начала, числа приводятся из строк', () => {
    const ok = validateEntity('lessons', { ...base, subjectId: 's', weekday: '3', pair: '2', start: '10:10', end: '11:40' });
    expect(ok.ok).toBe(true);
    expect(ok.data.weekday).toBe(3);
    const bad = validateEntity('lessons', { ...base, subjectId: 's', weekday: 3, pair: 2, start: '11:40', end: '10:10' });
    expect(bad.errors.end).toBeTruthy();
    expect(validateEntity('lessons', { ...base, subjectId: 's', weekday: 8, pair: 2, start: '10:00', end: '11:00' }).ok).toBe(false);
    expect(validateEntity('lessons', { ...base, subjectId: '', weekday: 1, pair: 1, start: '10:00', end: '11:00' }).errors.subjectId).toBeTruthy();
  });

  it('задание: срок обязателен и должен быть настоящей датой', () => {
    const h = { ...base, subjectId: 's', title: 'ДЗ' };
    expect(validateEntity('homework', { ...h, dueDate: '2026-12-18' }).ok).toBe(true);
    expect(validateEntity('homework', { ...h, dueDate: '' }).errors.dueDate).toBeTruthy();
    expect(validateEntity('homework', { ...h, dueDate: '2026-02-31' }).errors.dueDate).toBeTruthy();
    expect(validateEntity('homework', { ...h, dueDate: '2026-12-18', dueTime: '25:00' }).errors.dueTime).toBeTruthy();
    expect(validateEntity('homework', { ...h, title: '', dueDate: '2026-12-18' }).errors.title).toBeTruthy();
    expect(validateEntity('homework', { ...h, dueDate: '2026-12-18', status: 'abc' }).ok).toBe(false);
  });

  it('событие: напоминание приводится к числу или null', () => {
    const e = { ...base, type: 'exam', title: 'Экзамен', date: '2026-12-30' };
    expect(validateEntity('events', { ...e, remindBefore: '60' }).data.remindBefore).toBe(60);
    expect(validateEntity('events', { ...e, remindBefore: '' }).data.remindBefore).toBeNull();
    expect(validateEntity('events', { ...e }).data.remindBefore).toBeNull();
    expect(validateEntity('events', { ...e, remindBefore: -5 }).ok).toBe(false);
  });

  it('заметка требует заголовок или текст', () => {
    expect(validateEntity('notes', { ...base, updatedAt: 1, title: '', body: '' }).ok).toBe(false);
    expect(validateEntity('notes', { ...base, updatedAt: 1, title: '', body: 'текст' }).ok).toBe(true);
  });

  it('закладка: только http/https, схема добавляется сама', () => {
    expect(normalizeUrl('example.com/a')).toBe('https://example.com/a');
    expect(validateEntity('bookmarks', { ...base, title: 'T', url: 'example.com' }).data.url).toBe('https://example.com/');
    expect(validateEntity('bookmarks', { ...base, title: 'T', url: 'javascript:alert(1)' }).errors.url).toBeTruthy();
    expect(validateEntity('bookmarks', { ...base, title: 'T', url: 'data:text/html,hi' }).errors.url).toBeTruthy();
    expect(validateEntity('bookmarks', { ...base, title: 'T', url: '' }).errors.url).toBeTruthy();
    expect(validateEntity('bookmarks', { ...base, title: 'T', url: '', fileId: 'f1' }).ok).toBe(true);
  });

  it('комментарий к долгу не может быть пустым', () => {
    const d = { ...base, subjectId: 's', type: 'lab' };
    expect(validateEntity('debts', { ...d, comments: [{ id: 'c', text: '  ', createdAt: 1 }] }).ok).toBe(false);
    expect(validateEntity('debts', { ...d, comments: [{ id: 'c', text: 'ок', createdAt: 1 }] }).ok).toBe(true);
  });
});

describe('sanitizeState — защита от битых данных', () => {
  it('мусор вместо состояния даёт пустое состояние', () => {
    expect(sanitizeState(null).valid).toBe(false);
    expect(sanitizeState('строка').valid).toBe(false);
    expect(sanitizeState([]).valid).toBe(false);
    expect(sanitizeState(5).state).toEqual(emptyState());
  });

  it('выбрасывает битые записи и считает их', () => {
    const { state, dropped } = sanitizeState({
      subjects: [{ id: 's1', name: 'Мат', color: 'blue', createdAt: 1 }, { id: 's2', name: '', color: 'blue', createdAt: 1 }, 42, null],
      homework: 'не массив',
    });
    expect(state.subjects).toHaveLength(1);
    expect(dropped).toBe(3);
    expect(state.homework).toEqual([]);
  });

  it('убирает дубли id и «висячие» ссылки', () => {
    const subj = { id: 's1', name: 'Мат', color: 'blue', createdAt: 1 };
    const { state } = sanitizeState({
      subjects: [subj, { ...subj, name: 'Дубль' }],
      homework: [
        { id: 'h1', subjectId: 's1', title: 'A', dueDate: '2026-12-18', createdAt: 1 },
        { id: 'h2', subjectId: 'нет', title: 'B', dueDate: '2026-12-18', createdAt: 1 },
      ],
      events: [{ id: 'e1', type: 'exam', title: 'E', date: '2026-12-18', subjectId: 'нет', createdAt: 1 }],
    });
    expect(state.subjects).toHaveLength(1);
    expect(state.homework.map((h) => h.id)).toEqual(['h1']);
    expect(state.events[0].subjectId).toBeNull();
  });
});

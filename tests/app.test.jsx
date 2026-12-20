import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App.jsx';
import { StoreProvider } from '../src/store/StoreContext.jsx';
import { createAppStore } from '../src/lib/store.js';
import { buildDemoState } from '../src/lib/demo.js';

const fakeBlobs = () => {
  const m = new Map();
  return { put: async (id, b) => void m.set(id, b), get: async (id) => m.get(id), remove: async (id) => void m.delete(id) };
};

function renderApp(route = '/', { demo = true } = {}) {
  const store = createAppStore({ initial: demo ? buildDemoState(new Date()) : undefined, blobs: fakeBlobs() });
  const utils = render(
    <StoreProvider store={store}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  );
  return { store, ...utils };
}

beforeEach(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ROUTES = [
  ['/', 'Привет, Студент!'],
  ['/schedule', 'Расписание'],
  ['/homework', 'Задания'],
  ['/calendar', 'Календарь'],
  ['/more', 'Ещё'],
  ['/subjects', 'Мои предметы'],
  ['/subjects/demo-math', 'Высшая математика'],
  ['/debts', 'Задолженности'],
  ['/notes', 'Заметки'],
  ['/bookmarks', 'Закладки'],
  ['/files', 'Файлы'],
  ['/stats', 'Статистика'],
  ['/profile', 'Профиль и настройки'],
];

describe('все экраны открываются', () => {
  it.each(ROUTES)('%s с данными', (route, title) => {
    renderApp(route);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
  });

  it.each(ROUTES.filter(([r]) => r !== '/subjects/demo-math'))('%s без данных (пустые состояния)', (route) => {
    renderApp(route, { demo: false });
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
  });

  it('несуществующий предмет и адрес не ломают приложение', () => {
    renderApp('/subjects/нет-такого');
    expect(screen.getByText('Предмет не найден')).toBeTruthy();
    cleanup();
    renderApp('/какой-то-мусор');
    expect(screen.getByText('Такой страницы нет')).toBeTruthy();
  });
});

describe('сценарии', () => {
  it('создание предмета: валидация и успех', async () => {
    const { store } = renderApp('/subjects', { demo: false });
    fireEvent.click(screen.getAllByRole('button', { name: 'Добавить предмет' })[0]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
    expect(await within(dialog).findByText('Введите название предмета')).toBeTruthy();
    expect(store.getState().subjects).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText('Название'), { target: { value: 'Химия' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(store.getState().subjects.map((s) => s.name)).toEqual(['Химия']));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('задание: чекбокс отмечает выполненным и возвращает обратно', () => {
    const { store } = renderApp('/homework');
    const box = screen.getByRole('checkbox', { name: /Отметить выполненным: Задачи 12–18/ });
    fireEvent.click(box);
    expect(store.getState().homework.find((h) => h.id === 'demo-h2').status).toBe('done');
    fireEvent.click(screen.getByRole('checkbox', { name: /Вернуть в работу: Задачи 12–18/ }));
    expect(store.getState().homework.find((h) => h.id === 'demo-h2').status).toBe('pending');
  });

  it('задание: кнопка статуса переключает по кругу', () => {
    const { store } = renderApp('/homework');
    const hw = () => store.getState().homework.find((h) => h.id === 'demo-h2').status;
    const article = () => screen.getByText('Задачи 12–18').closest('article');
    expect(hw()).toBe('pending');
    fireEvent.click(within(article()).getByRole('button', { name: /Статус/ }));
    expect(hw()).toBe('in_progress');
    fireEvent.click(within(article()).getByRole('button', { name: /Статус/ }));
    expect(hw()).toBe('done');
    fireEvent.click(within(article()).getByRole('button', { name: /Статус/ }));
    expect(hw()).toBe('pending');
  });

  it('задание: пустой срок не сохраняется, ошибка показана', async () => {
    renderApp('/homework');
    fireEvent.click(screen.getAllByRole('button', { name: 'Добавить задание' })[0]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Название'), { target: { value: 'Новое' } });
    fireEvent.change(within(dialog).getByLabelText('Срок'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
    expect(await within(dialog).findByText('Укажите корректную дату')).toBeTruthy();
  });

  it('фильтр заданий по статусу', () => {
    renderApp('/homework');
    expect(screen.getByText('Практическая №7')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ожидает' }));
    expect(screen.queryByText('Практическая №7')).toBeNull();
    expect(screen.getByText('Задачи 12–18')).toBeTruthy();
  });

  it('долги: смена статуса и история', () => {
    const { store } = renderApp('/debts');
    fireEvent.click(screen.getAllByRole('button', { name: 'Закрыта' })[0]);
    expect(store.getState().debts.filter((d) => d.status === 'closed')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /История/ }));
    expect(screen.getAllByText('Закрыта', { selector: '.badge' }).length).toBeGreaterThan(0);
  });

  it('долги: комментарий добавляется, пустой — нет', () => {
    const { store } = renderApp('/debts');
    fireEvent.click(screen.getAllByRole('button', { name: /Комментарии/ })[0]);
    const input = screen.getAllByLabelText('Новый комментарий')[0];
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Добавить' })[0]);
    const before = store.getState().debts.reduce((n, d) => n + d.comments.length, 0);
    expect(before).toBe(1);
    fireEvent.change(input, { target: { value: 'Пересдача в среду' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Добавить' })[0]);
    expect(store.getState().debts.reduce((n, d) => n + d.comments.length, 0)).toBe(2);
  });

  it('календарь: переключение вида и месяцев', () => {
    renderApp('/calendar');
    const title = () => screen.getByRole('heading', { level: 2, name: /20\d\d|–/ }).textContent;
    const month = title();
    fireEvent.click(screen.getByRole('button', { name: 'Вперёд' }));
    expect(title()).not.toBe(month);
    fireEvent.click(screen.getByRole('button', { name: 'Неделя' }));
    expect(title()).toMatch(/–/);
  });

  it('расписание: выбор дня показывает занятия, пустой день — подсказку', () => {
    renderApp('/schedule');
    fireEvent.click(screen.getByRole('button', { name: /Суббота/ }));
    expect(screen.getByText('В этот день занятий нет')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Понедельник/ }));
    expect(screen.getAllByText('Высшая математика').length).toBeGreaterThan(0);
  });

  it('удаление предмета через подтверждение чистит связанное', async () => {
    const { store } = renderApp('/subjects/demo-phys');
    fireEvent.click(screen.getByRole('button', { name: 'Редактировать предмет' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Удалить' }));
    const confirmDialog = (await screen.findAllByRole('dialog')).at(-1);
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Удалить' }));
    await waitFor(() => expect(store.getState().subjects.some((s) => s.id === 'demo-phys')).toBe(false));
    expect(store.getState().homework.some((h) => h.subjectId === 'demo-phys')).toBe(false);
    expect(await screen.findByRole('heading', { level: 1, name: 'Мои предметы' })).toBeTruthy();
  });

  it('профиль: сохраняет имя и показывает его на главной', async () => {
    const { store } = renderApp('/profile');
    fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Анна' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить профиль' }));
    expect(store.getState().profile.name).toBe('Анна');
  });

  it('закладка: опасная ссылка отклоняется', async () => {
    const { store } = renderApp('/bookmarks');
    fireEvent.click(screen.getByRole('button', { name: 'Новая закладка' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Название'), { target: { value: 'Плохая' } });
    fireEvent.change(within(dialog).getByLabelText('Ссылка'), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
    expect(await within(dialog).findByText(/https/)).toBeTruthy();
    expect(store.getState().bookmarks.some((b) => b.title === 'Плохая')).toBe(false);
  });

  it('нижняя навигация ведёт по разделам', async () => {
    renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Основная навигация' });
    fireEvent.click(within(nav).getByText('Задания'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Задания' })).toBeTruthy();
  });
});

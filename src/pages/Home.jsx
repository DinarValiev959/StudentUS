import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner, Badge, Button, EmptyState, PageHeader, ProgressRing, SubjectTile, useConfirm } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { LessonRow, dueLabel } from '../components/items.jsx';
import { HomeworkSheet, SubjectSheet } from '../components/forms.jsx';
import { useAppState, useNow, useStore } from '../store/StoreContext.jsx';
import { currentLessonInfo, getCounts, isOverdue, sortActiveDebts, activeDebts, subjectById, upcomingHomework } from '../lib/selectors.js';
import { formatDuration, formatLong, formatShort, plural, relativeDay, toDateStr } from '../lib/dates.js';
import { getReminders } from '../lib/reminders.js';
import { buildDemoState } from '../lib/demo.js';

export default function Home() {
  const state = useAppState();
  const store = useStore();
  const now = useNow();
  const confirm = useConfirm();
  const [sheet, setSheet] = useState(null);

  const today = toDateStr(now);
  const info = currentLessonInfo(state, now);
  const counts = getCounts(state, now);
  const reminders = getReminders(state, now).slice(0, 3);
  const upcoming = upcomingHomework(state, 4);
  const nextTask = upcomingHomework(state, 1)[0];
  const nextDebt = sortActiveDebts(activeDebts(state)).find((d) => d.dueDate);
  const name = state.profile.name.trim();
  const percent = counts.homeworkTotal ? Math.round((counts.homeworkDone / counts.homeworkTotal) * 100) : 0;

  const loadDemo = async () => {
    const ok =
      state.subjects.length === 0 ||
      (await confirm({ title: 'Заменить данные демо-примером?', text: 'Все ваши текущие данные будут заменены.', confirmLabel: 'Заменить' }));
    if (ok) store.replaceAll(buildDemoState(new Date()));
  };

  const hero = (() => {
    const l = info.lesson;
    const subject = l ? subjectById(state, l.subjectId) : null;
    const sub = l ? [`${l.start}–${l.end}`, l.room ? `ауд. ${l.room}` : '', l.teacher || subject?.teacher].filter(Boolean).join(' · ') : '';
    if (info.kind === 'now') return { cap: `Сейчас идёт · ${l.pair} пара`, title: subject?.name ?? 'Занятие', sub, pill: `ещё ${formatDuration(info.minutesLeft)}` };
    if (info.kind === 'next') return { cap: `Дальше · ${l.pair} пара`, title: subject?.name ?? 'Занятие', sub, pill: `через ${formatDuration(info.minutesUntil)}` };
    if (info.kind === 'finished') return { cap: 'Сегодня', title: 'Занятия закончились', sub: `Пар сегодня было: ${info.lessons.length}`, pill: null };
    return { cap: 'Сегодня', title: 'Занятий нет', sub: 'Хороший день, чтобы заняться заданиями', pill: null };
  })();

  return (
    <div className="page">
      <PageHeader
        caption={formatLong(today)}
        title={name ? `Привет, ${name}!` : 'Привет!'}
        actions={
          <Link to="/profile" className="icon-btn" aria-label="Профиль">
            <Icon name="user" />
          </Link>
        }
      />

      {counts.overdue > 0 ? (
        <Banner tone="danger">
          <Link to="/homework" style={{ fontWeight: 800 }}>
            Просрочено {counts.overdue} {plural(counts.overdue, 'задание', 'задания', 'заданий')}
          </Link>
        </Banner>
      ) : null}
      {reminders.map((r) => (
        <Banner key={r.key} tone="info">
          <b>{r.title}</b> — {r.text}
        </Banner>
      ))}

      {state.subjects.length === 0 ? (
        <EmptyState
          icon="graduation"
          title="Начните с предметов"
          text="Добавьте свои дисциплины — к ним привяжутся расписание, задания, долги и заметки. Или посмотрите приложение на примере."
          action={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Button onClick={() => setSheet({ type: 'subject' })}>Добавить предмет</Button>
              <Button variant="ghost" onClick={loadDemo}>Загрузить пример</Button>
            </div>
          }
        />
      ) : null}

      <section className="hero" aria-label="Занятие">
        <div className="cap">{hero.cap}</div>
        <h2>{hero.title}</h2>
        {hero.sub ? <div className="sub">{hero.sub}</div> : null}
        {hero.pill ? <div className="pill">{hero.pill}</div> : null}
      </section>

      <div className="tiles">
        <Link to="/homework" className="tile yellow" aria-label={`Задач в работе: ${counts.openTasks}`}>
          <div className="num">{counts.openTasks}</div>
          <div className="lbl">{plural(counts.openTasks, 'задача', 'задачи', 'задач')} в работе</div>
          <div className="hint">{nextTask ? `ближайшая — ${relativeDay(nextTask.dueDate, today).toLowerCase()}` : 'всё сделано'}</div>
        </Link>
        <Link to="/debts" className="tile coral" aria-label={`Учебных долгов: ${counts.debts}`}>
          <div className="num">{counts.debts}</div>
          <div className="lbl">{plural(counts.debts, 'учебный долг', 'учебных долга', 'учебных долгов')}</div>
          <div className="hint">{nextDebt ? `срок: ${formatShort(nextDebt.dueDate)}` : counts.debts ? 'сроки не указаны' : 'долгов нет'}</div>
        </Link>
      </div>

      <Link to="/stats" className="card progress-card" aria-label="Статистика">
        <div>
          <div className="big">{counts.homeworkTotal ? `${counts.homeworkDone} из ${counts.homeworkTotal}` : 'Пока нет заданий'}</div>
          <div className="small bold muted">{counts.homeworkTotal ? 'заданий выполнено' : 'Добавьте первое в разделе «Задания»'}</div>
        </div>
        <ProgressRing percent={percent} />
      </Link>

      <section className="stack" style={{ gap: 4 }}>
        <div className="section-title">
          <h2>Расписание на сегодня</h2>
          <Link to="/schedule" className="link-btn">Всё</Link>
        </div>
        {info.lessons.length ? (
          <div className="card flush">
            {info.lessons.map((l) => (
              <LessonRow key={l.id} lesson={l} subject={subjectById(state, l.subjectId)} highlight={info.kind === 'now' && info.lesson.id === l.id} />
            ))}
          </div>
        ) : (
          <div className="card muted">Сегодня занятий нет.</div>
        )}
      </section>

      <section className="stack" style={{ gap: 4 }}>
        <div className="section-title">
          <h2>Ближайшие дедлайны</h2>
          <Link to="/homework" className="link-btn">Все</Link>
        </div>
        {upcoming.length ? (
          <div className="card flush">
            {upcoming.map((h) => {
              const subject = subjectById(state, h.subjectId);
              const overdue = isOverdue(h, now.getTime());
              return (
                <button key={h.id} type="button" className="row" onClick={() => setSheet({ type: 'hw', item: h })}>
                  <SubjectTile color={subject?.color}><Icon name="file" size={22} /></SubjectTile>
                  <div className="grow">
                    <div className="row-title">{h.title}</div>
                    <div className="row-sub">{subject?.name ?? ''}</div>
                  </div>
                  <Badge tone={overdue ? 'danger' : 'warn'}>{overdue ? 'Просрочено' : dueLabel(h.dueDate, h.dueTime, today)}</Badge>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="card muted">Ближайших дедлайнов нет.</div>
        )}
      </section>

      {state.subjects.length > 0 && state.homework.length === 0 && state.lessons.length === 0 ? (
        <Button variant="ghost" onClick={loadDemo}>Посмотреть на примере</Button>
      ) : null}

      {sheet?.type === 'subject' ? <SubjectSheet onClose={() => setSheet(null)} /> : null}
      {sheet?.type === 'hw' ? <HomeworkSheet homework={sheet.item} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

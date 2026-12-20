import { useState } from 'react';
import { Badge, IconButton, PageHeader, Segmented, SubjectTile } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { LessonRow } from '../components/items.jsx';
import { EventSheet, HomeworkSheet } from '../components/forms.jsx';
import { useAppState, useNow } from '../store/StoreContext.jsx';
import { dayMarkers, itemsForDate, subjectById } from '../lib/selectors.js';
import { EVENT_COLORS, EVENT_TYPES, HW_STATUS } from '../lib/constants.js';
import {
  WEEKDAYS_FULL, WEEKDAYS_SHORT, addDays, addMonths, formatLong, formatMonthTitle, formatShort, monthGrid, parseDateStr, startOfWeek, toDateStr, weekDates, weekdayOf,
} from '../lib/dates.js';

const HW_DOT = '#EA580C';

function DayItems({ date, onHomework, onEvent, empty = 'В этот день ничего не запланировано.' }) {
  const state = useAppState();
  const { lessons, homework, events } = itemsForDate(state, date);
  if (!lessons.length && !homework.length && !events.length) return <div className="card muted small">{empty}</div>;
  return (
    <div className="card flush">
      {lessons.map((l) => (
        <LessonRow key={l.id} lesson={l} subject={subjectById(state, l.subjectId)} />
      ))}
      {homework.map((h) => {
        const subject = subjectById(state, h.subjectId);
        return (
          <button key={h.id} type="button" className="row" onClick={() => onHomework(h)}>
            <SubjectTile color={subject?.color}><Icon name="file" size={22} /></SubjectTile>
            <div className="grow">
              <div className="row-title">Срок: {h.title}</div>
              <div className="row-sub">{[subject?.name, h.dueTime].filter(Boolean).join(' · ')}</div>
            </div>
            <Badge tone={h.status === 'done' ? 'ok' : undefined}>{HW_STATUS[h.status]}</Badge>
          </button>
        );
      })}
      {events.map((e) => {
        const c = EVENT_COLORS[e.type];
        const subject = subjectById(state, e.subjectId);
        return (
          <button key={e.id} type="button" className="row" onClick={() => onEvent(e)}>
            <div className="sq" style={{ '--c-bg': c.bg, '--c-fg': c.fg }}><Icon name="calendar" size={22} /></div>
            <div className="grow">
              <div className="row-title">{e.title}</div>
              <div className="row-sub">{[EVENT_TYPES[e.type], e.time, subject?.name].filter(Boolean).join(' · ')}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export default function Calendar() {
  const state = useAppState();
  const now = useNow(60000);
  const today = toDateStr(now);
  const [view, setView] = useState('month');
  const [selected, setSelected] = useState(today);
  const [sheet, setSheet] = useState(null);

  const sel = parseDateStr(selected) || parseDateStr(today);
  const year = sel.getFullYear();
  const month = sel.getMonth();

  const shift = (delta) => {
    if (view === 'week') return setSelected(addDays(selected, delta * 7));
    const t = addMonths(year, month, delta);
    const dim = new Date(t.year, t.month + 1, 0).getDate();
    setSelected(toDateStr(new Date(t.year, t.month, Math.min(sel.getDate(), dim))));
  };

  const title = view === 'month' ? formatMonthTitle(year, month) : `${formatShort(startOfWeek(selected))} – ${formatShort(addDays(startOfWeek(selected), 6))}`;
  const addEvent = (date) => setSheet({ type: 'event', defaults: { date } });
  const handlers = { onHomework: (h) => setSheet({ type: 'hw', item: h }), onEvent: (e) => setSheet({ type: 'event', item: e }) };

  return (
    <div className="page">
      <PageHeader caption="Занятия, сроки, экзамены, события" title="Календарь" actions={<IconButton icon="plus" label="Добавить событие" variant="primary" onClick={() => addEvent(selected)} />} />

      <Segmented label="Вид" value={view} onChange={setView} options={[{ value: 'month', label: 'Месяц' }, { value: 'week', label: 'Неделя' }]} />

      <div className="cal-head">
        <IconButton icon="left" label="Назад" onClick={() => shift(-1)} />
        <h2 aria-live="polite">{title}</h2>
        <IconButton icon="right" label="Вперёд" onClick={() => shift(1)} />
      </div>
      {selected !== today ? (
        <button type="button" className="link-btn" style={{ alignSelf: 'center', marginTop: -8 }} onClick={() => setSelected(today)}>
          Сегодня
        </button>
      ) : null}

      {view === 'month' ? (
        <>
          <div className="card" style={{ padding: 10 }}>
            <div className="cal-grid" role="grid" aria-label={formatMonthTitle(year, month)}>
              {WEEKDAYS_SHORT.map((d) => (
                <div key={d} className="cal-dow" role="columnheader">{d}</div>
              ))}
              {monthGrid(year, month).flat().map(({ date, inMonth }) => {
                const m = dayMarkers(state, date);
                const dots = [];
                if (m.homework) dots.push(HW_DOT);
                m.events.forEach((t) => dots.push(EVENT_COLORS[t].dot));
                return (
                  <button
                    key={date}
                    type="button"
                    className={`cal-cell${inMonth ? '' : ' out'}${date === today ? ' today' : ''}`}
                    aria-pressed={date === selected}
                    aria-label={formatLong(date)}
                    onClick={() => setSelected(date)}
                  >
                    <span>{Number(date.slice(8))}</span>
                    <span className="cal-dots">
                      {dots.slice(0, 3).map((c, i) => (
                        <i key={i} style={{ '--d': c }} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="legend" aria-label="Обозначения">
            <span><i style={{ '--d': HW_DOT }} /> Срок задания</span>
            {Object.entries(EVENT_TYPES).map(([k, label]) => (
              <span key={k}><i style={{ '--d': EVENT_COLORS[k].dot }} /> {label}</span>
            ))}
          </div>
          <section className="day-block">
            <h3>{formatLong(selected)}</h3>
            <DayItems date={selected} {...handlers} />
          </section>
        </>
      ) : (
        weekDates(selected).map((date) => (
          <section key={date} className="day-block">
            <h3>
              {WEEKDAYS_FULL[weekdayOf(date) - 1]}, {formatShort(date)}
              {date === today ? ' · сегодня' : ''}
            </h3>
            <DayItems date={date} empty="Свободный день." {...handlers} />
          </section>
        ))
      )}

      {sheet?.type === 'event' ? <EventSheet event={sheet.item} defaults={sheet.defaults} onClose={() => setSheet(null)} /> : null}
      {sheet?.type === 'hw' ? <HomeworkSheet homework={sheet.item} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

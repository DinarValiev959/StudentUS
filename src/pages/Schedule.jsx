import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, IconButton, PageHeader } from '../components/ui.jsx';
import { LessonRow } from '../components/items.jsx';
import { LessonSheet } from '../components/forms.jsx';
import { useAppState, useNow } from '../store/StoreContext.jsx';
import { currentLessonInfo, lessonsForWeekday, subjectById } from '../lib/selectors.js';
import { WEEKDAYS_FULL, WEEKDAYS_SHORT, toDateStr, weekDates, weekdayOf } from '../lib/dates.js';

export default function Schedule() {
  const state = useAppState();
  const now = useNow();
  const today = toDateStr(now);
  const todayWd = weekdayOf(today);
  const [weekday, setWeekday] = useState(todayWd);
  const [sheet, setSheet] = useState(null);
  const dates = weekDates(today);
  const lessons = lessonsForWeekday(state, weekday);
  const info = currentLessonInfo(state, now);
  const noSubjects = state.subjects.length === 0;

  const add = () => setSheet({ lesson: null, defaults: { weekday } });

  return (
    <div className="page">
      <PageHeader
        caption="Повторяется каждую неделю"
        title="Расписание"
        actions={!noSubjects ? <IconButton icon="plus" label="Добавить занятие" variant="primary" onClick={add} /> : null}
      />

      <div className="days" role="group" aria-label="День недели">
        {WEEKDAYS_SHORT.map((label, i) => {
          const wd = i + 1;
          const has = state.lessons.some((l) => l.weekday === wd);
          return (
            <button key={wd} type="button" className="day" aria-pressed={weekday === wd} aria-label={`${WEEKDAYS_FULL[i]}${wd === todayWd ? ' (сегодня)' : ''}`} onClick={() => setWeekday(wd)}>
              <small>{label}</small>
              <b>{Number(dates[i].slice(8))}</b>
              <span className="has" style={{ visibility: has ? 'visible' : 'hidden' }} />
            </button>
          );
        })}
      </div>

      {noSubjects ? (
        <EmptyState
          icon="graduation"
          title="Сначала добавьте предмет"
          text="Занятия привязываются к предметам."
          action={<Link to="/subjects" className="btn">Перейти к предметам</Link>}
        />
      ) : lessons.length ? (
        <>
          <h2 style={{ fontSize: 17, fontWeight: 800, padding: '0 4px' }}>{WEEKDAYS_FULL[weekday - 1]}</h2>
          <div className="card flush">
            {lessons.map((l) => (
              <LessonRow
                key={l.id}
                lesson={l}
                subject={subjectById(state, l.subjectId)}
                highlight={weekday === todayWd && info.kind === 'now' && info.lesson.id === l.id}
                onClick={() => setSheet({ lesson: l })}
              />
            ))}
          </div>
          <Button block onClick={add}>Добавить занятие</Button>
        </>
      ) : (
        <EmptyState icon="clock" title="В этот день занятий нет" text={`Добавьте занятия на ${WEEKDAYS_FULL[weekday - 1].toLowerCase()}.`} action={<Button onClick={add}>Добавить занятие</Button>} />
      )}

      {sheet ? <LessonSheet lesson={sheet.lesson} defaults={sheet.defaults} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

import { Link } from 'react-router-dom';
import { EmptyState, PageHeader, ProgressRing, colorVars } from '../components/ui.jsx';
import { useAppState, useNow } from '../store/StoreContext.jsx';
import { computeStats } from '../lib/selectors.js';
import { plural } from '../lib/dates.js';

export default function Stats() {
  const state = useAppState();
  const now = useNow(60000);
  const s = computeStats(state, now);
  const empty = s.hwTotal === 0 && s.debts.total === 0;
  const max = Math.max(1, ...s.history.map((h) => h.done));
  const week = s.history.slice(-7).reduce((a, h) => a + h.done, 0);

  return (
    <div className="page">
      <PageHeader caption="Ваш прогресс" title="Статистика" back="/more" />

      {empty ? (
        <EmptyState icon="chart" title="Пока нечего считать" text="Статистика появится, когда вы добавите задания или задолженности." action={<Link to="/homework" className="btn">К заданиям</Link>} />
      ) : (
        <>
          <div className="card progress-card">
            <div>
              <div className="big">Общий прогресс</div>
              <div className="small bold muted">выполнено заданий и закрыто долгов</div>
            </div>
            <ProgressRing percent={s.progress} size={72} />
          </div>

          <section className="stat-grid" aria-label="Задания">
            <div className="stat"><b>{s.hwDone}</b><span>выполнено</span></div>
            <div className="stat"><b style={{ color: s.overdue ? 'var(--danger)' : undefined }}>{s.overdue}</b><span>просрочено</span></div>
            <div className="stat"><b>{s.inProgress}</b><span>в процессе</span></div>
            <div className="stat"><b>{s.pending}</b><span>ожидают</span></div>
          </section>
          {s.doneLate > 0 ? <div className="small muted" style={{ padding: '0 4px' }}>Сдано с опозданием: {s.doneLate} {plural(s.doneLate, 'задание', 'задания', 'заданий')}.</div> : null}

          <section className="card stack" aria-label="История выполнения">
            <div className="section-title" style={{ padding: 0 }}>
              <h2>История выполнения</h2>
              <span className="small muted bold">за 7 дней: {week}</span>
            </div>
            <div className="bars" role="img" aria-label={`Выполненные задания за последние 14 дней: ${s.history.map((h) => h.done).join(', ')}`}>
              {s.history.map((h) => (
                <div key={h.date} className={`bar${h.done ? ' on' : ''}`} style={{ height: `${(h.done / max) * 100}%` }} title={`${h.date}: ${h.done}`} />
              ))}
            </div>
            <div className="bar-labels" aria-hidden="true">
              {s.history.map((h) => (
                <span key={h.date}>{Number(h.date.slice(8))}</span>
              ))}
            </div>
          </section>

          <section className="stat-grid" aria-label="Задолженности">
            <div className="stat"><b style={{ color: s.debts.open ? 'var(--danger)' : undefined }}>{s.debts.open}</b><span>долгов не закрыто</span></div>
            <div className="stat"><b>{s.debts.in_progress}</b><span>в процессе закрытия</span></div>
            <div className="stat" style={{ gridColumn: 'span 2' }}><b>{s.debts.closed}</b><span>закрыто за всё время</span></div>
          </section>

          {s.bySubject.length ? (
            <section className="card stack" aria-label="По предметам">
              <div className="section-title" style={{ padding: 0 }}><h2>По предметам</h2></div>
              {s.bySubject.map(({ subject, total, done, debts }) => (
                <div key={subject.id} style={colorVars(subject.color)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }} className="small">
                    <b>{subject.name}</b>
                    <span className="muted bold">{total ? `${done} из ${total}` : 'нет заданий'}{debts ? ` · долгов: ${debts}` : ''}</span>
                  </div>
                  <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={total ? Math.round((done / total) * 100) : 0} aria-label={`Прогресс по предмету ${subject.name}`}>
                    <i style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                  </div>
                </div>
              ))}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

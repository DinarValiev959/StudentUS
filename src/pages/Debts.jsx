import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, IconButton, PageHeader, Segmented } from '../components/ui.jsx';
import { DebtCard } from '../components/items.jsx';
import { DebtSheet } from '../components/forms.jsx';
import { useAppState, useNow } from '../store/StoreContext.jsx';
import { activeDebts, closedDebts, sortActiveDebts } from '../lib/selectors.js';

export default function Debts() {
  const state = useAppState();
  const now = useNow();
  const [tab, setTab] = useState('current');
  const [sheet, setSheet] = useState(null);
  const current = sortActiveDebts(activeDebts(state));
  const history = closedDebts(state);
  const list = tab === 'current' ? current : history;
  const noSubjects = state.subjects.length === 0;

  return (
    <div className="page">
      <PageHeader
        caption={`Текущих: ${current.length}`}
        title="Задолженности"
        back="/more"
        actions={!noSubjects ? <IconButton icon="plus" label="Добавить задолженность" variant="primary" onClick={() => setSheet({})} /> : null}
      />

      {noSubjects ? (
        <EmptyState icon="graduation" title="Сначала добавьте предмет" text="Долг всегда относится к конкретной дисциплине." action={<Link to="/subjects" className="btn">Перейти к предметам</Link>} />
      ) : (
        <>
          <Segmented
            label="Раздел"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'current', label: `Текущие · ${current.length}` },
              { value: 'history', label: `История · ${history.length}` },
            ]}
          />
          {list.length ? (
            <div className="stack">
              {list.map((d) => (
                <DebtCard key={d.id} debt={d} now={now} onEdit={() => setSheet({ debt: d })} />
              ))}
            </div>
          ) : tab === 'current' ? (
            <EmptyState icon="tick" title="Долгов нет" text="Отлично! Если появится задолженность — добавьте её, и приложение напомнит о сроке." action={<Button onClick={() => setSheet({})}>Добавить задолженность</Button>} />
          ) : (
            <EmptyState icon="clock" title="История пуста" text="Здесь появятся закрытые задолженности." />
          )}
        </>
      )}

      {sheet ? <DebtSheet debt={sheet.debt} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

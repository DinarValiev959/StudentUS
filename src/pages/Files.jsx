import { useRef, useState } from 'react';
import { Button, EmptyState, PageHeader, SelectField, useConfirm, useToast } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { FileRow } from '../components/items.jsx';
import { useAppState, useStore } from '../store/StoreContext.jsx';
import { FILE_ACCEPT, formatSize } from '../lib/files.js';
import { MAX_FILE_SIZE } from '../lib/constants.js';

export default function Files() {
  const state = useAppState();
  const store = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const input = useRef(null);
  const [subjectId, setSubjectId] = useState('');
  const [busy, setBusy] = useState(false);

  const upload = async (e) => {
    const picked = [...e.target.files];
    e.target.value = '';
    if (!picked.length) return;
    setBusy(true);
    let ok = 0;
    const errors = [];
    for (const f of picked) {
      const r = await store.addFile(f, { subjectId: subjectId || null });
      if (r.ok) ok += 1;
      else errors.push(r.error);
    }
    setBusy(false);
    toast(errors.length ? `${ok ? `Загружено: ${ok}. ` : ''}${errors.join('; ')}` : `Загружено файлов: ${ok}`);
  };
  const remove = async (f) => {
    if (await confirm({ title: 'Удалить файл?', text: f.name })) store.remove('files', f.id);
  };

  const total = state.files.reduce((a, f) => a + f.size, 0);
  const groups = [
    ...state.subjects.map((s) => ({ key: s.id, title: s.name, items: state.files.filter((f) => f.subjectId === s.id) })),
    { key: 'none', title: 'Без предмета', items: state.files.filter((f) => !f.subjectId) },
  ].filter((g) => g.items.length);

  return (
    <div className="page">
      <PageHeader caption={state.files.length ? `${state.files.length} · ${formatSize(total)}` : 'Хранилище документов'} title="Файлы" back="/more" />

      <div className="card form">
        <SelectField label="Куда загрузить" value={subjectId} onChange={setSubjectId} options={state.subjects.map((s) => ({ value: s.id, label: s.name }))} placeholder="Без предмета" />
        <input ref={input} type="file" multiple accept={FILE_ACCEPT} hidden onChange={upload} />
        <Button block disabled={busy} onClick={() => input.current?.click()}>
          <Icon name="upload" size={20} /> {busy ? 'Загрузка…' : 'Загрузить файлы'}
        </Button>
        <div className="small muted">PDF, DOCX, презентации и другие документы, до {Math.round(MAX_FILE_SIZE / 1048576)} МБ каждый. Файлы хранятся на этом устройстве, в браузере.</div>
      </div>

      {groups.length ? (
        groups.map((g) => (
          <section key={g.key} className="stack" style={{ gap: 6 }}>
            <div className="section-title"><h2>{g.title}</h2></div>
            <div className="card flush">
              {g.items.map((f) => (
                <FileRow key={f.id} file={f} showSubject={false} onDelete={remove} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <EmptyState icon="file" title="Файлов пока нет" text="Загрузите конспекты, методички и презентации." />
      )}
    </div>
  );
}

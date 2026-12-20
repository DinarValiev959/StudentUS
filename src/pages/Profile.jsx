import { useRef, useState } from 'react';
import { Button, Banner, PageHeader, SelectField, Switch, TextField, useConfirm, useToast } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { useAppState, useStore } from '../store/StoreContext.jsx';
import { useAuth } from '../store/AuthContext.jsx';
import { COURSES } from '../lib/constants.js';
import { downloadText } from '../lib/files.js';
import { toDateStr } from '../lib/dates.js';
import { buildDemoState } from '../lib/demo.js';

const HOURS = [6, 12, 24, 48, 72];

export default function Profile() {
  const state = useAppState();
  const store = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const { user, logout } = useAuth();
  const importInput = useRef(null);
  const [form, setForm] = useState(state.profile);
  const [errors, setErrors] = useState({});
  const set = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const { settings } = state;
  const notifSupported = typeof Notification !== 'undefined';

  const save = (e) => {
    e.preventDefault();
    const res = store.updateProfile(form);
    if (!res.ok) return setErrors(res.errors);
    toast('Профиль сохранён');
  };

  const toggleBrowser = async (on) => {
    if (!on) return store.updateSettings({ browserNotifications: false });
    if (!notifSupported) return toast('Этот браузер не поддерживает уведомления');
    let permission = Notification.permission;
    if (permission === 'default') {
      try {
        permission = await Notification.requestPermission();
      } catch {
        permission = 'denied';
      }
    }
    if (permission === 'granted') {
      store.updateSettings({ browserNotifications: true });
      toast('Уведомления включены');
    } else {
      toast('Разрешение на уведомления не выдано. Его можно включить в настройках браузера.');
    }
  };

  const exportData = () => {
    store.flush();
    downloadText(`student-os-backup-${toDateStr(new Date())}.json`, store.exportData());
    toast('Резервная копия сохранена в загрузки');
  };

  const importData = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return toast('Файл слишком большой для резервной копии');
    let text;
    try {
      text = await file.text();
    } catch {
      return toast('Не удалось прочитать файл');
    }
    const ok = await confirm({
      title: 'Заменить данные копией?',
      text: 'Все текущие данные и загруженные файлы будут заменены содержимым резервной копии. Файлы в копию не входят.',
      confirmLabel: 'Заменить',
    });
    if (!ok) return;
    const res = store.importData(text);
    if (!res.ok) return toast(res.error);
    setForm(store.getState().profile);
    toast(res.dropped ? `Данные загружены. Пропущено повреждённых записей: ${res.dropped}` : 'Данные загружены');
  };

  const loadDemo = async () => {
    if (await confirm({ title: 'Загрузить пример?', text: 'Текущие данные будут заменены демонстрационными.', confirmLabel: 'Загрузить' })) {
      store.replaceAll(buildDemoState(new Date()));
      setForm(store.getState().profile);
      toast('Пример загружен');
    }
  };

  const reset = async () => {
    if (await confirm({ title: 'Удалить все данные?', text: 'Предметы, расписание, задания, долги, заметки и файлы будут стёрты без возможности восстановления. Сначала лучше сделать резервную копию.', confirmLabel: 'Удалить всё' })) {
      store.resetAll();
      setForm(store.getState().profile);
      toast('Все данные удалены');
    }
  };

  return (
    <div className="page">
      <PageHeader caption="Студент" title="Профиль и настройки" back="/more" />

      <form className="card form" onSubmit={save} noValidate>
        <TextField label="Имя" value={form.name} onChange={set('name')} error={errors.name} maxLength={60} autoComplete="given-name" />
        <TextField label="Университет" value={form.university} onChange={set('university')} error={errors.university} maxLength={120} />
        <TextField label="Факультет" value={form.faculty} onChange={set('faculty')} error={errors.faculty} maxLength={120} />
        <TextField label="Направление подготовки" value={form.program} onChange={set('program')} error={errors.program} maxLength={120} />
        <div className="grid2">
          <TextField label="Номер группы" value={form.group} onChange={set('group')} error={errors.group} maxLength={30} />
          <SelectField label="Курс" value={form.course} onChange={set('course')} error={errors.course} options={COURSES.map((c) => ({ value: c, label: `${c} курс` }))} placeholder="Не выбран" />
        </div>
        <Button type="submit" block>Сохранить профиль</Button>
      </form>

      <section className="card stack" aria-label="Уведомления">
        <div className="section-title" style={{ padding: 0 }}><h2>Напоминания</h2></div>
        <div className="toggle-row">
          <div>
            <div className="row-title">Напоминания в приложении</div>
            <div className="row-sub">Сроки заданий, события и долги на главной</div>
          </div>
          <Switch checked={settings.remindersEnabled} onChange={(v) => store.updateSettings({ remindersEnabled: v })} label="Напоминания в приложении" />
        </div>
        <SelectField
          label="Напоминать о заданиях за"
          value={String(settings.hwRemindHours)}
          onChange={(v) => store.updateSettings({ hwRemindHours: Number(v) })}
          options={HOURS.map((h) => ({ value: String(h), label: h < 24 ? `${h} ч` : `${h / 24} ${h === 24 ? 'день' : 'дня'}` }))}
        />
        <div className="toggle-row">
          <div>
            <div className="row-title">Уведомления браузера</div>
            <div className="row-sub">Работают, пока приложение открыто</div>
          </div>
          <Switch checked={settings.browserNotifications && notifSupported} onChange={toggleBrowser} label="Уведомления браузера" disabled={!notifSupported} />
        </div>
        {!notifSupported ? <Banner tone="info">Этот браузер не поддерживает системные уведомления. В приложении iPhone они появятся позже.</Banner> : null}
      </section>

      <section className="card stack" aria-label="Данные">
        <div className="section-title" style={{ padding: 0 }}><h2>Данные</h2></div>
        <p className="small muted">Данные хранятся на сервере в вашем аккаунте. Резервная копия сохраняет все записи, но не загруженные файлы.</p>
        <input ref={importInput} type="file" accept="application/json,.json" hidden onChange={importData} />
        <Button variant="soft" block onClick={exportData}><Icon name="download" size={20} /> Сохранить резервную копию</Button>
        <Button variant="ghost" block onClick={() => importInput.current?.click()}><Icon name="upload" size={20} /> Загрузить из копии</Button>
        <Button variant="ghost" block onClick={loadDemo}>Загрузить пример данных</Button>
        <Button variant="danger" block onClick={reset}><Icon name="trash" size={20} /> Удалить все данные</Button>
      </section>
      {user ? (
        <section className="card stack" aria-label="Аккаунт">
          <div className="section-title" style={{ padding: 0 }}><h2>Аккаунт</h2></div>
          <p className="small muted">Вы вошли как {user.email}</p>
          <Button variant="ghost" block onClick={logout}>Выйти</Button>
        </section>
      ) : null}
    </div>
  );
}

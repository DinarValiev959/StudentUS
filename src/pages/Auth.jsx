import { useState } from 'react';
import { Button, FormError, Segmented, TextField } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';

export default function Auth({ onSubmit }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!form.email.trim()) return setError('Введите почту');
    if (form.password.length < 8) return setError('Пароль — не короче 8 символов');
    setBusy(true);
    const message = await onSubmit(mode, form);
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="sidebar-brand" style={{ padding: 0 }}>
          <span><Icon name="check" size={20} /></span>
          Student OS
        </div>
        <h1 className="auth-title">{mode === 'login' ? 'С возвращением' : 'Создайте аккаунт'}</h1>
        <p className="muted small">Ваши данные хранятся на сервере, поэтому они одинаковые на телефоне и на компьютере.</p>
        <Segmented
          value={mode}
          onChange={(v) => {
            setMode(v);
            setError('');
          }}
          options={[
            { value: 'login', label: 'Вход' },
            { value: 'register', label: 'Регистрация' },
          ]}
        />
        <form className="form" onSubmit={submit} noValidate>
          {mode === 'register' ? <TextField label="Имя" value={form.name} onChange={set('name')} autoComplete="name" maxLength={60} /> : null}
          <TextField label="Почта" type="email" value={form.email} onChange={set('email')} autoComplete="email" inputMode="email" />
          <TextField
            label="Пароль"
            type="password"
            value={form.password}
            onChange={set('password')}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            hint={mode === 'register' ? 'Не короче 8 символов' : undefined}
          />
          <FormError>{error}</FormError>
          <Button type="submit" variant="primary" block disabled={busy}>
            {busy ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Зарегистрироваться'}
          </Button>
        </form>
      </div>
    </div>
  );
}

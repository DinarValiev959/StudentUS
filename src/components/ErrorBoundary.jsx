import { Component } from 'react';

/** Последняя линия защиты: если экран упал, пользователь видит понятное сообщение, а данные остаются целы. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('Student OS: ошибка интерфейса', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="err-screen" role="alert">
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>Что-то пошло не так</h1>
        <p className="muted">Ваши данные не потеряны — они хранятся отдельно. Попробуйте вернуться на главную или перезагрузить страницу.</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn" type="button" onClick={() => { this.setState({ error: null }); window.location.hash = '#/'; }}>
            На главную
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => window.location.reload()}>
            Перезагрузить
          </button>
        </div>
      </div>
    );
  }
}

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Icon } from './icons.jsx';
import { SUBJECT_COLORS } from '../lib/constants.js';

export const colorVars = (key) => {
  const c = SUBJECT_COLORS[key] || SUBJECT_COLORS.blue;
  return { '--c-bg': c.bg, '--c-fg': c.fg, '--c-dot': c.dot };
};

const cx = (...a) => a.filter(Boolean).join(' ');

// ---------- кнопки ----------
export function Button({ variant, size, block, className, type = 'button', ...rest }) {
  return (
    <button
      type={type}
      className={cx('btn', variant && `btn-${variant}`, size === 'sm' && 'btn-sm', block && 'btn-block', className)}
      {...rest}
    />
  );
}

export function IconButton({ icon, label, variant, className, type = 'button', ...rest }) {
  return (
    <button type={type} className={cx('icon-btn', variant, className)} aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

export function PageHeader({ caption, title, back, actions }) {
  return (
    <header className="page-head">
      <div className="grow">
        {back ? (
          <Link to={back} className="icon-btn flat" aria-label="Назад" style={{ marginLeft: -10 }}>
            <Icon name="left" />
          </Link>
        ) : null}
        <div style={{ minWidth: 0 }}>
          {caption ? <div className="cap">{caption}</div> : null}
          <h1>{title}</h1>
        </div>
      </div>
      {actions ? <div className="actions">{actions}</div> : null}
    </header>
  );
}

// ---------- поля форм ----------
function FieldShell({ id, label, error, hint, children }) {
  return (
    <div className={cx('field', error && 'invalid')}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      {children}
      {error ? (
        <div className="error" id={`${id}-err`} role="alert">
          {error}
        </div>
      ) : hint ? (
        <div className="hint">{hint}</div>
      ) : null}
    </div>
  );
}

export function TextField({ label, error, hint, value, onChange, type = 'text', ...rest }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <input
        id={id}
        className="input"
        type={type}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        {...rest}
      />
    </FieldShell>
  );
}

export function TextAreaField({ label, error, hint, value, onChange, rows = 4, ...rest }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <textarea
        id={id}
        className="textarea"
        rows={rows}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        {...rest}
      />
    </FieldShell>
  );
}

export function SelectField({ label, error, hint, value, onChange, options, placeholder, ...rest }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <select
        id={id}
        className="select"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        {...rest}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function Select({ value, onChange, options, label, ...rest }) {
  return (
    <select className="select" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Switch({ checked, onChange, label, ...rest }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} {...rest} />;
}

export function ColorPicker({ value, onChange, colors, error }) {
  return (
    <div className={cx('field', error && 'invalid')}>
      <span className="label">Цвет</span>
      <div className="swatches" role="radiogroup" aria-label="Цвет предмета">
        {Object.entries(colors).map(([key, c]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            aria-label={c.label}
            title={c.label}
            className="swatch"
            style={{ '--c-dot': c.dot }}
            onClick={() => onChange(key)}
          >
            {value === key ? <Icon name="tick" size={18} stroke={3} /> : null}
          </button>
        ))}
      </div>
      {error ? <div className="error">{error}</div> : null}
    </div>
  );
}

// ---------- мелкие элементы ----------
export function Badge({ tone, color, children, style }) {
  return (
    <span className={cx('badge', tone && `b-${tone}`)} style={color ? { ...colorVars(color), ...style } : style}>
      {children}
    </span>
  );
}

export function SubjectTile({ color, children }) {
  return (
    <div className="sq" style={colorVars(color)}>
      {children}
    </div>
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips({ value, onChange, options, label }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CheckCircle({ checked, onChange, label }) {
  return (
    <button type="button" className="check-hit" role="checkbox" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}>
      <span className="check" aria-hidden="true" data-checked={checked} style={checked ? { background: 'var(--success)', borderColor: 'var(--success)' } : undefined}>
        {checked ? <Icon name="tick" size={16} stroke={3.2} /> : null}
      </span>
    </button>
  );
}

export function ProgressRing({ percent, size = 60, color = '#16A34A' }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`Прогресс ${p} процентов`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E4E4EC" strokeWidth="8" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${(c * p) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <b>{p}%</b>
    </div>
  );
}

export function EmptyState({ icon = 'book', title, text, action }) {
  return (
    <div className="card empty">
      <div className="ico">
        <Icon name={icon} size={26} />
      </div>
      <h3>{title}</h3>
      {text ? <p>{text}</p> : null}
      {action}
    </div>
  );
}

export function Banner({ tone, onClose, children }) {
  return (
    <div className={cx('banner', tone)} role={tone === 'danger' ? 'alert' : 'status'}>
      <div className="grow">{children}</div>
      {onClose ? (
        <button type="button" onClick={onClose} aria-label="Закрыть">
          <Icon name="x" size={18} />
        </button>
      ) : null}
    </div>
  );
}

export function FormError({ children }) {
  return children ? (
    <div className="form-error" role="alert">
      {children}
    </div>
  ) : null;
}

// ---------- модальные окна ----------
const sheetStack = [];
let lockCount = 0;

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    const previous = document.activeElement;
    const token = {};
    sheetStack.push(token);
    lockCount += 1;
    document.body.style.overflow = 'hidden';

    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const first = !coarse && el.querySelector('input:not([type=hidden]), select, textarea');
    (first || el).focus();

    const onKey = (e) => {
      if (sheetStack[sheetStack.length - 1] !== token) return; // реагирует только верхнее окно
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current?.();
      } else if (e.key === 'Tab') {
        const items = [...el.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
        if (!items.length) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === firstEl || document.activeElement === el)) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      sheetStack.splice(sheetStack.indexOf(token), 1);
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) document.body.style.overflow = '';
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus();
    };
  }, []);

  return createPortal(
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef.current?.();
      }}
    >
      <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <IconButton icon="x" label="Закрыть" variant="flat" onClick={() => closeRef.current?.()} />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// ---------- подтверждение ----------
const ConfirmCtx = createContext(null);

export function ConfirmProvider({ children }) {
  const [req, setReq] = useState(null);
  const confirm = useCallback((opts) => new Promise((resolve) => setReq({ ...opts, resolve })), []);
  const finish = (value) => {
    req?.resolve(value);
    setReq(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      {req ? (
        <Sheet title={req.title || 'Подтвердите действие'} onClose={() => finish(false)}>
          {req.text ? <p className="muted">{req.text}</p> : null}
          <div className="form-actions">
            <Button variant="ghost" onClick={() => finish(false)}>
              Отмена
            </Button>
            <Button variant={req.danger === false ? undefined : 'danger'} onClick={() => finish(true)}>
              {req.confirmLabel || 'Удалить'}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </ConfirmCtx.Provider>
  );
}

export function useConfirm() {
  const c = useContext(ConfirmCtx);
  if (!c) throw new Error('ConfirmProvider не найден');
  return c;
}

// ---------- всплывающие сообщения ----------
const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const toast = useCallback((message) => {
    const id = Math.random().toString(36).slice(2);
    setItems((l) => [...l.slice(-2), { id, message }]);
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="toast">
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const t = useContext(ToastCtx);
  if (!t) throw new Error('ToastProvider не найден');
  return t;
}

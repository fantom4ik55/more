import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReserve } from '../context/ReserveContext.jsx';
import { reserveItem } from '../lib/api.js';
import { getLenis } from '../lib/scroll.js';
import { fmtPrice } from '../lib/items.js';
import { cleanName, tidyName, validateName, validatePhone } from '../lib/validate.js';
import PhoneInput from './PhoneInput.jsx';
import ReserveTimer from './ReserveTimer.jsx';
import { CloseIcon, CheckIcon } from './Icons.jsx';
import useFormToken from '../lib/formToken.js';

function Field({ id, label, error, hint, children }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? <span className="field__error" id={`${id}-err`}>{error}</span> : hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}

function Dialog({ item, onClose }) {
  const { book, sync } = useReserve();
  const key = `${item.kind}-${item.id}`;
  const first = useRef(null);
  const ftoken = useFormToken();
  const [form, setForm] = useState({ name: '', phone: '', comment: '', consent: false, website: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(null);

  // Блокируем прокрутку страницы, закрываем по Esc
  useEffect(() => {
    const lenis = getLenis();
    lenis?.stop();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    first.current?.focus();

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      lenis?.start();
    };
  }, [onClose]);

  const clear = (k) => errors[k] && setErrors((er) => ({ ...er, [k]: undefined }));

  const change = (k, mask = (v) => v) => (e) => {
    setForm((f) => ({ ...f, [k]: mask(e.target.value) }));
    clear(k);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;

    const f = { ...form, name: tidyName(form.name), comment: form.comment.trim() };
    setForm(f);

    const found = {};
    const n = validateName(f.name);
    if (n) found.name = n;
    const p = validatePhone(f.phone);
    if (p) found.phone = p;
    if (!f.consent) found.consent = 'Нужно согласие на обработку данных';

    setErrors(found);
    setError('');
    if (Object.keys(found).length) {
      setTimeout(() => document.querySelector('.rmodal [aria-invalid="true"]')?.focus(), 0);
      return;
    }

    setSending(true);
    try {
      const token = await ftoken.get();
      const d = await reserveItem({
        token,
        kind: item.kind,
        id: item.id,
        name: f.name,
        phone: f.phone,
        comment: f.comment,
        consent: true,
        website: f.website,
      });
      book(key, d.left);
      setDone({ phone: f.phone });
    } catch (err) {
      if (err.code === 'form_token') ftoken.renew();
      if (err.fields) setErrors(err.fields);
      setError(err.message);
      if (err.status === 409) sync();
      setSending(false);
    }
  };

  return (
    <div className="rmodal" role="dialog" aria-modal="true" aria-label="Бронирование" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rmodal__panel" data-lenis-prevent>
        <button className="rmodal__close" onClick={onClose} aria-label="Закрыть"><CloseIcon /></button>

        {done ? (
          <div className="rmodal__done">
            <div className="done__icon"><CheckIcon /></div>
            <h2>Товар забронирован</h2>
            <p className="rmodal__lead">
              «{item.name}» ваш на 1 час. Мы позвоним по номеру {done.phone}, чтобы договориться о покупке.
            </p>
            <p className="rmodal__timer">Бронь действует ещё <ReserveTimer k={key} /></p>
            <button className="btn" onClick={onClose}>Понятно</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <span className="eyebrow">Эксклюзивный товар</span>
            <h2>Забронировать</h2>
            <p className="rmodal__lead">Мы закрепим товар за вами на 1 час и свяжемся, чтобы договориться о покупке.</p>

            <div className="rmodal__item">
              <span>{item.name}</span>
              <b>{fmtPrice(item.price)}</b>
            </div>

            <div className="hp" aria-hidden="true">
              <label htmlFor="rv-website">Сайт</label>
              <input id="rv-website" type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={change('website')} />
            </div>

            <div className="fields">
              <Field id="rv-name" label="Имя" error={errors.name}>
                <input
                  id="rv-name"
                  ref={first}
                  type="text"
                  autoComplete="name"
                  maxLength={60}
                  value={form.name}
                  onChange={change('name', cleanName)}
                  aria-invalid={!!errors.name}
                  aria-describedby={errors.name ? 'rv-name-err' : undefined}
                />
              </Field>

              <Field id="rv-phone" label="Телефон" error={errors.phone} hint="С кодом страны">
                <PhoneInput
                  id="rv-phone"
                  value={form.phone}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, phone: v }));
                    clear('phone');
                  }}
                  aria-invalid={!!errors.phone}
                  aria-describedby={errors.phone ? 'rv-phone-err' : undefined}
                />
              </Field>

              <Field id="rv-comment" label="Комментарий (необязательно)">
                <textarea
                  id="rv-comment"
                  maxLength={300}
                  rows={3}
                  value={form.comment}
                  onChange={change('comment')}
                  placeholder="Когда удобно позвонить"
                />
              </Field>
            </div>

            <label className="consent">
              <input
                type="checkbox"
                checked={form.consent}
                onChange={(e) => {
                  setForm((f) => ({ ...f, consent: e.target.checked }));
                  clear('consent');
                }}
                aria-invalid={!!errors.consent}
              />
              <span>
                Я согласен на обработку персональных данных для бронирования и ознакомился с{' '}
                <a href="/privacy" target="_blank" rel="noopener noreferrer">политикой конфиденциальности</a>
              </span>
            </label>
            {errors.consent && <span className="field__error">{errors.consent}</span>}

            {error && <div className="form-error" role="alert">{error}</div>}

            <button className="btn btn--block rmodal__submit" disabled={sending}>
              {sending ? 'Бронируем…' : 'Забронировать на 1 час'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ReserveModal() {
  const { modal, close } = useReserve();
  if (!modal) return null;
  return createPortal(<Dialog key={`${modal.kind}-${modal.id}`} item={modal} onClose={close} />, document.body);
}
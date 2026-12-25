import { useRef, useState } from 'react';
import { gsap, useGSAP } from '../lib/gsap.js';
import { useCart } from '../context/CartContext.jsx';
import { plural } from '../lib/cart.js';
import { calcTotals } from '../lib/pricing.js';
import { sendOrder } from '../lib/order.js';
import {
  cleanName,
  tidyName,
  cleanEmail,
  cleanAddress,
  validateName,
  validatePhone,
  validateEmail,
  validateAddress,
  emailSuggestion,
} from '../lib/validate.js';
import Title from '../components/Title.jsx';
import Money from '../components/Money.jsx';
import Thumb from '../components/Thumb.jsx';
import PhoneInput from '../components/PhoneInput.jsx';
import { ArrowIcon, CheckIcon } from '../components/Icons.jsx';
import { useAccount } from '../context/AccountContext.jsx';
import { formatPhone } from '../lib/phone.js';
import { fmtPrice } from '../lib/items.js';
import useFormToken from '../lib/formToken.js';

const CHECK = {
  name: (f) => validateName(f.name),
  phone: (f) => validatePhone(f.phone),
  email: (f) => validateEmail(f.email),
  address: (f) => (f.delivery === 'courier' ? validateAddress(f.address) : ''),
};

function Field({ id, label, error, hint, full, extra, children }) {
  return (
    <div className={`field ${full ? 'field--full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? (
        <span className="field__error" id={`${id}-err`}>{error}</span>
      ) : (
        hint && <span className="field__hint">{hint}</span>
      )}
      {extra}
    </div>
  );
}

export default function Checkout({ promo, onBack, onDone, onPromoInvalid }) {
  const root = useRef(null);
  const { items, count, subtotal } = useCart();
   const { user, refresh } = useAccount();
  const ftoken = useFormToken();
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone ? formatPhone(user.phone) : '',
    email: user?.email || '',
    delivery: 'courier',
    address: '',
    comment: '',
    consent: false,
    website: '', // ловушка для ботов
  });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState('');

  const eligible = items.reduce((s, it) => s + (it.promo ? it.qty * it.price : 0), 0);
  const t = calcTotals(subtotal, promo, form.delivery, eligible);
  const sugg = !errors.email ? emailSuggestion(form.email) : '';

  useGSAP(
    () => {
      gsap
        .timeline({ defaults: { ease: 'expo.out' } })
        .from('.line__inner', { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.3, stagger: 0.1 }, 0)
        .from('.js-in', { y: 20, opacity: 0, duration: 1, stagger: 0.1 }, 0.3)
        .from('.cform__block', { y: 50, opacity: 0, duration: 1.1, stagger: 0.12 }, 0.35)
        .from('.summary', { y: 50, opacity: 0, duration: 1.2 }, 0.45);
    },
    { scope: root }
  );

  const clear = (key) => {
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  // Ввод с маской: значение очищается прямо при вводе
  const change = (key, mask = (v) => v) => (e) => {
    setForm((f) => ({ ...f, [key]: mask(e.target.value) }));
    clear(key);
  };

  const setPhone = (v) => {
    setForm((f) => ({ ...f, phone: v }));
    clear('phone');
  };

  const setDelivery = (e) => {
    setForm((f) => ({ ...f, delivery: e.target.value }));
    clear('address');
  };

  // Проверка при уходе из поля
  const blur = (key) => () => {
    let f = form;
    if (key === 'name') f = { ...form, name: tidyName(form.name) };
    else if (key === 'email') f = { ...form, email: form.email.trim() };
    else if (key === 'address') f = { ...form, address: form.address.trim() };

    if (f !== form) setForm(f);
    setErrors((er) => ({ ...er, [key]: CHECK[key](f) || undefined }));
  };

  const focusFirstError = () =>
    setTimeout(() => root.current?.querySelector('[aria-invalid="true"]')?.focus(), 0);

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;

    const f = {
      ...form,
      name: tidyName(form.name),
      email: form.email.trim(),
      address: form.address.trim(),
      comment: form.comment.trim(),
    };
    setForm(f);

    const found = {};
    Object.keys(CHECK).forEach((k) => {
      const m = CHECK[k](f);
      if (m) found[k] = m;
    });
    if (!f.consent) found.consent = 'Нужно согласие на обработку данных';

    setErrors(found);
    setServerError('');
    if (Object.keys(found).length) {
      focusFirstError();
      return;
    }

    setSending(true);
    try {
      const token = await ftoken.get();
      const data = await sendOrder({
        token,
        name: f.name,
        phone: f.phone,
        email: f.email,
        delivery: f.delivery,
        address: f.delivery === 'courier' ? f.address : '',
        comment: f.comment,
        consent: f.consent,
        website: f.website,
        promo: promo?.code || null,
        items: items.map((i) => ({ key: i.key, qty: i.qty })),
      });
      onDone({ number: data.number, total: data.total, count: data.count });
    } catch (err) {
      if (err.code === 'form_token') ftoken.renew();
      if (err.code === 'auth_required') refresh();
      if (err.code === 'promo') onPromoInvalid?.(err.message);
      if (err.fields) setErrors(err.fields);
      setServerError(err.message);
      setSending(false);
      if (err.fields) focusFirstError();
    }
  };

  return (
    <section className="cartpage" ref={root}>
      <div className="container">
        <button type="button" className="backlink js-in" onClick={onBack}>
          <ArrowIcon dir="left" /> Назад в корзину
        </button>

        <div className="cart__head">
          <div>
            <span className="eyebrow js-in">Оформление</span>
            <Title as="h1" className="page__title" lines={['Ваши', { em: 'данные' }]} />
          </div>
          <span className="cart__head-meta js-in">
            {count} {plural(count, ['товар', 'товара', 'товаров'])}
          </span>
        </div>

        <form className="checkout__layout" onSubmit={submit} noValidate>
          <div className="cform">
            {/* Ловушка для ботов: человек её не видит */}
            <div className="hp" aria-hidden="true">
              <label htmlFor="website">Сайт</label>
              <input
                id="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={form.website}
                onChange={change('website')}
              />
            </div>

            <div className="cform__block">
              <h2><span>01</span> Контакты</h2>
              <p className="cform__note">
                Заказ оформляется на ваш аккаунт ({user?.phone ? formatPhone(user.phone) : 'вход выполнен'}).
                Сообщения о статусе придут в Telegram. Если заказ получит другой человек, укажите его имя и телефон ниже.
              </p>
              <div className="fields">
                <Field id="name" label="Имя" error={errors.name}>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    maxLength={60}
                    value={form.name}
                    onChange={change('name', cleanName)}
                    onBlur={blur('name')}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? 'name-err' : undefined}
                  />
                </Field>

                <Field id="phone" label="Телефон" error={errors.phone} hint="С кодом страны">
                  <PhoneInput
                    id="phone"
                    value={form.phone}
                    onChange={setPhone}
                    onBlur={blur('phone')}
                    aria-invalid={!!errors.phone}
                    aria-describedby={errors.phone ? 'phone-err' : undefined}
                  />
                </Field>

                <Field
                  id="email"
                  label="E-mail (необязательно)"
                  error={errors.email}
                  full
                  extra={
                    sugg && (
                      <button
                        type="button"
                        className="field__sugg"
                        onClick={() => setForm((f) => ({ ...f, email: sugg }))}
                      >
                        Вы имели в виду {sugg}?
                      </button>
                    )
                  }
                >
                  <input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={120}
                    value={form.email}
                    onChange={change('email', cleanEmail)}
                    onBlur={blur('email')}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'email-err' : undefined}
                  />
                </Field>
              </div>
            </div>

            <div className="cform__block">
              <h2><span>02</span> Доставка</h2>

              <div className="choice" role="radiogroup" aria-label="Способ получения">
                <label>
                  <input type="radio" name="delivery" value="courier" checked={form.delivery === 'courier'} onChange={setDelivery} />
                  <span className="choice__box">
                    <strong>Курьер</strong>
                    <span>Привезём по адресу</span>
                  </span>
                </label>
                <label>
                  <input type="radio" name="delivery" value="pickup" checked={form.delivery === 'pickup'} onChange={setDelivery} />
                  <span className="choice__box">
                    <strong>Самовывоз</strong>
                    <span>Из магазина, бесплатно</span>
                  </span>
                </label>
              </div>

              <div className="fields">
                {form.delivery === 'courier' && (
                  <Field id="address" label="Адрес доставки" error={errors.address} hint="Улица, дом, квартира" full>
                    <input
                      id="address"
                      type="text"
                      autoComplete="street-address"
                      maxLength={200}
                      placeholder="Город, улица, дом, квартира"
                      value={form.address}
                      onChange={change('address', cleanAddress)}
                      onBlur={blur('address')}
                      aria-invalid={!!errors.address}
                      aria-describedby={errors.address ? 'address-err' : undefined}
                    />
                  </Field>
                )}

                <Field
                  id="comment"
                  label="Комментарий (необязательно)"
                  full
                  extra={<span className="field__count">{form.comment.length} / 500</span>}
                >
                  <textarea
                    id="comment"
                    maxLength={500}
                    value={form.comment}
                    onChange={change('comment')}
                    placeholder="Удобное время, домофон, пожелания"
                  />
                </Field>
              </div>
            </div>

            <div className="cform__block">
              <h2><span>03</span> Оплата</h2>
              <div className="paynote">
                <CheckIcon />
                <p>
                  <strong>Оплата при получении.</strong> Заплатите курьеру или в магазине
                  после того, как осмотрите заказ.
                </p>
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
                  Я согласен на обработку персональных данных для выполнения заказа и ознакомился с{' '}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer">политикой конфиденциальности</a>
                </span>
              </label>
              {errors.consent && <span className="field__error">{errors.consent}</span>}
            </div>
          </div>

          <aside className="summary">
            <h2>Ваш заказ</h2>

            <ul className="mini">
              {items.map((it) => (
                <li key={it.key}>
                  <div className="mini__thumb" style={{ background: it.tone }}>
                    <Thumb item={it} />
                  </div>
                  <div>
                    <h4>{it.name}</h4>
                    <p>{it.qty} × {fmtPrice(it.price)}</p>
                  </div>
                  <strong>{fmtPrice(it.qty * it.price)}</strong>
                </li>
              ))}
            </ul>

            <dl className="sum">
              <div>
                <dt>Товары ({count})</dt>
                <dd><Money value={t.subtotal} /></dd>
              </div>
              {promo && (
                <div className="sum__disc">
                  <dt>Промокод {promo.code}</dt>
                  <dd>−<Money value={t.discount} /></dd>
                </div>
              )}
              <div>
                <dt>{form.delivery === 'pickup' ? 'Самовывоз' : 'Доставка'}</dt>
                <dd>{t.delivery === 0 ? 'Бесплатно' : <Money value={t.delivery} />}</dd>
              </div>
            </dl>

            <div className="sum__total">
              <span>К оплате</span>
              <strong><Money value={t.total} /></strong>
            </div>

            {serverError && <div className="form-error" role="alert">{serverError}</div>}

            <button type="submit" className="btn btn--accent btn--block" disabled={sending} data-magnetic>
              {sending ? 'Отправляем…' : 'Подтвердить заказ'} <ArrowIcon />
            </button>
            <p className="summary__note">Оплата при получении. После заказа мы свяжемся с вами для подтверждения.</p>
          </aside>
        </form>
      </div>
    </section>
  );
}
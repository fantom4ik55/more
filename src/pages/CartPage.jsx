import { useEffect, useRef, useState } from 'react';
import { gsap, useGSAP } from '../lib/gsap.js';
import { scrollToTop } from '../lib/scroll.js';
import { useCart } from '../context/CartContext.jsx';
import { fmtMoney, kindLabel, plural } from '../lib/cart.js';
import { FREE_FROM, PROMOS, calcTotals } from '../lib/pricing.js';
import { sendOrder } from '../lib/order.js';
import HashLink from '../components/HashLink.jsx';
import Title from '../components/Title.jsx';
import Money from '../components/Money.jsx';
import Thumb from '../components/Thumb.jsx';
import { Plant } from '../components/Art.jsx';
import { ArrowIcon, PlusIcon, MinusIcon, CloseIcon, CheckIcon } from '../components/Icons.jsx';

/* ───────── Пустая корзина ───────── */
function EmptyCart() {
  const root = useRef(null);

  useGSAP(
    () => {
      gsap.from('.line__inner', {
        yPercent: 115,
        rotate: 3,
        transformOrigin: '0% 100%',
        duration: 1.3,
        ease: 'expo.out',
        stagger: 0.1,
      });
      gsap.from('.js-in', { y: 30, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1, delay: 0.4 });
      gsap.fromTo(
        '.empty__art',
        { yPercent: 12, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 1.8, ease: 'expo.out' }
      );
      gsap.to('.empty__art .leaf', {
        rotation: (i) => (i % 2 ? 1 : -1) * gsap.utils.random(1.5, 3.5),
        svgOrigin: '0 0',
        duration: () => gsap.utils.random(2.2, 3.6),
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        stagger: { each: 0.15, from: 'random' },
      });
    },
    { scope: root }
  );

  return (
    <section className="cartpage" ref={root}>
      <div className="container empty">
        <div className="empty__art">
          <Plant variant={1} color="#4F7A5E" />
        </div>
        <span className="eyebrow js-in">Корзина</span>
        <Title as="h1" className="page__title" lines={['Здесь пока', { em: 'пусто' }]} />
        <p className="js-in">
          Добавьте растения, кашпо или удобрения. Всё выбранное появится здесь.
        </p>
        <HashLink to="#plants" className="btn js-in" data-magnetic>
          Перейти к растениям <ArrowIcon />
        </HashLink>
      </div>
    </section>
  );
}

/* ───────── Заказ оформлен ───────── */
function OrderDone({ order }) {
  const root = useRef(null);

  useGSAP(
    () => {
      gsap.from('.line__inner', {
        yPercent: 115,
        rotate: 3,
        transformOrigin: '0% 100%',
        duration: 1.3,
        ease: 'expo.out',
        stagger: 0.1,
      });
      gsap.from('.js-in', { y: 30, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1, delay: 0.3 });
      gsap.from('.done__icon', { scale: 0, duration: 1.2, ease: 'elastic.out(1, 0.5)' });
    },
    { scope: root }
  );

  return (
    <section className="cartpage" ref={root}>
      <div className="container done">
        <div className="done__icon">
          <CheckIcon />
        </div>
        <Title as="h1" className="page__title" lines={['Спасибо', { em: 'за заказ' }]} />
        <p className="js-in">
          Мы получили ваш заказ и скоро свяжемся, чтобы подтвердить доставку.
        </p>
        <div className="done__meta js-in">
          <div><span>Номер заказа</span><strong>№ {order.number}</strong></div>
          <div><span>Товаров</span><strong>{order.count}</strong></div>
          <div><span>К оплате</span><strong>{fmtMoney(order.total)}</strong></div>
          <div><span>Оплата</span><strong>При получении</strong></div>
        </div>
        <HashLink to="#plants" className="btn js-in" data-magnetic>
          Продолжить покупки <ArrowIcon />
        </HashLink>
      </div>
    </section>
  );
}

/* ───────── Корзина с товарами ───────── */
function CartContent({ promo, setPromo, onCheckout }) {
  const root = useRef(null);
  const bar = useRef(null);
  const { items, count, subtotal, inc, dec, remove } = useCart();

  const [code, setCode] = useState('');
  const [promoError, setPromoError] = useState(false);

  const t = calcTotals(subtotal, promo?.code, 'courier');

  // Появление страницы
  useGSAP(
    () => {
      gsap
        .timeline({ defaults: { ease: 'expo.out' } })
        .from('.line__inner', { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.3, stagger: 0.1 }, 0)
        .from('.js-in', { y: 20, opacity: 0, duration: 1, stagger: 0.1 }, 0.3)
        .from('.citem', { y: 50, opacity: 0, duration: 1.1, stagger: 0.08 }, 0.35)
        .from('.summary', { y: 50, opacity: 0, duration: 1.2 }, 0.45);
    },
    { scope: root }
  );

  // Шкала бесплатной доставки
  useEffect(() => {
    gsap.to(bar.current, {
      scaleX: Math.min(t.afterDiscount / FREE_FROM, 1),
      duration: 1.2,
      ease: 'expo.out',
    });
  }, [t.afterDiscount]);

  // Удаление: строка схлопывается, потом товар уходит из состояния
  const onRemove = (key, e) => {
    const row = e.currentTarget.closest('.citem');
    gsap.to(row, {
      height: 0,
      opacity: 0,
      paddingTop: 0,
      paddingBottom: 0,
      borderBottomWidth: 0,
      duration: 0.7,
      ease: 'power3.inOut',
      onComplete: () => remove(key),
    });
  };

  const applyPromo = (e) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const rate = PROMOS[c];

    if (rate) {
      setPromo({ code: c, rate });
      setPromoError(false);
      setCode('');
    } else {
      setPromoError(true);
      gsap.fromTo('.promo input', { x: -8 }, { x: 0, duration: 0.7, ease: 'elastic.out(1, 0.3)' });
    }
  };

  return (
    <section className="cartpage" ref={root}>
      <div className="container">
        <div className="cart__head">
          <div>
            <span className="eyebrow js-in">Корзина</span>
            <Title as="h1" className="page__title" lines={['Ваша', { em: 'корзина' }]} />
          </div>
          <span className="cart__head-meta js-in">
            {count} {plural(count, ['товар', 'товара', 'товаров'])}
          </span>
        </div>

        <div className="cart__layout">
          <div className="cart__list">
            {items.map((it) => (
              <article className="citem" key={it.key}>
                <div className="citem__thumb" style={{ background: it.tone }}>
                  <Thumb item={it} />
                </div>

                <div className="citem__info">
                  <span className="eyebrow eyebrow--muted">{kindLabel(it.kind)}</span>
                  <h3>{it.name}</h3>
                  <p>{it.sub}</p>
                </div>

                <div className="qty">
                  <button onClick={() => dec(it.key)} disabled={it.qty <= 1} aria-label="Меньше">
                    <MinusIcon />
                  </button>
                  <span>{it.qty}</span>
                  <button onClick={() => inc(it.key)} aria-label="Больше">
                    <PlusIcon />
                  </button>
                </div>

                <div className="citem__price">
                  <strong>{it.price * it.qty} ₽</strong>
                  {it.qty > 1 && <span>{it.price} ₽ за шт.</span>}
                </div>

                <button className="citem__remove" onClick={(e) => onRemove(it.key, e)} aria-label="Удалить">
                  <CloseIcon />
                </button>
              </article>
            ))}
          </div>

          <aside className="summary">
            <h2>Ваш заказ</h2>

            <div className="ship">
              <p>
                {t.left > 0 ? (
                  <>До бесплатной доставки <strong>{fmtMoney(t.left)}</strong></>
                ) : (
                  <>Доставка для вас <strong>бесплатная</strong></>
                )}
              </p>
              <div className="ship__track"><i ref={bar} /></div>
            </div>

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
                <dt>Доставка</dt>
                <dd>{t.delivery === 0 ? 'Бесплатно' : <Money value={t.delivery} />}</dd>
              </div>
            </dl>

            <div className="sum__total">
              <span>Итого</span>
              <strong><Money value={t.total} /></strong>
            </div>

            {promo ? (
              <div className="promo promo--on">
                <span>{promo.code} · −{Math.round(promo.rate * 100)}%</span>
                <button type="button" onClick={() => setPromo(null)}>Убрать</button>
              </div>
            ) : (
              <form className="promo" onSubmit={applyPromo}>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setPromoError(false);
                  }}
                  placeholder="Промокод"
                  aria-label="Промокод"
                />
                <button type="submit">Применить</button>
              </form>
            )}
            <p className={`promo__hint ${promoError ? 'is-error' : ''}`}>
              {promoError ? 'Такого промокода нет' : promo ? 'Скидка применена' : 'Попробуйте GREEN10'}
            </p>

            <button className="btn btn--accent btn--block" data-magnetic onClick={onCheckout}>
              Перейти к оформлению <ArrowIcon />
            </button>
            <p className="summary__note">Самовывоз из магазина бесплатный: выберите его на следующем шаге.</p>
          </aside>
        </div>
      </div>
    </section>
  );
}

/* ───────── Оформление заказа ───────── */
const validate = (f) => {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Укажите имя';
  const digits = f.phone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) e.phone = 'Проверьте номер телефона';
  if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Проверьте e-mail';
  if (f.delivery === 'courier' && f.address.trim().length < 5) e.address = 'Укажите адрес доставки';
  if (!f.consent) e.consent = 'Нужно согласие на обработку данных';
  return e;
};

function Field({ id, label, error, full, children }) {
  return (
    <div className={`field ${full ? 'field--full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <span className="field__error" id={`${id}-err`}>{error}</span>}
    </div>
  );
}

function Checkout({ promo, onBack, onDone }) {
  const root = useRef(null);
  const { items, count, subtotal } = useCart();

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    delivery: 'courier',
    address: '',
    comment: '',
    consent: false,
    website: '', // ловушка для ботов
  });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState('');

  const t = calcTotals(subtotal, promo?.code, form.delivery);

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

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;

    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) {
      setTimeout(() => root.current?.querySelector('[aria-invalid="true"]')?.focus(), 0);
      return;
    }

    setSending(true);
    setServerError('');

    try {
      const data = await sendOrder({
        name: form.name,
        phone: form.phone,
        email: form.email,
        delivery: form.delivery,
        address: form.address,
        comment: form.comment,
        consent: form.consent,
        website: form.website,
        promo: promo?.code || null,
        items: items.map((i) => ({ key: i.key, qty: i.qty })),
      });
      onDone({ number: data.number, total: data.total, count: data.count });
    } catch (err) {
      setServerError(err.message);
      setSending(false);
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
                onChange={set('website')}
              />
            </div>

            <div className="cform__block">
              <h2><span>01</span> Контакты</h2>
              <div className="fields">
                <Field id="name" label="Имя" error={errors.name}>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    value={form.name}
                    onChange={set('name')}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? 'name-err' : undefined}
                  />
                </Field>
                <Field id="phone" label="Телефон" error={errors.phone}>
                  <input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+7999 999 99 99"
                    value={form.phone}
                    onChange={set('phone')}
                    aria-invalid={!!errors.phone}
                    aria-describedby={errors.phone ? 'phone-err' : undefined}
                  />
                </Field>
                <Field id="email" label="E-mail (необязательно)" error={errors.email} full>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={set('email')}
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
                  <input
                    type="radio"
                    name="delivery"
                    value="courier"
                    checked={form.delivery === 'courier'}
                    onChange={set('delivery')}
                  />
                  <span className="choice__box">
                    <strong>Курьер</strong>
                    <span>Привезём по адресу</span>
                  </span>
                </label>
                <label>
                  <input
                    type="radio"
                    name="delivery"
                    value="pickup"
                    checked={form.delivery === 'pickup'}
                    onChange={set('delivery')}
                  />
                  <span className="choice__box">
                    <strong>Самовывоз</strong>
                    <span>Из магазина, бесплатно</span>
                  </span>
                </label>
              </div>

              <div className="fields">
                {form.delivery === 'courier' && (
                  <Field id="address" label="Адрес доставки" error={errors.address} full>
                    <input
                      id="address"
                      type="text"
                      autoComplete="street-address"
                      placeholder="Город, улица, дом, квартира"
                      value={form.address}
                      onChange={set('address')}
                      aria-invalid={!!errors.address}
                      aria-describedby={errors.address ? 'address-err' : undefined}
                    />
                  </Field>
                )}
                <Field id="comment" label="Комментарий (необязательно)" full>
                  <textarea
                    id="comment"
                    value={form.comment}
                    onChange={set('comment')}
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
                  onChange={set('consent')}
                  aria-invalid={!!errors.consent}
                />
                <span>Я согласен на обработку персональных данных для выполнения заказа</span>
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
                    <p>{it.qty} × {it.price} ₽</p>
                  </div>
                  <strong>{it.qty * it.price} ₽</strong>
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

/* ───────── Страница ───────── */
export default function CartPage() {
  const { items, clear } = useCart();
  const [step, setStep] = useState('cart'); // 'cart' | 'checkout'
  const [promo, setPromo] = useState(null);
  const [order, setOrder] = useState(null);

  // При смене шага возвращаемся наверх
  useEffect(() => {
    scrollToTop({ immediate: true });
  }, [step, order]);

  if (order) return <OrderDone order={order} />;
  if (items.length === 0) return <EmptyCart />;

  if (step === 'checkout') {
    return (
      <Checkout
        promo={promo}
        onBack={() => setStep('cart')}
        onDone={(o) => {
          setOrder(o);
          clear();
        }}
      />
    );
  }

  return <CartContent promo={promo} setPromo={setPromo} onCheckout={() => setStep('checkout')} />;
}
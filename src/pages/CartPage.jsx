import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { scrollToTop } from '../lib/scroll.js';
import { useCart } from '../context/CartContext.jsx';
import { useAccount } from '../context/AccountContext.jsx';
import { fmtMoney, kindLabel, plural } from '../lib/cart.js';
import { FREE_FROM, calcTotals } from '../lib/pricing.js';
import { cleanPromo } from '../lib/validate.js';
import { promoCheck } from '../lib/api.js';
import Title from '../components/Title.jsx';
import Money from '../components/Money.jsx';
import Thumb from '../components/Thumb.jsx';
import { Plant } from '../components/Art.jsx';
import { ArrowIcon, PlusIcon, MinusIcon, CloseIcon, CheckIcon } from '../components/Icons.jsx';
import Checkout from './Checkout.jsx';

/* ───────── Пустая корзина ───────── */
function EmptyCart() {
  const root = useRef(null);

  useGSAP(
    () => {
      gsap.from('.line__inner', { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.3, ease: 'expo.out', stagger: 0.1 });
      gsap.from('.js-in', { y: 30, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1, delay: 0.4 });
      gsap.fromTo('.empty__art', { yPercent: 12, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.8, ease: 'expo.out' });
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
        <p className="js-in">Добавьте растения, кашпо или удобрения. Всё выбранное появится здесь.</p>
        <Link to="/catalog" className="btn js-in" data-magnetic>
          Перейти в каталог <ArrowIcon />
        </Link>
      </div>
    </section>
  );
}

/* ───────── Заказ оформлен ───────── */
function OrderDone({ order }) {
  const root = useRef(null);

  useGSAP(
    () => {
      gsap.from('.line__inner', { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.3, ease: 'expo.out', stagger: 0.1 });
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
        <p className="js-in">Мы получили ваш заказ и скоро свяжемся, чтобы подтвердить доставку.</p>
        <div className="done__meta js-in">
          <div><span>Номер заказа</span><strong>№ {order.number}</strong></div>
          <div><span>Товаров</span><strong>{order.count}</strong></div>
          <div><span>К оплате</span><strong>{fmtMoney(order.total)}</strong></div>
          <div><span>Оплата</span><strong>При получении</strong></div>
        </div>
        <Link to="/catalog" className="btn js-in" data-magnetic>
          Продолжить покупки <ArrowIcon />
        </Link>
      </div>
    </section>
  );
}

// Состояние позиции: недоступна, нет в наличии или набран весь остаток
const stateOf = (it) => {
  const gone = Boolean(it.gone);
  const known = typeof it.stock === 'number';
  const out = !gone && known && it.stock < 1;
  const atMax = !gone && !out && known && it.qty >= it.stock;
  return { gone, out, atMax };
};

const promoLabel = (p) => (p.type === 'fixed' ? `−${fmtMoney(p.value)}` : `−${p.value}%`);

/* ───────── Корзина с товарами ───────── */
function CartContent({ promo, setPromo, flash, onCheckout }) {
  const root = useRef(null);
  const bar = useRef(null);
  const { items, count, subtotal, inc, dec, remove } = useCart();
  const { status } = useAccount();

  const [code, setCode] = useState('');
  const [promoMsg, setPromoMsg] = useState(flash || '');
  const [checking, setChecking] = useState(false);

  const eligible = items.reduce((s, it) => s + (it.promo ? it.qty * it.price : 0), 0);
  const t = calcTotals(subtotal, promo, 'courier', eligible);
  const blocked = items.filter((it) => {
    const s = stateOf(it);
    return s.gone || s.out;
  });

  useEffect(() => {
    if (flash) setPromoMsg(flash);
  }, [flash]);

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
    gsap.to(bar.current, { scaleX: Math.min(t.afterDiscount / FREE_FROM, 1), duration: 1.2, ease: 'expo.out' });
  }, [t.afterDiscount]);

  // Промокод проверяется заново, когда меняется корзина (условия могли перестать выполняться)
  useEffect(() => {
    if (!promo) return undefined;
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const d = await promoCheck(promo.code, items);
        if (alive) setPromo(d.promo);
      } catch (err) {
        if (alive) {
          setPromo(null);
          setPromoMsg(err.message);
        }
      }
    }, 600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promo?.code, items]);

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

  const applyPromo = async (e) => {
    e.preventDefault();
    const c = cleanPromo(code).trim();
    if (!c || checking) return;

    setChecking(true);
    setPromoMsg('');
    try {
      const d = await promoCheck(c, items);
      setPromo(d.promo);
      setCode('');
    } catch (err) {
      setPromoMsg(err.message);
      gsap.fromTo('.promo input', { x: -8 }, { x: 0, duration: 0.7, ease: 'elastic.out(1, 0.3)' });
    } finally {
      setChecking(false);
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
            {items.map((it) => {
              const s = stateOf(it);
              const dead = s.gone || s.out;

              return (
                <article className="citem" key={it.key}>
                  <div className="citem__thumb" style={{ background: it.tone, opacity: dead ? 0.5 : 1 }}>
                    <Thumb item={it} />
                  </div>

                  <div className="citem__info">
                    <span className="eyebrow eyebrow--muted">{kindLabel(it.kind)}</span>
                    <h3>{it.name}</h3>
                    <p>{it.sub}</p>
                    {s.gone && <p className="citem__warn">Больше недоступен для заказа. Удалите его из корзины.</p>}
                    {s.out && <p className="citem__warn">Нет в наличии. Удалите его из корзины.</p>}
                    {s.atMax && <p className="citem__warn">Это весь остаток: {it.stock} шт.</p>}
                    {promo && !dead && (
                      <p className={`citem__promo ${it.promo ? '' : 'is-off'}`}>
                        {it.promo ? 'Промокод действует на этот товар' : 'Промокод на этот товар не действует'}
                      </p>
                    )}
                  </div>

                  <div className="qty">
                    <button onClick={() => dec(it.key)} disabled={it.qty <= 1 || dead} aria-label="Меньше">
                      <MinusIcon />
                    </button>
                    <span>{it.qty}</span>
                    <button onClick={() => inc(it.key)} disabled={s.atMax || dead} aria-label="Больше">
                      <PlusIcon />
                    </button>
                  </div>

                  <div className="citem__price">
                    <strong>{fmtMoney(it.price * it.qty)}</strong>
                    {it.qty > 1 && <span>{fmtMoney(it.price)} за шт.</span>}
                  </div>

                  <button className="citem__remove" onClick={(e) => onRemove(it.key, e)} aria-label="Удалить">
                    <CloseIcon />
                  </button>
                </article>
              );
            })}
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
                <span>{promo.code} · {promoLabel(promo)}</span>
                <button type="button" onClick={() => setPromo(null)}>Убрать</button>
              </div>
            ) : (
              <form className="promo" onSubmit={applyPromo}>
                <input
                  type="text"
                  value={code}
                  maxLength={20}
                  autoCapitalize="characters"
                  spellCheck={false}
                  onChange={(e) => {
                    setCode(cleanPromo(e.target.value));
                    setPromoMsg('');
                  }}
                  placeholder="Промокод"
                  aria-label="Промокод"
                />
                <button type="submit" disabled={checking}>{checking ? '…' : 'Применить'}</button>
              </form>
            )}
            <p className={`promo__hint ${promoMsg ? 'is-error' : ''}`}>
              {promoMsg || (promo ? 'Скидка применена к подходящим товарам' : 'Есть промокод? Введите его выше')}
            </p>

            {blocked.length > 0 && (
              <div className="form-error" role="alert">
                Чтобы продолжить, удалите из корзины товары, которых нет в наличии.
              </div>
            )}

            <button
              className="btn btn--accent btn--block"
              data-magnetic
              onClick={onCheckout}
              disabled={blocked.length > 0 || status === 'loading'}
            >
              {status === 'user' ? 'Перейти к оформлению' : 'Войти и оформить заказ'} <ArrowIcon />
            </button>
            {status === 'user' ? (
              <p className="summary__note">Самовывоз из магазина бесплатный: выберите его на следующем шаге.</p>
            ) : (
              <p className="summary__note">
                Заказы оформляются в личном кабинете. Вход бесплатный, через Telegram, занимает полминуты. Корзина сохранится.
              </p>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}

/* ───────── Страница ───────── */
const PROMO_KEY = 'greenery-promo-v2';

// Промокод хранится на время сессии, чтобы пережить вход в кабинет
const readPromo = () => {
  try {
    const p = JSON.parse(sessionStorage.getItem(PROMO_KEY) || 'null');
    return p && typeof p.code === 'string' ? p : null;
  } catch {
    return null;
  }
};
const writePromo = (p) => {
  try {
    if (p) sessionStorage.setItem(PROMO_KEY, JSON.stringify(p));
    else sessionStorage.removeItem(PROMO_KEY);
  } catch {
    /* хранилище недоступно */
  }
};

export default function CartPage() {
  const { items, clear } = useCart();
  const { status } = useAccount();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [step, setStep] = useState(sp.get('checkout') === '1' ? 'checkout' : 'cart'); // 'cart' | 'checkout'
  const [promo, setPromoState] = useState(readPromo);
  const [flash, setFlash] = useState('');
  const [order, setOrder] = useState(null);

  const setPromo = (p) => {
    setPromoState(p);
    writePromo(p);
  };

  // При смене шага возвращаемся наверх
  useEffect(() => {
    scrollToTop({ immediate: true });
  }, [step, order]);

  // Оформление доступно только вошедшим: если сессия закончилась, возвращаем в корзину
  useEffect(() => {
    if (status === 'loading') return;
    if (step === 'checkout' && status === 'guest') setStep('cart');
    if (sp.has('checkout')) setSp({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, step]);

  const goCheckout = () => {
    if (status === 'user') setStep('checkout');
    else navigate(`/account/login?next=${encodeURIComponent('/cart?checkout=1')}`);
  };

  if (order) return <OrderDone order={order} />;
  if (items.length === 0) return <EmptyCart />;

  if (step === 'checkout') {
    if (status !== 'user') {
      return (
        <section className="cartpage">
          <div className="container"><p className="cat__count">Загрузка…</p></div>
        </section>
      );
    }
    return (
      <Checkout
        promo={promo}
        onBack={() => setStep('cart')}
        onPromoInvalid={(msg) => {
          setPromo(null);
          setFlash(msg);
          setStep('cart');
        }}
        onDone={(o) => {
          setOrder(o);
          writePromo(null);
          clear();
        }}
      />
    );
  }

  return <CartContent promo={promo} setPromo={setPromo} flash={flash} onCheckout={goCheckout} />;
}
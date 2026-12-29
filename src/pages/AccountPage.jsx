import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { accountApi, AccountError } from '../lib/account.js';
import { useAccount } from '../context/AccountContext.jsx';
import { useFav } from '../context/FavContext.jsx';
import { useCatalog } from '../context/CatalogContext.jsx';
import { normalizeCatalog, KIND_PATH } from '../lib/items.js';
import { formatPhone } from '../lib/phone.js';
import { cleanName, tidyName, cleanEmail, validateName, validateEmail } from '../lib/validate.js';
import { plural } from '../lib/cart.js';
import { BRAND } from '../lib/brand.js';
import usePageMeta from '../hooks/usePageMeta.js';
import Title from '../components/Title.jsx';
import CatalogCard from '../components/CatalogCard.jsx';
import { rub } from '../lib/currency.js';

const TABS = [['orders', 'Заказы'], ['favorites', 'Избранное'], ['profile', 'Данные']];
const STATUS = { new: 'Принят', review: 'Ждёт вашего ответа', confirmed: 'Подтверждён', shipped: 'Передан в доставку', done: 'Выполнен', cancelled: 'Отменён' };
const ACTIVE = ['new', 'review', 'confirmed', 'shipped'];
const money = rub;
const date = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
};

/* ───────── Заказы ───────── */
function OrderCard({ o, open, hl, onReply }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const review = o.status === 'review';
  const removed = Array.isArray(o.removed) ? o.removed : [];

  useEffect(() => {
    if (!hl) return undefined;
    const t = setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 500);
    return () => clearTimeout(t);
  }, [hl]);

  const answer = async (r) => {
    const q = r === 'accept' ? 'Подтвердить заказ с новым составом?' : 'Отменить заказ? Это нельзя будет вернуть.';
    if (!window.confirm(q)) return;
    setBusy(r);
    setError('');
    try {
      await onReply(o.id, r);
    } catch (e) {
      setError(e.message);
      setBusy('');
    }
  };

  const removedList = (
    <ul className="ord__items">
      {removed.map((it, i) => (
        <li key={i}>
          <span>{it.name}</span>
          <span>{it.qty} × {money(it.price)}</span>
          <b>Сумма: {money(it.qty * it.price)}</b>
        </li>
      ))}
    </ul>
  );

  return (
    <details ref={ref} className={`ord ${review ? 'ord--review' : ''} ${hl ? 'is-hit' : ''}`} open={open || hl}>
      <summary>
        <span className="ord__num">№ {o.number}</span>
        <span className="ord__date">{date(o.created_at)}</span>
        <span className="ord__sum">{money(o.total)}</span>
        <span className={`ord__badge ord__badge--${o.status}`}>{STATUS[o.status] || o.status}</span>
      </summary>

      <div className="ord__body">
        {review && (
          <div className="ord__review">
            <h3>В заказе изменился состав</h3>
            <p>Этих позиций нет{o.review_note ? ` (${o.review_note})` : ''}, мы убрали их из заказа:</p>
            {removedList}
            <p>
              Остальные позиции есть и остаются в заказе.
              {o.prev_total != null ? ` Сумма: было ${money(o.prev_total)}, стало ` : ' Сумма: '}
              <b>{money(o.total)}</b>.
            </p>
            {error && <div className="form-error" role="alert">{error}</div>}
            <div className="ord__reviewbtns">
              <button className="btn btn--accent" disabled={!!busy} onClick={() => answer('accept')}>
                {busy === 'accept' ? 'Подтверждаем…' : 'Подтвердить заказ'}
              </button>
              <button className="btn" disabled={!!busy} onClick={() => answer('decline')}>
                {busy === 'decline' ? 'Отменяем…' : 'Отменить заказ'}
              </button>
            </div>
          </div>
        )}

        <ul className="ord__items">
          {o.items.map((it, i) => (
            <li key={i}>
              {KIND_PATH[it.kind] ? <Link to={`/${KIND_PATH[it.kind]}/${it.id}`}>{it.name}</Link> : <span>{it.name}</span>}
              <span>{it.qty} × {money(it.price)}</span>
              <b>{money(it.qty * it.price)}</b>
            </li>
          ))}
        </ul>

        {!review && removed.length > 0 && (
          <div className="ord__removed">
            <b>Убрано из заказа{o.review_note ? ` (${o.review_note})` : ''}:</b>
            {removedList}
            {o.review_reply === 'accepted' && <p>Вы подтвердили заказ с новым составом.</p>}
            {o.review_reply === 'declined' && <p>Вы отменили заказ после изменения состава.</p>}
          </div>
        )}

        <dl className="ord__sums">
          <div><dt>Товары</dt><dd>{money(o.subtotal)}</dd></div>
          {o.discount > 0 && <div><dt>Скидка {o.promo}</dt><dd>−{money(o.discount)}</dd></div>}
          <div><dt>Доставка</dt><dd>{o.delivery_price > 0 ? money(o.delivery_price) : 'Бесплатно'}</dd></div>
          <div><dt>Получение</dt><dd>{o.delivery === 'pickup' ? 'Самовывоз' : `Курьер${o.address ? `, ${o.address}` : ''}`}</dd></div>
          <div><dt>Оплата</dt><dd>При получении</dd></div>
        </dl>
      </div>
    </details>
  );
}

function OrdersTab() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [sp] = useSearchParams();
  const focus = sp.get('order') || '';

  useEffect(() => {
    accountApi
      .orders()
      .then((d) => setOrders(d.items))
      .catch((e) => setError(e.message));
  }, []);

  const reply = async (id, r) => {
    const d = await accountApi.orderReply(id, r);
    setOrders((list) => list.map((x) => (x.id === id ? d.item : x)));
  };

  if (error) return <div className="form-error" role="alert">{error}</div>;
  if (!orders) return <p className="cat__count">Загрузка…</p>;

  if (orders.length === 0) {
    return (
      <div className="cat__empty">
        <strong>Заказов пока нет</strong>
        <p>Когда вы оформите заказ, он появится здесь со статусом.</p>
        <Link className="btn" to="/catalog">Перейти в каталог</Link>
      </div>
    );
  }

  const current = orders.filter((o) => ACTIVE.includes(o.status));
  const past = orders.filter((o) => !ACTIVE.includes(o.status));

  return (
    <div className="acct__orders">
      {current.length > 0 && (
        <>
          <h2>Текущие заказы</h2>
          {current.map((o) => <OrderCard key={o.id} o={o} open hl={focus === o.number} onReply={reply} />)}
        </>
      )}
      {past.length > 0 && (
        <>
          <h2>История заказов</h2>
          {past.map((o) => <OrderCard key={o.id} o={o} hl={focus === o.number} onReply={reply} />)}
        </>
      )}
    </div>
  );
}

/* ───────── Избранное ───────── */
function FavoritesTab() {
  const { products, planters, fertilizers } = useCatalog();
  const { keys } = useFav();

  const all = useMemo(() => normalizeCatalog({ products, planters, fertilizers }), [products, planters, fertilizers]);
  const list = useMemo(() => {
    const map = new Map(all.map((i) => [i.key, i]));
    return keys.map((k) => map.get(k)).filter(Boolean);
  }, [all, keys]);

  if (list.length === 0) {
    return (
      <div className="cat__empty">
        <strong>В избранном пока пусто</strong>
        <p>Нажмите на сердечко на карточке товара, и он появится здесь.</p>
        <Link className="btn" to="/catalog">Перейти в каталог</Link>
      </div>
    );
  }

  return (
    <>
      <p className="cat__count">{list.length} {plural(list.length, ['товар', 'товара', 'товаров'])}</p>
      <p className="field__hint" style={{ marginTop: -14, marginBottom: 20 }}>
        Если товар из избранного закончился, мы напишем вам в Telegram, когда он снова появится.
      </p>
      <div className="cat__grid">
        {list.map((it, i) => <CatalogCard key={it.key} item={it} index={i} />)}
      </div>
    </>
  );
}

/* ───────── Данные ───────── */
function ProfileTab() {
  const { user, update, signOut } = useAccount();
  const [name, setName] = useState(user.name || '');
  const [email, setEmail] = useState(user.email || '');
  const [notify, setNotify] = useState(user.notify_orders !== false);
  const [notifyStock, setNotifyStock] = useState(user.notify_stock !== false);
  const [news, setNews] = useState(Boolean(user.subscribed));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;

    const n = tidyName(name);
    const er = {};
    if (n && validateName(n)) er.name = validateName(n);
    if (validateEmail(email)) er.email = validateEmail(email);
    setErrors(er);
    setError('');
    setNote('');
    if (Object.keys(er).length) return;

    setBusy(true);
    try {
      const d = await accountApi.saveProfile({
        name: n,
        email: email.trim(),
        notify_orders: notify,
        notify_stock: notifyStock,
        news,
      });
      update(d.user);
      setName(d.user.name);
      setEmail(d.user.email);
      setNote('Данные сохранены.');
    } catch (err) {
      if (err instanceof AccountError) setErrors(err.fields || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('Удалить аккаунт? Избранное и отзывы будут удалены. Заказы сохранятся в магазине для учёта, но без привязки к аккаунту. Это нельзя отменить.')) return;
    setBusy(true);
    try {
      await accountApi.deleteAccount();
      await signOut();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="acct__profile">
      <form className="loginbox" onSubmit={save} noValidate>
        <div className="field">
          <label>{user.phone ? 'Телефон' : 'Вход по почте'}</label>
          <input value={user.phone ? formatPhone(user.phone) : user.email_login} readOnly />
          <span className="field__hint">
            {user.phone
              ? `Подтверждён через Telegram${user.tg_username ? ` (@${user.tg_username})` : ''}. Изменить нельзя.`
              : 'Почта подтверждена кодом из письма. Изменить нельзя.'}
          </span>
        </div>

        <div className="field">
          <label htmlFor="pf-name">Имя</label>
          <input
            id="pf-name"
            autoComplete="name"
            maxLength={60}
            value={name}
            onChange={(e) => {
              setName(cleanName(e.target.value));
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            aria-invalid={!!errors.name}
          />
          {errors.name && <span className="field__error">{errors.name}</span>}
        </div>

        <div className="field">
          <label htmlFor="pf-email">E-mail (необязательно)</label>
          <input
            id="pf-email"
            type="email"
            autoComplete="email"
            maxLength={120}
            value={email}
            onChange={(e) => {
              setEmail(cleanEmail(e.target.value));
              setErrors((x) => ({ ...x, email: undefined }));
            }}
            aria-invalid={!!errors.email}
          />
          {errors.email && <span className="field__error">{errors.email}</span>}
        </div>
        <label className="consent">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
            <span>Присылать {user.has_tg ? 'в Telegram' : 'на почту'} сообщения о статусе моих заказов</span>
        </label>
        <label className="consent">
            <input type="checkbox" checked={notifyStock} onChange={(e) => setNotifyStock(e.target.checked)} />
            <span>Сообщать {user.has_tg ? 'в Telegram' : 'на почту'}, когда товар из избранного снова появится в наличии</span>
          </label>

          {user.has_tg && (
            <label className="consent">
              <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} />
              <span>Получать новости и скидки магазина в Telegram</span>
            </label>
          )}
        {error && <div className="form-error" role="alert">{error}</div>}
        {note && <div className="paynote">{note}</div>}

        <button className="btn" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
      </form>

      <div className="acct__danger">
        <h3>Удаление аккаунта</h3>
        <p>Вы можете удалить аккаунт в любой момент. Данные заказов остаются у магазина только для учёта.</p>
        <button className="cat__reset" onClick={remove} disabled={busy}>Удалить мой аккаунт</button>
      </div>
    </div>
  );
}

/* ───────── Страница ───────── */
export default function AccountPage() {
  usePageMeta(`Личный кабинет · ${BRAND}`);

  const root = useRef(null);
  const { status, user, signOut } = useAccount();
  const [sp, setSp] = useSearchParams();
  const fav = useFav();
  const tab = TABS.some(([v]) => v === sp.get('tab')) ? sp.get('tab') : 'orders';

  useGSAP(
    () => {
      if (status !== 'user') return;
      gsap.from('.line__inner', { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.3, ease: 'expo.out', stagger: 0.1 });
      gsap.from('.js-in', { y: 20, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.08, delay: 0.2 });
    },
    { scope: root, dependencies: [status] }
  );

  if (status === 'loading') return <section className="infopage"><div className="container"><p className="cat__count">Загрузка…</p></div></section>;
  if (status === 'guest') return <Navigate to="/account/login?next=/account" replace />;

  return (
    <section className="infopage" ref={root}>
      <div className="container">
        <span className="eyebrow js-in">Личный кабинет</span>
        <Title as="h1" className="info__title" lines={[user.name ? `Здравствуйте, ${user.name.split(' ')[0]}` : 'Здравствуйте']} />

        <div className="acct__bar js-in">
          <div className="cat__tabs" role="tablist" aria-label="Разделы кабинета">
            {TABS.map(([v, label]) => (
              <button
                key={v}
                role="tab"
                aria-selected={tab === v}
                className={`cat__tab ${tab === v ? 'is-on' : ''}`}
                onClick={() => setSp({ tab: v }, { replace: true })}
              >
                {label}
                {v === 'favorites' && fav?.count > 0 ? ` · ${fav.count}` : ''}
              </button>
            ))}
          </div>
          <button className="cat__reset" onClick={signOut}>Выйти</button>
        </div>

        {tab === 'orders' && <OrdersTab />}
        {tab === 'favorites' && <FavoritesTab />}
        {tab === 'profile' && <ProfileTab key={user.id} />}
      </div>
    </section>
  );
}
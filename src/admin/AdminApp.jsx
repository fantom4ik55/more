import { useEffect, useState } from 'react';
import { api, setCsrf } from './api.js';
import Login from './Login.jsx';
import ProductsPage from './ProductsPage.jsx';
import SectionPage from './SectionPage.jsx';
import SettingsPage from './SettingsPage.jsx';
import MailingPage from './MailingPage.jsx';
import SubscribersPage from './SubscribersPage.jsx';
import OrdersPage from './OrdersPage.jsx';
import ReservationsPage from './ReservationsPage.jsx';
import PromoPage from './PromoPage.jsx';
import FairCard from './FairCard.jsx';
import UsersPage from './UsersPage.jsx';
import CommentsPage from './CommentsPage.jsx';
import PagesPage from './PagesPage.jsx';
import ServicePage from './ServicePage.jsx';
import { SECTIONS } from './sections.jsx';
import './admin.css';

const GROUPS = [
  { title: 'Каталог', items: [['products', 'Растения'], ['orcha', 'Орхидея'], ['planters', 'Кашпо'], ['fertilizers', 'Удобрения']] },
  { title: 'Продажи', items: [['orders', 'Заказы'], ['reservations', 'Брони'], ['promos', 'Промокоды'], ['comments', 'Отзывы']] },
  { title: 'Клиенты', items: [['users', 'Пользователи'], ['subscribers', 'Подписчики'], ['mailing', 'Рассылка']] },
  { title: 'Сайт', items: [['banners', 'Баннеры и ярмарка'], ['pages', 'Страницы'], ['settings', 'Контакты']] },
  { title: 'Система', items: [['service', 'Сервис']] },
];
const IDS = GROUPS.flatMap((g) => g.items.map(([id]) => id));
const TITLES = Object.fromEntries(GROUPS.flatMap((g) => g.items));

const readTab = () => {
  const h = window.location.hash.replace('#', '');
  return IDS.includes(h) ? h : 'products';
};

export default function AdminApp() {
  const [state, setState] = useState({ status: 'loading', message: '' });
  const [tab, setTab] = useState(readTab);
  const [menu, setMenu] = useState(false);
  const [counts, setCounts] = useState({ orders: 0, reservations: 0 });

  // Админку не должны индексировать поисковики
  useEffect(() => {
    const prev = document.title;
    document.title = 'Админка · Море цветов';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex,nofollow';
    document.head.appendChild(meta);
    return () => {
      document.title = prev;
      meta.remove();
    };
  }, []);

  useEffect(() => {
    api
      .me()
      .then((d) => {
        if (d.admin) {
          setCsrf(d.csrf);
          setState({ status: 'admin' });
        } else {
          setState({ status: 'guest' });
        }
      })
      .catch((e) => setState({ status: 'error', message: e.message }));
  }, []);

  // Раздел берётся из адреса: работают кнопки «назад» и закладки
  useEffect(() => {
    const on = () => setTab(readTab());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  // Значки с числом новых заказов и активных броней
  useEffect(() => {
    if (state.status !== 'admin') return undefined;
    let alive = true;
    const load = () =>
      api
        .counts()
        .then((d) => alive && setCounts({ orders: d.orders, reservations: d.reservations }))
        .catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [state.status, tab]);

  // Esc закрывает меню на телефоне
  useEffect(() => {
    if (!menu) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  const go = (id) => {
    window.location.hash = id;
    setTab(id);
    setMenu(false);
  };

  const expire = () => {
    setCsrf('');
    setState({ status: 'guest' });
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      /* всё равно выходим */
    }
    expire();
  };

  if (state.status === 'loading') return <div className="adm adm-center">Загрузка…</div>;

  if (state.status === 'error') {
    return (
      <div className="adm adm-center">
        <p>{state.message}</p>
        <button className="adm-btn" onClick={() => window.location.reload()}>Повторить</button>
      </div>
    );
  }

  if (state.status === 'guest') {
    return (
      <Login
        onLogin={(csrf) => {
          setCsrf(csrf);
          setState({ status: 'admin' });
        }}
      />
    );
  }

  const badge = { orders: counts.orders, reservations: counts.reservations };

  return (
    <div className="adm">
      <div className="adm-shell">
        <aside className={`adm-side ${menu ? 'is-open' : ''}`}>
          <div className="adm-side__logo">
            Море цветов
            <span>админка</span>
          </div>

          <nav className="adm-nav2" aria-label="Разделы админки">
            {GROUPS.map((g) => (
              <div className="adm-group" key={g.title}>
                <h3>{g.title}</h3>
                {g.items.map(([id, label]) => (
                  <button key={id} className={`adm-item ${tab === id ? 'is-on' : ''}`} onClick={() => go(id)}>
                    <span>{label}</span>
                    {badge[id] > 0 && <b className="adm-count">{badge[id]}</b>}
                  </button>
                ))}
              </div>
            ))}
          </nav>

          <div className="adm-side__foot">
            <a href="/" target="_blank" rel="noreferrer">Открыть сайт ↗</a>
            <button onClick={logout}>Выйти</button>
          </div>
        </aside>

        {menu && <div className="adm-scrim" onClick={() => setMenu(false)} />}

        <div className="adm-content">
          <header className="adm-top">
            <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setMenu(true)} aria-label="Открыть меню">☰ Меню</button>
            <strong>{TITLES[tab]}</strong>
          </header>

          <main className="adm-main">
            {tab === 'products' && <ProductsPage onExpire={expire} />}
            {tab === 'banners' && <FairCard onExpire={expire} />}
            {SECTIONS[tab] && <SectionPage key={tab} type={tab} onExpire={expire} />}
            {tab === 'orders' && <OrdersPage onExpire={expire} />}
            {tab === 'reservations' && <ReservationsPage onExpire={expire} />}
            {tab === 'promos' && <PromoPage onExpire={expire} />}
            {tab === 'users' && <UsersPage onExpire={expire} />}
            {tab === 'comments' && <CommentsPage onExpire={expire} />}
            {tab === 'mailing' && <MailingPage onExpire={expire} />}
            {tab === 'subscribers' && <SubscribersPage onExpire={expire} />}
            {tab === 'pages' && <PagesPage onExpire={expire} />}
            {tab === 'settings' && <SettingsPage onExpire={expire} />}
            {tab === 'service' && <ServicePage onExpire={expire} />}
          </main>
        </div>
      </div>
    </div>
  );
}
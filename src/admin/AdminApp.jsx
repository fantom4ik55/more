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
import UsersPage from './UsersPage.jsx';
import CommentsPage from './CommentsPage.jsx';
import PagesPage from './PagesPage.jsx';
import ServicePage from './ServicePage.jsx';
import { SECTIONS } from './sections.jsx';
import './admin.css';

const TABS = [
  { id: 'banners', label: 'Баннеры' },
  { id: 'products', label: 'Товары' }, 
  { id: 'planters', label: 'Кашпо' },
  { id: 'fertilizers', label: 'Удобрения' },
  { id: 'orders', label: 'Заказы' },
  { id: 'reservations', label: 'Брони' },
  { id: 'users', label: 'Пользователи' },
  { id: 'comments', label: 'Отзывы' },
  { id: 'mailing', label: 'Рассылка' },
  { id: 'subscribers', label: 'Подписчики' },
  { id: 'settings', label: 'Контакты' },
  { id: 'pages', label: 'Страницы' },
  { id: 'service', label: 'Сервис' },
];

export default function AdminApp() {
  const [state, setState] = useState({ status: 'loading', message: '' });
  const [tab, setTab] = useState('products');

  // Админку не должны индексировать поисковики
  useEffect(() => {
    const prev = document.title;
    document.title = 'Админка · Greenery';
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

  return (
    <div className="adm">
      <header className="adm-bar">
        <div className="adm-bar__in">
          <div className="adm-logo">Greenery<span>админка</span></div>
          <div className="adm-bar__right">
            <a className="adm-link" href="/" target="_blank" rel="noreferrer">Открыть сайт</a>
            <button className="adm-btn adm-btn--ghost" onClick={logout}>Выйти</button>
          </div>
        </div>
        <nav className="adm-nav">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`adm-tab ${tab === t.id ? 'is-on' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="adm-main">
        {tab === 'products' && <ProductsPage onExpire={expire} />}
        {SECTIONS[tab] && <SectionPage key={tab} type={tab} onExpire={expire} />}
        {tab === 'orders' && <OrdersPage onExpire={expire} />}
        {tab === 'reservations' && <ReservationsPage onExpire={expire} />}
        {tab === 'users' && <UsersPage onExpire={expire} />}
        {tab === 'comments' && <CommentsPage onExpire={expire} />}
        {tab === 'mailing' && <MailingPage onExpire={expire} />}
        {tab === 'subscribers' && <SubscribersPage onExpire={expire} />}
        {tab === 'settings' && <SettingsPage onExpire={expire} />}
        {tab === 'pages' && <PagesPage onExpire={expire} />}
        {tab === 'service' && <ServicePage onExpire={expire} />}
      </main>
    </div>
  );
}
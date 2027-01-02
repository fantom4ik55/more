import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCart } from '../context/CartContext.jsx';
import { useFav } from '../context/FavContext.jsx';
import { useAppShell } from '../lib/appShell.js';
import { scrollToTop } from '../lib/scroll.js';
import { GridIcon, SearchIcon, BagIcon, HeartIcon, UserIcon } from './Icons.jsx';

// Подписи под значками. Поставьте false, чтобы остались только значки
const SHOW_LABELS = true;

const TEXT_FIELD =
  'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=submit]):not([type=button]), textarea';

// Нижнее меню приложения: на всех страницах, пока сайт открыт как приложение
export default function TabBar({ ready = true, onSearch }) {
  const on = useAppShell();
  const { count } = useCart();
  const fav = useFav();
  const { pathname, search } = useLocation();

  // Пока открыта экранная клавиатура, меню прячется
  useEffect(() => {
    if (!on) return undefined;
    const root = document.documentElement;
    const focusIn = (e) => {
      if (e.target.matches?.(TEXT_FIELD)) root.classList.add('kbd-open');
    };
    const focusOut = () => root.classList.remove('kbd-open');
    document.addEventListener('focusin', focusIn);
    document.addEventListener('focusout', focusOut);
    return () => {
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('focusout', focusOut);
      root.classList.remove('kbd-open');
    };
  }, [on]);

  if (!on || !ready) return null;

  const favTab = pathname === '/account' && new URLSearchParams(search).get('tab') === 'favorites';
  const inCatalog = pathname === '/catalog' || /^\/(plant|planter|fertilizer)\//.test(pathname);

  const items = [
    { key: 'catalog', to: '/catalog', label: 'Каталог', Icon: GridIcon, active: inCatalog },
    { key: 'search', label: 'Поиск', Icon: SearchIcon, onClick: onSearch },
    { key: 'cart', to: '/cart', label: 'Корзина', Icon: BagIcon, active: pathname === '/cart', badge: count, cart: true },
    { key: 'fav', to: '/account?tab=favorites', label: 'Избранное', Icon: HeartIcon, active: favTab, badge: fav?.count || 0 },
    { key: 'user', to: '/account', label: 'Кабинет', Icon: UserIcon, active: pathname.startsWith('/account') && !favTab },
  ];

  const inner = (it) => (
    <>
      <span className="tabbar__ico" {...(it.cart ? { 'data-cart': 'true' } : {})}>
        <it.Icon />
        {it.badge > 0 && <b className="tabbar__badge">{it.badge}</b>}
      </span>
      {SHOW_LABELS && <span className="tabbar__label">{it.label}</span>}
    </>
  );

  return (
    <nav className="tabbar" aria-label="Нижнее меню">
      {items.map((it) =>
        it.to ? (
          <Link
            key={it.key}
            to={it.to}
            className={`tabbar__item ${it.active ? 'is-on' : ''}`}
            aria-label={it.label}
            aria-current={it.active ? 'page' : undefined}
            onClick={(e) => {
              // Повторное нажатие на активный раздел возвращает страницу наверх
              if (it.active) {
                e.preventDefault();
                scrollToTop();
              }
            }}
          >
            {inner(it)}
          </Link>
        ) : (
          <button key={it.key} type="button" className="tabbar__item" aria-label={it.label} onClick={it.onClick}>
            {inner(it)}
          </button>
        )
      )}
    </nav>
  );
}
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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

  const navRef = useRef(null);
  const [pill, setPill] = useState(null); // положение «капсулы»: { x, y, w, h, show }
  const [animate, setAnimate] = useState(false);

  const favTab = pathname === '/account' && new URLSearchParams(search).get('tab') === 'favorites';
  const inCatalog = pathname === '/catalog' || /^\/(plant|planter|fertilizer)\//.test(pathname);
  const activeKey =
    pathname === '/cart' ? 'cart' : favTab ? 'fav' : pathname.startsWith('/account') ? 'user' : inCatalog ? 'catalog' : '';

  // Считаем, где сейчас значок выбранного пункта
  const measure = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;

    const ico = nav.querySelector('.tabbar__item.is-on .tabbar__ico');
    if (!ico) {
      setPill((p) => (p ? { ...p, show: false } : p)); // выбранного пункта нет (например, главная): капсула гаснет
      return;
    }

    const n = nav.getBoundingClientRect();
    const r = ico.getBoundingClientRect();
    if (!r.width) return; // меню сейчас скрыто

    setPill({
      x: r.left - n.left - nav.clientLeft,
      y: r.top - n.top - nav.clientTop,
      w: r.width,
      h: r.height,
      show: true,
    });
  }, []);

  useLayoutEffect(() => {
    if (on && ready) measure();
  }, [on, ready, activeKey, measure]);

  // Плавное движение включается только после первой расстановки, чтобы капсула не «выезжала» при загрузке
  useEffect(() => {
    if (!pill || animate) return undefined;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)));
    return () => cancelAnimationFrame(id);
  }, [pill, animate]);

  useEffect(() => {
    if (!on) return undefined;
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [on, measure]);

  // Пока открыта экранная клавиатура, меню прячется
  useEffect(() => {
    if (!on) return undefined;
    const root = document.documentElement;
    const focusIn = (e) => {
      if (e.target.matches?.(TEXT_FIELD)) root.classList.add('kbd-open');
    };
    const focusOut = () => {
      root.classList.remove('kbd-open');
      setTimeout(measure, 60);
    };
    document.addEventListener('focusin', focusIn);
    document.addEventListener('focusout', focusOut);
    return () => {
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('focusout', focusOut);
      root.classList.remove('kbd-open');
    };
  }, [on, measure]);

  if (!on || !ready) return null;

  const items = [
    { key: 'catalog', to: '/catalog', label: 'Каталог', Icon: GridIcon },
    { key: 'search', label: 'Поиск', Icon: SearchIcon, onClick: onSearch },
    { key: 'cart', to: '/cart', label: 'Корзина', Icon: BagIcon, badge: count, cart: true },
    { key: 'fav', to: '/account?tab=favorites', label: 'Избранное', Icon: HeartIcon, badge: fav?.count || 0 },
    { key: 'user', to: '/account', label: 'Кабинет', Icon: UserIcon },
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
    <nav className="tabbar" ref={navRef} aria-label="Нижнее меню">
      {pill && (
        <span
          className={`tabbar__pill ${animate ? '' : 'no-anim'} ${pill.show ? 'is-show' : ''}`}
          style={{ transform: `translate(${pill.x}px, ${pill.y}px)`, width: pill.w, height: pill.h }}
          aria-hidden="true"
        />
      )}

      {items.map((it) => {
        const active = it.key === activeKey;

        return it.to ? (
          <Link
            key={it.key}
            to={it.to}
            className={`tabbar__item ${active ? 'is-on' : ''}`}
            aria-label={it.label}
            aria-current={active ? 'page' : undefined}
            onClick={(e) => {
              // Повторное нажатие на активный раздел возвращает страницу наверх
              if (active) {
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
        );
      })}
    </nav>
  );
}
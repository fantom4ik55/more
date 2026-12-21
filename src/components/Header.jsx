import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap.js';
import { getLenis, scrollToTop } from '../lib/scroll.js';
import { useCart } from '../context/CartContext.jsx';
import HashLink from './HashLink.jsx';
import { SearchIcon, BagIcon, UserIcon } from './Icons.jsx';

const links = [
  { to: '/catalog', label: 'Каталог', page: true },
  { to: '#plants', label: 'Растения' },
  { to: '#planters', label: 'Кашпо' },
  { to: '#fertilizers', label: 'Уход' },
  { to: '#footer', label: 'Контакты' },
];

export default function Header({ ready, onSearch }) {
  const { count } = useCart();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const root = useRef(null);
  const badge = useRef(null);
  const hidden = useRef(false);
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);

  // Появление после прелоадера + скрытие/показ при скролле
  useGSAP(
    () => {
      if (!ready) {
        gsap.set(root.current, { yPercent: -100 });
        return;
      }

      gsap.fromTo(
        root.current,
        { yPercent: -100 },
        { yPercent: 0, duration: 1.4, ease: 'expo.out', delay: 0.4 }
      );
      gsap.from('.header__nav a, .logo, .header__actions > *', {
        y: -20,
        opacity: 0,
        duration: 1,
        stagger: 0.07,
        delay: 0.7,
        ease: 'expo.out',
      });

      ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: (self) => {
          const y = self.scroll();
          setSolid(y > 60);

          if (self.direction === 1 && y > 500 && !hidden.current) {
            hidden.current = true;
            gsap.to(root.current, { yPercent: -100, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
          } else if (self.direction === -1 && hidden.current) {
            hidden.current = false;
            gsap.to(root.current, { yPercent: 0, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
          }
        },
      });
    },
    { scope: root, dependencies: [ready] }
  );

  // Бейдж корзины подпрыгивает
  useEffect(() => {
    if (count > 0 && badge.current) {
      gsap.fromTo(badge.current, { scale: 2.2 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.4)' });
    }
  }, [count]);

  // Мобильное меню блокирует скролл
  useEffect(() => {
    if (!open) return;
    const lenis = getLenis();
    lenis?.stop();
    return () => lenis?.start();
  }, [open]);

  const onLogo = (e) => {
    e.preventDefault();
    setOpen(false);
    if (pathname === '/') scrollToTop();
    else navigate('/');
  };

  const isSolid = solid || open || pathname !== '/';

  return (
    <header ref={root} className={`header ${isSolid ? 'header--solid' : ''}`}>
      <div className="container header__inner">
        <nav className="header__nav">
          {links.map((l) =>
            l.page ? (
              <Link key={l.to} to={l.to}>{l.label}</Link>
            ) : (
              <HashLink key={l.to} to={l.to}>{l.label}</HashLink>
            )
          )}
        </nav>

        <a href="/" className="logo" onClick={onLogo}>Greenery</a>

        <div className="header__actions">
          <button className="icon-btn" aria-label="Поиск" data-magnetic onClick={onSearch}><SearchIcon /></button>
          <Link to="/account" className="icon-btn" aria-label="Личный кабинет" data-magnetic onClick={() => setOpen(false)}>
            <UserIcon />
          </Link>
          <Link
            to="/cart"
            className="icon-btn cart"
            aria-label="Корзина"
            data-cart
            data-magnetic
            onClick={() => setOpen(false)}
          >
            <BagIcon />
            {count > 0 && <span className="cart__count" ref={badge}>{count}</span>}
          </Link>
          <button
            className={`burger ${open ? 'burger--open' : ''}`}
            aria-label="Меню"
            onClick={() => setOpen((o) => !o)}
          >
            <span /><span />
          </button>
        </div>
      </div>

      <div className={`mobile-menu ${open ? 'mobile-menu--open' : ''}`}>
        {links.map((l) =>
          l.page ? (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)}>{l.label}</Link>
          ) : (
            <HashLink key={l.to} to={l.to} onClick={() => setOpen(false)}>{l.label}</HashLink>
          )
        )}
      </div>
    </header>
  );
}
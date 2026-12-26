import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap.js';
import { getLenis, scrollToTop } from '../lib/scroll.js';
import { NAV_LINKS, isActiveLink } from '../lib/nav.js';
import { useCart } from '../context/CartContext.jsx';
import { useFav } from '../context/FavContext.jsx';
import HashLink from './HashLink.jsx';
import MobileMenu from './MobileMenu.jsx';
import { SearchIcon, BagIcon, HeartIcon, UserIcon } from './Icons.jsx';

export default function Header({ ready, onSearch }) {
  const { count } = useCart();
  const fav = useFav();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  const root = useRef(null);
  const badge = useRef(null);
  const hidden = useRef(false);
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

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

  // Пока меню открыто, страница не прокручивается, а шапка всегда видна
  useEffect(() => {
    if (!open) return undefined;

    const lenis = getLenis();
    lenis?.stop();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (hidden.current) {
      hidden.current = false;
      gsap.to(root.current, { yPercent: 0, duration: 0.3, overwrite: 'auto' });
    }

    return () => {
      document.body.style.overflow = prev;
      lenis?.start();
    };
  }, [open]);

  // Меню закрывается при любом переходе по сайту
  useEffect(() => {
    setOpen(false);
  }, [pathname, search]);

  // …и когда окно становится широким (там меню в шапке)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1101px)');
    const on = () => mq.matches && setOpen(false);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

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
        <nav className="header__nav" aria-label="Основное меню">
          {NAV_LINKS.map((l) =>
            l.page ? (
              <Link
                key={l.to}
                to={l.to}
                className={isActiveLink(l, pathname, search) ? 'is-active' : ''}
                aria-current={isActiveLink(l, pathname, search) ? 'page' : undefined}
              >
                {l.label}
              </Link>
            ) : (
              <HashLink key={l.to} to={l.to}>{l.label}</HashLink>
            )
          )}
        </nav>

        <a href="/" className="logo" onClick={onLogo}>Greenery</a>

        <div className="header__actions">
          <button className="icon-btn" aria-label="Поиск" data-magnetic onClick={onSearch}><SearchIcon /></button>

          <Link to="/account?tab=favorites" className="icon-btn icon-btn--sm-hide" aria-label="Избранное" data-magnetic>
            <HeartIcon />
            {fav?.count > 0 && <span className="cart__count">{fav.count}</span>}
          </Link>

          <Link to="/account" className="icon-btn icon-btn--sm-hide" aria-label="Личный кабинет" data-magnetic>
            <UserIcon />
          </Link>

          <Link to="/cart" className="icon-btn cart" aria-label="Корзина" data-cart data-magnetic>
            <BagIcon />
            {count > 0 && <span className="cart__count" ref={badge}>{count}</span>}
          </Link>

          <button
            className={`burger ${open ? 'burger--open' : ''}`}
            aria-label={open ? 'Закрыть меню' : 'Открыть меню'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((o) => !o)}
          >
            {/* <span /><span /> */}
          </button>
        </div>
      </div>

      <MobileMenu open={open} onClose={close} links={NAV_LINKS} />
    </header>
  );
}
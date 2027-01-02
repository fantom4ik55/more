import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useCatalog } from '../context/CatalogContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useAccount } from '../context/AccountContext.jsx';
import { useFav } from '../context/FavContext.jsx';
import { isActiveLink } from '../lib/nav.js';
import HashLink from './HashLink.jsx';
import { ArrowIcon } from './Icons.jsx';
import InstallButton from './InstallButton.jsx';

const telHref = (p) => `tel:${String(p).replace(/[^\d+]/g, '')}`;

export default function MobileMenu({ open, onClose, links }) {
  const { settings } = useCatalog();
  const { count } = useCart();
  const { status } = useAccount();
  const fav = useFav();
  const { pathname, search } = useLocation();
  const bot = String(settings.tg_bot || '').replace(/^@/, '');
  const tab = open ? 0 : -1;

  // Esc закрывает меню
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return createPortal(
    <div id="mobile-menu" className={`mmenu ${open ? 'is-open' : ''}`} aria-hidden={!open}>
      <div className="mmenu__inner" data-lenis-prevent>
        <nav aria-label="Основное меню">
          <ol className="mmenu__links">
            {links.map((l, i) => {
              const inner = (
                <> 
                  <span>{l.label}</span>
                  <ArrowIcon />
                </>
              );
              return (
                <li key={l.to} style={{ '--i': i }}>
                  {l.page ? (
                    <Link
                      to={l.to}
                      className={isActiveLink(l, pathname, search) ? 'is-active' : ''}
                      onClick={onClose}
                      tabIndex={tab}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <HashLink to={l.to} onClick={onClose} delay={500} tabIndex={tab}>
                      {inner}
                    </HashLink>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="mmenu__row" style={{ '--i': links.length }}>
          <Link to="/account" onClick={onClose} tabIndex={tab}>
            {status === 'user' ? 'Кабинет' : 'Войти'}
          </Link>
          <Link to="/account?tab=favorites" onClick={onClose} tabIndex={tab}>
            Избранное{fav?.count > 0 && <b>{fav.count}</b>}
          </Link>
          <Link to="/cart" onClick={onClose} tabIndex={tab}>
            Корзина{count > 0 && <b>{count}</b>}
          </Link>
        </div>

        <div className="mmenu__foot" style={{ '--i': links.length + 1 }}>
          <div className="mmenu__info">
            <Link to="/delivery" onClick={onClose} tabIndex={tab}>Доставка и оплата</Link>
            <Link to="/warranty" onClick={onClose} tabIndex={tab}>Гарантия</Link>
            <Link to="/care" onClick={onClose} tabIndex={tab}>Уход за растениями</Link>
          </div>

          <div className="mmenu__contacts">
            {settings.phone && <a href={telHref(settings.phone)} tabIndex={tab}>{settings.phone}</a>}
            {settings.email && <a href={`mailto:${settings.email}`} tabIndex={tab}>{settings.email}</a>}
            {settings.address && <span>{settings.address}</span>}
          </div>
          <InstallButton className="btn" onDone={onClose} />  
          {bot && (
            <a
              className="btn btn--accent"
              href={`https://t.me/${bot}?start=site`}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={tab}
            >
              Подписаться в Telegram <ArrowIcon />
            </a>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
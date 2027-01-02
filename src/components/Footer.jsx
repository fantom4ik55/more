import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { titleReveal } from '../lib/animations.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import { BRAND } from '../lib/brand.js';
// import HashLink from './HashLink.jsx';
import Title from './Title.jsx';
import { ArrowIcon } from './Icons.jsx';
import InstallButton from './InstallButton.jsx';

const telHref = (p) => `tel:${String(p).replace(/[^\d+]/g, '')}`;

export default function Footer() {
  const root = useRef(null);
  const { settings } = useCatalog();
  const bot = String(settings.tg_bot || '').replace(/^@/, '');

  useGSAP(
    () => {
      titleReveal(root.current);

      gsap.from(root.current.querySelectorAll('.footer__grid > div'), {
        y: 40,
        opacity: 0,
        duration: 1.1,
        stagger: 0.12,
        ease: 'expo.out',
        scrollTrigger: { trigger: root.current.querySelector('.footer__grid'), start: 'top 90%', once: true },
      });

      // Гигантское слово собирается из букв вместе со скроллом
      gsap.from(root.current.querySelectorAll('.footer__letter'), {
        yPercent: 105,
        ease: 'power2.out',
        stagger: 0.05,
        scrollTrigger: {
          trigger: root.current.querySelector('.footer__brand'),
          start: 'top 135%',
          end: 'top 70%',
          scrub: 1,
        },
      });
    },
    { scope: root }
  );

  return (
    <footer className="footer" id="footer" ref={root}>
      <div className="container">
        <div className="footer__top">
          <Title as="h2" className="footer__title" lines={['Присоединяйтесь', { em: 'к саду' }]} />

          {bot && (
            <div className="subscribe-cta">
              <p>Новинки и скидки приходят в Telegram. Без спама, отписаться можно в любой момент.</p>
              <a
                className="btn btn--accent"
                href={`https://t.me/${bot}?start=site`}
                target="_blank"
                rel="noopener noreferrer"
                data-magnetic
              >
                Подписаться в Telegram <ArrowIcon />
              </a>
            </div>
          )}
        </div>

        <div className="footer__grid">
          <div>
            <h4>Каталог</h4>
            <Link to="/catalog">Вся коллекция</Link>
            <Link to="/catalog?type=plant">Растения</Link>
            <Link to="/catalog?type=planter">Кашпо</Link>
            <Link to="/catalog?type=care">Удобрения</Link>
          </div>
          <div>
            <h4>Покупателям</h4>
            <Link to="/delivery">Доставка и оплата</Link>
            <Link to="/warranty">Гарантия</Link>
            <Link to="/care">Уход за растениями</Link>
            <Link to="/account">Личный кабинет</Link>
            <InstallButton className="linkbtn" />
          </div>
          <div>
            <h4>Контакты</h4>
            {settings.phone && <a href={telHref(settings.phone)}>{settings.phone}</a>}
            {settings.email && <a href={`mailto:${settings.email}`}>{settings.email}</a>}
            {settings.address && <span>{settings.address}</span>}
            {settings.hours && <span>{settings.hours}</span>}
          </div>
        </div>

        <div className="footer__brand" aria-hidden="true">
          {BRAND.split('').map((c, i) => (
            <span className="footer__mask" key={i}>
              <span className="footer__letter">{c}</span>
            </span>
          ))}
        </div>

        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} {BRAND}</span>
          <span className="footer__legal">
            <Link to="/privacy">Политика конфиденциальности</Link>
            <button type="button" className="linkbtn" onClick={() => window.dispatchEvent(new Event('greenery:cookies'))}>
              Настройки cookie
            </button>
          </span>
        </div>
      </div>
    </footer>
  );
}
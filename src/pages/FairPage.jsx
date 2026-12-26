import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { getLenis } from '../lib/scroll.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import { BRAND } from '../lib/brand.js';
import usePageMeta from '../hooks/usePageMeta.js';
import Title from '../components/Title.jsx';
import RichText from '../components/RichText.jsx';
import { ArrowIcon, CloseIcon } from '../components/Icons.jsx';

const hostOf = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '').replace('youtube-nocookie.com', 'youtube.com');
  } catch {
    return 'видео';
  }
};

// Видео сторонних сервисов загружается только после нажатия: до этого они ничего о посетителе не знают
function Embed({ url }) {
  const [on, setOn] = useState(false);

  if (!on) {
    return (
      <button className="fgrid__embedbtn" onClick={() => setOn(true)}>
        <span className="fgrid__play" aria-hidden="true">▶</span>
        <b>Смотреть видео</b>
        <small>{hostOf(url)}</small>
      </button>
    );
  }

  return (
    <iframe
      src={url}
      title="Видео"
      allow="fullscreen; encrypted-media; picture-in-picture"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}

// Просмотр фото на весь экран
function Lightbox({ photos, index, onClose, onGo }) {
  const many = photos.length > 1;

  useEffect(() => {
    const lenis = getLenis();
    lenis?.stop();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') onGo(-1);
      else if (e.key === 'ArrowRight') onGo(1);
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      lenis?.start();
    };
  }, [onClose, onGo]);

  return createPortal(
    <div
      className="lbox"
      role="dialog"
      aria-modal="true"
      aria-label="Просмотр фото"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <button className="lbox__close" onClick={onClose} aria-label="Закрыть"><CloseIcon /></button>
      {many && <button className="lbox__nav lbox__nav--prev" onClick={() => onGo(-1)} aria-label="Предыдущее фото"><ArrowIcon dir="left" /></button>}
      <img src={photos[index].src} alt="" />
      {many && <button className="lbox__nav lbox__nav--next" onClick={() => onGo(1)} aria-label="Следующее фото"><ArrowIcon /></button>}
      {many && <span className="lbox__count">{index + 1} / {photos.length}</span>}
    </div>,
    document.body
  );
}

export default function FairPage() {
  const { fair } = useCatalog();
  const root = useRef(null);
  const [lb, setLb] = useState(-1);

  usePageMeta(
    fair ? `${fair.title} · ${BRAND}` : `Страница не найдена · ${BRAND}`,
    fair?.subtitle || undefined
  );

  const photos = fair ? fair.media.filter((m) => m.type === 'image') : [];
  const close = useCallback(() => setLb(-1), []);
  const go = useCallback(
    (d) => setLb((i) => (i < 0 ? i : (i + d + photos.length) % photos.length)),
    [photos.length]
  );

  useGSAP(
    () => {
      if (!root.current) return;
      gsap.from('.line__inner', { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.3, ease: 'expo.out', stagger: 0.1 });
      gsap.from('.js-in', { y: 20, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.08, delay: 0.2 });
    },
    { scope: root, dependencies: [Boolean(fair)] }
  );

  if (!fair) {
    return (
      <section className="pview">
        <div className="container pnf">
          <h1>Страница не найдена</h1>
          <p>Возможно, ярмарка уже закончилась. Посмотрите остальной каталог.</p>
          <Link className="btn" to="/catalog">Перейти в каталог <ArrowIcon /></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="fairp" ref={root}>
      <div className="container">
        <span className="eyebrow js-in">{BRAND}</span>
        <Title as="h1" className="info__title" lines={[fair.title]} />
        {fair.subtitle && <p className="fairp__sub js-in">{fair.subtitle}</p>}

        {fair.cover && (
          <div className="fairp__cover js-in">
            <img src={fair.cover} alt={fair.title} />
          </div>
        )}

        {fair.text && (
          <div className="fairp__text js-in">
            <RichText text={fair.text} />
          </div>
        )}

        {fair.media.length > 0 && (
          <div className="fgrid">
            {fair.media.map((m, i) => {
              const style = { '--i': Math.min(i, 11) };

              if (m.type === 'image') {
                return (
                  <button
                    key={`${m.src}-${i}`}
                    className="fgrid__img"
                    style={style}
                    onClick={() => setLb(photos.findIndex((p) => p.src === m.src))}
                    aria-label="Открыть фото"
                  >
                    <img src={m.src} alt="" loading="lazy" />
                  </button>
                );
              }
              if (m.type === 'video') {
                return (
                  <div key={`${m.src}-${i}`} className="fgrid__video" style={style}>
                    <video src={`${m.src}#t=0.1`} controls preload="metadata" playsInline />
                  </div>
                );
              }
              return (
                <div key={`${m.url}-${i}`} className="fgrid__embed" style={style}>
                  <Embed url={m.url} />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {lb >= 0 && photos[lb] && <Lightbox photos={photos} index={lb} onClose={close} onGo={go} />}
    </section>
  );
}
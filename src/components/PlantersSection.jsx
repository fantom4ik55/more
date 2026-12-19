import { useRef } from 'react';
import { gsap, useGSAP } from '../lib/gsap.js';
import { titleReveal, scrollFades } from '../lib/animations.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import useTilt from '../hooks/useTilt.js';
import useAddToCart from '../hooks/useAddToCart.js';
import useFocusTarget from '../hooks/useFocusTarget.js';
import { pulse } from '../lib/focus.js';
import { Planter } from './Art.jsx';
import Title from './Title.jsx';
import { ArrowIcon, PlusIcon } from './Icons.jsx';

function Tile({ p }) {
  const media = useRef(null);
  const addToCart = useAddToCart();
  useTilt(media, { rotate: 7, shift: 10 });
  const title = p.name ? p.name : 'Нет заголовка';
  const sizes = p.size ? <>· {p.size}</> : '';
  return (
    <article className="tile" data-cursor="Смотреть" data-plid={p.id}>
      <div className="tile__media" ref={media} style={{ background: p.tone }}>
        <div className="tile__parallax">
          <div className={`tile__tilt ${p.image ? 'tile__tilt--img' : ''}`} data-tilt>
            {p.image ? <img src={p.image} alt={p.name} /> : <Planter variant={p.variant} color={p.color} />}
          </div>
        </div>
      </div>

      <div className="tile__info">
        <div className="tile__text">
          <h3>{title}</h3>
          <p>{p.material} {sizes}</p>
          <strong className="tile__price">{p.price} ₽</strong>
        </div>
        <button
          className="round-add"
          onClick={(e) => addToCart('planter', p, e)}
          aria-label={`Добавить в корзину: ${p.name}`}
        >
          <PlusIcon />
        </button>
      </div>
    </article>
  );
}

export default function PlantersSection() {
  const { planters } = useCatalog();
  const root = useRef(null);

  // Переход из поиска: подсвечиваем кашпо
  useFocusTarget('planter', (t) => {
    pulse(root.current?.querySelector(`[data-plid="${t.id}"]`));
  });

  useGSAP(
    () => {
      titleReveal(root.current);
      scrollFades(root.current);

      gsap.utils.toArray('.tile', root.current).forEach((tile) => {
        const media = tile.querySelector('.tile__media');
        const par = tile.querySelector('.tile__parallax');
        const info = tile.querySelector('.tile__info');
        const once = { trigger: tile, start: 'top 88%', once: true };

        // gsap.fromTo(
        //   media,
        //   { clipPath: 'inset(100% 0% 0% 0%)' },
        //   { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut', scrollTrigger: once }
        // );
        gsap.from(par, { scale: 1.35, duration: 1.8, ease: 'expo.out', scrollTrigger: once });
        gsap.from(info, { y: 24, opacity: 0, duration: 1, delay: 0.25, ease: 'expo.out', scrollTrigger: once });

        // Внутренний параллакс
        gsap.fromTo(
          par,
          { yPercent: -7 },
          {
            yPercent: 7,
            ease: 'none',
            scrollTrigger: { trigger: media, start: 'top bottom', end: 'bottom top', scrub: true },
          }
        );
      });

      // // Чётные плитки едут быстрее нечётных
      // if (window.innerWidth > 640) {
      //   const grid = root.current.querySelector('.planters__grid');
      //   gsap.to(gsap.utils.toArray('.tile:nth-child(even)', root.current), {
      //     y: -60,
      //     ease: 'none',
      //     scrollTrigger: { trigger: grid, start: 'top bottom', end: 'bottom top', scrub: true },
      //   });
      // }
    },
    { scope: root }
  );

  return (
    <section className="section section--sand" id="planters" ref={root}>
      <div className="container planters">
        <div className="planters__intro">
          <span className="eyebrow js-fade">Кашпо</span>
          <Title lines={['Форма, достойная', { em: 'растения' }]} />
          <p className="js-fade">
            Керамика, обожжённая глина и архитектурный бетон. Каждое кашпо
            продумано до мелочей: дренаж, поддон и устойчивое основание.
          </p>
          <a href="#" className="btn js-fade" data-magnetic>
            Вся коллекция <ArrowIcon />
          </a>
        </div>

        <div className="planters__grid">
          {planters.map((p) => (
            <Tile key={p.id} p={p} />
          ))}
        </div>
      </div>
    </section>
  );
}
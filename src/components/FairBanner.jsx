import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { titleReveal } from '../lib/animations.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import Title from './Title.jsx';
import { ArrowIcon } from './Icons.jsx';

// Блок на всю ширину экрана: клик ведёт на страницу /fair
export default function FairBanner() {
  const { fair } = useCatalog();
  const root = useRef(null);

  useGSAP(
    () => {
      if (!root.current) return;
      titleReveal(root.current);

      const img = root.current.querySelector('.fairb__img');
      if (img) {
        gsap.fromTo(
          img,
          { yPercent: -6 },
          {
            yPercent: 6,
            ease: 'none',
            scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: true },
          }
        );
      }

      gsap.from(root.current.querySelectorAll('.js-fb'), {
        y: 30,
        opacity: 0,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.1,
        scrollTrigger: { trigger: root.current, start: 'top 70%', once: true },
      });
    },
    { scope: root, dependencies: [fair ? fair.cover : ''] }
  );

  if (!fair) return null;

  return (
    <section className="fairb" ref={root}>
      <Link to="/fair" className="fairb__link" data-cursor="Смотреть" aria-label={`${fair.title}: смотреть фото и видео`}>
        <div className="fairb__bg">{fair.cover && <img className="fairb__img" src={fair.cover} alt="" />}</div>
        <div className="fairb__shade" />
        <div className="container fairb__content">
          <Title as="h2" className="fairb__title" lines={[fair.title]} />
          {fair.subtitle && <p className="js-fb">{fair.subtitle}</p>}
          <span className="btn btn--light js-fb">
            Смотреть фото и видео <ArrowIcon />
          </span>
        </div>
      </Link>
    </section>
  );
}
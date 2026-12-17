import { useRef } from 'react';
import { gsap, useGSAP } from '../lib/gsap.js';

const words = ['Живые растения', 'Гарантия приживаемости', 'Доставка', 'Уход и подкормки', 'Редкие сорта'];

function Row({ className }) {
  return (
    <div className={`marquee__row ${className}`}>
      {[0, 1].flatMap((r) =>
        words.map((w) => (
          <span key={`${r}-${w}`}>
            {w}
            <i />
          </span>
        ))
      )}
    </div>
  );
}

export default function Marquee() {
  const root = useRef(null);

  useGSAP(
    () => {
      const trigger = { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: 1 };

      gsap.fromTo('.marquee__row--a', { xPercent: 0 }, { xPercent: -18, ease: 'none', scrollTrigger: trigger });
      gsap.fromTo('.marquee__row--b', { xPercent: -18 }, { xPercent: 0, ease: 'none', scrollTrigger: trigger });
    },
    { scope: root }
  );

  return (
    <div className="marquee" ref={root} aria-hidden="true">
      <Row className="marquee__row--a" />
      <Row className="marquee__row--b" />
    </div>
  );
}
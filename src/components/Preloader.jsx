import { useRef } from 'react';
import { gsap, useGSAP } from '../lib/gsap.js';

export default function Preloader({ onReveal, onDone }) {
  const root = useRef(null);
  const num = useRef(null);

  useGSAP(
    () => {
      const counter = { v: 0 };
      const letters = root.current.querySelectorAll('.pre__letter');

      gsap
        .timeline()
        .from(letters, { yPercent: 120, duration: 1.1, ease: 'expo.out', stagger: 0.06 }, 0.2)
        .from('.pre__meta', { opacity: 0, duration: 0.8 }, 0.3)
        .to(
          counter,
          {
            v: 100,
            duration: 1.7,
            ease: 'power2.inOut',
            onUpdate: () => {
              if (num.current) num.current.textContent = String(Math.round(counter.v)).padStart(3, '0');
            },
          },
          0.2
        )
        .fromTo('.pre__bar', { scaleX: 0 }, { scaleX: 1, duration: 1.7, ease: 'power2.inOut' }, 0.2)
        .to(letters, { yPercent: -120, duration: 0.8, ease: 'expo.in', stagger: 0.04 }, 2.0)
        .to('.pre__meta', { opacity: 0, duration: 0.4 }, 2.0)
        .to(root.current, { yPercent: -100, duration: 1.2, ease: 'expo.inOut' }, 2.6)
        .add(() => onReveal(), 2.95)
        .add(() => onDone());
    },
    { scope: root }
  );

  return (
    <div className="pre" ref={root}>
      <div className="pre__word" aria-label="Greenery">
        {'Море  цветов'.split('').map((c, i) => (
          <span className="pre__mask" key={i}>
            <span className="pre__letter">{c}</span>
          </span>
        ))}
      </div>
      <div className="pre__meta">
        <span>Комнатные растения</span>
        <span ref={num}>000</span>
      </div>
      <div className="pre__bar" />
    </div>
  );
}
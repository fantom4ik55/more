import { useEffect, useRef } from 'react';
import { gsap } from '../lib/gsap.js';

export default function Cursor() {
  const dot = useRef(null);
  const ring = useRef(null);
  const label = useRef(null);

  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const html = document.documentElement;
    html.classList.add('has-cursor');

    gsap.set([dot.current, ring.current], { xPercent: -50, yPercent: -50, opacity: 0 });

    const dx = gsap.quickTo(dot.current, 'x', { duration: 0.1, ease: 'power3' });
    const dy = gsap.quickTo(dot.current, 'y', { duration: 0.1, ease: 'power3' });
    const rx = gsap.quickTo(ring.current, 'x', { duration: 0.55, ease: 'power3' });
    const ry = gsap.quickTo(ring.current, 'y', { duration: 0.55, ease: 'power3' });

    let shown = false;
    let state = 'none';
    let magnet = null;
    let magnetRect = null;

    const release = (el) =>
      gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)', overwrite: 'auto' });

    const apply = (next, text = '') => {
      if (next === state) return;
      state = next;

      const size = next === 'label' ? 96 : next === 'link' ? 60 : 36;
      gsap.to(ring.current, { width: size, height: size, duration: 0.5, ease: 'power3.out' });
      gsap.to(dot.current, { scale: next === 'none' ? 1 : 0, duration: 0.3 });

      ring.current.classList.toggle('is-label', next === 'label');
      label.current.textContent = text;
      gsap.to(label.current, { opacity: next === 'label' ? 1 : 0, duration: 0.3 });
    };

    const onMove = (e) => {
      if (!shown) {
        shown = true;
        gsap.to([dot.current, ring.current], { opacity: 1, duration: 0.4 });
      }
      dx(e.clientX);
      dy(e.clientY);
      rx(e.clientX);
      ry(e.clientY);

      const t = e.target;
      if (!(t instanceof Element)) return;

      // Магнитные кнопки
      const m = t.closest('[data-magnetic]');
      if (m !== magnet) {
        if (magnet) release(magnet);
        magnet = m;
        magnetRect = m ? m.getBoundingClientRect() : null;
      }
      if (magnet && magnetRect) {
        const mx = e.clientX - (magnetRect.left + magnetRect.width / 2);
        const my = e.clientY - (magnetRect.top + magnetRect.height / 2);
        gsap.to(magnet, { x: mx * 0.3, y: my * 0.3, duration: 0.4, ease: 'power3.out', overwrite: 'auto' });
      }

      // Состояния курсора
      const hit = t.closest('a, button, [data-cursor]');
      if (!hit) apply('none');
      else if (hit.dataset.cursor) apply('label', hit.dataset.cursor);
      else apply('link');
    };

    const onLeave = () => {
      shown = false;
      gsap.to([dot.current, ring.current], { opacity: 0, duration: 0.3 });
    };

    window.addEventListener('mousemove', onMove);
    html.addEventListener('mouseleave', onLeave);

    return () => {
      window.removeEventListener('mousemove', onMove);
      html.removeEventListener('mouseleave', onLeave);
      html.classList.remove('has-cursor');
    };
  }, []);

  return (
    <>
      <div className="cursor-dot" ref={dot} />
      <div className="cursor-ring" ref={ring}>
        <span className="cursor-label" ref={label} />
      </div>
    </>
  );
}
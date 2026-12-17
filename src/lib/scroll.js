import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './gsap.js';

let lenis = null;
const easeOut = (t) => 1 - Math.pow(1 - t, 4);

export const getLenis = () => lenis;

export function scrollToHash(hash, opts = {}) {
  const el = typeof hash === 'string' ? document.querySelector(hash) : hash;
  if (!el) return;

  if (lenis) lenis.scrollTo(el, { duration: 1.8, easing: easeOut, ...opts });
  else el.scrollIntoView({ behavior: opts.immediate ? 'auto' : 'smooth' });
}

export function scrollToTop(opts = {}) {
  if (lenis) lenis.scrollTo(0, { duration: 1.4, easing: easeOut, ...opts });
  else window.scrollTo({ top: 0, behavior: opts.immediate ? 'auto' : 'smooth' });
}

export function initScroll() {
  lenis = new Lenis({ lerp: 0.09 });

  lenis.on('scroll', ScrollTrigger.update);
  const tick = (time) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  // Ссылки-заглушки href="#" не должны дёргать страницу
  const onClick = (e) => {
    const a = e.target.closest?.('a[href="#"]');
    if (a) e.preventDefault();
  };
  document.addEventListener('click', onClick);

  return () => {
    document.removeEventListener('click', onClick);
    gsap.ticker.remove(tick);
    lenis.destroy();
    lenis = null;
  };
}
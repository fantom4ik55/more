import { gsap } from './gsap.js';

// Заголовки выезжают построчно из-под маски
export function titleReveal(root) {
  root.querySelectorAll('.js-title').forEach((title) => {
    gsap.from(title.querySelectorAll('.line__inner'), {
      yPercent: 115,
      rotate: 4,
      transformOrigin: '0% 100%',
      duration: 1.4,
      ease: 'expo.out',
      stagger: 0.12,
      scrollTrigger: { trigger: title, start: 'top 85%', once: true },
    });
  });
}

// Любой элемент с классом js-fade плавно появляется снизу
export function scrollFades(root) {
  root.querySelectorAll('.js-fade').forEach((el) => {
    gsap.from(el, {
      y: 36,
      opacity: 0,
      duration: 1.2,
      ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  });
}
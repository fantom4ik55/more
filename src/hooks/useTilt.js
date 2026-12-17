import { useEffect } from 'react';
import { gsap } from '../lib/gsap.js';

// 3D-наклон элемента [data-tilt] внутри контейнера + «шелест» листьев
export default function useTilt(containerRef, { rotate = 9, shift = 12 } = {}) {
  useEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const target = box.querySelector('[data-tilt]');
    if (!target) return;
    const leaves = target.querySelectorAll('.leaf');

    const onEnter = () => {
      if (!leaves.length) return;
      gsap.to(leaves, {
        rotation: () => gsap.utils.random(-6, 6),
        svgOrigin: '0 0',
        duration: 0.7,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: 1,
        stagger: 0.05,
        overwrite: 'auto',
      });
    };

    const onMove = (e) => {
      const r = box.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      gsap.to(target, {
        rotationY: px * rotate * 2,
        rotationX: -py * rotate * 1.4,
        x: px * shift,
        y: py * shift,
        scale: 1.05,
        transformPerspective: 900,
        duration: 0.7,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    };

    const onLeave = () => {
      gsap.to(target, {
        rotationX: 0,
        rotationY: 0,
        x: 0,
        y: 0,
        scale: 1,
        duration: 1.1,
        ease: 'elastic.out(1, 0.55)',
        overwrite: 'auto',
      });
    };

    box.addEventListener('mouseenter', onEnter);
    box.addEventListener('mousemove', onMove);
    box.addEventListener('mouseleave', onLeave);

    return () => {
      box.removeEventListener('mouseenter', onEnter);
      box.removeEventListener('mousemove', onMove);
      box.removeEventListener('mouseleave', onLeave);
      gsap.killTweensOf(target);
      gsap.killTweensOf(leaves);
    };
  }, [containerRef, rotate, shift]);
}
import { useEffect, useRef } from 'react';
import { gsap } from '../lib/gsap.js';
import { fmtMoney } from '../lib/cart.js';

// Сумма, которая плавно «пересчитывается» при изменении
export default function Money({ value }) {
  const ref = useRef(null);
  const cur = useRef(value);
  const initial = useRef(fmtMoney(value));

  useEffect(() => {
    const o = { v: cur.current };
    const tween = gsap.to(o, {
      v: value,
      duration: 0.9,
      ease: 'power3.out',
      onUpdate: () => {
        cur.current = o.v;
        if (ref.current) ref.current.textContent = fmtMoney(o.v);
      },
    });
    return () => tween.kill();
  }, [value]);

  return <span ref={ref}>{initial.current}</span>;
}
import { useEffect, useRef } from 'react';
import { takePending } from '../lib/focus.js';

// Ждёт, пока страница доскроллит до блока, и показывает нужную карточку
export default function useFocusTarget(kind, run) {
  const ref = useRef(run);
  ref.current = run;

  useEffect(() => {
    let timer;

    const check = () => {
      const target = takePending(kind);
      if (!target) return;
      clearTimeout(timer);
      timer = setTimeout(() => ref.current(target), 1700);
    };

    window.addEventListener('greenery:focus', check);
    check();

    return () => {
      window.removeEventListener('greenery:focus', check);
      clearTimeout(timer);
    };
  }, [kind]);
}
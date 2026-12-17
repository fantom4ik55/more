import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ScrollTrigger } from '../lib/gsap.js';
import { scrollToHash, scrollToTop } from '../lib/scroll.js';

// При смене страницы: наверх, пересчёт триггеров, переход к якорю (если он был)
export default function ScrollManager() {
  const { pathname, state } = useLocation();

  useEffect(() => {
    scrollToTop({ immediate: true });

    const t = setTimeout(() => {
      ScrollTrigger.refresh();
      if (state?.scrollTo) scrollToHash(state.scrollTo);
    }, 120);

    return () => clearTimeout(t);
  }, [pathname, state]);

  return null;
}
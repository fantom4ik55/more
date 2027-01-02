import { useEffect, useState } from 'react';

// Где показывать нижнее меню:
//   'app'    только в установленном приложении (рекомендуется)
//   'mobile' ещё и на телефонах в обычном браузере (ширина до 900 px)
//   'always' везде
export const TABBAR_MODE = 'app';

const KEY = 'greenery-app-preview';

const standalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

function compute() {
  if (standalone()) return true;

  // Предпросмотр в обычном браузере: ?app=1 включает, ?app=0 выключает (запоминается на время вкладки)
  try {
    const q = new URLSearchParams(window.location.search).get('app');
    if (q === '1') sessionStorage.setItem(KEY, '1');
    if (q === '0') sessionStorage.removeItem(KEY);
    if (sessionStorage.getItem(KEY) === '1') return true;
  } catch {
    /* хранилище недоступно */
  }

  if (TABBAR_MODE === 'always') return true;
  if (TABBAR_MODE === 'mobile') return window.matchMedia('(max-width: 900px)').matches;
  return false;
}

// true, если сайт открыт как приложение. Заодно ставит на <html> класс is-app для стилей
export function useAppShell() {
  const [on, setOn] = useState(compute);

  useEffect(() => {
    const queries = [window.matchMedia('(display-mode: standalone)'), window.matchMedia('(max-width: 900px)')];
    const update = () => setOn(compute());
    queries.forEach((m) => m.addEventListener('change', update));
    return () => queries.forEach((m) => m.removeEventListener('change', update));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('is-app', on);
    return () => document.documentElement.classList.remove('is-app');
  }, [on]);

  return on;
}
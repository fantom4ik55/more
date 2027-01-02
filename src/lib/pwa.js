import { useEffect, useState } from 'react';

// Событие установки приходит один раз, и рано: ловим его сразу при загрузке сайта
let deferred = null;
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// mode: 'prompt' (можно установить одним нажатием), 'ios' (нужна подсказка) или 'none' (уже установлено или не поддерживается)
export function useInstall() {
  const [, tick] = useState(0);

  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => listeners.delete(f);
  }, []);

  let mode = 'none';
  if (!isStandalone()) {
    if (deferred) mode = 'prompt';
    else if (isIOS()) mode = 'ios';
  }

  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    try {
      await deferred.userChoice;
    } catch {
      /* человек закрыл окно */
    }
    deferred = null;
    emit();
  };

  return { mode, install };
}
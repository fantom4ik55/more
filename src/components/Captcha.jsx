import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useCatalog } from '../context/CatalogContext.jsx';

let scriptPromise = null;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.defer = true;
      s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error('turnstile'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

// <Captcha ref={ref} onToken={setCap} />. ref.current.reset() после неудачной отправки
const Captcha = forwardRef(function Captcha({ onToken }, ref) {
  const { settings } = useCatalog();
  const siteKey = settings.ts_key || '';
  const box = useRef(null);
  const wid = useRef(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  const [failed, setFailed] = useState(false);

  useImperativeHandle(
    ref,
    () => ({
      reset() {
        cb.current('');
        if (wid.current != null && window.turnstile) {
          try {
            window.turnstile.reset(wid.current);
          } catch {
            /* виджет уже удалён */
          }
        }
      },
    }),
    []
  );

  useEffect(() => {
    if (!siteKey) return undefined;
    let alive = true;

    loadTurnstile()
      .then((ts) => {
        if (!alive || !box.current || wid.current != null) return;
        wid.current = ts.render(box.current, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          language: 'ru',
          callback: (t) => cb.current(t),
          'expired-callback': () => cb.current(''),
          'error-callback': () => {
            cb.current('');
            setFailed(true);
          },
        });
      })
      .catch(() => alive && setFailed(true));

    return () => {
      alive = false;
      if (wid.current != null && window.turnstile) {
        try {
          window.turnstile.remove(wid.current);
        } catch {
          /* виджет уже удалён */
        }
      }
      wid.current = null;
    };
  }, [siteKey]);

  if (!siteKey) return null;

  return (
    <div className="captcha">
      <div ref={box} />
      {failed && (
        <p className="field__error">
          Проверка не загрузилась. Отключите блокировщик рекламы для этого сайта и обновите страницу.
        </p>
      )}
    </div>
  );
});

export default Captcha;
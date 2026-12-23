import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { sendConsent } from '../lib/api.js';

const KEY = 'greenery-consent-v1';
// Увеличьте число, если изменится состав cookie: плашка появится у всех заново
export const CONSENT_VERSION = 1;

const read = () => {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null');
    return o && typeof o === 'object' ? o : null;
  } catch {
    return null;
  }
};
const write = (o) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
  } catch {
    /* хранилище недоступно */
  }
};
const newId = () => {
  const a = new Uint8Array(16);
  window.crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
};

// Для будущей аналитики: подключайте её только если вернулось true
export const hasAnalyticsConsent = () => {
  const s = read();
  return Boolean(s && s.v === CONSENT_VERSION && s.analytics);
};

export default function CookieBanner({ ready }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(false);
  const [analytics, setAnalytics] = useState(false);

  // Показываем плашку, если решения ещё нет; недоставленное на сервер решение досылаем
  useEffect(() => {
    if (!ready) return undefined;
    const saved = read();

    if (!saved || saved.v !== CONSENT_VERSION) {
      const t = setTimeout(() => setOpen(true), 900);
      return () => clearTimeout(t);
    }
    if (!saved.sent) {
      sendConsent({ visitor: saved.id, version: saved.v, analytics: Boolean(saved.analytics) }).then(
        (ok) => ok && write({ ...saved, sent: true })
      );
    }
    return undefined;
  }, [ready]);

  // Ссылка «Настройки cookie» в подвале
  useEffect(() => {
    const on = () => {
      setAnalytics(Boolean(read()?.analytics));
      setDetail(true);
      setOpen(true);
    };
    window.addEventListener('greenery:cookies', on);
    return () => window.removeEventListener('greenery:cookies', on);
  }, []);

  const save = useCallback(async (a) => {
    const prev = read();
    const rec = { v: CONSENT_VERSION, analytics: a, id: prev?.id || newId(), at: Date.now(), sent: false };
    write(rec);
    setOpen(false);
    setDetail(false);

    const ok = await sendConsent({ visitor: rec.id, version: rec.v, analytics: a });
    if (ok) write({ ...rec, sent: true });
  }, []);

  if (!open) return null;

  return (
    <div className="cookie" role="dialog" aria-label="Настройки cookie">
      {!detail ? (
        <>
          <h3>Cookie и память браузера</h3>
          <p>
            Мы используем только необходимое: вход в кабинет, корзину, избранное и защиту форм от ботов.
            Рекламы и сторонней аналитики на сайте нет.{' '}
            <Link to="/privacy">Подробнее</Link>
          </p>
          <div className="cookie__btns">
            <button className="btn btn--accent" onClick={() => save(true)}>Принять все</button>
            <button className="btn" onClick={() => save(false)}>Только необходимые</button>
            <button className="cookie__link" onClick={() => setDetail(true)}>Настроить</button>
          </div>
        </>
      ) : (
        <>
          <h3>Настройки cookie</h3>

          <div className="cookie__row">
            <div>
              <b>Необходимые</b>
              <span>Вход, корзина, избранное, защита форм. Без них сайт не работает.</span>
            </div>
            <input type="checkbox" checked disabled aria-label="Необходимые cookie всегда включены" />
          </div>

          <div className="cookie__row">
            <div>
              <b>Аналитика</b>
              <span>Статистика посещений. Сейчас на сайте не используется, выбор сохранится на будущее.</span>
            </div>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              aria-label="Аналитика"
            />
          </div>

          <p className="cookie__small">Ваш выбор записывается (дата, сокращённый IP-адрес и браузер), чтобы подтвердить согласие.</p>

          <div className="cookie__btns">
            <button className="btn btn--accent" onClick={() => save(analytics)}>Сохранить выбор</button>
            <button className="cookie__link" onClick={() => setOpen(false)}>Закрыть</button>
          </div>
        </>
      )}
    </div>
  );
}
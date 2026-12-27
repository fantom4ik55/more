import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { accountApi } from '../lib/account.js';
import { useAccount } from '../context/AccountContext.jsx';
import { useCatalog } from '../context/CatalogContext.jsx';
import { BRAND } from '../lib/brand.js';
import usePageMeta from '../hooks/usePageMeta.js';
import Title from '../components/Title.jsx';
import Captcha from '../components/Captcha.jsx';
import { ArrowIcon } from '../components/Icons.jsx';

// Галочка рассылки по умолчанию. true = отмечена заранее: юридически слабое основание, не рекомендуется
const NEWS_DEFAULT = false;

const KEY = 'greenery-login-v1';
const TTL = 9 * 60 * 1000;

// Возвращаем человека только на страницы этого же сайта
const safeNext = (v) => (typeof v === 'string' && /^\/(?!\/)[^\\]*$/.test(v) ? v : '/account');

const newToken = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

// Начатый вход запоминается: если страница перезагрузится, ожидание продолжится
const readPending = () => {
  try {
    const o = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return o && /^[a-f0-9]{32}$/.test(o.token) && Date.now() - o.at < TTL ? o : null;
  } catch {
    return null;
  }
};
const writePending = (o) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(o));
  } catch {
    /* хранилище недоступно */
  }
};
const clearPending = () => {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* хранилище недоступно */
  }
};

export default function LoginPage() {
  usePageMeta(`Вход · ${BRAND}`);

  const root = useRef(null);
  const capRef = useRef(null);
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const { status, signIn } = useAccount();
  const { settings } = useCatalog();

  const bot = String(settings.tg_bot || '').replace(/^@/, '');
  const needCap = Boolean(settings.ts_key);
  const linkFor = (t) => `https://t.me/${bot}?start=login_${t}`;

  // Токен готов заранее, поэтому кнопка сразу является настоящей ссылкой на бота
  const [token, setToken] = useState(newToken);
  const [session, setSession] = useState(() => {
    const p = readPending();
    return p ? { token: p.token, ready: true, code: '' } : null;
  });
  const [cap, setCap] = useState('');
  const [agree, setAgree] = useState(false);
  const [news, setNews] = useState(NEWS_DEFAULT);
  const [awaiting, setAwaiting] = useState(false);
  const [msg, setMsg] = useState('');

  useGSAP(
    () => {
      gsap.from('.line__inner', { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.3, ease: 'expo.out', stagger: 0.1 });
      gsap.from('.js-in', { y: 24, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.08, delay: 0.2 });
    },
    { scope: root }
  );

  // Уже вошёл: отправляем на нужную страницу
  useEffect(() => {
    if (status === 'user') navigate(next, { replace: true });
  }, [status, next, navigate]);

  // Пока человек в Telegram, спрашиваем сервер, подтвердил ли он номер
  useEffect(() => {
    if (!session?.ready) return undefined;
    let alive = true;
    let timer;

    const tick = async () => {
      try {
        const d = await accountApi.loginCheck(session.token);
        if (!alive) return;

        if (d.status === 'ok') {
          clearPending();
          signIn(d.user, d.csrf);
          return;
        }
        if (d.code) setSession((s) => (s && s.token === session.token && s.code !== d.code ? { ...s, code: d.code } : s));
        if (d.status === 'awaiting') setAwaiting(true);
        if (d.status === 'expired' || d.status === 'denied') {
          clearPending();
          setSession(null);
          setAwaiting(false);
          setToken(newToken());
          setMsg(d.status === 'denied' ? 'Вход для этого номера недоступен. Свяжитесь с магазином.' : 'Время входа истекло. Попробуйте ещё раз.');
          return;
        }
      } catch {
        /* временная ошибка сети: пробуем снова */
      }
      if (alive) timer = setTimeout(tick, 1200);
    };

    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [session?.token, session?.ready, signIn]);

  // Один клик: ссылка на бота открывается сама, а запрос входа регистрируется параллельно
  const go = (e) => {
    if (!agree) {
      e.preventDefault();
      setMsg('Поставьте галочку согласия на обработку данных.');
      return;
    }
    if (needCap && !cap) {
      e.preventDefault();
      setMsg('Идёт проверка, что вы не робот. Подождите секунду и нажмите кнопку ещё раз.');
      return;
    }

    const t = token;
    setMsg('');
    setAwaiting(false);
    setSession({ token: t, ready: false, code: '' });
    writePending({ token: t, at: Date.now() });

    accountApi
      .loginStart({ token: t, captcha: cap, news })
      .then((d) => setSession((s) => (s && s.token === t ? { ...s, ready: true, code: d.code || s.code } : s)))
      .catch((err) => {
        clearPending();
        setSession(null);
        setToken(newToken());
        setCap('');
        capRef.current?.reset();
        setMsg(err.message);
      });
  };

  const cancel = () => {
    clearPending();
    setSession(null);
    setAwaiting(false);
    setMsg('');
    setCap('');
    capRef.current?.reset();
    setToken(newToken());
  };

  return (
    <section className="infopage" ref={root}>
      <div className="container">
        <span className="eyebrow js-in">Личный кабинет</span>
        <Title as="h1" className="info__title" lines={['Вход', { em: 'и регистрация' }]} />

        <div className="loginbox js-in">
          {!session && (
            <>
              <p>
                Пароли и SMS не нужны: номер телефона подтверждается через Telegram. Нажмите кнопку, и откроется бот.
                В нём нажмите «Начать» и поделитесь номером. Аккаунт создаётся автоматически при первом входе.
              </p>

              <label className="consent">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>
                  Я согласен на обработку персональных данных и ознакомился с{' '}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer">политикой конфиденциальности</a>
                </span>
              </label>

              <label className="consent">
                <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} />
                <span>Хочу получать новости и скидки магазина в Telegram (необязательно, отписаться можно в любой момент)</span>
              </label>

              <Captcha ref={capRef} onToken={setCap} />

              {msg && <div className="form-error" role="alert">{msg}</div>}

              {bot ? (
                <a
                  className={`btn btn--accent ${agree ? '' : 'is-disabled'}`}
                  href={linkFor(token)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!agree}
                  onClick={go}
                  data-magnetic
                >
                  Войти через Telegram <ArrowIcon />
                </a>
              ) : (
                <div className="form-error" role="alert">Вход через Telegram ещё не настроен.</div>
              )}

              <p className="loginbox__note">
                Заказы оформляются только вошедшим покупателям. Telegram нужен для входа. Если его нет, свяжитесь с нами по телефону из подвала сайта.
              </p>
            </>
          )}

          {session && (
            <>
              <div className="lcode">
                <span>Код входа</span>
                <b>{session.code || '····'}</b>
              </div>

              <ol className="lsteps">
                <li>В открывшемся Telegram нажмите «Начать» и проверьте, что код тот же, что здесь.</li>
                <li>Нажмите «Поделиться номером». Вернитесь сюда: вход выполнится сам.</li>
              </ol>

              <div className="lwait" role="status">
                <i className="spin" />
                {!session.ready ? 'Готовим вход…' : awaiting ? 'Бот открыт, ждём ваш номер…' : 'Ждём, когда вы откроете бота…'}
              </div>

              <a className="btn" href={linkFor(session.token)} target="_blank" rel="noopener noreferrer">
                Telegram не открылся? Открыть бота <ArrowIcon />
              </a>

              <button className="loginbox__link" onClick={cancel}>Отменить</button>
              <p className="loginbox__note">Ссылка действует 10 минут. Не пересылайте её никому.</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
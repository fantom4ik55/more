import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { accountApi } from '../lib/account.js';
import { useAccount } from '../context/AccountContext.jsx';
import { useCatalog } from '../context/CatalogContext.jsx';
import { BRAND } from '../lib/brand.js';
import { cleanEmail, validateEmail } from '../lib/validate.js';
import usePageMeta from '../hooks/usePageMeta.js';
import Title from '../components/Title.jsx';
import Captcha from '../components/Captcha.jsx';
import { ArrowIcon } from '../components/Icons.jsx';

// Галочка рассылки по умолчанию. true = отмечена заранее: юридически слабое основание, не рекомендуется
const NEWS_DEFAULT = false;

const KEY = 'greenery-login-v1';
const MODE_KEY = 'greenery-login-mode';
const TTL = 9 * 60 * 1000;

// Возвращаем человека только на страницы этого же сайта
const safeNext = (v) => (typeof v === 'string' && /^\/(?!\/)[^\\]*$/.test(v) ? v : '/account');

const newToken = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

// Начатый вход через Telegram запоминается: если страница перезагрузится, ожидание продолжится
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

const readMode = () => {
  try {
    return sessionStorage.getItem(MODE_KEY) === 'mail' ? 'mail' : 'tg';
  } catch {
    return 'tg';
  }
};

/* ───────── Вход по почте ───────── */
function EmailLogin({ signIn }) {
  const { settings } = useCatalog();
  const needCap = Boolean(settings.ts_key);
  const capRef = useRef(null);
  const codeRef = useRef(null);

  const [cap, setCap] = useState('');
  const [email, setEmail] = useState('');
  const [agree, setAgree] = useState(false);
  const [step, setStep] = useState('email'); // email | code
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  // Таймер повторной отправки кода
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const toCode = () => {
    setStep('code');
    setCode('');
    setTimeout(() => codeRef.current?.focus(), 80);
  };

  const send = async (e) => {
    if (e) e.preventDefault();
    if (busy) return;

    const mail = cleanEmail(email).trim();
    const problem = !mail ? 'Введите e-mail' : validateEmail(mail);
    if (problem) {
      setMsg(problem);
      return;
    }
    if (!agree) {
      setMsg('Поставьте галочку согласия на обработку данных.');
      return;
    }
    if (needCap && !cap) {
      setMsg('Идёт проверка, что вы не робот. Подождите секунду и нажмите кнопку ещё раз.');
      return;
    }

    setBusy(true);
    setMsg('');
    try {
      const d = await accountApi.emailStart({ email: mail, captcha: cap, consent: true });
      setEmail(mail);
      setWait(d.wait || 60);
      toCode();
    } catch (err) {
      if (err.status === 429 && err.data?.wait) {
        // Код только что отправляли: сразу предлагаем ввести его
        setEmail(mail);
        setWait(err.data.wait);
        toCode();
        setMsg('Код уже отправлен на эту почту, введите его.');
      } else {
        setMsg(err.message);
      }
    } finally {
      setCap('');
      capRef.current?.reset();
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(code)) {
      setMsg('Введите 6 цифр из письма');
      return;
    }

    setBusy(true);
    setMsg('');
    try {
      const d = await accountApi.emailVerify(email, code);
      signIn(d.user, d.csrf);
    } catch (err) {
      setMsg(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      {step === 'email' ? (
        <form className="lmail" onSubmit={send} noValidate>
          <p>
            Введите почту, и мы пришлём на неё код из 6 цифр. Пароль не нужен: аккаунт создаётся автоматически при первом входе.
          </p>

          <div className="field">
            <label htmlFor="login-email">E-mail</label>
            <input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={120}
              value={email}
              onChange={(e) => {
                setEmail(cleanEmail(e.target.value));
                setMsg('');
              }}
            />
          </div>

          <label className="consent">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>
              Я согласен на обработку персональных данных и ознакомился с{' '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer">политикой конфиденциальности</a>
            </span>
          </label>

          <Captcha ref={capRef} onToken={setCap} />
          {msg && <div className="form-error" role="alert">{msg}</div>}

          <button className="btn btn--accent" disabled={busy} data-magnetic>
            {busy ? 'Отправляем…' : 'Получить код'} <ArrowIcon />
          </button>
        </form>
      ) : (
        <form className="lmail" onSubmit={verify} noValidate>
          <div className="lmail__sent">
            Код отправлен на <b>{email}</b>. Письмо может прийти не сразу, загляните и в папку «Спам».
          </div>

          <div className="field">
            <label htmlFor="login-code">Код из письма</label>
            <input
              id="login-code"
              ref={codeRef}
              className="lcodein"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="······"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                setMsg('');
              }}
            />
          </div>

          <Captcha ref={capRef} onToken={setCap} />
          {msg && <div className="form-error" role="alert">{msg}</div>}

          <button className="btn btn--accent" disabled={busy || code.length !== 6} data-magnetic>
            {busy ? 'Проверяем…' : 'Войти'} <ArrowIcon />
          </button>

          <div className="lmail__links">
            <button type="button" className="loginbox__link" onClick={() => send()} disabled={wait > 0 || busy}>
              {wait > 0 ? `Отправить код ещё раз через ${wait} с` : 'Отправить код ещё раз'}
            </button>
            <button
              type="button"
              className="loginbox__link"
              onClick={() => {
                setStep('email');
                setMsg('');
                setCode('');
              }}
            >
              Изменить почту
            </button>
          </div>
        </form>
      )}
    </>
  );
}

/* ───────── Страница входа ───────── */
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

  const [mode, setMode] = useState(readMode);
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

  const choose = (m) => {
    setMode(m);
    setMsg('');
    setCap('');
    try {
      sessionStorage.setItem(MODE_KEY, m);
    } catch {
      /* хранилище недоступно */
    }
  };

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
            <div className="cat__tabs lmodes" role="tablist" aria-label="Способ входа">
              {[['tg', 'Через Telegram'], ['mail', 'По почте']].map(([v, label]) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={mode === v}
                  className={`cat__tab ${mode === v ? 'is-on' : ''}`}
                  onClick={() => choose(v)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {!session && mode === 'mail' && <EmailLogin signIn={signIn} />}

          {!session && mode === 'tg' && (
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
            </>
          )}

          {!session && (
            <p className="loginbox__note">
              Заказы оформляются только вошедшим покупателям. Если не получается войти, свяжитесь с нами по телефону из подвала сайта.
            </p>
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
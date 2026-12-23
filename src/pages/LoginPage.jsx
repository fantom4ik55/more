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

// Возвращаем человека только на страницы этого же сайта
const safeNext = (v) => (typeof v === 'string' && /^\/(?!\/)[^\\]*$/.test(v) ? v : '/account');

export default function LoginPage() {
  usePageMeta(`Вход · ${BRAND}`);

  const root = useRef(null);
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const { status, signIn } = useAccount();
  const { settings } = useCatalog();

  const needCap = Boolean(settings.ts_key);
  const capRef = useRef(null);
  const [cap, setCap] = useState('');

  const [phase, setPhase] = useState('idle'); // idle | starting | waiting | error
  const [req, setReq] = useState(null);
  const [awaiting, setAwaiting] = useState(false);
  const [agree, setAgree] = useState(false);
  const [news, setNews] = useState(NEWS_DEFAULT);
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
    if (phase !== 'waiting' || !req) return undefined;
    let alive = true;
    let timer;

    const tick = async () => {
      try {
        const d = await accountApi.loginCheck(req.id, req.token);
        if (!alive) return;

        if (d.status === 'ok') {
          signIn(d.user, d.csrf);
          return;
        }
        if (d.status === 'awaiting') setAwaiting(true);
        if (d.status === 'expired' || d.status === 'denied') {
          setMsg(d.status === 'denied' ? 'Вход для этого номера недоступен. Свяжитесь с магазином.' : 'Время входа истекло. Попробуйте ещё раз.');
          setPhase('error');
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
  }, [phase, req, signIn]);

  const start = async () => {
    if (!agree || phase === 'starting') return;

    if (needCap && !cap) {
      setMsg('Идёт проверка, что вы не робот. Подождите секунду и нажмите кнопку ещё раз.');
      setPhase('error');
      return;
    }

    setPhase('starting');
    setMsg('');
    setAwaiting(false);
    try {
      setReq(await accountApi.loginStart({ captcha: cap, news }));
      setCap('');
      setPhase('waiting');
    } catch (e) {
      capRef.current?.reset();
      setMsg(e.message);
      setPhase('error');
    }
  };

  const reset = () => {
    setReq(null);
    setAwaiting(false);
    setMsg('');
    setCap('');
    setPhase('idle');
  };

  return (
    <section className="infopage" ref={root}>
      <div className="container">
        <span className="eyebrow js-in">Личный кабинет</span>
        <Title as="h1" className="info__title" lines={['Вход', { em: 'и регистрация' }]} />

        <div className="loginbox js-in">
          {(phase === 'idle' || phase === 'starting' || phase === 'error') && (
            <>
              <p>
                Пароли и SMS не нужны: номер телефона подтверждается через Telegram. Нажмите кнопку, откройте бота
                и поделитесь номером. Аккаунт создаётся автоматически при первом входе.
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

              <button className="btn btn--accent" onClick={start} disabled={!agree || phase === 'starting'} data-magnetic>
                {phase === 'starting' ? 'Готовим вход…' : 'Войти через Telegram'} <ArrowIcon />
              </button>

              <p className="loginbox__note">
                Заказы оформляются только вошедшим покупателям. Telegram нужен для входа. Если его нет, свяжитесь с нами по телефону из подвала сайта.
              </p>
            </>
          )}

          {phase === 'waiting' && req && (
            <>
              <div className="lcode">
                <span>Код входа</span>
                <b>{req.code}</b>
              </div>

              <ol className="lsteps">
                <li>Нажмите кнопку и откройте Telegram.</li>
                <li>В боте нажмите «Начать» и проверьте, что код тот же, что здесь.</li>
                <li>Нажмите «Поделиться номером». Вернитесь сюда: вход выполнится сам.</li>
              </ol>

              <a className="btn btn--accent" href={req.link} target="_blank" rel="noopener noreferrer">
                Открыть Telegram <ArrowIcon />
              </a>

              <div className="lwait" role="status">
                <i className="spin" />
                {awaiting ? 'Бот открыт, ждём ваш номер…' : 'Ждём, когда вы откроете бота…'}
              </div>

              <button className="loginbox__link" onClick={reset}>Отменить</button>
              <p className="loginbox__note">Ссылка действует 10 минут. Не пересылайте её никому.</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
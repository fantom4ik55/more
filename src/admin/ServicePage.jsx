import { useEffect, useState } from 'react';
import { api, ApiError, setCsrf } from './api.js';

const fmtSize = (b) => {
  if (b < 1024) return `${b} Б`;
  if (b < 1048576) return `${Math.round(b / 1024)} КБ`;
  return `${(b / 1048576).toFixed(1).replace('.', ',')} МБ`;
};

const STATUS = { ok: 'Хорошо', warn: 'Внимание', fail: 'Исправить', unknown: 'Не проверено' };
const TONE = { ok: 'ok', warn: 'warn', fail: 'err', unknown: '' };

/* ───────── Пароль ───────── */
function PasswordCard({ onExpire }) {
  const [f, setF] = useState({ current: '', next: '', repeat: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => {
    setF((s) => ({ ...s, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
    setNote('');
    setError('');
  };

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) return onExpire();
    const fields = e.fields || {};
    setErrors({ current: fields.current, next: fields.new, repeat: fields.repeat });
    setError(Object.keys(fields).length ? '' : e.message);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;

    const er = {};
    if (!f.current) er.current = 'Введите текущий пароль';
    if (f.next.length < 12) er.next = 'Не короче 12 символов';
    else if (!/\p{L}/u.test(f.next) || !/\d/.test(f.next)) er.next = 'Добавьте буквы и цифры';
    else if (f.next === f.current) er.next = 'Новый пароль должен отличаться от текущего';
    if (f.repeat !== f.next) er.repeat = 'Пароли не совпадают';

    setErrors(er);
    setError('');
    setNote('');
    if (Object.keys(er).length) return;

    setBusy(true);
    try {
      const d = await api.changePassword(f.current, f.next, f.repeat);
      setCsrf(d.csrf);
      setF({ current: '', next: '', repeat: '' });
      setNote('Пароль изменён. На всех остальных устройствах выполнен выход.');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const logoutAll = async () => {
    if (!window.confirm('Выйти из админки на всех остальных устройствах?')) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const d = await api.logoutAll();
      setCsrf(d.csrf);
      setNote('Готово: все остальные устройства вышли из админки.');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-card">
      <h2>Пароль</h2>
      <form className="adm-compose" onSubmit={submit} noValidate>
        <div className="adm-field">
          <label htmlFor="pw-cur">Текущий пароль</label>
          <input id="pw-cur" type="password" className="adm-input" autoComplete="current-password" value={f.current} onChange={set('current')} />
          {errors.current && <span className="adm-field__err">{errors.current}</span>}
        </div>

        <div className="adm-field">
          <label htmlFor="pw-new">Новый пароль</label>
          <input id="pw-new" type="password" className="adm-input" autoComplete="new-password" value={f.next} onChange={set('next')} />
          {errors.next ? (
            <span className="adm-field__err">{errors.next}</span>
          ) : (
            <span className="adm-hint">Не короче 12 символов, с буквами и цифрами. Лучше длинная фраза, которую вы нигде больше не используете.</span>
          )}
        </div>

        <div className="adm-field">
          <label htmlFor="pw-rep">Повторите новый пароль</label>
          <input id="pw-rep" type="password" className="adm-input" autoComplete="new-password" value={f.repeat} onChange={set('repeat')} />
          {errors.repeat && <span className="adm-field__err">{errors.repeat}</span>}
        </div>

        {error && <div className="adm-alert" role="alert">{error}</div>}
        {note && <div className="adm-ok">{note}</div>}

        <div className="adm-actionsrow">
          <button className="adm-btn" disabled={busy}>{busy ? 'Сохраняем…' : 'Сменить пароль'}</button>
          <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={logoutAll}>
            Выйти на всех других устройствах
          </button>
        </div>
      </form>
    </div>
  );
}

/* ───────── Копия базы ───────── */
function BackupCard({ onExpire }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const blob = await api.backup();
      const tail = await blob.slice(Math.max(0, blob.size - 300)).text();
      if (!tail.includes('Конец копии')) throw new Error('Копия получилась неполной. Повторите попытку.');

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `greenery-backup-${new Date().toISOString().slice(0, 10)}.sql`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);

      setNote(`Копия скачана (${fmtSize(blob.size)}). Храните файл в надёжном месте: в нём личные данные покупателей и подписчиков.`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onExpire();
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-card">
      <h2>Копия базы данных</h2>
      <p className="adm-hint">
        Товары, баннеры, заказы, подписчики, тексты страниц и настройки. Хэш пароля в копию не попадает.
        Картинки в копию не входят: папку uploads скачивайте с хостинга отдельно (см. шпаргалку).
      </p>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {note && <div className="adm-ok">{note}</div>}

      <div className="adm-actionsrow">
        <button className="adm-btn" disabled={busy} onClick={run}>{busy ? 'Готовим копию…' : 'Скачать копию'}</button>
      </div>
    </div>
  );
}

/* ───────── Неиспользуемые картинки ───────── */
function UploadsCard({ onExpire }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  const load = async () => {
    try {
      setInfo(await api.uploadsInfo());
      setError('');
    } catch (e) {
      fail(e);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clean = async () => {
    if (!window.confirm('Удалить картинки, которые не используются ни в одной карточке, баннере или рассылке? Это нельзя отменить.')) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const r = await api.uploadsClean();
      setNote(`Удалено файлов: ${r.deleted}, освобождено: ${fmtSize(r.freed)}.`);
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const deletable = info ? info.unused - info.fresh : 0;

  return (
    <div className="adm-card">
      <h2>Картинки</h2>

      {!info && !error && <p className="adm-hint">Считаем…</p>}
      {error && <div className="adm-alert" role="alert">{error}</div>}
      {note && <div className="adm-ok">{note}</div>}

      {info && (
        <>
          <div className="adm-badges">
            <span className="adm-badge">Всего файлов: {info.total} ({fmtSize(info.total_bytes)})</span>
            <span className={`adm-badge ${info.unused ? 'warn' : 'ok'}`}>
              Не используются: {info.unused} ({fmtSize(info.unused_bytes)})
            </span>
          </div>
          {info.fresh > 0 && (
            <p className="adm-hint">Из них загружено меньше 2 часов назад: {info.fresh}. Их не трогаем, вы могли ещё не сохранить форму.</p>
          )}
          <div className="adm-actionsrow">
            <button className="adm-btn" disabled={busy || deletable === 0} onClick={clean}>
              {busy ? 'Удаляем…' : `Удалить неиспользуемые${deletable ? ` (${deletable})` : ''}`}
            </button>
            <button className="adm-btn adm-btn--ghost" disabled={busy} onClick={load}>Обновить</button>
          </div>
        </>
      )}
    </div>
  );
}

/* ───────── Проверка защиты ───────── */
function SecurityCard({ onExpire }) {
  const [checks, setChecks] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setBusy(true);
    try {
      const d = await fn();
      setChecks(d.checks);
      setError('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onExpire();
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    run(api.security);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bad = checks ? checks.filter((c) => c.status === 'fail').length : 0;
  const warn = checks ? checks.filter((c) => c.status === 'warn').length : 0;

  return (
    <div className="adm-card">
      <h2>Проверка защиты</h2>
      <p className="adm-hint">Проверка занимает до полуминуты: сайт стучится сам к себе, как посторонний посетитель.</p>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!checks && !error && <p className="adm-hint">Проверяем…</p>}

      {checks && (
        <>
          <div className="adm-badges">
            {bad === 0 && warn === 0 && <span className="adm-badge ok">Всё в порядке</span>}
            {bad > 0 && <span className="adm-badge err">Нужно исправить: {bad}</span>}
            {warn > 0 && <span className="adm-badge warn">Стоит обратить внимание: {warn}</span>}
          </div>

          <div className="adm-chks">
            {checks.map((c) => (
              <div className="adm-chk" key={c.id}>
                <span className={`adm-badge ${TONE[c.status] || ''}`}>{STATUS[c.status]}</span>
                <div>
                  <strong>{c.title}</strong>
                  <div className="adm-hint">{c.detail}</div>
                </div>
                {c.fix && c.status !== 'ok' && (
                  <button className="adm-btn adm-btn--sm" disabled={busy} onClick={() => run(api.securityFix)}>Исправить</button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="adm-actionsrow">
        <button className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => run(api.security)}>
          {busy ? 'Проверяем…' : 'Проверить снова'}
        </button>
      </div>
    </div>
  );
}
/* ───────── Защита форм от спама ───────── */
const SPAM = {
  blocked_bot: 'Сработала ловушка для ботов',
  blocked_token: 'Отправка без действительного токена (не с сайта или слишком быстро)',
  blocked_limit: 'Превышен лимит заказов или обращений',
  blocked_dup: 'Повторная отправка того же заказа или брони',
};

function AntispamCard({ onExpire }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .antispam()
      .then(setD)
      .catch((e) => (e instanceof ApiError && e.status === 401 ? onExpire() : setError(e.message)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="adm-card">
      <h2>Защита форм от спама</h2>
      <p className="adm-hint">
        Формы заказа и брони защищены скрытой ловушкой, временным токеном, лимитами по адресу и номеру
        и защитой от повторной отправки. Ниже сколько отправок отклонено.
      </p>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!d && !error && <p className="adm-hint">Считаем…</p>}

      {d && (
        <>
          <div className="adm-tablewrap adm-tablewrap--flat">
            <table className="adm-table">
              <thead>
                <tr><th>Причина</th><th>За 24 часа</th><th>За 7 дней</th></tr>
              </thead>
              <tbody>
                {Object.entries(SPAM).map(([k, label]) => (
                  <tr key={k}>
                    <td>{label}</td>
                    <td>{d.stats[k].day}</td>
                    <td>{d.stats[k].week}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="adm-hint">
            Адрес, каким сайт видит вас: <b>{d.ip || 'неизвестен'}</b>. Он должен совпадать с вашим настоящим адресом.
            Если здесь адрес хостинга, лимиты будут срабатывать на всех покупателей сразу: напишите мне.
          </p>
          <p className="adm-hint">
            Лимиты сейчас: заказов с одного адреса {d.limits.order_ip_hour} в час и {d.limits.order_ip_day} в сутки,
            на один номер {d.limits.order_phone_hour} в час. Менять их можно в config.php (блок antispam, см. ниже).
          </p>
        </>
      )}
    </div>
  );
}
/* ───────── Согласия на cookie ───────── */
function ConsentsCard({ onExpire }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .consents()
      .then(setD)
      .catch((e) => (e instanceof ApiError && e.status === 401 ? onExpire() : setError(e.message)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="adm-card">
      <h2>Согласия на cookie</h2>
      <p className="adm-hint">
        Каждый выбор в плашке cookie записывается в базу: дата, случайный идентификатор браузера, сокращённый IP и браузер.
        Записи хранятся 3 года, чтобы можно было подтвердить согласие.
      </p>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!d && !error && <p className="adm-hint">Считаем…</p>}

      {d && (
        <>
          <div className="adm-badges">
            <span className="adm-badge">Решений всего: {d.total}</span>
            <span className="adm-badge">Браузеров: {d.visitors}</span>
            <span className="adm-badge ok">Разрешили аналитику: {d.now.yes}</span>
            <span className="adm-badge">Только необходимые: {d.now.no}</span>
          </div>

          {d.recent.length > 0 && (
            <div className="adm-tablewrap adm-tablewrap--flat">
              <table className="adm-table">
                <thead>
                  <tr><th>Дата</th><th>Браузер</th><th>Выбор</th><th>IP</th><th>Версия</th></tr>
                </thead>
                <tbody>
                  {d.recent.map((r) => (
                    <tr key={r.id}>
                      <td>{r.created_at.slice(0, 16)}</td>
                      <td title={r.ua}>{r.visitor}{r.user_id ? ` · пользователь ${r.user_id}` : ''}</td>
                      <td>{r.analytics ? 'Принять все' : 'Только необходимые'}</td>
                      <td>{r.ip}</td>
                      <td>{r.version}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
/* ───────── Почта сайта ───────── */
function MailCard({ onExpire }) {
  const [st, setSt] = useState({ busy: false, ok: '', error: '' });

  const run = async () => {
    setSt({ busy: true, ok: '', error: '' });
    try {
      const d = await api.mailTest();
      setSt({ busy: false, ok: `Письмо отправлено на ${d.to} (${d.method}). Проверьте почту и папку «Спам».`, error: '' });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return onExpire();
      setSt({ busy: false, ok: '', error: e.message });
    }
  };

  return (
    <div className="adm-card">
      <h2>Почта сайта</h2>
      <p className="adm-hint">
        Через почту работают коды входа и уведомления покупателей, вошедших по почте. Если тестовое письмо не доходит, проверьте блок mail в api/config.php (адрес SMTP, логин и пароль ящика).
      </p>
      {st.error && <div className="adm-alert" role="alert">{st.error}</div>}
      {st.ok && <div className="adm-ok">{st.ok}</div>}
      <div className="adm-actionsrow">
        <button className="adm-btn" disabled={st.busy} onClick={run}>{st.busy ? 'Отправляем…' : 'Отправить тестовое письмо'}</button>
      </div>
    </div>
  );
}
export default function ServicePage({ onExpire }) {
  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Сервис</h1>
          <p className="adm-hint">Пароль, копия данных, чистка картинок и проверка защиты сайта.</p>
        </div>
      </div>

      <PasswordCard onExpire={onExpire} />
      <BackupCard onExpire={onExpire} />
      <UploadsCard onExpire={onExpire} />
      <MailCard onExpire={onExpire} />
      <SecurityCard onExpire={onExpire} />
      <AntispamCard onExpire={onExpire} />
      <ConsentsCard onExpire={onExpire} />
    </section>
  );
}
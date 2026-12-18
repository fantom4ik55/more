import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api.js';
import ImageField from './ImageField.jsx';

const EMPTY = { text: '', photo: '', button_text: '', button_url: '' };
const STATUS = { sending: 'Идёт отправка', done: 'Отправлена', cancelled: 'Отменена', failed: 'Ошибка' };
const TONE = { sending: 'warn', done: 'ok', cancelled: '', failed: 'err' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ───────── Состояние бота ───────── */
function BotCard({ onExpire }) {
  const [st, setSt] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  const load = async () => {
    try {
      setSt(await api.tgStatus());
      setError('');
    } catch (e) {
      fail(e);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setup = async () => {
    setBusy(true);
    try {
      setSt(await api.tgSetup());
      setError('');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const wh = st?.webhook;
  const connected = Boolean(wh?.url) && wh.url === st.expected;

  return (
    <div className="adm-card">
      <h2>Telegram-бот</h2>

      {!st && !error && <p className="adm-hint">Проверяем…</p>}
      {error && <div className="adm-alert" role="alert">{error}</div>}

      {st && (
        <>
          <div className="adm-badges">
            {!st.configured && <span className="adm-badge err">Токен не задан в config.php</span>}
            {st.configured && st.bot && <span className="adm-badge ok">Бот @{st.bot.username}</span>}
            {st.configured && !st.bot && <span className="adm-badge err">Telegram: {st.error || 'нет связи'}</span>}
            {st.bot && (connected
              ? <span className="adm-badge ok">Подписка работает</span>
              : <span className="adm-badge warn">Подписка не подключена</span>)}
            <span className="adm-badge">Подписчиков: {st.subscribers.active}</span>
          </div>

          {st.bot && !st.secret_ok && (
            <div className="adm-alert">В config.php нужен webhook_secret: 16–64 символа, латиница, цифры, _ и -</div>
          )}
          {wh?.url && !connected && (
            <p className="adm-hint">Сейчас бот подключён к другому адресу: {wh.url}</p>
          )}
          {wh?.last_error && (
            <p className="adm-hint">Последняя ошибка Telegram ({wh.last_error_date}): {wh.last_error}. Она может относиться к прошлым попыткам.</p>
          )}
          {wh?.pending > 0 && <p className="adm-hint">Ждут обработки сообщений: {wh.pending}</p>}

          <div className="adm-actionsrow">
            {st.bot && (
              <button className="adm-btn" disabled={busy} onClick={setup}>
                {busy ? 'Подключаем…' : connected ? 'Переподключить' : 'Подключить подписку'}
              </button>
            )}
            <button className="adm-btn adm-btn--ghost" disabled={busy} onClick={load}>Обновить</button>
          </div>
        </>
      )}
    </div>
  );
}

/* ───────── Страница ───────── */
export default function MailingPage({ onExpire }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [flash, setFlash] = useState({ type: '', text: '' });
  const [active, setActive] = useState(0);
  const [hist, setHist] = useState(null);
  const [testing, setTesting] = useState(false);
  const [run, setRun] = useState(null);
  const stop = useRef(false);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) return onExpire();
    setErrors(e.fields || {});
    setFlash({ type: 'err', text: e.message });
  };

  const loadHist = async () => {
    try {
      const d = await api.bcList();
      setHist(d.items);
      setActive(d.active);
    } catch (e) {
      fail(e);
    }
  };

  useEffect(() => {
    loadHist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
    setFlash({ type: '', text: '' });
  };

  const limit = form.photo ? 1000 : 4000;

  const localCheck = () => {
    const er = {};
    if (!form.text.trim()) er.text = 'Введите текст сообщения';
    else if (form.text.length > limit) er.text = `Не длиннее ${limit} символов`;
    if (form.button_text.trim() && !/^https?:\/\/\S+$/i.test(form.button_url.trim())) er.button_url = 'Ссылка вида https://...';
    if (form.button_url.trim() && !form.button_text.trim()) er.button_text = 'Введите текст кнопки';
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const test = async () => {
    if (!localCheck()) return;
    setTesting(true);
    setFlash({ type: '', text: '' });
    try {
      await api.bcTest(form);
      setFlash({ type: 'ok', text: 'Тест отправлен вам в Telegram. Проверьте, как он выглядит.' });
    } catch (e) {
      fail(e);
    } finally {
      setTesting(false);
    }
  };

  // Отправляем порциями, пока рассылка не закончится
  const drive = async (id, total) => {
    stop.current = false;
    setRun({ id, total, sent: 0, failed: 0, state: 'running', error: '' });

    try {
      for (;;) {
        const r = await api.bcSend(id);
        setRun((s) => ({ ...s, sent: r.sent, failed: r.failed, total: r.total || s.total }));

        if (r.status !== 'sending') {
          setRun((s) => ({ ...s, state: r.status, error: r.error || '' }));
          break;
        }
        if (r.error) {
          setRun((s) => ({ ...s, state: 'paused', error: r.error }));
          break;
        }
        if (stop.current) {
          setRun((s) => ({ ...s, state: 'paused' }));
          break;
        }
        if (r.wait) await sleep(r.wait * 1000);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return onExpire();
      setRun((s) => ({ ...s, state: 'paused', error: e.message }));
    }
    loadHist();
  };

  const sendAll = async () => {
    if (run?.state === 'running' || !localCheck()) return;
    if (!window.confirm(`Отправить рассылку всем подписчикам (${active})? Уже отправленные сообщения вернуть нельзя.`)) return;

    try {
      const d = await api.bcCreate(form);
      setForm(EMPTY);
      setFlash({ type: '', text: '' });
      await drive(d.id, d.total);
    } catch (e) {
      fail(e);
    }
  };

  const cancel = async (h) => {
    if (!window.confirm('Отменить незавершённую рассылку? Тем, кому она уже ушла, сообщения останутся.')) return;
    try {
      await api.bcCancel(h.id);
      loadHist();
    } catch (e) {
      fail(e);
    }
  };

  const running = run?.state === 'running';
  const done = run ? run.sent + run.failed : 0;
  const pct = run && run.total ? Math.min(100, Math.round((done / run.total) * 100)) : 0;

  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Рассылка</h1>
          <p className="adm-hint">Сообщение придёт всем подписчикам бота. Сначала отправьте тест себе.</p>
        </div>
      </div>

      <BotCard onExpire={onExpire} />

      <div className="adm-card">
        <h2>Новая рассылка</h2>

        <div className="adm-compose">
          <div className="adm-field">
            <label htmlFor="bc-text">Текст</label>
            <textarea id="bc-text" className="adm-input" rows={6} value={form.text} onChange={set('text')} disabled={running} />
            <span className="adm-count">{form.text.length} / {limit}</span>
            {errors.text && <span className="adm-field__err">{errors.text}</span>}
          </div>

          <ImageField
            label="Фото (необязательно)"
            value={form.photo}
            onChange={(v) => setForm((f) => ({ ...f, photo: v }))}
            hint="Если добавить фото, текст станет подписью, до 1000 символов."
          />
          {errors.photo && <span className="adm-field__err">{errors.photo}</span>}

          <div className="adm-row">
            <div className="adm-field">
              <label htmlFor="bc-bt">Текст кнопки</label>
              <input id="bc-bt" className="adm-input" maxLength={40} placeholder="Смотреть новинки" value={form.button_text} onChange={set('button_text')} disabled={running} />
              {errors.button_text && <span className="adm-field__err">{errors.button_text}</span>}
            </div>
            <div className="adm-field">
              <label htmlFor="bc-bu">Ссылка кнопки</label>
              <input id="bc-bu" className="adm-input" placeholder="https://..." value={form.button_url} onChange={set('button_url')} disabled={running} />
              {errors.button_url && <span className="adm-field__err">{errors.button_url}</span>}
            </div>
          </div>

          {flash.text && <div className={flash.type === 'ok' ? 'adm-ok' : 'adm-alert'} role="alert">{flash.text}</div>}

          <div className="adm-actionsrow">
            <button className="adm-btn adm-btn--ghost" disabled={testing || running} onClick={test}>
              {testing ? 'Отправляем…' : 'Отправить тест себе'}
            </button>
            <button className="adm-btn" disabled={running || active === 0} onClick={sendAll}>
              Отправить всем ({active})
            </button>
          </div>
        </div>

        {run && (
          <div className="adm-run">
            <div className="adm-progress"><i style={{ width: `${pct}%` }} /></div>
            <p>
              {run.state === 'running' && `Отправляем… ${done} из ${run.total}`}
              {run.state === 'done' && `Готово. Доставлено: ${run.sent}, не доставлено: ${run.failed}.`}
              {run.state === 'cancelled' && 'Рассылка отменена.'}
              {run.state === 'failed' && `Рассылка остановлена: ${run.error}`}
              {run.state === 'paused' && `Отправка приостановлена (${done} из ${run.total}). ${run.error ? `Причина: ${run.error}. ` : ''}Продолжить можно в истории ниже.`}
            </p>
            {running && (
              <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => { stop.current = true; }}>
                Приостановить
              </button>
            )}
          </div>
        )}
      </div>

      <div className="adm-card">
        <h2>История</h2>
        {!hist && <p className="adm-hint">Загрузка…</p>}
        {hist && hist.length === 0 && <p className="adm-hint">Рассылок пока не было.</p>}
        {hist && hist.length > 0 && (
          <div className="adm-tablewrap adm-tablewrap--flat">
            <table className="adm-table">
              <thead>
                <tr><th>Дата</th><th>Сообщение</th><th>Статус</th><th>Доставлено</th><th></th></tr>
              </thead>
              <tbody>
                {hist.map((h) => (
                  <tr key={h.id}>
                    <td>{h.created_at.slice(0, 16)}</td>
                    <td className="adm-clip">{h.text.length > 70 ? `${h.text.slice(0, 70)}…` : h.text}</td>
                    <td><span className={`adm-badge ${TONE[h.status] || ''}`}>{STATUS[h.status] || h.status}</span></td>
                    <td>{h.sent} из {h.total}{h.failed > 0 && <span className="adm-hint"> · не доставлено: {h.failed}</span>}</td>
                    <td className="adm-actions">
                      {h.status === 'sending' && (
                        <>
                          <button className="adm-btn adm-btn--sm" disabled={running} onClick={() => drive(h.id, h.total)}>Продолжить</button>
                          <button className="adm-btn adm-btn--danger adm-btn--sm" disabled={running} onClick={() => cancel(h)}>Отменить</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
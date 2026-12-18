import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';

const ago = (sec) => {
  if (sec == null) return 'ещё не запускался';
  if (sec < 90) return 'только что';
  if (sec < 3600) return `${Math.round(sec / 60)} мин назад`;
  return `${Math.round(sec / 3600)} ч назад`;
};

export default function BotCard({ onExpire }) {
  const [st, setSt] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  const apply = (d) => {
    setSt(d);
    setError('');
    setNote('');
    if (d.poll) {
      if (d.poll.busy) setNote('Опрос уже выполняется, подождите несколько секунд.');
      else if (d.poll.error) setError(d.poll.error);
      else setNote(d.poll.processed ? `Обработано сообщений: ${d.poll.processed}` : 'Новых сообщений нет.');
    }
  };

  const run = async (fn) => {
    setBusy(true);
    try {
      apply(await fn());
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    run(api.tgStatus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const polling = st?.mode === 'polling';
  const wh = st?.webhook;
  const hookSet = Boolean(wh?.url);
  const connected = polling ? !hookSet : hookSet && wh.url === st.expected;
  const stale = polling && connected && (st.last_poll_ago == null || st.last_poll_ago > 600);

  return (
    <div className="adm-card">
      <h2>Telegram-бот</h2>

      {!st && !error && <p className="adm-hint">Проверяем…</p>}
      {error && <div className="adm-alert" role="alert">{error}</div>}
      {note && <div className="adm-ok">{note}</div>}

      {st && (
        <>
          <div className="adm-badges">
            {!st.configured && <span className="adm-badge err">Токен не задан в config.php</span>}
            {st.configured && st.bot && <span className="adm-badge ok">Бот @{st.bot.username}</span>}
            {st.configured && !st.bot && <span className="adm-badge err">Telegram: {st.error || 'нет связи'}</span>}

            {st.bot && polling && (connected
              ? <span className="adm-badge ok">Режим опроса включён</span>
              : <span className="adm-badge warn">Режим опроса не включён</span>)}
            {st.bot && polling && connected && (
              <span className={`adm-badge ${stale ? 'warn' : 'ok'}`}>Последний опрос: {ago(st.last_poll_ago)}</span>
            )}
            {st.bot && !polling && (connected
              ? <span className="adm-badge ok">Подписка работает</span>
              : <span className="adm-badge warn">Подписка не подключена</span>)}
            {polling && !st.state_ok && <span className="adm-badge err">Нет таблицы tg_state</span>}

            <span className="adm-badge">Подписчиков: {st.subscribers.active}</span>
          </div>

          {st.bot && !st.secret_ok && (
            <div className="adm-alert">В config.php нужен webhook_secret: 16–64 символа, латиница, цифры, _ и -</div>
          )}

          {polling && stale && (
            <p className="adm-hint">
              Планировщик задач пока не запускает опрос. Пока он не настроен, новые подписчики добавляются при нажатии
              «Проверить подписчиков сейчас» и при открытии вкладки «Подписчики».
            </p>
          )}

          {polling && st.poll_url && (
            <div className="adm-field">
              <label htmlFor="poll-url">Адрес для планировщика задач (cron)</label>
              <input id="poll-url" className="adm-input" readOnly value={st.poll_url} onFocus={(e) => e.target.select()} />
              <span className="adm-hint">Добавьте его в планировщик хостинга, запуск каждую минуту. Адрес секретный, никому его не показывайте.</span>
            </div>
          )}

          {!polling && wh?.url && !connected && (
            <p className="adm-hint">Сейчас бот подключён к другому адресу: {wh.url}</p>
          )}
          {!polling && wh?.last_error && (
            <p className="adm-hint">Последняя ошибка Telegram ({wh.last_error_date}): {wh.last_error}. Она может относиться к прошлым попыткам.</p>
          )}
          {!polling && wh?.pending > 0 && <p className="adm-hint">Ждут обработки сообщений: {wh.pending}</p>}

          <div className="adm-actionsrow">
            {st.bot && polling && !connected && (
              <button className="adm-btn" disabled={busy} onClick={() => run(api.tgSetup)}>
                {busy ? 'Включаем…' : 'Включить режим опроса'}
              </button>
            )}
            {st.bot && polling && connected && (
              <button className="adm-btn" disabled={busy} onClick={() => run(api.tgPoll)}>
                {busy ? 'Проверяем…' : 'Проверить подписчиков сейчас'}
              </button>
            )}
            {st.bot && !polling && (
              <button className="adm-btn" disabled={busy} onClick={() => run(api.tgSetup)}>
                {busy ? 'Подключаем…' : connected ? 'Переподключить' : 'Подключить подписку'}
              </button>
            )}
            <button className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => run(api.tgStatus)}>Обновить</button>
          </div>
        </>
      )}
    </div>
  );
}
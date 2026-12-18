import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';

export default function SubscribersPage({ onExpire }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  useEffect(() => {
    api
          api
      .tgPoll()
      .catch(() => null)
      .then(() => api.subs())
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remove = async (s) => {
    const who = s.username ? `@${s.username}` : s.first_name || 'подписчика';
    if (!window.confirm(`Удалить ${who} из списка? Человек сможет подписаться снова.`)) return;

    setBusyId(s.id);
    try {
      await api.subDelete(s.id);
      setData((d) => ({
        ...d,
        items: d.items.filter((x) => x.id !== s.id),
        total: d.total - 1,
        active: d.active - (s.is_active ? 1 : 0),
      }));
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Подписчики</h1>
          <p className="adm-hint">
            {data ? `Активных: ${data.active}, всего: ${data.total}. ` : ''}
            Люди подписываются кнопкой в подвале сайта, отписываются командой /stop.
          </p>
        </div>
      </div>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!data && !error && <p className="adm-hint">Загрузка…</p>}

      {data && (
        <div className="adm-tablewrap">
          <table className="adm-table">
            <thead>
              <tr><th>Имя</th><th>Username</th><th>Подписался</th><th>Статус</th><th></th></tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id} className={s.is_active ? '' : 'is-off'}>
                  <td>{s.first_name || '—'}</td>
                  <td>{s.username ? `@${s.username}` : '—'}</td>
                  <td>{s.created_at.slice(0, 16)}</td>
                  <td><span className={`adm-badge ${s.is_active ? 'ok' : ''}`}>{s.is_active ? 'Активен' : 'Отписан'}</span></td>
                  <td className="adm-actions">
                    <button className="adm-btn adm-btn--danger adm-btn--sm" disabled={busyId === s.id} onClick={() => remove(s)}>Удалить</button>
                  </td>
                </tr>
              ))}
              {data.items.length === 0 && (
                <tr><td colSpan={5} className="adm-empty">Пока нет подписчиков. Подпишитесь сами через кнопку на сайте.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
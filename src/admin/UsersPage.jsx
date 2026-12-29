import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from './api.js';

export default function UsersPage({ onExpire }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  useEffect(() => {
    api
      .users()
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.items;
    return data.items.filter((u) => `${u.name} ${u.phone} ${u.email} ${u.tg_username}`.toLowerCase().includes(q));
  }, [data, query]);

  const toggleBlock = async (u) => {
    const block = !u.is_blocked;
    if (block && !window.confirm(`Заблокировать ${u.name || u.phone || u.email_login}? Он потеряет вход в кабинет и не сможет оставлять отзывы.`)) return;
    setBusyId(u.id);
    try {
      const res = await api.userAction(u.id, block ? 'block' : 'unblock');
      setData((d) => ({ ...d, items: d.items.map((x) => (x.id === u.id ? res.item : x)) }));
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (u) => {
    if (!window.confirm(`Удалить аккаунт ${u.name || u.phone || u.email_login}? Его избранное и отзывы будут удалены, заказы останутся. Это нельзя отменить.`)) return;
    setBusyId(u.id);
    try {
      await api.userAction(u.id, 'delete');
      setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== u.id), total: d.total - 1 }));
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
          <h1>Пользователи</h1>
          <p className="adm-hint">
            {data ? `Зарегистрировано: ${data.total}. Показаны последние 500. ` : ''}
            Регистрация происходит при первом входе через Telegram.
          </p>
        </div>
      </div>

      <input className="adm-input adm-search" placeholder="Поиск по имени, телефону, e-mail" value={query} onChange={(e) => setQuery(e.target.value)} />

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!data && !error && <p className="adm-hint">Загрузка…</p>}

      {data && (
        <div className="adm-tablewrap">
          <table className="adm-table">
            <thead>
              <tr><th>Пользователь</th><th>Контакты</th><th>Регистрация</th><th>Заказов</th><th>Отзывов</th><th></th></tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id} className={u.is_blocked ? 'is-off' : ''}>
                  <td>
                    <strong>{u.name || 'Без имени'}</strong>
                    {u.is_blocked && <span className="adm-badge err adm-tag">Заблокирован</span>}
                    {u.tg_username && <div className="adm-hint">@{u.tg_username}</div>}
                  </td>
                  <td>
                    {u.phone ? <a className="adm-link" href={`tel:${u.phone}`}>{u.phone}</a> : <span>Вход по почте</span>}
                    {u.email && <div className="adm-hint">{u.email}</div>}
                  </td>
                  <td>
                    {u.created_at.slice(0, 10)}
                    <div className="adm-hint">вход: {u.last_login_at ? u.last_login_at.slice(0, 16) : '—'}</div>
                  </td>
                  <td>{u.orders_count}</td>
                  <td>{u.comments_count}</td>
                  <td className="adm-actions">
                    <button className="adm-btn adm-btn--ghost adm-btn--sm" disabled={busyId === u.id} onClick={() => toggleBlock(u)}>
                      {u.is_blocked ? 'Разблокировать' : 'Заблокировать'}
                    </button>
                    <button className="adm-btn adm-btn--danger adm-btn--sm" disabled={busyId === u.id} onClick={() => remove(u)}>Удалить</button>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={6} className="adm-empty">Пользователей пока нет.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
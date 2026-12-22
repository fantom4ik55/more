import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';

const KIND = { plant: 'Растение', planter: 'Кашпо', care: 'Уход' };

export default function CommentsPage({ onExpire }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  const load = async () => {
    try {
      const d = await api.comments();
      setItems(d.items);
      setError('');
    } catch (e) {
      fail(e);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (c, action) => {
    if (action === 'delete' && !window.confirm('Удалить отзыв? Это нельзя отменить.')) return;
    setBusyId(c.id);
    try {
      const res = await api.commentAction(c.id, action);
      if (action === 'delete') setItems((l) => l.filter((x) => x.id !== c.id));
      else setItems((l) => l.map((x) => (x.id === c.id ? res.item : x)));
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
          <h1>Отзывы</h1>
          <p className="adm-hint">Новые отзывы публикуются сразу, уведомления о них не приходят: заглядывайте сюда. Скрытый отзыв посетители не видят. Показаны последние 200.</p>
        </div>
        <button className="adm-btn adm-btn--ghost" onClick={load}>Обновить</button>
      </div>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!items && !error && <p className="adm-hint">Загрузка…</p>}

      {items && (
        <div className="adm-tablewrap">
          <table className="adm-table">
            <thead>
              <tr><th>Товар</th><th>Автор</th><th>Отзыв</th><th>Статус</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id} className={c.status === 'visible' ? '' : 'is-off'}>
                  <td>
                    <strong>{c.item_name}</strong>
                    <div className="adm-hint">{KIND[c.kind] || c.kind}</div>
                  </td>
                  <td>
                    {c.author}
                    <div className="adm-hint">{c.phone}</div>
                    <div className="adm-hint">{c.created_at.slice(0, 16)}</div>
                  </td>
                  <td className="adm-clip">
                    {c.rating ? <div>{'★'.repeat(c.rating)}{'☆'.repeat(5 - c.rating)}</div> : null}
                    {c.body}
                  </td>
                  <td><span className={`adm-badge ${c.status === 'visible' ? 'ok' : ''}`}>{c.status === 'visible' ? 'Виден' : 'Скрыт'}</span></td>
                  <td className="adm-actions">
                    <button className="adm-btn adm-btn--ghost adm-btn--sm" disabled={busyId === c.id} onClick={() => act(c, c.status === 'visible' ? 'hide' : 'show')}>
                      {c.status === 'visible' ? 'Скрыть' : 'Показать'}
                    </button>
                    <button className="adm-btn adm-btn--danger adm-btn--sm" disabled={busyId === c.id} onClick={() => act(c, 'delete')}>Удалить</button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={5} className="adm-empty">Отзывов пока нет.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
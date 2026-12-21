import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';

const KIND = { plant: 'Растение', planter: 'Кашпо', care: 'Уход' };
const STATUS = { active: 'Действует', expired: 'Истекла', released: 'Снята' };
const TONE = { active: 'warn', expired: '', released: '' };
const money = (n) => `${Number(n).toFixed(2).replace('.', ',')} €`;
const left = (s) => (s >= 60 ? `${Math.ceil(s / 60)} мин` : `${s} сек`);

export default function ReservationsPage({ onExpire }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  const load = async () => {
    try {
      const d = await api.reservations();
      setItems(d.items);
      setError('');
    } catch (e) {
      fail(e);
    }
  };

  // Обновляем список каждые 30 секунд
  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (fn, r, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusyId(r.id);
    try {
      const res = await fn(r.id);
      setItems((list) => list.map((x) => (x.id === r.id ? res.item : x)));
      setError('');
    } catch (e) {
      fail(e);
      load();
    } finally {
      setBusyId(null);
    }
  };

  const active = items ? items.filter((r) => r.status === 'active').length : 0;

  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Брони</h1>
          <p className="adm-hint">
            {items ? `Действует: ${active}. Показаны последние 150. ` : ''}
            Когда бронь истекает, товар на сайте снова становится доступным.
          </p>
        </div>
        <button className="adm-btn adm-btn--ghost" onClick={load}>Обновить</button>
      </div>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!items && !error && <p className="adm-hint">Загрузка…</p>}

      {items && (
        <div className="adm-tablewrap">
          <table className="adm-table">
            <thead>
              <tr><th>Товар</th><th>Покупатель</th><th>Создана</th><th>Статус</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className={r.status === 'active' ? '' : 'is-off'}>
                  <td>
                    <strong>{r.item_name}</strong>
                    <div className="adm-hint">{KIND[r.kind] || r.kind} · {money(r.item_price)}</div>
                  </td>
                  <td>
                    {r.name}
                    <div><a className="adm-link" href={`tel:${r.phone}`}>{r.phone}</a></div>
                    {r.comment && <div className="adm-hint">{r.comment}</div>}
                    {!r.notified && <span className="adm-badge err adm-tag">Не доставлено в Telegram</span>}
                  </td>
                  <td>{r.created_at.slice(0, 16)}</td>
                  <td>
                    <span className={`adm-badge ${TONE[r.status] || ''}`}>{STATUS[r.status]}</span>
                    {r.status === 'active' && <div className="adm-hint">осталось {left(r.left)}</div>}
                  </td>
                  <td className="adm-actions">
                    {r.status === 'active' && (
                      <>
                        <button className="adm-btn adm-btn--ghost adm-btn--sm" disabled={busyId === r.id} onClick={() => act(api.reservationExtend, r)}>+1 час</button>
                        <button
                          className="adm-btn adm-btn--danger adm-btn--sm"
                          disabled={busyId === r.id}
                          onClick={() => act(api.reservationRelease, r, `Снять бронь с «${r.item_name}»? Товар сразу станет доступен всем.`)}
                        >
                          Снять бронь
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr><td colSpan={5} className="adm-empty">Броней пока нет.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';
import { rub } from '../lib/currency.js';

const STATUS = {
  new: 'Новый',
  confirmed: 'Подтверждён',
  shipped: 'Передан в доставку',
  done: 'Выполнен',
  cancelled: 'Отменён',
};
const TONE = { new: 'warn', confirmed: '', shipped: '', done: 'ok', cancelled: 'err' };
const KIND = { plant: 'Растение', planter: 'Кашпо', care: 'Уход' };
const money = rub;
const NOTE = {
  sent: 'Покупателю отправлено уведомление в Telegram.',
  failed: 'Не удалось отправить уведомление покупателю (он мог заблокировать бота).',
  none: 'Уведомление не отправлялось: заказ оформлен без входа в кабинет или покупатель отключил уведомления.',
};
export default function OrdersPage({ onExpire }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});
  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  useEffect(() => {
    api
      .orders()
      .then((d) => {
        setItems(d.items);
        setError('');
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeStatus = async (o, status) => {
    setBusyId(o.id);
    try {
      const res = await api.orderStatus(o.id, status);
      setItems((list) => list.map((x) => (x.id === o.id ? res.item : x)));
      setNotes((n) => ({ ...n, [o.id]: NOTE[res.notify] || '' }));
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  const fresh = items ? items.filter((o) => o.status === 'new').length : 0;

  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Заказы</h1>
          <p className="adm-hint">{items ? `Всего: ${items.length}, новых: ${fresh}. Показаны последние 200.` : ''}</p>
        </div>
      </div>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!items && !error && <p className="adm-hint">Загрузка…</p>}
      {items && items.length === 0 && <div className="adm-card"><p className="adm-hint">Заказов пока нет.</p></div>}

      <div className="adm-orders">
        {items?.map((o) => (
          <details className="adm-ord" key={o.id}>
            <summary>
              <span className="adm-ord__num">№ {o.number}</span>
              <span className="adm-ord__who">{o.name} · {o.phone}</span>
              <span className="adm-ord__sum">{money(o.total)}</span>
              <span className={`adm-badge ${TONE[o.status] || ''}`}>{STATUS[o.status] || o.status}</span>
              <span className="adm-ord__date">{o.created_at.slice(0, 16)}</span>
            </summary>

            <div className="adm-ord__body">
              <table className="adm-table adm-table--mini">
                <tbody>
                  {o.items.map((it, i) => (
                    <tr key={i}>
                      <td>{it.name} <span className="adm-hint">({KIND[it.kind] || it.kind})</span></td>
                      <td>{it.qty} × {money(it.price)}</td>
                      <td className="adm-ord__right">{money(it.qty * it.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <dl className="adm-dl">
                <div><dt>Товары</dt><dd>{money(o.subtotal)}</dd></div>
                {o.discount > 0 && <div><dt>Скидка {o.promo}</dt><dd>−{money(o.discount)}</dd></div>}
                <div><dt>Доставка</dt><dd>{o.delivery_price > 0 ? money(o.delivery_price) : 'Бесплатно'}</dd></div>
                <div><dt>Итого к оплате</dt><dd><strong>{money(o.total)}</strong></dd></div>
              </dl>

              <dl className="adm-dl">
                <div><dt>Получение</dt><dd>{o.delivery === 'pickup' ? 'Самовывоз' : 'Курьер'}</dd></div>
                {o.address && <div><dt>Адрес</dt><dd>{o.address}</dd></div>}
                {o.email && <div><dt>E-mail</dt><dd>{o.email}</dd></div>}
                {o.comment && <div><dt>Комментарий</dt><dd>{o.comment}</dd></div>}
                <div><dt>Оплата</dt><dd>При получении</dd></div>
              </dl>

              <div className="adm-field adm-ord__status">
                <label htmlFor={`st-${o.id}`}>Статус заказа</label>
                <select
                  id={`st-${o.id}`}
                  className="adm-input"
                  value={o.status}
                  disabled={busyId === o.id}
                  onChange={(e) => changeStatus(o, e.target.value)}
                >
                  {Object.entries(STATUS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
                {notes[o.id] && <span className="adm-hint">{notes[o.id]}</span>}
              </div>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
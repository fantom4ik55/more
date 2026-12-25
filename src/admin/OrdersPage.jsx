import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';
import { rub } from '../lib/currency.js';

const STATUS = {
  new: 'Новый',
  review: 'Ждёт ответа покупателя',
  confirmed: 'Подтверждён',
  shipped: 'Передан в доставку',
  done: 'Выполнен',
  cancelled: 'Отменён',
};
const TONE = { new: 'warn', review: 'warn', confirmed: '', shipped: '', done: 'ok', cancelled: 'err' };
const KIND = { plant: 'Растение', planter: 'Кашпо', care: 'Уход' };
const money = rub;

const NOTE = {
  sent: 'Покупателю отправлено уведомление в Telegram.',
  failed: 'Не удалось отправить уведомление: Telegram отклонил сообщение (покупатель мог заблокировать бота).',
  no_account: 'Уведомление не отправлено: заказ оформлен без входа в личный кабинет (гостевой или до появления кабинета).',
  disabled: 'Уведомление не отправлено: покупатель отключил их в личном кабинете.',
  blocked: 'Уведомление не отправлено: аккаунт покупателя заблокирован.',
  no_chat: 'Уведомление не отправлено: у аккаунта нет привязки к Telegram. Пусть войдёт через бота заново.',
  error: 'Уведомление не отправлено из-за ошибки базы данных.',
};
const REPLY = {
  accepted: 'Покупатель подтвердил заказ с новым составом.',
  declined: 'Покупатель отменил заказ после изменения состава.',
  admin: 'Статус изменён вручную.',
};

export default function OrdersPage({ onExpire }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});
  const [editId, setEditId] = useState(null);
  const [picked, setPicked] = useState([]);
  const [reason, setReason] = useState('нет в наличии');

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

  const startEdit = (o) => {
    setEditId(o.id);
    setPicked([]);
    setReason('нет в наличии');
  };

  const togglePick = (key) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  const removeItems = async (o) => {
    if (!picked.length) return;
    if (!window.confirm(`Убрать из заказа №${o.number} позиций: ${picked.length}? Покупатель получит сообщение и должен будет подтвердить заказ или отменить его.`)) return;

    setBusyId(o.id);
    try {
      const res = await api.orderRemove(o.id, picked, reason.trim());
      setItems((list) => list.map((x) => (x.id === o.id ? res.item : x)));
      setNotes((n) => ({
        ...n,
        [o.id]: res.notify === 'sent' ? 'Покупателю отправлено сообщение с просьбой подтвердить или отменить заказ.' : `${NOTE[res.notify] || ''} Свяжитесь с покупателем по телефону: заказ ждёт его ответа.`,
      }));
      setEditId(null);
      setPicked([]);
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  const fresh = items ? items.filter((o) => o.status === 'new').length : 0;
  const waiting = items ? items.filter((o) => o.status === 'review').length : 0;

  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Заказы</h1>
          <p className="adm-hint">
            {items ? `Всего: ${items.length}, новых: ${fresh}, ждут ответа покупателя: ${waiting}. Показаны последние 200.` : ''}
          </p>
        </div>
      </div>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!items && !error && <p className="adm-hint">Загрузка…</p>}
      {items && items.length === 0 && <div className="adm-card"><p className="adm-hint">Заказов пока нет.</p></div>}

      <div className="adm-orders">
        {items?.map((o) => {
          const editing = editId === o.id;
          const canEdit = ['new', 'confirmed'].includes(o.status) && o.items.length > 1;
          const statuses = o.status === 'review' ? Object.entries(STATUS) : Object.entries(STATUS).filter(([k]) => k !== 'review');

          return (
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
                    {o.items.map((it, i) => {
                      const key = `${it.kind}-${it.id}`;
                      return (
                        <tr key={`${key}-${i}`}>
                          {editing && (
                            <td className="adm-ord__chk">
                              <input
                                type="checkbox"
                                checked={picked.includes(key)}
                                disabled={!picked.includes(key) && picked.length >= o.items.length - 1}
                                onChange={() => togglePick(key)}
                                aria-label={`Убрать: ${it.name}`}
                              />
                            </td>
                          )}
                          <td>{it.name} <span className="adm-hint">({KIND[it.kind] || it.kind})</span></td>
                          <td>{it.qty} × {money(it.price)}</td>
                          <td className="adm-ord__right">{money(it.qty * it.price)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {o.removed.length > 0 && (
                  <div className="adm-ord__removed">
                    <b>Убрано из заказа{o.review_note ? ` (${o.review_note})` : ''}:</b>{' '}
                    {o.removed.map((it) => `${it.name} × ${it.qty}`).join(', ')}
                    <div className="adm-hint">
                      {o.status === 'review' ? 'Ждём ответа покупателя.' : REPLY[o.review_reply] || ''}
                      {o.prev_total != null && ` Сумма была ${money(o.prev_total)}.`}
                    </div>
                  </div>
                )}

                {canEdit && !editing && (
                  <div>
                    <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => startEdit(o)}>Убрать позиции…</button>
                  </div>
                )}

                {editing && (
                  <div className="adm-ord__edit">
                    <p className="adm-hint">
                      Отметьте позиции, которых нет. Покупатель получит сообщение и подтвердит заказ с новым составом или отменит его.
                      Остаток убранных товаров на склад не возвращается: поправьте его в карточке товара.
                    </p>
                    {!o.has_account && (
                      <div className="adm-alert">Заказ оформлен без аккаунта: сообщение в Telegram не придёт, придётся позвонить покупателю.</div>
                    )}
                    <div className="adm-field">
                      <label htmlFor={`rs-${o.id}`}>Причина (увидит покупатель)</label>
                      <input id={`rs-${o.id}`} className="adm-input" value={reason} maxLength={100} onChange={(e) => setReason(e.target.value)} />
                    </div>
                    <div className="adm-actionsrow">
                      <button className="adm-btn" disabled={!picked.length || busyId === o.id} onClick={() => removeItems(o)}>
                        {busyId === o.id ? 'Убираем…' : `Убрать и уведомить покупателя (${picked.length})`}
                      </button>
                      <button className="adm-btn adm-btn--ghost" onClick={() => setEditId(null)}>Отмена</button>
                    </div>
                  </div>
                )}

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
                    {statuses.map(([v, t]) => <option key={v} value={v} disabled={v === 'review'}>{t}</option>)}
                  </select>
                  {notes[o.id] && <span className="adm-hint">{notes[o.id]}</span>}
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
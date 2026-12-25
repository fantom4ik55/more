import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';
import { rub } from '../lib/currency.js';
import { cleanMoney, cleanDigits } from './inputs.js';

const cleanCode = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
const makeCode = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(7)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

const EMPTY = {
  id: 0, code: '', type: 'percent', value: '', min_total: '', max_uses: '',
  once_per_user: false, valid_from: '', valid_to: '', is_active: true, note: '',
};

const toForm = (p) =>
  p
    ? {
        ...EMPTY,
        ...p,
        value: String(p.value),
        min_total: p.min_total ? String(p.min_total) : '',
        max_uses: p.max_uses == null ? '' : String(p.max_uses),
        valid_from: p.valid_from || '',
        valid_to: p.valid_to || '',
        note: p.note || '',
      }
    : { ...EMPTY, code: makeCode() };

const discountLabel = (p) => (p.type === 'fixed' ? `−${rub(p.value)}` : `−${p.value}%`);

function PromoForm({ item, onClose, onSaved, onExpire }) {
  const [f, setF] = useState(() => toForm(item));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const set = (k, fn = (v) => v) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : fn(e.target.value);
    setF((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const local = {};
    if (f.code.length < 3) local.code = 'От 3 до 20 символов';
    if (!f.value || Number(f.value) <= 0) local.value = 'Укажите скидку';
    setErrors(local);
    setFormError('');
    if (Object.keys(local).length) return;

    setSaving(true);
    try {
      const res = await api.promoSave({ ...f, max_uses: f.max_uses === '' ? null : Number(f.max_uses) });
      onSaved(res.item);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onExpire();
      setErrors(err.fields || {});
      setFormError(err.message);
      setSaving(false);
    }
  };

  const field = (key, label, input, hint) => (
    <div className="adm-field">
      <label>{label}</label>
      {input}
      {errors[key] ? <span className="adm-field__err">{errors[key]}</span> : hint && <span className="adm-hint">{hint}</span>}
    </div>
  );

  return (
    <div className="adm-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="adm-drawer" onSubmit={submit} noValidate>
        <div className="adm-drawer__head">
          <h2>{item ? 'Промокод' : 'Новый промокод'}</h2>
          <button type="button" className="adm-x" onClick={onClose} aria-label="Закрыть">✕</button>
        </div>

        <div className="adm-drawer__body">
          {field(
            'code',
            'Код',
            <div className="adm-color">
              <input className="adm-input" value={f.code} maxLength={20} onChange={set('code', cleanCode)} autoFocus={!item} />
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setF((s) => ({ ...s, code: makeCode() }))}>Придумать</button>
            </div>,
            'Латиница, цифры, _ и -. Покупатель вводит его в корзине'
          )}

          <div className="adm-row">
            {field(
              'type',
              'Тип скидки',
              <select className="adm-input" value={f.type} onChange={set('type')}>
                <option value="percent">Процент от суммы подходящих товаров</option>
                <option value="fixed">Фиксированная сумма, ₽</option>
              </select>
            )}
            {field('value', f.type === 'fixed' ? 'Размер скидки, ₽' : 'Размер скидки, %', <input className="adm-input" inputMode="decimal" value={f.value} onChange={set('value', cleanMoney)} />)}
          </div>

          <div className="adm-row">
            {field('min_total', 'Минимальная сумма товаров, ₽', <input className="adm-input" inputMode="decimal" value={f.min_total} onChange={set('min_total', cleanMoney)} placeholder="Без ограничения" />)}
            {field('max_uses', 'Сколько раз можно использовать', <input className="adm-input" inputMode="numeric" value={f.max_uses} onChange={set('max_uses', cleanDigits)} placeholder="Без ограничения" />)}
          </div>

          <div className="adm-row">
            {field('valid_from', 'Действует с', <input type="date" className="adm-input" value={f.valid_from} onChange={set('valid_from')} />)}
            {field('valid_to', 'Действует до включительно', <input type="date" className="adm-input" value={f.valid_to} onChange={set('valid_to')} />)}
          </div>

          {field('note', 'Заметка для себя', <input className="adm-input" value={f.note} maxLength={120} onChange={set('note')} />, 'Покупатель её не видит')}

          <label className="adm-check adm-check--flat">
            <input type="checkbox" checked={f.once_per_user} onChange={set('once_per_user')} />
            <span>Один раз на покупателя</span>
          </label>
          <label className="adm-check adm-check--flat">
            <input type="checkbox" checked={f.is_active} onChange={set('is_active')} />
            <span>Промокод включён</span>
          </label>
        </div>

        <div className="adm-drawer__foot">
          {formError && <div className="adm-alert" role="alert">{formError}</div>}
          <div className="adm-drawer__btns">
            <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose}>Отмена</button>
            <button className="adm-btn" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default function PromoPage({ onExpire }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | промокод
  const [busyId, setBusyId] = useState(null);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  useEffect(() => {
    api
      .promos()
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const replace = (item) =>
    setData((d) => {
      const has = d.items.some((x) => x.id === item.id);
      return { ...d, items: has ? d.items.map((x) => (x.id === item.id ? item : x)) : [item, ...d.items] };
    });

  const toggle = async (p) => {
    setBusyId(p.id);
    try {
      replace((await api.promoToggle(p.id)).item);
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Удалить промокод ${p.code}? Покупатели больше не смогут его применить. Старые заказы не изменятся.`)) return;
    setBusyId(p.id);
    try {
      await api.promoDelete(p.id);
      setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== p.id) }));
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  const bulk = async (on) => {
    if (!window.confirm(on ? 'Отметить ВСЕ товары, кашпо и удобрения: промокоды будут действовать на них?' : 'Снять отметку со ВСЕХ товаров: промокоды перестанут действовать на них?')) return;
    try {
      const d = await api.promoBulk(on);
      setData((x) => ({ ...x, items_total: d.items_total, items_promo: d.items_promo }));
    } catch (e) {
      fail(e);
    }
  };

  const conditions = (p) =>
    [
      p.min_total > 0 ? `от ${rub(p.min_total)}` : '',
      p.once_per_user ? 'один раз на покупателя' : '',
      p.valid_from ? `с ${p.valid_from}` : '',
      p.valid_to ? `до ${p.valid_to}` : '',
    ]
      .filter(Boolean)
      .join(' · ') || '—';

  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Промокоды</h1>
          <p className="adm-hint">Скидка действует только на товары с галочкой «Промокоды действуют на этот товар» в их карточке.</p>
        </div>
        <button className="adm-btn" onClick={() => setEditing('new')}>+ Новый промокод</button>
      </div>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!data && !error && <p className="adm-hint">Загрузка…</p>}

      {data && (
        <>
          <div className="adm-card">
            <div className="adm-badges">
              <span className={`adm-badge ${data.items_promo ? 'ok' : 'warn'}`}>
                Промокоды действуют на {data.items_promo} из {data.items_total} товаров
              </span>
            </div>
            {data.items_promo === 0 && (
              <p className="adm-hint">Сейчас ни на один товар промокод не действует. Отметьте галочку в карточках товаров или нажмите «Включить для всех».</p>
            )}
            <div className="adm-actionsrow">
              <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => bulk(true)}>Включить для всех товаров</button>
              <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => bulk(false)}>Снять со всех</button>
            </div>
          </div>

          <div className="adm-tablewrap">
            <table className="adm-table">
              <thead>
                <tr><th>Код</th><th>Скидка</th><th>Условия</th><th>Использован</th><th>Включён</th><th></th></tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p.id} className={p.is_active ? '' : 'is-off'}>
                    <td>
                      <strong>{p.code}</strong>
                      {p.note && <div className="adm-hint">{p.note}</div>}
                    </td>
                    <td>{discountLabel(p)}</td>
                    <td>{conditions(p)}</td>
                    <td>{p.used_count}{p.max_uses ? ` из ${p.max_uses}` : ''}</td>
                    <td>
                      <button
                        className={`adm-switch ${p.is_active ? 'is-on' : ''}`}
                        disabled={busyId === p.id}
                        onClick={() => toggle(p)}
                        aria-label={p.is_active ? 'Выключить промокод' : 'Включить промокод'}
                      >
                        <i />
                      </button>
                    </td>
                    <td className="adm-actions">
                      <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setEditing(p)}>Изменить</button>
                      <button className="adm-btn adm-btn--danger adm-btn--sm" disabled={busyId === p.id} onClick={() => remove(p)}>Удалить</button>
                    </td>
                  </tr>
                ))}
                {data.items.length === 0 && <tr><td colSpan={6} className="adm-empty">Промокодов пока нет.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {editing && (
        <PromoForm
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onExpire={onExpire}
          onSaved={(item) => {
            replace(item);
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}
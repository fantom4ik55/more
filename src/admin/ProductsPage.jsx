import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from './api.js';
import { Plant } from '../components/Art.jsx';
import ProductForm from './ProductForm.jsx';

const money = (n) => `${Number(n).toFixed(2).replace('.', ',')} ₽`;

export default function ProductsPage({ onExpire }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | товар
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  useEffect(() => {
    api
      .list('products')
      .then((d) => {
        setItems(d.items);
        setError('');
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = useMemo(
    () => [...new Set((items || []).map((p) => p.category).filter(Boolean))],
    [items]
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!items) return [];
    if (!q) return items;
    return items.filter((p) => `${p.name} ${p.latin} ${p.category}`.toLowerCase().includes(q));
  }, [items, query]);

  const replace = (item) =>
    setItems((list) => {
      const i = list.findIndex((p) => p.id === item.id);
      const next = i === -1 ? [...list, item] : list.map((p) => (p.id === item.id ? item : p));
      return next.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    });

  const toggle = async (p) => {
    setBusyId(p.id);
    try {
      const res = await api.update('products', p.id, { is_active: !p.is_active });
      replace(res.item);
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Удалить «${p.name}»? Это нельзя отменить.`)) return;
    setBusyId(p.id);
    try {
      await api.remove('products', p.id);
      setItems((list) => list.filter((x) => x.id !== p.id));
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
          <h1>Товары</h1>
          <p className="adm-hint">{items ? `Всего: ${items.length}` : ''}</p>
        </div>
        <button className="adm-btn" onClick={() => setEditing('new')}>+ Добавить товар</button>
      </div>

      <input
        className="adm-input adm-search"
        placeholder="Поиск по названию или категории"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!items && !error && <p className="adm-hint">Загрузка…</p>}

      {items && (
        <div className="adm-tablewrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th></th>
                <th>Название</th>
                <th>Категория</th>
                <th>Цена</th>
                <th>На сайте</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className={p.is_active ? '' : 'is-off'}>
                  <td>
                    <div className="adm-thumb" style={{ background: p.tone }}>
                      {p.image ? <img src={p.image} alt="" /> : <Plant variant={p.variant} color={p.color} />}
                    </div>
                  </td>
                  <td>
                    <strong>{p.name}</strong>
                    <div className="adm-hint">{p.latin}</div>
                  </td>
                  <td>{p.category || '—'}</td>
                  <td>
                    {money(p.price)}
                    {p.old_price != null && <s className="adm-old">{money(p.old_price)}</s>}
                  </td>
                  <td>
                    <button
                      className={`adm-switch ${p.is_active ? 'is-on' : ''}`}
                      disabled={busyId === p.id}
                      onClick={() => toggle(p)}
                      aria-label={p.is_active ? 'Скрыть с сайта' : 'Показать на сайте'}
                    >
                      <i />
                    </button>
                  </td>
                  <td className="adm-actions">
                    <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setEditing(p)}>Изменить</button>
                    <button className="adm-btn adm-btn--danger adm-btn--sm" disabled={busyId === p.id} onClick={() => remove(p)}>
                      Удалить
                    </button>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr><td colSpan={6} className="adm-empty">Ничего не найдено</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ProductForm
          item={editing === 'new' ? null : editing}
          categories={categories}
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
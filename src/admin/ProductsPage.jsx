import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from './api.js';
import { Plant } from '../components/Art.jsx';
import ProductForm from './ProductForm.jsx';
import { rub } from '../lib/currency.js';

const money = rub;

export default function ProductsPage({ onExpire }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | товар
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [moving, setMoving] = useState(false); 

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

  const filtering = query.trim() !== '';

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

  // Перестановка: меняем местами с соседом и нумеруем список заново
  const move = async (index, dir) => {
    const j = index + dir;
    if (moving || filtering || j < 0 || j >= items.length) return;

    const next = [...items];
    [next[index], next[j]] = [next[j], next[index]];

    const changed = next
      .map((it, i) => ({ it, order: i + 1 }))
      .filter(({ it, order }) => it.sort_order !== order);

    setMoving(true);
    try {
      await Promise.all(changed.map(({ it, order }) => api.update('products', it.id, { sort_order: order })));
      setItems(next.map((it, i) => ({ ...it, sort_order: i + 1 })));
    } catch (e) {
      fail(e);
    } finally {
      setMoving(false);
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
                <th>Цена</th><th>Остаток</th>
                <th>На сайте</th>
                <th title={filtering ? 'Очистите поиск, чтобы менять порядок' : ''}>Порядок</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p, i) => (
                <tr key={p.id} className={p.is_active ? '' : 'is-off'}>
                  <td>
                    <div className="adm-thumb" style={{ background: p.tone }}>
                      {p.image ? <img src={p.image} alt="" /> : <Plant variant={p.variant} color={p.color} />}
                    </div>
                  </td>
                  <td>
                    <strong>{p.name}</strong>
                    {p.reservable && <span className="adm-badge warn adm-tag">Только по брони</span>}
                    {p.is_new && (
                      <span className="adm-badge ok adm-tag">
                        Новинка{p.new_until ? ` до ${p.new_until.slice(8, 10)}.${p.new_until.slice(5, 7)}` : ''}
                      </span>
                    )}
                    <div className="adm-hint">{p.latin}</div>
                  </td>
                  <td>{p.category || '—'}</td>
                  <td>
                    {money(p.price)}
                    {p.old_price != null && <s className="adm-old">{money(p.old_price)}</s>}
                  </td>
                  <td>
                    {p.stock == null ? (
                      <span className="adm-hint">без учёта</span>
                    ) : (
                      <span className={`adm-badge ${p.stock === 0 ? 'err' : p.stock <= 3 ? 'warn' : 'ok'}`}>
                        {p.stock === 0 ? 'нет' : `${p.stock} шт.`}
                      </span>
                    )}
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
                  <td>
                    <div className="adm-order">
                      <button disabled={moving || filtering || i === 0} onClick={() => move(i, -1)} aria-label="Выше">↑</button>
                      <button disabled={moving || filtering || i === shown.length - 1} onClick={() => move(i, 1)} aria-label="Ниже">↓</button>
                    </div>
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
                <tr><td colSpan={8} className="adm-empty">Ничего не найдено</td></tr>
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
import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';
import { SECTIONS, money } from './sections.jsx';
import SectionForm from './SectionForm.jsx';

export default function SectionPage({ type, onExpire }) {
  const cfg = SECTIONS[type];
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | запись
  const [busyId, setBusyId] = useState(null);
  const [moving, setMoving] = useState(false);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  useEffect(() => {
    api
      .list(type)
      .then((d) => {
        setItems(d.items);
        setError('');
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const replace = (item) =>
    setItems((list) => {
      const i = list.findIndex((p) => p.id === item.id);
      const next = i === -1 ? [...list, item] : list.map((p) => (p.id === item.id ? item : p));
      return next.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    });

  const toggle = async (it) => {
    setBusyId(it.id);
    try {
      const res = await api.update(type, it.id, { is_active: !it.is_active });
      replace(res.item);
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (it) => {
    if (!window.confirm(`Удалить «${cfg.rowTitle(it)}»? Это нельзя отменить.`)) return;
    setBusyId(it.id);
    try {
      await api.remove(type, it.id);
      setItems((list) => list.filter((x) => x.id !== it.id));
    } catch (e) {
      fail(e);
    } finally {
      setBusyId(null);
    }
  };

  // Перестановка: меняем местами с соседом и нумеруем список заново
  const move = async (index, dir) => {
    const j = index + dir;
    if (moving || j < 0 || j >= items.length) return;

    const next = [...items];
    [next[index], next[j]] = [next[j], next[index]];

    const changed = next
      .map((it, i) => ({ it, order: i + 1 }))
      .filter(({ it, order }) => it.sort_order !== order);

    setMoving(true);
    try {
      await Promise.all(changed.map(({ it, order }) => api.update(type, it.id, { sort_order: order })));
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
          <h1>{cfg.title}</h1>
          <p className="adm-hint">{cfg.hint}</p>
        </div>
        <button className="adm-btn" onClick={() => setEditing('new')}>{cfg.add}</button>
      </div>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!items && !error && <p className="adm-hint">Загрузка…</p>}

      {items && (
        <div className="adm-tablewrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th></th>
                <th>Название</th>
                {cfg.price && <th>Цена</th>}
                <th>На сайте</th>
                <th>Порядок</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={it.id} className={it.is_active ? '' : 'is-off'}>
                  <td>{cfg.thumb(it)}</td>
                  <td>
                    <strong>{cfg.rowTitle(it)}</strong>
                    <div className="adm-hint">{cfg.rowSub(it)}</div>
                  </td>
                  {cfg.price && <td>{money(it.price)}</td>}
                  <td>
                    <button
                      className={`adm-switch ${it.is_active ? 'is-on' : ''}`}
                      disabled={busyId === it.id}
                      onClick={() => toggle(it)}
                      aria-label={it.is_active ? 'Скрыть с сайта' : 'Показать на сайте'}
                    >
                      <i />
                    </button>
                  </td>
                  <td>
                    <div className="adm-order">
                      <button disabled={moving || i === 0} onClick={() => move(i, -1)} aria-label="Выше">↑</button>
                      <button disabled={moving || i === items.length - 1} onClick={() => move(i, 1)} aria-label="Ниже">↓</button>
                    </div>
                  </td>
                  <td className="adm-actions">
                    <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setEditing(it)}>Изменить</button>
                    <button className="adm-btn adm-btn--danger adm-btn--sm" disabled={busyId === it.id} onClick={() => remove(it)}>
                      Удалить
                    </button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr><td colSpan={cfg.price ? 6 : 5} className="adm-empty">Пока пусто. Нажмите «{cfg.add.replace('+ ', '')}».</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <SectionForm
          cfg={cfg}
          type={type}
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
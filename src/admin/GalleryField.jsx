import { useRef, useState } from 'react';
import { api } from './api.js';

const MAX = 8;

export default function GalleryField({ label = 'Дополнительные фото', value, onChange }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const list = Array.isArray(value) ? value : [];

  const pick = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;

    const room = MAX - list.length;
    if (room <= 0) {
      setError(`Не больше ${MAX} фото`);
      return;
    }

    setBusy(true);
    setError('');
    const added = [];
    try {
      for (const file of files.slice(0, room)) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
          setError('Пропущены файлы не в формате JPG, PNG или WebP');
          continue;
        }
        if (file.size > 5 * 1024 * 1024) {
          setError('Пропущены файлы больше 5 МБ');
          continue;
        }
        const d = await api.upload(file);
        added.push(d.path);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }

    if (added.length) onChange([...list, ...added]);
  };

  const remove = (i) => onChange(list.filter((_, n) => n !== i));

  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="adm-field">
      <label>{label}</label>

      <div className="adm-gal">
        {list.map((src, i) => (
          <div className="adm-gal__item" key={src}>
            <img src={src} alt="" />
            <div className="adm-gal__tools">
              <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Левее">‹</button>
              <button type="button" disabled={busy} onClick={() => remove(i)} aria-label="Удалить">✕</button>
              <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label="Правее">›</button>
            </div>
          </div>
        ))}

        {list.length < MAX && (
          <button type="button" className="adm-gal__add" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? '…' : '+ Фото'}
          </button>
        )}
      </div>

      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={pick} />
      <span className="adm-hint">До {MAX} фото. Порядок меняется стрелками. Главное фото загружается в поле выше.</span>
      {error && <span className="adm-field__err">{error}</span>}
    </div>
  );
}
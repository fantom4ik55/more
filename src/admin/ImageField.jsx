import { useRef, useState } from 'react';
import { api } from './api.js';

export default function ImageField({
  value,
  onChange,
  label = 'Фото',
  size,
  hint = 'JPG, PNG или WebP. Лучше вертикальное фото 4:5.',
  wide = false,
}) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError('Нужен файл JPG, PNG или WebP');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Файл больше 5 МБ');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const d = await api.upload(file, size);
      onChange(d.path);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-field">
      <label>{label}</label>
      <div className="adm-image">
        <div className={`adm-image__box ${wide ? 'is-wide' : ''}`}>
          {value ? <img src={value} alt="" /> : <span>Нет фото</span>}
        </div>
        <div className="adm-image__actions">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
          <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Загружаем…' : value ? 'Заменить' : 'Загрузить'}
          </button>
          {value && !busy && (
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onChange('')}>Убрать</button>
          )}
          <p className="adm-hint">{hint}</p>
        </div>
      </div>
      {error && <span className="adm-field__err">{error}</span>}
    </div>
  );
}
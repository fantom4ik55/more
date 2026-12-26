import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api.js';
import ImageField from './ImageField.jsx';

const MAX_MEDIA = 60;
const MB = 1024 * 1024;
const LINK_RE = /^https?:\/\/.*(youtube\.com|youtu\.be|rutube\.ru|vk\.com|vkvideo\.ru)/i;

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'видео';
  }
};

/* ───────── Список фото и видео ───────── */
function MediaManager({ value, onChange }) {
  const photoInput = useRef(null);
  const videoInput = useRef(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const list = Array.isArray(value) ? value : [];

  const addPhotos = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;

    const room = MAX_MEDIA - list.length;
    if (room <= 0) {
      setError(`Не больше ${MAX_MEDIA} фото и видео`);
      return;
    }

    setError('');
    setBusy('Загружаем фото…');
    const added = [];
    try {
      for (const file of files.slice(0, room)) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
          setError('Пропущены файлы не в формате JPG, PNG или WebP');
          continue;
        }
        if (file.size > 5 * MB) {
          setError('Пропущены фото больше 5 МБ');
          continue;
        }
        const d = await api.upload(file, 'hero');
        added.push({ type: 'image', src: d.path });
      }
    } catch (err) {
      setError(err.message);
    }
    setBusy('');
    if (added.length) onChange([...list, ...added]);
  };

  const addVideo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (list.length >= MAX_MEDIA) {
      setError(`Не больше ${MAX_MEDIA} фото и видео`);
      return;
    }
    if (!/^video\/(mp4|webm)$/.test(file.type)) {
      setError('Нужен файл MP4 или WebM');
      return;
    }
    if (file.size > 100 * MB) {
      setError('Файл больше 100 МБ. Сожмите видео или добавьте его ссылкой.');
      return;
    }

    setError('');
    setBusy(`Загружаем видео (${Math.max(1, Math.round(file.size / MB))} МБ). Не закрывайте страницу…`);
    try {
      const d = await api.uploadVideo(file);
      onChange([...list, { type: 'video', src: d.path }]);
    } catch (err) {
      setError(err.message);
    }
    setBusy('');
  };

  const addLink = () => {
    const u = link.trim();
    if (!LINK_RE.test(u)) {
      setError('Вставьте ссылку на видео из YouTube, RuTube или VK Видео');
      return;
    }
    if (list.length >= MAX_MEDIA) {
      setError(`Не больше ${MAX_MEDIA} фото и видео`);
      return;
    }
    onChange([...list, { type: 'embed', url: u }]);
    setLink('');
    setError('');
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
      <label>Фото и видео ({list.length} из {MAX_MEDIA})</label>

      <div className="adm-gal">
        {list.map((m, i) => (
          <div className="adm-gal__item" key={`${m.src || m.url}-${i}`}>
            {m.type === 'image' ? (
              <img src={m.src} alt="" />
            ) : (
              <div className="adm-gal__ph">
                {m.type === 'video' ? 'Видео' : 'Ссылка'}
                <small>{m.type === 'video' ? 'файл' : hostOf(m.url)}</small>
              </div>
            )}
            <div className="adm-gal__tools">
              <button type="button" disabled={!!busy || i === 0} onClick={() => move(i, -1)} aria-label="Левее">‹</button>
              <button type="button" disabled={!!busy} onClick={() => remove(i)} aria-label="Удалить">✕</button>
              <button type="button" disabled={!!busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label="Правее">›</button>
            </div>
          </div>
        ))}
      </div>

      <div className="adm-actionsrow">
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" disabled={!!busy} onClick={() => photoInput.current?.click()}>+ Фото</button>
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" disabled={!!busy} onClick={() => videoInput.current?.click()}>+ Видео файлом</button>
      </div>
      <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={addPhotos} />
      <input ref={videoInput} type="file" accept="video/mp4,video/webm" hidden onChange={addVideo} />

      <div className="adm-linkrow">
        <input
          className="adm-input"
          placeholder="Ссылка на видео (YouTube, RuTube, VK Видео)"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addLink();
            }
          }}
        />
        <button type="button" className="adm-btn adm-btn--ghost" disabled={!!busy} onClick={addLink}>Добавить</button>
      </div>

      {busy && <span className="adm-hint">{busy}</span>}
      {error && <span className="adm-field__err">{error}</span>}
      <span className="adm-hint">Видео файлом: MP4 или WebM до 100 МБ, если позволяет хостинг. Видео по ссылке на странице загружается только после нажатия посетителем.</span>
    </div>
  );
}

/* ───────── Форма ───────── */
function FairForm({ fair, onClose, onSaved, onExpire }) {
  const [f, setF] = useState({
    on: fair.on,
    title: fair.title,
    subtitle: fair.subtitle,
    cover: fair.cover,
    text: fair.text,
    media: fair.media,
  });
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

  const set = (k) => (e) => {
    setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;

    if (!f.title.trim()) {
      setErrors({ title: 'Введите название блока' });
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const res = await api.fairSave(f);
      onSaved(res.fair);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onExpire();
      setErrors(err.fields || {});
      setFormError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="adm-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="adm-drawer" onSubmit={submit} noValidate>
        <div className="adm-drawer__head">
          <h2>Блок «{f.title || 'Ярмарка'}»</h2>
          <button type="button" className="adm-x" onClick={onClose} aria-label="Закрыть">✕</button>
        </div>

        <div className="adm-drawer__body">
          <label className="adm-check adm-check--flat">
            <input type="checkbox" checked={f.on} onChange={set('on')} />
            <span>Показывать блок на главной странице</span>
          </label>

          <div className="adm-field">
            <label>Название (большая надпись на картинке)</label>
            <input className="adm-input" value={f.title} maxLength={60} onChange={set('title')} />
            {errors.title && <span className="adm-field__err">{errors.title}</span>}
          </div>

          <div className="adm-field">
            <label>Подпись под названием</label>
            <input className="adm-input" value={f.subtitle} maxLength={120} onChange={set('subtitle')} placeholder="Например: 14–15 июня, парк Горького" />
          </div>

          <ImageField
            label="Картинка на главной (во всю ширину)"
            value={f.cover}
            onChange={(v) => setF((s) => ({ ...s, cover: v }))}
            size="hero"
            wide
            hint="Горизонтальное фото от 2000 px по ширине. Без картинки покажется тёмный цветной фон."
          />
          {errors.cover && <span className="adm-field__err">{errors.cover}</span>}

          <div className="adm-field">
            <label>Текст на странице ярмарки</label>
            <textarea className="adm-input" rows={6} maxLength={3000} value={f.text} onChange={set('text')} />
            <span className="adm-hint">Абзацы через пустую строку. Заголовок: «## Заголовок», список: «- пункт».</span>
          </div>

          <MediaManager value={f.media} onChange={(m) => setF((s) => ({ ...s, media: m }))} />
          {errors.media && <span className="adm-field__err">{errors.media}</span>}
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

/* ───────── Карточка в разделе «Баннеры» ───────── */
export default function FairCard({ onExpire }) {
  const [fair, setFair] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  useEffect(() => {
    api
      .fair()
      .then((d) => setFair(d.fair))
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      const d = await api.fairToggle(!fair.on);
      setFair(d.fair);
      setError('');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  if (error && !fair) return <div className="adm-alert" role="alert">{error}</div>;
  if (!fair) return null;

  return (
    <div className="adm-card adm-fair">
      <div className="adm-fair__row">
        <div className="adm-fair__thumb">
          {fair.cover ? <img src={fair.cover} alt="" /> : <span>Нет картинки</span>}
        </div>

        <div className="adm-fair__info">
          <h2>Блок «{fair.title || 'Ярмарка'}» на главной</h2>
          <p className="adm-hint">
            Картинка во всю ширину между каруселью и бегущей строкой. По клику открывается страница /fair с фото и видео. Фото и видео: {fair.media.length}.
          </p>
          {error && <div className="adm-alert" role="alert">{error}</div>}

          <div className="adm-actionsrow">
            <button
              className={`adm-switch ${fair.on ? 'is-on' : ''}`}
              disabled={busy}
              onClick={toggle}
              aria-label={fair.on ? 'Скрыть блок с сайта' : 'Показать блок на сайте'}
            >
              <i />
            </button>
            <span className="adm-fair__state">{fair.on ? 'Показывается на сайте' : 'Скрыт'}</span>
            <button className="adm-btn adm-btn--sm" onClick={() => setEditing(true)}>Изменить</button>
            <a className="adm-link" href="/fair" target="_blank" rel="noreferrer">Открыть страницу</a>
          </div>
        </div>
      </div>

      {editing && (
        <FairForm
          fair={fair}
          onClose={() => setEditing(false)}
          onExpire={onExpire}
          onSaved={(d) => {
            setFair(d);
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
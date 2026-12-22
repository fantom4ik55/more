import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';
import { Plant, Planter } from '../components/Art.jsx';
import ImageField from './ImageField.jsx';
import { GRADIENT_PRESETS, makeBg, parseBg } from './sections.jsx';
import { cleanMoney, cleanInt, cleanHex, cleanDigits } from './inputs.js';
import GalleryField from './GalleryField.jsx';
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v);

function initialForm(cfg, item) {
  const f = {};
  cfg.fields.forEach((d) => {
    let v = item ? item[d.key] : cfg.defaults[d.key];
    if (d.type === 'money' || d.type === 'int' || d.type === 'stock') v = v == null || v === '' ? '' : String(v);
    else if (d.type === 'bool') v = Boolean(v);
    else if (d.type === 'gallery') v = Array.isArray(v) ? v : [];
    else if (v == null) v = '';
    f[d.key] = v;
  });
  return f;
}

export default function SectionForm({ cfg, type, item, onClose, onSaved, onExpire }) {
  const isNew = !item;
  const [f, setF] = useState(() => initialForm(cfg, item));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };
  const setVal = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const setWith = (k, fn) => (e) => {
    setF((s) => ({ ...s, [k]: fn(e.target.value) }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  // Закрытие по Esc и блокировка прокрутки страницы под окном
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

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const local = {};
    cfg.fields.forEach((d) => {
      const v = f[d.key];
      if (d.required && String(v).trim() === '') local[d.key] = 'Обязательное поле';
      if (d.type === 'money' && String(v).trim() !== '' && Number.isNaN(Number(String(v).replace(',', '.')))) {
        local[d.key] = 'Укажите сумму числом';
      }
      if (d.type === 'color' && !isHex(v)) local[d.key] = 'Цвет вида #4F7A5E';
    });
    setErrors(local);
    setFormError('');
    if (Object.keys(local).length) return;

    const payload = {};
    cfg.fields.forEach((d) => {
      const v = f[d.key];
      if (d.type === 'int') {
        if (v !== '') payload[d.key] = Number(v);
      } else if (d.type === 'stock') {
        payload[d.key] = v === '' ? null : Number(v);
      } else {
        payload[d.key] = v;
      }
    });

    setSaving(true);
    try {
      const res = isNew ? await api.create(type, payload) : await api.update(type, item.id, payload);
      onSaved(res.item);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onExpire();
      setErrors(err.fields || {});
      setFormError(err.message);
      setSaving(false);
    }
  };

  const renderField = (d) => {
    const err = errors[d.key];
    const hint = d.hint && !err ? <span className="adm-hint">{d.hint}</span> : null;
    const error = err ? <span className="adm-field__err">{err}</span> : null;

    switch (d.type) {
      case 'text':
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <input className="adm-input" value={f[d.key]} onChange={set(d.key)} maxLength={d.max} />
            {hint}{error}
          </div>
        );

      case 'textarea':
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <textarea className="adm-input" rows={d.rows || 3} value={f[d.key]} onChange={set(d.key)} maxLength={d.max} />
            {hint}{error}
          </div>
        );

      case 'money':
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <input className="adm-input" inputMode="decimal" value={f[d.key]} onChange={setWith(d.key, cleanMoney)} placeholder="0" />
            {hint}{error}
          </div>
        );

      case 'int':
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <input className="adm-input" inputMode="numeric" value={f[d.key]} onChange={setWith(d.key, cleanInt)} placeholder={d.placeholder} />
            {hint}{error}
          </div>
        );

      case 'select': {
        const has = d.options.some(([v]) => v === f[d.key]);
        const opts = has || !f[d.key] ? d.options : [...d.options, [f[d.key], f[d.key]]];
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <select className="adm-input" value={f[d.key]} onChange={set(d.key)}>
              {opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
            {hint}{error}
          </div>
        );
      }

      case 'color':
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <div className="adm-color">
              <input
                type="color"
                value={isHex(f[d.key]) ? f[d.key] : '#000000'}
                onChange={(e) => setVal(d.key)(e.target.value.toUpperCase())}
              />
              <input className="adm-input" value={f[d.key]} maxLength={7} onChange={setWith(d.key, cleanHex)} />
            </div>
            {hint}{error}
          </div>
        );

      case 'bool':
        return (
          <label className={`adm-check ${d.half ? '' : 'adm-check--flat'}`}>
            <input type="checkbox" checked={f[d.key]} onChange={set(d.key)} />
            <span>{d.label}</span>
          </label>
        );

      case 'shape': {
        const Art = d.art === 'planter' ? Planter : Plant;
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <div className="adm-shapes">
              {[0, 1, 2, 3].map((v) => (
                <button
                  type="button"
                  key={v}
                  className={`adm-shape ${Number(f[d.key]) === v ? 'is-on' : ''}`}
                  onClick={() => setVal(d.key)(v)}
                  aria-label={`Форма ${v + 1}`}
                >
                  <Art variant={v} color={f[d.artColor]} />
                </button>
              ))}
            </div>
            {hint}{error}
          </div>
        );
      }

      case 'image':
        return (
          <ImageField
            label={d.label}
            value={f[d.key]}
            onChange={setVal(d.key)}
            size={d.size}
            hint={d.hint}
            wide={d.wide}
          />
        );

      case 'gradient': {
        const [a, b] = parseBg(f[d.key]);
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <div className="adm-presets">
              {GRADIENT_PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.name}
                  className="adm-preset"
                  onClick={() => setF((s) => ({ ...s, [d.key]: makeBg(p.a, p.b), color: p.leaf }))}
                >
                  <i style={{ background: makeBg(p.a, p.b) }} />
                  {p.name}
                </button>
              ))}
            </div>
            <div className="adm-row">
              <div className="adm-field">
                <label>В центре</label>
                <input
                  type="color"
                  className="adm-colorbox"
                  value={a}
                  onChange={(e) => setVal(d.key)(makeBg(e.target.value.toUpperCase(), b))}
                />
              </div>
              <div className="adm-field">
                <label>По краям</label>
                <input
                  type="color"
                  className="adm-colorbox"
                  value={b}
                  onChange={(e) => setVal(d.key)(makeBg(a, e.target.value.toUpperCase()))}
                />
              </div>
            </div>
            {error}
          </div>
        );
      }
      case 'stock':
        return (
          <div className="adm-field">
            <label>{d.label}</label>
            <input className="adm-input" inputMode="numeric" value={f[d.key]} onChange={setWith(d.key, cleanDigits)} placeholder="Без учёта" />
            {hint}{error}
          </div>
        );
      case 'gallery':
        return <GalleryField label={d.label} value={f[d.key]} onChange={setVal(d.key)} />;
      default:
        return null;
    }
  };

  return (
    <div className="adm-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="adm-drawer" onSubmit={submit} noValidate>
        <div className="adm-drawer__head">
          <h2>{isNew ? cfg.newTitle : cfg.editTitle}</h2>
          <button type="button" className="adm-x" onClick={onClose} aria-label="Закрыть">✕</button>
        </div>

        <div className="adm-drawer__body">
          {cfg.preview(f)}

          <div className="adm-fields">
            {cfg.fields.map((d) => (
              <div key={d.key} className={d.half ? '' : 'is-full'}>
                {renderField(d)}
              </div>
            ))}
          </div>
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
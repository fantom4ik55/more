import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';
import { Plant } from '../components/Art.jsx';
import ImageField from './ImageField.jsx';
import { cleanMoney, cleanInt, cleanHex, cleanDigits } from './inputs.js';
import GalleryField from './GalleryField.jsx';

const EMPTY = {
  name: '',
  latin: '',
  category: '',
  price: '',
  old_price: '',
  badge: '',
  variant: 0,
  tone: '#E6ECE2',
  color: '#4F7A5E',
  image: '',
  description: '',
  specs: '',
  gallery: [],
  is_active: true,
  reservable: false,
  promo_ok: false,
  is_new: false,
  stock: '',
  sort_order: '',
};

const KEYS = Object.keys(EMPTY);

const toForm = (it) =>
  it
    ? {
        ...EMPTY,
        ...it,
        price: String(it.price),
        old_price: it.old_price == null ? '' : String(it.old_price),
        sort_order: String(it.sort_order),
        description: it.description || '',
        stock: it.stock == null ? '' : String(it.stock),
      }
    : { ...EMPTY };

function Field({ label, error, hint, children }) {
  return (
    <div className="adm-field">
      <label>{label}</label>
      {children}
      {hint && !error && <span className="adm-hint">{hint}</span>}
      {error && <span className="adm-field__err">{error}</span>}
    </div>
  );
}

function ColorField({ label, value, onChange }) {
  const valid = /^#[0-9a-f]{6}$/i.test(value);
  return (
    <Field label={label}>
      <div className="adm-color">
        <input type="color" value={valid ? value : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} />
        <input className="adm-input" value={value} maxLength={7} onChange={(e) => onChange(cleanHex(e.target.value))} />
      </div>
    </Field>
  );
}

export default function ProductForm({ item, categories, onClose, onSaved, onExpire }) {
  const isNew = !item;
  const [f, setF] = useState(() => toForm(item));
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
    if (!f.name.trim()) local.name = 'Введите название';
    const price = String(f.price).replace(',', '.');
    if (price === '' || Number.isNaN(Number(price))) local.price = 'Укажите цену';
    setErrors(local);
    setFormError('');
    if (Object.keys(local).length) return;

    const payload = {};
    KEYS.forEach((k) => {
      payload[k] = f[k];
    });
    payload.old_price = f.old_price === '' ? null : f.old_price;
    payload.stock = f.stock === '' ? null : Number(f.stock);
    if (f.sort_order === '') delete payload.sort_order;
    else payload.sort_order = Number(f.sort_order);

    setSaving(true);
    try {
      const res = isNew ? await api.create('products', payload) : await api.update('products', item.id, payload);
      onSaved(res.item);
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
          <h2>{isNew ? 'Новый товар' : 'Редактирование'}</h2>
          <button type="button" className="adm-x" onClick={onClose} aria-label="Закрыть">✕</button>
        </div>

        <div className="adm-drawer__body">
          <div className="adm-preview" style={{ background: f.tone }}>
            {f.image ? <img src={f.image} alt="" /> : <Plant variant={Number(f.variant)} color={f.color} />}
          </div>

          <Field label="Название" error={errors.name}>
            <input className="adm-input" value={f.name} onChange={set('name')} maxLength={160} autoFocus={isNew} />
          </Field>

          <div className="adm-row">
            <Field label="Высота" error={errors.latin}>
              <input className="adm-input" value={f.latin} onChange={set('latin')} maxLength={160} />
            </Field>
            <Field label="Категория" error={errors.category}>
              <input className="adm-input" list="adm-cats" value={f.category} onChange={set('category')} maxLength={80} />
              <datalist id="adm-cats">
                {categories.map((c) => <option key={c} value={c} />)}
              </datalist>
            </Field>
          </div>

          <div className="adm-row">
            <Field label="Цена, ₽" error={errors.price}>
              <input className="adm-input" inputMode="decimal" value={f.price} onChange={setWith('price', cleanMoney)} placeholder="38" />
            </Field>
            <Field label="Старая цена, ₽" error={errors.old_price} hint="Если есть скидка">
              <input className="adm-input" inputMode="decimal" value={f.old_price} onChange={setWith('old_price', cleanMoney)} />
            </Field>
          </div>
          <Field label="Остаток на складе, шт." error={errors.stock} hint="Пусто = без учёта. 0 = нет в наличии. Уменьшается при заказах">
            <input className="adm-input" inputMode="numeric" value={f.stock} onChange={setWith('stock', cleanDigits)} placeholder="Без учёта" />
          </Field>
          <Field label="Бейдж на карточке" error={errors.badge} hint="Например: Новинка, Хит, −15%">
            <input className="adm-input" value={f.badge} onChange={set('badge')} maxLength={40} />
          </Field>

          <ImageField label="Главное фото" value={f.image} onChange={setVal('image')} />
          <GalleryField label="Дополнительные фото" value={f.gallery} onChange={setVal('gallery')} />

          <Field label="Форма иллюстрации" hint="Используется, пока нет фото">
            <div className="adm-shapes">
              {[0, 1, 2, 3].map((v) => (
                <button
                  type="button"
                  key={v}
                  className={`adm-shape ${Number(f.variant) === v ? 'is-on' : ''}`}
                  onClick={() => setVal('variant')(v)}
                  aria-label={`Форма ${v + 1}`}
                >
                  <Plant variant={v} color={f.color} />
                </button>
              ))}
            </div>
          </Field>

          <div className="adm-row">
            <ColorField label="Цвет фона карточки" value={f.tone} onChange={setVal('tone')} />
            <ColorField label="Цвет листьев" value={f.color} onChange={setVal('color')} />
          </div>

          <Field label="Описание" error={errors.description} hint="Абзацы через пустую строку. Заголовок: «## Заголовок», список: «- пункт»">
            <textarea className="adm-input" rows={6} value={f.description} onChange={set('description')} maxLength={2000} />
          </Field>

          <Field label="Характеристики" error={errors.specs} hint="По одной на строку: «Название: значение». Например: «Свет: яркий рассеянный»">
            <textarea className="adm-input" rows={5} value={f.specs} onChange={set('specs')} maxLength={2000} />
          </Field>

          <div className="adm-row">
            <Field label="Порядок" error={errors.sort_order} hint="Меньше число, выше в списке">
              <input className="adm-input" inputMode="numeric" value={f.sort_order} onChange={setWith('sort_order', cleanInt)} placeholder="Авто" />
            </Field>
            <label className="adm-check">
              <input type="checkbox" checked={f.is_active} onChange={set('is_active')} />
              <span>Показывать на сайте</span>
            </label>
            <label className="adm-check adm-check--flat">
              <input type="checkbox" checked={f.reservable} onChange={set('reservable')} />
              <span>Только по брони (эксклюзив): вместо корзины кнопка «Забронировать»</span>
            </label>
            <label className="adm-check adm-check--flat">
              <input type="checkbox" checked={f.promo_ok} onChange={set('promo_ok')} />
              <span>Промокоды действуют на этот товар (без галочки скидка на него не применяется)</span>
            </label>
            <label className="adm-check adm-check--flat">
              <input type="checkbox" checked={f.is_new} onChange={set('is_new')} />
              <span>Новинка: попадёт в блок «Новинки» на главной, через 7 дней отметка снимется сама</span>
            </label>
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
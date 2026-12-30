import { Plant, Planter, Bottle } from '../components/Art.jsx';
import { rub } from '../lib/currency.js';

export const makeBg = (a, b) => `radial-gradient(ellipse at 72% 40%, ${a} 0%, ${b} 72%)`;

export const parseBg = (bg) => {
  const m = String(bg || '').match(/#[0-9a-fA-F]{6}/g);
  return m && m.length >= 2 ? [m[0].toUpperCase(), m[1].toUpperCase()] : ['#3F6350', '#15221B'];
};

export const GRADIENT_PRESETS = [
  { name: 'Лес', a: '#3F6350', b: '#15221B', leaf: '#8DB89C' },
  { name: 'Земля', a: '#5C4A2F', b: '#1B140B', leaf: '#B9C47E' },
  { name: 'Море', a: '#2F5A57', b: '#101D1D', leaf: '#86C3B5' },
  { name: 'Вечер', a: '#5A3D4B', b: '#1A1016', leaf: '#E3A78C' },
];

export const HREF_OPTIONS = [
  ['/catalog', 'В каталог'],
  ['/catalog?type=plant', 'Все растения'],
  ['/catalog?type=planter', 'Все кашпо'],
  ['/catalog?type=care', 'Все средства ухода'],
  ['#plants', 'К подборке растений на главной'],
  ['#planters', 'К блоку кашпо на главной'],
  ['#fertilizers', 'К блоку ухода на главной'],
  ['/cart', 'В корзину'],
];

const money = rub;

function BannerPreview({ f, compact = false }) {
  const style = f.image
    ? { background: `linear-gradient(90deg, rgba(0,0,0,.5), rgba(0,0,0,.1)), url(${f.image}) center/cover` }
    : { background: f.bg || '#15221B' };

  return (
    <div className={`adm-banner ${compact ? 'is-compact' : ''}`} style={style}>
      {!f.image && (
        <div className="adm-banner__art">
          <Plant variant={Number(f.variant) || 0} color={f.color} pot="#DDE5D6" />
        </div>
      )}
      {!compact && (
        <div className="adm-banner__text">
          <span>{f.eyebrow}</span>
          <strong>{f.title || 'Заголовок'}</strong>
          <em>{f.em}</em>
        </div>
      )}
    </div>
  );
}

const tail = [
  { key: 'sort_order', label: 'Порядок', type: 'int', half: true, placeholder: 'Авто', hint: 'Меньше число, выше в списке' },
  { key: 'is_active', label: 'Показывать на сайте', type: 'bool', half: true },
];

export const SECTIONS = {
  banners: {
    label: 'Баннеры',
    title: 'Баннеры слайдера',
    hint: 'Крупные слайды вверху главной страницы. Оптимально 3–5 штук.',
    add: '+ Добавить баннер',
    newTitle: 'Новый баннер',
    editTitle: 'Редактирование баннера',
    price: false,
    defaults: {
      eyebrow: '',
      title: '',
      em: '',
      body: '',
      button: 'Смотреть',
      href: '#plants',
      variant: 0,
      color: '#8DB89C',
      bg: makeBg('#3F6350', '#15221B'),
      image: '',
      is_active: true,
      sort_order: '',
    },
    fields: [
      { key: 'eyebrow', label: 'Надпись над заголовком', type: 'text', max: 80 },
      { key: 'title', label: 'Заголовок', type: 'text', max: 160, required: true, half: true },
      { key: 'em', label: 'Продолжение заголовка', type: 'text', max: 160, half: true, hint: 'Второй строкой, цветная' },
      { key: 'body', label: 'Текст', type: 'textarea', max: 600, rows: 3 },
      { key: 'button', label: 'Текст кнопки', type: 'text', max: 60, half: true },
      { key: 'href', label: 'Куда ведёт кнопка', type: 'select', options: HREF_OPTIONS, half: true },
      {
        key: 'image',
        label: 'Фоновое фото',
        type: 'image',
        size: 'hero',
        wide: true,
        hint: 'Необязательно. Горизонтальное, от 2000 px по ширине. Без фото покажется цветной фон с растением.',
      },
      { key: 'bg', label: 'Цвет фона (если нет фото)', type: 'gradient' },
      { key: 'variant', label: 'Форма растения', type: 'shape', art: 'plant', artColor: 'color' },
      { key: 'color', label: 'Цвет листьев', type: 'color', half: true },
      ...tail,
    ],
    rowTitle: (it) => `${it.title}${it.em ? ` ${it.em}` : ''}`,
    rowSub: (it) => it.eyebrow,
    thumb: (it) => (
      <div className="adm-thumb adm-thumb--wide">
        <BannerPreview f={it} compact />
      </div>
    ),
    preview: (f) => <BannerPreview f={f} />,
  },

  planters: {
    label: 'Кашпо',
    title: 'Кашпо',
    hint: 'Блок «Кашпо» на главной странице.',
    add: '+ Добавить кашпо',
    newTitle: 'Новое кашпо',
    editTitle: 'Редактирование кашпо',
    price: true,
    defaults: {
      name: '',
      material: '',
      size: '',
      price: '',
      tone: '#EEE7DA',
      color: '#D9CFB8',
      variant: 0,
      image: '',
      is_active: true,
      sort_order: '',
    },
    fields: [
      { key: 'name', label: 'Название', type: 'text', max: 160, required: true },
      { key: 'material', label: 'Материал', type: 'text', max: 120, half: true },
      { key: 'size', label: 'Размер', type: 'text', max: 40, half: true, hint: 'Например: 18 см' },
      { key: 'price', label: 'Цена, ₽', type: 'money', required: true, half: true },
      { key: 'image', label: 'Фото', type: 'image', hint: 'JPG, PNG или WebP. Лучше квадратное фото.' },
      { key: 'variant', label: 'Форма иллюстрации', type: 'shape', art: 'planter', artColor: 'color', hint: 'Используется, пока нет фото' },
      { key: 'tone', label: 'Цвет фона карточки', type: 'color', half: true },
      { key: 'color', label: 'Цвет кашпо', type: 'color', half: true },
      { key: 'description', label: 'Описание', type: 'textarea', max: 2000, rows: 6, hint: 'Абзацы через пустую строку. Заголовок: «## Заголовок», список: «- пункт»' },
      { key: 'specs', label: 'Характеристики', type: 'textarea', max: 2000, rows: 5, hint: 'По одной на строку: «Название: значение»' },
      { key: 'gallery', label: 'Дополнительные фото', type: 'gallery' },
      { key: 'reservable', label: 'Только по брони (эксклюзив)', type: 'bool' },
      { key: 'promo_ok', label: 'Промокоды действуют на этот товар', type: 'bool' },
      { key: 'is_new', label: 'Новинка: блок «Новинки» на главной, через 7 дней снимется сама', type: 'bool' },
      { key: 'stock', label: 'Остаток на складе, шт.', type: 'stock', half: true, hint: 'Пусто = без учёта. 0 = нет в наличии' },
      ...tail,
    ],
    rowTitle: (it) => it.name,
    rowSub: (it) =>
      [it.material, it.size, it.reservable ? 'только по брони' : '', it.is_new ? 'новинка' : '', it.stock == null ? '' : it.stock === 0 ? 'нет в наличии' : `остаток ${it.stock}`]
        .filter(Boolean)
        .join(' · '),
    thumb: (it) => (
      <div className="adm-thumb" style={{ background: it.tone }}>
        {it.image ? <img src={it.image} alt="" /> : <Planter variant={it.variant} color={it.color} />}
      </div>
    ),
    preview: (f) => (
      <div className="adm-preview" style={{ background: f.tone }}>
        {f.image ? <img src={f.image} alt="" /> : <Planter variant={Number(f.variant) || 0} color={f.color} />}
      </div>
    ),
  },

  fertilizers: {
    label: 'Удобрения',
    title: 'Удобрения и уход',
    hint: 'Блок «Уход» на главной странице.',
    add: '+ Добавить средство',
    newTitle: 'Новое средство',
    editTitle: 'Редактирование средства',
    price: true,
    defaults: {
      name: '',
      note: '',
      volume: '',
      price: '',
      tone: '#E6ECE2',
      color: '#2E4638',
      is_active: true,
      sort_order: '',
    },
    fields: [
      { key: 'name', label: 'Название', type: 'text', max: 160, required: true },
      { key: 'note', label: 'Краткое описание', type: 'text', max: 255 },
      { key: 'volume', label: 'Объём', type: 'text', max: 40, half: true, hint: 'Например: 500 мл' },
      { key: 'price', label: 'Цена, ₽', type: 'money', required: true, half: true },
      { key: 'tone', label: 'Цвет фона карточки', type: 'color', half: true },
      { key: 'color', label: 'Цвет флакона', type: 'color', half: true },
      { key: 'image', label: 'Главное фото', type: 'image', hint: 'Необязательно. Показывается вместо иллюстрации флакона.' },
      { key: 'description', label: 'Описание', type: 'textarea', max: 2000, rows: 6, hint: 'Абзацы через пустую строку. Заголовок: «## Заголовок», список: «- пункт»' },
      { key: 'specs', label: 'Характеристики', type: 'textarea', max: 2000, rows: 5, hint: 'По одной на строку: «Название: значение»' },
      { key: 'gallery', label: 'Дополнительные фото', type: 'gallery' },
      { key: 'reservable', label: 'Только по брони (эксклюзив)', type: 'bool' },
      { key: 'promo_ok', label: 'Промокоды действуют на этот товар', type: 'bool' },
      { key: 'is_new', label: 'Новинка: блок «Новинки» на главной, через 7 дней снимется сама', type: 'bool' },
      { key: 'stock', label: 'Остаток на складе, шт.', type: 'stock', half: true, hint: 'Пусто = без учёта. 0 = нет в наличии' },
      ...tail,
    ],
    rowTitle: (it) => it.name,
    rowSub: (it) =>
      [it.note, it.volume,  it.is_new ? 'новинка' : '', it.stock == null ? '' : it.stock === 0 ? 'нет в наличии' : `остаток ${it.stock}`]
        .filter(Boolean)
        .join(' · '),
    thumb: (it) => (
      <div className="adm-thumb" style={{ background: it.tone }}>
        {it.image ? <img src={it.image} alt="" /> : <Bottle color={it.color} />}
      </div>
    ),
    preview: (f) => (
      <div className="adm-preview" style={{ background: f.tone }}>
        {f.image ? <img src={f.image} alt="" /> : <Bottle color={f.color} />}
      </div>
    ),
  },
};

export { money };
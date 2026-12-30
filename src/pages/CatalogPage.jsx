import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { getLenis } from '../lib/scroll.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import { normalizeCatalog, discount } from '../lib/items.js';
import { buildIndex, search } from '../lib/search.js';
import { plural } from '../lib/cart.js';
import { BRAND } from '../lib/brand.js';
import usePageMeta from '../hooks/usePageMeta.js';
import Title from '../components/Title.jsx';
import CatalogCard from '../components/CatalogCard.jsx';
import { CloseIcon, SearchIcon } from '../components/Icons.jsx';

const TYPES = [['all', 'Всё'], ['plant', 'Растения'], ['planter', 'Кашпо'], ['care', 'Уход']];
const SORTS = [
  ['default', 'Рекомендуемые'],
  ['price-asc', 'Сначала дешёвые'],
  ['price-desc', 'Сначала дорогие'],
  ['name', 'По названию'],
  ['sale', 'Сначала со скидкой'],
];

const num = (s) => {
  const n = parseFloat(String(s).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export default function CatalogPage() {
  usePageMeta(`Вся коллекция · ${BRAND}`, 'Растения, кашпо и средства для ухода. Выбирайте по категории и цене, оплата при получении.');

  const { products, planters, fertilizers } = useCatalog();
  const [sp, setSp] = useSearchParams();
  const root = useRef(null);
  const [open, setOpen] = useState(false);

  const all = useMemo(() => normalizeCatalog({ products, planters, fertilizers }), [products, planters, fertilizers]);
  const index = useMemo(() => buildIndex({ products, planters, fertilizers }), [products, planters, fertilizers]);

  // Все фильтры живут в адресе страницы: ссылкой можно поделиться
  const typeParam = sp.get('type') || 'all';
  const type = TYPES.some(([v]) => v === typeParam) ? typeParam : 'all';
  const sortParam = sp.get('sort') || 'default';
  const sort = SORTS.some(([v]) => v === sortParam) ? sortParam : 'default';
  const groups = sp.getAll('g');
  const min = sp.get('min') || '';
  const max = sp.get('max') || '';
  const sale = sp.get('sale') === '1';
  const instock = sp.get('instock') === '1';
  const onlyNew = sp.get('new') === '1';
  const q = sp.get('q') || '';

  const update = (patch) => {
    const next = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => {
      next.delete(k);
      if (Array.isArray(v)) v.forEach((x) => next.append(k, x));
      else if (v === true) next.set(k, '1');
      else if (v !== '' && v !== false && v != null) next.set(k, String(v));
    });
    setSp(next, { replace: true });
  };

  const typeList = useMemo(() => (type === 'all' ? all : all.filter((i) => i.kind === type)), [all, type]);

  const groupList = useMemo(() => {
    if (type !== 'plant' && type !== 'planter') return [];
    const m = new Map();
    typeList.forEach((i) => m.set(i.group, (m.get(i.group) || 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'));
  }, [typeList, type]);

  const activeGroups = groups.filter((g) => groupList.some(([x]) => x === g));

  const bounds = useMemo(() => {
    const p = typeList.map((i) => i.price);
    return p.length ? [Math.floor(Math.min(...p)), Math.ceil(Math.max(...p))] : [0, 0];
  }, [typeList]);

  const results = useMemo(() => {
    let list = typeList;

    if (activeGroups.length) list = list.filter((i) => activeGroups.includes(i.group));

    const lo = num(min);
    const hi = num(max);
    if (lo !== null) list = list.filter((i) => i.price >= lo);
    if (hi !== null) list = list.filter((i) => i.price <= hi);
    if (sale) list = list.filter((i) => discount(i) > 0);
    if (instock) list = list.filter((i) => i.stock !== 0);
    if (onlyNew) list = list.filter((i) => i.raw.isNew);
    let rank = null;
    if (q.trim()) {
      rank = new Map(search(index, q, 500).items.map((it, n) => [it.key, n]));
      list = list.filter((i) => rank.has(i.key));
    }

    const out = [...list];
    if (sort === 'price-asc') out.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') out.sort((a, b) => b.price - a.price);
    else if (sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    else if (sort === 'sale') out.sort((a, b) => discount(b) - discount(a));
    else if (rank) out.sort((a, b) => rank.get(a.key) - rank.get(b.key));

    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeList, activeGroups.join('|'), min, max, sale, instock,onlyNew, q, sort, index]);

  const activeCount =
    Number(type !== 'all') + activeGroups.length + Number(min !== '') + Number(max !== '') + Number(sale) + Number(instock) + Number(onlyNew) + Number(q.trim() !== '');

  // Появление страницы
  useGSAP(
    () => {
      gsap.from('.line__inner', { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.3, ease: 'expo.out', stagger: 0.1 });
      gsap.from('.js-in', { y: 20, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.08, delay: 0.2 });
    },
    { scope: root }
  );

  // Мобильная панель фильтров: блокируем прокрутку страницы, закрываем по Esc
  useEffect(() => {
    if (!open) return;
    const lenis = getLenis();
    lenis?.stop();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      lenis?.start();
    };
  }, [open]);

  const toggleGroup = (g) =>
    update({ g: activeGroups.includes(g) ? activeGroups.filter((x) => x !== g) : [...activeGroups, g] });

  const digits = (v) => v.replace(/\D/g, '').slice(0, 5);
  const gridKey = `${type}|${activeGroups.join(',')}|${sale}|${sort}`;

  return (
    <section className="catpage" ref={root}>
      <div className="container">
        <span className="eyebrow js-in">Каталог</span>
        <Title as="h1" className="info__title" lines={['Вся', { em: 'коллекция' }]} />

        <div className="cat__tabs js-in" role="tablist" aria-label="Тип товара">
          {TYPES.map(([v, label]) => (
            <button
              key={v}
              role="tab"
              aria-selected={type === v}
              className={`cat__tab ${type === v ? 'is-on' : ''}`}
              onClick={() => update({ type: v === 'all' ? '' : v, g: [] })}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="cat__layout">
          <aside className={`cat__aside ${open ? 'is-open' : ''}`} data-lenis-prevent>
            <div className="cat__asidehead">
              <h2>Фильтры</h2>
              <button className="cat__close" onClick={() => setOpen(false)} aria-label="Закрыть"><CloseIcon /></button>
            </div>

            {groupList.length > 0 && (
              <div className="fgroup">
                <h3>{type === 'plant' ? 'Категория' : 'Материал'}</h3>
                {groupList.map(([g, c]) => (
                  <label className="fopt" key={g}>
                    <input type="checkbox" checked={activeGroups.includes(g)} onChange={() => toggleGroup(g)} />
                    <span>{g}</span>
                    <em>{c}</em>
                  </label>
                ))}
              </div>
            )}

            <div className="fgroup">
              <h3>Цена, ₽</h3>
              <div className="fprice">
                <input
                  className="finput"
                  inputMode="numeric"
                  placeholder={`от ${bounds[0]}`}
                  value={min}
                  onChange={(e) => update({ min: digits(e.target.value) })}
                  aria-label="Цена от"
                />
                <input
                  className="finput"
                  inputMode="numeric"
                  placeholder={`до ${bounds[1]}`}
                  value={max}
                  onChange={(e) => update({ max: digits(e.target.value) })}
                  aria-label="Цена до"
                />
              </div>
            </div>

            <label className="fopt">
              <input type="checkbox" checked={sale} onChange={(e) => update({ sale: e.target.checked })} />
              <span>Только со скидкой</span>
            </label>
            <label className="fopt">
              <input type="checkbox" checked={instock} onChange={(e) => update({ instock: e.target.checked })} />
              <span>Только в наличии</span>
            </label>
            <label className="fopt">
              <input type="checkbox" checked={onlyNew} onChange={(e) => update({ new: e.target.checked })} />
              <span>Только новинки</span>
            </label>
            {activeCount > 0 && (
              <button className="cat__reset" onClick={() => setSp({}, { replace: true })}>Сбросить фильтры</button>
            )}

            <button className="btn cat__apply" onClick={() => setOpen(false)}>Показать: {results.length}</button>
          </aside>

          {open && <div className="cat__backdrop" onClick={() => setOpen(false)} />}

          <div className="cat__main">
            <div className="cat__bar js-in">
              <button className="cat__filterbtn" onClick={() => setOpen(true)}>
                Фильтры{activeCount > 0 ? ` · ${activeCount}` : ''}
              </button>

              <div className="cat__search">
                <SearchIcon />
                <input
                  className="finput"
                  type="search"
                  placeholder="Поиск по каталогу"
                  value={q}
                  onChange={(e) => update({ q: e.target.value })}
                  aria-label="Поиск по каталогу"
                />
              </div>

              <div className="cat__sort">
                <select
                  className="finput"
                  value={sort}
                  onChange={(e) => update({ sort: e.target.value === 'default' ? '' : e.target.value })}
                  aria-label="Сортировка"
                >
                  {SORTS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
              </div>
            </div>

            <p className="cat__count" aria-live="polite">
              {results.length} {plural(results.length, ['товар', 'товара', 'товаров'])}
            </p>

            {results.length > 0 ? (
              <div className="cat__grid" key={gridKey}>
                {results.map((it, i) => <CatalogCard key={it.key} item={it} index={i} />)}
              </div>
            ) : (
              <div className="cat__empty">
                <strong>Ничего не нашли</strong>
                <p>Попробуйте убрать часть фильтров или изменить запрос.</p>
                {activeCount > 0 && <button className="cat__reset" onClick={() => setSp({}, { replace: true })}>Сбросить фильтры</button>}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
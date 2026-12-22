import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCatalog } from '../context/CatalogContext.jsx';
import useAddToCart from '../hooks/useAddToCart.js';
import { getLenis } from '../lib/scroll.js'; 
import { buildIndex, search, norm, KIND_LABEL } from '../lib/search.js';
import { itemPath, fmtPrice } from '../lib/items.js';
import Thumb from './Thumb.jsx';
import { SearchIcon, CloseIcon, PlusIcon } from './Icons.jsx'; 

const price = fmtPrice;
 
// Выделяет начало слова, которое совпало с запросом
function Hl({ text, tokens }) {
  return String(text)
    .split(/(\s+)/)
    .map((part, i) => {
      const np = norm(part);
      if (np.length !== part.length) return part;

      const t = tokens.filter((x) => np.startsWith(x)).sort((a, b) => b.length - a.length)[0];
      if (!t) return part;

      return (
        <span key={i}>
          <mark>{part.slice(0, t.length)}</mark>
          {part.slice(t.length)}
        </span>
      );
    });
}

function SearchPanel({ onClose }) {
  const { products, planters, fertilizers } = useCatalog(); 
  const navigate = useNavigate();
  const addToCart = useAddToCart();

  const inputRef = useRef(null);
  const listRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [added, setAdded] = useState(null);

  const index = useMemo(() => buildIndex({ products, planters, fertilizers }), [products, planters, fertilizers]);
  const { items, tokens, fixed } = useMemo(() => search(index, q), [index, q]);

  const chips = useMemo(
    () => [...new Set(products.map((p) => p.category).filter(Boolean))].slice(0, 5).concat(['Кашпо', 'Удобрения']),
    [products]
  );

  // Фокус в поле, блокировка прокрутки страницы, закрытие по Esc
  useEffect(() => {
    inputRef.current?.focus();
    const lenis = getLenis();
    lenis?.stop();
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      lenis?.start();
    };
  }, []);

  // Выбранная строка всегда видна
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, items]);

    const go = (it) => {
      onClose();
      navigate(itemPath(it.kind, it.id));
    };

  const quickAdd = (e, it) => {
    e.stopPropagation();
    addToCart(it.kind, it.raw, e);
    setAdded(it.key);
    setTimeout(() => setAdded((k) => (k === it.key ? null : k)), 1400);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, Math.max(items.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[active]) go(items[active]);
    }
  };

  const hasQuery = q.trim() !== '';

  return (
    <div
      className="search"
      role="dialog"
      aria-modal="true"
      aria-label="Поиск по каталогу"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="search__panel">
        <div className="search__bar">
          <SearchIcon />
          <input
            ref={inputRef}
            className="search__input"
            type="text"
            value={q}
            placeholder="Что вы ищете?"
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls="search-list"
            aria-activedescendant={items[active] ? `sr-${items[active].key}` : undefined}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          {q && (
            <button
              className="search__clear"
              aria-label="Очистить"
              onClick={() => {
                setQ('');
                setActive(0);
                inputRef.current?.focus();
              }}
            >
              <CloseIcon />
            </button>
          )}
          <button className="search__esc" onClick={onClose} aria-label="Закрыть поиск">Esc</button>
        </div>

        <div className="search__body" data-lenis-prevent ref={listRef}>
          {!hasQuery && (
            <div className="search__start">
              <p>Популярные запросы</p>
              <div className="search__chips">
                {chips.map((c) => (
                  <button
                    key={c}
                    className="schip"
                    onClick={() => {
                      setQ(c);
                      setActive(0);
                      inputRef.current?.focus();
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {hasQuery && fixed && items.length > 0 && (
            <p className="search__note">Показаны результаты для «{fixed}»</p>
          )}

          {hasQuery && items.length === 0 && (
            <div className="search__empty">
              <strong>Ничего не нашли</strong>
              <p>Попробуйте начало названия, например «мон» или «кашп».</p>
            </div>
          )}

          {items.length > 0 && (
            <ul id="search-list" role="listbox">
              {items.map((it, i) => (
                <li
                  key={it.key}
                  id={`sr-${it.key}`}
                  role="option"
                  aria-selected={i === active}
                  className={`sres ${i === active ? 'is-active' : ''}`}
                  onMouseMove={() => active !== i && setActive(i)}
                  onClick={() => go(it)}
                >
                  <div className="sres__thumb" style={{ background: it.thumb.tone }}>
                    <Thumb item={it.thumb} />
                  </div>

                  <div className="sres__text">
                    <strong><Hl text={it.title} tokens={tokens} /></strong>
                    <span>{it.sub}</span>
                  </div>

                  <div className="sres__meta">
                    <span className="chip">{KIND_LABEL[it.kind]}</span>
                    <b>{price(it.price)}</b>
                  </div>

                  {it.raw.reservable ? (
                    <span className="sres__rsv">Бронь</span>
                  ) : typeof it.raw.stock === 'number' && it.raw.stock < 1 ? (
                    <span className="sres__rsv">Нет</span>
                  ) : (
                    <button
                      className={`sres__add ${added === it.key ? 'is-done' : ''}`}
                      onClick={(e) => quickAdd(e, it)}
                      aria-label={`Добавить в корзину: ${it.title}`}
                    >
                      {added === it.key ? '✓' : <PlusIcon />}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="search__foot">
          <span>↑ ↓ выбрать</span>
          <span>Enter открыть</span>
          <span>Esc закрыть</span>
        </div>
      </div>
    </div>
  );
}

export default function SearchOverlay({ open, onClose }) {
  if (!open) return null;
  return <SearchPanel onClose={onClose} />;
}
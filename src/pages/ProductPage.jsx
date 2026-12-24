import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { getLenis } from '../lib/scroll.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useReservedKey } from '../context/ReserveContext.jsx';
import { toCartItem, flyToCart } from '../lib/cart.js';
import { normalizeCatalog, fmtPrice, discount, KIND_LABEL_ONE, KIND_LABEL_PL } from '../lib/items.js';
import { BRAND } from '../lib/brand.js';
import usePageMeta from '../hooks/usePageMeta.js';
import Thumb from '../components/Thumb.jsx';
import RichText from '../components/RichText.jsx';
import CatalogCard from '../components/CatalogCard.jsx';
import FavButton from '../components/FavButton.jsx';
import Comments from '../components/Comments.jsx';
import ReserveButton, { ReserveRibbon } from '../components/ReserveButton.jsx';
import { StockRibbon, isSoldOut } from '../components/StockBadge.jsx';
import { ArrowIcon, PlusIcon, MinusIcon, CloseIcon } from '../components/Icons.jsx';

const plain = (text, n) => {
  const s = String(text).replace(/^(##\s+|-\s+)/gm, '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};

/* ───────── Галерея ───────── */
function Gallery({ item }) {
  const imgs = item.images;
  const many = imgs.length > 1;
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const touch = useRef(null);
  const reserved = useReservedKey(item.key, item.raw.reservable);

  const go = (d) => setI((x) => (x + d + imgs.length) % imgs.length);

  // В увеличенном режиме: клавиши ← → Esc и блокировка прокрутки страницы
  useEffect(() => {
    if (!zoom) return undefined;
    const lenis = getLenis();
    lenis?.stop();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') setZoom(false);
      else if (e.key === 'ArrowLeft' && many) go(-1);
      else if (e.key === 'ArrowRight' && many) go(1);
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      lenis?.start();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, many, imgs.length]);

  const onTouchEnd = (e) => {
    if (touch.current == null || !many) return;
    const dx = e.changedTouches[0].clientX - touch.current;
    touch.current = null;
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
  };

  return (
    <div className="pgal">
      <div
        className="pgal__stage"
        style={{ background: item.tone }}
        onTouchStart={(e) => {
          touch.current = e.touches[0].clientX;
        }}
        onTouchEnd={onTouchEnd}
      >
        {imgs.length > 0 ? (
          <button className="pgal__zoom" onClick={() => setZoom(true)} aria-label="Увеличить фото">
            <img src={imgs[i]} alt={`${item.name}, фото ${i + 1}`} />
          </button>
        ) : (
          <div className="pgal__art"><Thumb item={item.thumb} /></div>
        )}

        {item.badge && <span className="card__badge">{item.badge}</span>}
        <ReserveRibbon k={item.key} on={Boolean(item.raw.reservable)} />
        <StockRibbon stock={item.stock} hide={reserved} />
        <FavButton k={item.key} name={item.name} className="fav--stage" />

        {many && (
          <>
            <button className="pgal__nav pgal__nav--prev" onClick={() => go(-1)} aria-label="Предыдущее фото"><ArrowIcon dir="left" /></button>
            <button className="pgal__nav pgal__nav--next" onClick={() => go(1)} aria-label="Следующее фото"><ArrowIcon /></button>
            <span className="pgal__count">{i + 1} / {imgs.length}</span>
          </>
        )}
      </div>

      {many && (
        <div className="pgal__thumbs">
          {imgs.map((src, n) => (
            <button key={src} className={n === i ? 'is-on' : ''} onClick={() => setI(n)} aria-label={`Фото ${n + 1}`}>
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {zoom &&
        createPortal(
          <div
            className="lbox"
            role="dialog"
            aria-modal="true"
            aria-label="Просмотр фото"
            onClick={(e) => e.target === e.currentTarget && setZoom(false)}
          >
            <button className="lbox__close" onClick={() => setZoom(false)} aria-label="Закрыть"><CloseIcon /></button>
            {many && <button className="lbox__nav lbox__nav--prev" onClick={() => go(-1)} aria-label="Предыдущее фото"><ArrowIcon dir="left" /></button>}
            <img src={imgs[i]} alt={`${item.name}, фото ${i + 1}`} />
            {many && <button className="lbox__nav lbox__nav--next" onClick={() => go(1)} aria-label="Следующее фото"><ArrowIcon /></button>}
            {many && <span className="lbox__count">{i + 1} / {imgs.length}</span>}
          </div>,
          document.body
        )}
    </div>
  );
}

/* ───────── Страница товара ───────── */
function ProductView({ item, all }) {
  const root = useRef(null);
  const timer = useRef(null);
  const { add, items } = useCart();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [shared, setShared] = useState('');

  const disc = discount(item);
  const stock = item.stock;
  const out = isSoldOut(stock);
    // Сколько штук ещё можно добавить: остаток минус то, что уже в корзине
  const inCart = items.find((i) => i.key === item.key)?.qty || 0;
  const left = typeof stock === 'number' ? Math.max(0, stock - inCart) : null;
  const allIn = left === 0 && !out;
  const maxQty = left === null ? 20 : Math.max(1, Math.min(20, left));
  useEffect(() => {
    setQty((q) => Math.min(q, maxQty));
  }, [maxQty]);

  const desc = item.description
    ? plain(item.description, 170)
    : `${item.name}. Цена ${fmtPrice(item.price)}. Доставка и оплата при получении.`;
  usePageMeta(`${item.name} · ${BRAND}`, desc);

  useEffect(() => () => clearTimeout(timer.current), []);

  useGSAP(
    () => {
      gsap.from('.pcrumbs, .pgal__stage, .pinfo > *', {
        y: 24,
        opacity: 0,
        duration: 1,
        ease: 'expo.out',
        stagger: 0.06,
        clearProps: 'all',
      });
    },
    { scope: root }
  );

  const related = useMemo(() => {
    const same = all.filter((i) => i.key !== item.key && i.kind === item.kind);
    same.sort((a, b) => Number(b.group === item.group) - Number(a.group === item.group));
    const rest = all.filter((i) => i.key !== item.key && i.kind !== item.kind);
    return [...same, ...rest].slice(0, 4);
  }, [all, item]);

  const addAll = (e) => {
    const ci = toCartItem(item.kind, item.raw);
    const times = left === null ? qty : Math.min(qty, left);
    for (let n = 0; n < times; n += 1) add(ci);
    flyToCart(e.currentTarget);
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 2400);
  };

  const share = async () => {
    const url = window.location.href.split('#')[0];
    try {
      if (navigator.share) {
        await navigator.share({ title: item.name, url });
        return;
      }
    } catch {
      return; // человек закрыл окно «Поделиться»
    }
    try {
      await navigator.clipboard.writeText(url);
      setShared('Ссылка скопирована');
    } catch {
      setShared('Не удалось скопировать');
    }
    setTimeout(() => setShared(''), 2200);
  };

  return (
    <section className="pview" ref={root}>
      <div className="container">
        <nav className="pcrumbs" aria-label="Навигация">
          <Link to="/">Главная</Link><span>/</span>
          <Link to="/catalog">Каталог</Link><span>/</span>
          <Link to={`/catalog?type=${item.kind}`}>{KIND_LABEL_PL[item.kind]}</Link><span>/</span>
          <b>{item.name}</b>
        </nav>

        <div className="pview__top">
          <Gallery item={item} />

          <div className="pinfo">
            <span className="chip">{item.kind === 'plant' ? item.group : KIND_LABEL_ONE[item.kind]}</span>
            <h1>{item.name}</h1>
            {item.sub && <p className="pinfo__sub">{item.sub}</p>}

            <div className="pinfo__price">
              <strong>{fmtPrice(item.price)}</strong>
              {item.oldPrice && <s>{fmtPrice(item.oldPrice)}</s>}
              {disc > 0 && <span className="pinfo__disc">−{disc}%</span>}
            </div>

            {typeof stock === 'number' && (
              <p className={`pinfo__stock ${out ? 'is-out' : stock <= 3 ? 'is-low' : ''}`}>
                {out ? 'Нет в наличии' : stock <= 3 ? `Осталось ${stock} шт.` : `В наличии: ${stock} шт.`}
              </p>
            )}

            {item.raw.reservable ? (
              <div className="pinfo__rsv">
                <ReserveButton kind={item.kind} item={item.raw} size="lg" />
                <p>
                  Эксклюзивный товар: его нельзя добавить в корзину, только забронировать. Бронь действует 1 час,
                  за это время мы свяжемся с вами. Если товар не заберут, он снова станет доступен.
                </p>
              </div>
            ) : out ? (
              <div className="pinfo__rsv">
                <button className="btn pinfo__add" disabled>Нет в наличии</button>
                <p>Этого товара сейчас нет. Добавьте его в избранное (сердечко на фото), чтобы не потерять.</p>
              </div>
            ) : (
              <>
                <div className="pinfo__buy">
                  <div className="qty">
                    <button onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1 || allIn} aria-label="Меньше"><MinusIcon /></button>
                    <span>{qty}</span>
                    <button onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty || allIn} aria-label="Больше"><PlusIcon /></button>
                  </div>
                  <button className="btn btn--accent pinfo__add" onClick={addAll} disabled={allIn} data-magnetic>
                    {allIn ? 'Весь остаток в корзине' : added ? 'Добавлено ✓' : `В корзину · ${fmtPrice(item.price * qty)}`}
                  </button>
                </div>
                {(added || allIn) && <Link className="pinfo__cart" to="/cart">Перейти в корзину →</Link>}
              </>
            )}

            <ul className="pinfo__perks">
              <li><b>Оплата при получении</b><span>Платите курьеру или в магазине после осмотра. <Link to="/delivery">Подробнее</Link></span></li>
            </ul>
             <>
                    {(item.description || item.specs.length > 0) && (
                  <div className="pview__more">
                    {item.description && (
                      <div className="pdesc">
                        <h2>Описание</h2>
                        <RichText text={item.description} />
                      </div>
                    )}

                    {item.specs.length > 0 && (
                      <div className="pspecs">
                        <h2>Характеристики</h2>
                        <dl>
                          {item.specs.map(([k, v]) => (
                            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                          ))}
                        </dl>
                      </div>
                    )}
                    <div className="pinfo__share">
                      <button onClick={share}>Поделиться</button>
                      {shared && <span>{shared}</span>}
                    </div>
                  </div>
                )}
             </>
          </div>
        </div>

        

        <Comments kind={item.kind} id={item.id} />

        {related.length > 0 && (
          <div className="prelated">
            <div className="prelated__head">
              <h2>Вам может понравиться</h2>
            </div>
            <div className="cat__grid">
              {related.map((r, n) => <CatalogCard key={r.key} item={r} index={n} />)}
            </div>
            <div className='prelated_bottom'>
              <Link className="btn" to={`/catalog?type=${item.kind}`}>Все {KIND_LABEL_PL[item.kind].toLowerCase()} →</Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default function ProductPage({ kind }) {
  const { id } = useParams();
  const { products, planters, fertilizers } = useCatalog();

  const all = useMemo(() => normalizeCatalog({ products, planters, fertilizers }), [products, planters, fertilizers]);
  const item = all.find((i) => i.kind === kind && String(i.id) === String(id));

  usePageMeta(item ? null : `Товар не найден · ${BRAND}`);

  if (!item) {
    return (
      <section className="pview">
        <div className="container pnf">
          <h1>Товар не найден</h1>
          <p>Возможно, он закончился или был удалён. Посмотрите остальной каталог.</p>
          <Link className="btn" to="/catalog">Перейти в каталог <ArrowIcon /></Link>
        </div>
      </section>
    );
  }

  return <ProductView key={item.key} item={item} all={all} />;
}
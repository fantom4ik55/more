import { useRef } from 'react';
import { Link } from 'react-router-dom';
import useTilt from '../hooks/useTilt.js';
import useAddToCart from '../hooks/useAddToCart.js';
import { useReservedKey } from '../context/ReserveContext.jsx';
import { fmtPrice } from '../lib/items.js';
import { Plant } from './Art.jsx';
import { PlusIcon } from './Icons.jsx';
import FavButton from './FavButton.jsx';
import ReserveButton, { ReserveRibbon } from './ReserveButton.jsx';
import { StockRibbon, StockNote, isSoldOut } from './StockBadge.jsx';

export default function ProductCard({ item }) {
  const { name, latin, category, price, oldPrice, variant, tone, color, image } = item;
  const badge = item.badge || (item.isNew ? 'Новинка' : '');
  const media = useRef(null);
  const addToCart = useAddToCart();
  const to = `/plant/${item.id}`;
  const key = `plant-${item.id}`;
  const reserved = useReservedKey(key, item.reservable);
  const out = isSoldOut(item.stock);
  useTilt(media);
  const chip = category ? <span className="chip">{category}</span> : null;
  const latins = latin ? <p className="card__latin">{latin}</p> : null;
  return (
    <article
      className={`card ${reserved ? 'is-reserved' : ''} ${out ? 'is-soldout' : ''}`}
      data-cursor="Смотреть"
      data-pid={item.id}
    >
      <FavButton k={key} name={name} />
      <Link to={to} className="card__media" ref={media} style={{ background: tone }} tabIndex={-1} aria-hidden="true">
        {badge && <span className="card__badge">{badge}</span>}
        <div className="card__inner" data-tilt>
          {image ? <img src={image} alt={name} /> : <Plant variant={variant} color={color} />}
        </div>
        <ReserveRibbon k={key} on={item.reservable} />
        <StockRibbon stock={item.stock} hide={reserved} />
      </Link>

      <div className="card__body">
        {chip}
        <h3 className="card__title"><Link to={to}>{name}</Link></h3>
        {latins}
        <StockNote stock={item.stock} />

        <div className="card__foot">
          <div className="card__price">
            <strong>{fmtPrice(price)}</strong>
            {oldPrice && <s>{fmtPrice(oldPrice)}</s>}
          </div>
          {item.reservable ? (
            <ReserveButton kind="plant" item={item} />
          ) : (
            <button
              className="round-add"
              disabled={out}
              onClick={(e) => addToCart('plant', item, e)}
              aria-label={out ? `Нет в наличии: ${name}` : `Добавить в корзину: ${name}`}
            >
              <PlusIcon />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
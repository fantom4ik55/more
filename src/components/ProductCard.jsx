import { useRef } from 'react';
import { Link } from 'react-router-dom';
import useTilt from '../hooks/useTilt.js';
import useAddToCart from '../hooks/useAddToCart.js';
import { useReservedKey } from '../context/ReserveContext.jsx';
import { Plant } from './Art.jsx';
import { PlusIcon } from './Icons.jsx';
import ReserveButton, { ReserveRibbon } from './ReserveButton.jsx';
import FavButton from './FavButton.jsx';

export default function ProductCard({ item }) {
  const { name, latin, category, price, oldPrice, badge, variant, tone, color, image } = item;
  const media = useRef(null);
  const addToCart = useAddToCart();
  const to = `/plant/${item.id}`;
  const key = `plant-${item.id}`;
  const reserved = useReservedKey(key, item.reservable);
  useTilt(media);
  const chips = category ? <span className="chip">{category}</span> : null;
  return (
    <article className={`card ${reserved ? 'is-reserved' : ''}`} data-cursor="Смотреть" data-pid={item.id}>
      <FavButton k={key} name={name} />
      <Link to={to} className="card__media" ref={media} style={{ background: tone }} tabIndex={-1} aria-hidden="true">
        {badge && <span className="card__badge">{badge}</span>}
        <div className="card__inner" data-tilt>
          {image ? <img src={image} alt={name} /> : <Plant variant={variant} color={color} />}
        </div>
        <ReserveRibbon k={key} on={item.reservable} />
      </Link>

      <div className="card__body">
        {chips}
        <h3 className="card__title"><Link to={to}>{name}</Link></h3>
        <p className="card__latin">{latin}</p>

        <div className="card__foot">
          <div className="card__price">
            <strong>{price} ₽</strong>
            {oldPrice && <s>{oldPrice} ₽</s>}
          </div>
          {item.reservable ? (
            <ReserveButton kind="plant" item={item} />
          ) : (
            <button
              className="round-add"
              onClick={(e) => addToCart('plant', item, e)}
              aria-label={`Добавить в корзину: ${name}`}
            >
              <PlusIcon />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
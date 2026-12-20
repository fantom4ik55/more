import { useRef } from 'react';
import { Link } from 'react-router-dom';
import useTilt from '../hooks/useTilt.js';
import useAddToCart from '../hooks/useAddToCart.js';
import { Plant } from './Art.jsx';
import { PlusIcon } from './Icons.jsx';

export default function ProductCard({ item }) {
  const { name, latin, category, price, oldPrice, badge, variant, tone, color, image } = item;
  const media = useRef(null);
  const addToCart = useAddToCart();
  const to = `/plant/${item.id}`;
  useTilt(media);

  return (
    <article className="card" data-cursor="Смотреть" data-pid={item.id}>
      <Link to={to} className="card__media" ref={media} style={{ background: tone }} tabIndex={-1} aria-hidden="true">
        {badge && <span className="card__badge">{badge}</span>}
        <div className="card__inner" data-tilt>
          {image ? <img src={image} alt={name} /> : <Plant variant={variant} color={color} />}
        </div>
      </Link>

      <div className="card__body">
        <span className="chip">{category}</span>
        <h3 className="card__title"><Link to={to}>{name}</Link></h3>
        <p className="card__latin">{latin}</p>

        <div className="card__foot">
          <div className="card__price">
            <strong>{price} €</strong>
            {oldPrice && <s>{oldPrice} €</s>}
          </div>
          <button
            className="round-add"
            onClick={(e) => addToCart('plant', item, e)}
            aria-label={`Добавить в корзину: ${name}`}
          >
            <PlusIcon />
          </button>
        </div>
      </div>
    </article>
  );
}
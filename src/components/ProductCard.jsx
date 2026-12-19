import { useRef } from 'react';
import useTilt from '../hooks/useTilt.js';
import useAddToCart from '../hooks/useAddToCart.js';
import { Plant } from './Art.jsx';
import { PlusIcon } from './Icons.jsx'; 
import Currency from './Сurrency.jsx';

export default function ProductCard({ item }) {
  const { name, latin, category, price, oldPrice, badge, variant, tone, color, image } = item;
  const media = useRef(null);
  const addToCart = useAddToCart();
  useTilt(media);
  const chip = category ? <span className="chip">{category}</span> : null;
  const title = name ?  name  : 'Нет заголовка';
  const prices = price ? (
    <>
    
      <strong>
        {price} <Currency/>
      </strong>
      {oldPrice ? <s>{oldPrice} <Currency/></s> : null}
   </>
  
) : (
  'Нет цены'
);
  return (
    <article className="card" data-cursor="Смотреть" data-pid={item.id}>
      <div className="card__media" ref={media} style={{ background: tone }}>
        {badge && <span className="card__badge">{badge}</span>}
        <div className="card__inner" data-tilt>
          {image ? <img src={image} alt={name} /> : <Plant variant={variant} color={color} />}
        </div>
      </div>

      <div className="card__body" >
        {chip}
        <h3 className="card__title">{title}</h3> 
        <p className="card__latin">{latin}</p>

        <div className="card__foot">
          <div className="card__price">
            {prices}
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
import { Link } from 'react-router-dom';
import useAddToCart from '../hooks/useAddToCart.js';
import { useReservedKey } from '../context/ReserveContext.jsx';
import { fmtPrice, KIND_LABEL_ONE } from '../lib/items.js';
import Thumb from './Thumb.jsx';
import { PlusIcon } from './Icons.jsx';
import FavButton from './FavButton.jsx';
import ReserveButton, { ReserveRibbon } from './ReserveButton.jsx';
import { StockRibbon, StockNote, isSoldOut } from './StockBadge.jsx';

export default function CatalogCard({ item, index = 0 }) {
  const addToCart = useAddToCart();
  const hasImg = Boolean(item.thumb.image);
  const reservable = Boolean(item.raw.reservable);
  const reserved = useReservedKey(item.key, reservable);
  const out = isSoldOut(item.stock);

  return (
    <article
      className={`gcard ${reserved ? 'is-reserved' : ''} ${out ? 'is-soldout' : ''}`}
      style={{ '--i': Math.min(index, 11) }}
      data-cursor="Смотреть"
    >
      <FavButton k={item.key} name={item.name} />
      <Link
        to={item.path}
        className={`gcard__media ${item.kind === 'plant' ? 'gcard__media--arch' : ''}`}
        style={{ background: item.tone }}
        tabIndex={-1}
        aria-hidden="true"
      >
        {item.badge && <span className="card__badge">{item.badge}</span>}
        <span className={`gcard__art ${hasImg ? 'is-img' : ''}`}>
          <Thumb item={item.thumb} />
        </span>
        <ReserveRibbon k={item.key} on={reservable} />
        <StockRibbon stock={item.stock} hide={reserved} />
      </Link>

      <div className="gcard__body">
        <span className="chip">{item.kind === 'plant' ? item.group : KIND_LABEL_ONE[item.kind]}</span>
        <h3><Link to={item.path}>{item.name}</Link></h3>
        {item.sub && <p className="gcard__sub">{item.sub}</p>}
        <StockNote stock={item.stock} />

        <div className="gcard__foot">
          <div className="card__price">
            <strong>{fmtPrice(item.price)}</strong>
            {item.oldPrice && <s>{fmtPrice(item.oldPrice)}</s>}
          </div>
          {reservable ? (
            <ReserveButton kind={item.kind} item={item.raw} />
          ) : (
            <button
              className="round-add"
              disabled={out}
              onClick={(e) => addToCart(item.kind, item.raw, e)}
              aria-label={out ? `Нет в наличии: ${item.name}` : `Добавить в корзину: ${item.name}`}
            >
              <PlusIcon />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
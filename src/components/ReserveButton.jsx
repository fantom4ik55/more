import { useReserve } from '../context/ReserveContext.jsx';
import ReserveTimer from './ReserveTimer.jsx';
import { LockIcon } from './Icons.jsx';

// size="lg" — большая кнопка для страницы товара
export default function ReserveButton({ kind, item, size = 'sm' }) {
  const key = `${kind}-${item.id}`;
  const { reservedUntil, isMine, open } = useReserve();
  const lg = size === 'lg';

  if (reservedUntil(key)) {
    const mine = isMine(key);
    return (
      <button
        type="button"
        className={`rsv ${lg ? 'rsv--lg' : ''}`}
        disabled
        aria-label={mine ? 'Это ваша бронь' : 'Товар забронирован'}
      >
        <LockIcon />
        {lg && <span>{mine ? 'Ваша бронь, осталось' : 'Забронировано, освободится через'}</span>}
        <ReserveTimer k={key} />
      </button>
    );
  }

  if (typeof item.stock === 'number' && item.stock < 1) {
    return (
      <button type="button" className={`rsv ${lg ? 'rsv--lg' : ''}`} disabled>
        <LockIcon /> Нет в наличии
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`rsv ${lg ? 'rsv--lg' : ''}`}
      onClick={() => open({ kind, id: item.id, name: item.name, price: item.price })}
    >
      <LockIcon /> Забронировать
    </button>
  );
}

// Надпись «Забронировано» поверх фото карточки
export function ReserveRibbon({ k, on = true }) {
  const { reservedUntil, isMine } = useReserve();
  if (!on || !reservedUntil(k)) return null;
  return <span className="rsv-ribbon">{isMine(k) ? 'Ваша бронь' : 'Забронировано'}</span>;
}
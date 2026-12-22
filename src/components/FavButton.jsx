import { useFav } from '../context/FavContext.jsx';
import { HeartIcon } from './Icons.jsx';

export default function FavButton({ k, name, className = '' }) {
  const fav = useFav();
  if (!fav) return null;

  const on = fav.has(k);
  return (
    <button
      type="button"
      className={`fav ${on ? 'is-on' : ''} ${className}`}
      aria-pressed={on}
      aria-label={on ? `Убрать из избранного: ${name}` : `В избранное: ${name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        fav.toggle(k);
      }}
    >
      <HeartIcon filled={on} />
    </button>
  );
}
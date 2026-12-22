import { useCart } from '../context/CartContext.jsx';
import { toCartItem, flyToCart } from '../lib/cart.js';

// const addToCart = useAddToCart();
// <button onClick={(e) => addToCart('plant', item, e)} />
export default function useAddToCart() {
  const { add, items } = useCart();

  return (kind, product, e) => {
    const ci = toCartItem(kind, product);
    const el = e?.currentTarget;

    // Больше остатка добавить нельзя: кнопка «встряхивается»
    if (typeof ci.stock === 'number') {
      const have = items.find((i) => i.key === ci.key)?.qty || 0;
      if (ci.stock < 1 || have >= ci.stock) {
        if (el) {
          el.classList.remove('shake');
          void el.offsetWidth;
          el.classList.add('shake');
          setTimeout(() => el.classList.remove('shake'), 600);
        }
        return false;
      }
    }

    add(ci);
    flyToCart(el);
    return true;
  };
}
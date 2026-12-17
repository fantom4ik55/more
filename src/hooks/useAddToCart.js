import { useCart } from '../context/CartContext.jsx';
import { toCartItem, flyToCart } from '../lib/cart.js';

// const addToCart = useAddToCart();
// <button onClick={(e) => addToCart('plant', item, e)} />
export default function useAddToCart() {
  const { add } = useCart();

  return (kind, product, e) => {
    add(toCartItem(kind, product));
    flyToCart(e?.currentTarget);
  };
}
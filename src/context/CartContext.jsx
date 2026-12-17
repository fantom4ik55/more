import { createContext, useContext, useEffect, useMemo, useReducer } from 'react';

const STORAGE_KEY = 'greenery-cart-v1';
const CartContext = createContext(null);

const read = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

function reducer(state, a) {
  switch (a.type) {
    case 'add': {
      const exists = state.some((i) => i.key === a.item.key);
      if (exists) {
        return state.map((i) => (i.key === a.item.key ? { ...i, qty: Math.min(i.qty + 1, 99) } : i));
      }
      return [...state, { ...a.item, qty: 1 }];
    }
    case 'inc':
      return state.map((i) => (i.key === a.key ? { ...i, qty: Math.min(i.qty + 1, 99) } : i));
    case 'dec':
      return state.map((i) => (i.key === a.key ? { ...i, qty: Math.max(i.qty - 1, 1) } : i));
    case 'remove':
      return state.filter((i) => i.key !== a.key);
    case 'clear':
      return [];
    default:
      return state;
  }
}

export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(reducer, undefined, read);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* хранилище недоступно: корзина живёт только в памяти */
    }
  }, [items]);

  const value = useMemo(
    () => ({
      items,
      count: items.reduce((s, i) => s + i.qty, 0),
      subtotal: items.reduce((s, i) => s + i.qty * i.price, 0),
      add: (item) => dispatch({ type: 'add', item }),
      inc: (key) => dispatch({ type: 'inc', key }),
      dec: (key) => dispatch({ type: 'dec', key }),
      remove: (key) => dispatch({ type: 'remove', key }),
      clear: () => dispatch({ type: 'clear' }),
    }),
    [items]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
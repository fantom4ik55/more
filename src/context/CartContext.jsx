import { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import { useCatalog } from './CatalogContext.jsx';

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

// Сколько штук можно положить: остаток, если он ведётся, иначе 99
const limitOf = (stock) => (typeof stock === 'number' ? Math.max(stock, 0) : 99);

function reducer(state, a) {
  switch (a.type) {
    case 'add': {
      if (typeof a.item.stock === 'number' && a.item.stock < 1) return state;
      const exists = state.some((i) => i.key === a.item.key);
      if (exists) {
        return state.map((i) =>
          i.key === a.item.key
            ? { ...i, stock: a.item.stock, promo: a.item.promo, qty: Math.min(i.qty + 1, limitOf(a.item.stock)) }
            : i
        );
      }
      return [...state, { ...a.item, qty: 1 }];
    }
    case 'inc':
      return state.map((i) => (i.key === a.key ? { ...i, qty: Math.min(i.qty + 1, limitOf(i.stock)) } : i));
    case 'dec':
      return state.map((i) => (i.key === a.key ? { ...i, qty: Math.max(i.qty - 1, 1) } : i));
    case 'remove':
      return state.filter((i) => i.key !== a.key);
    case 'clear':
      return [];
    case 'sync':
      return state.map((i) => {
        const live = a.map[i.key];
        if (!live) return { ...i, gone: true };
        const qty = typeof live.stock === 'number' && live.stock > 0 ? Math.min(i.qty, live.stock) : i.qty;
        return { ...i, gone: false, name: live.name, price: live.price, stock: live.stock, promo: live.promo, qty };
      });
    default:
      return state;
  }
}

export function CartProvider({ children }) {
  const { products, planters, fertilizers, loaded, source } = useCatalog();
  const [items, dispatch] = useReducer(reducer, undefined, read);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* хранилище недоступно: корзина живёт только в памяти */
    }
  }, [items]);

  // Сверяем корзину с каталогом с сервера (при ошибке сервера корзину не трогаем)
  useEffect(() => {
    if (!loaded || source !== 'api') return;

    const map = {};
    const put = (kind, list) =>
      list.forEach((p) => {
        if (p.reservable) return; // эксклюзив продаётся только по брони
        map[`${kind}-${p.id}`] = {
          name: p.name,
          price: Number(p.price),
          stock: typeof p.stock === 'number' ? p.stock : null,
          promo: Boolean(p.promoOk),
        };
      });
    put('plant', products);
    put('planter', planters);
    put('care', fertilizers);

    dispatch({ type: 'sync', map });
  }, [loaded, source, products, planters, fertilizers]);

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
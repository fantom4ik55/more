import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useCatalog } from './CatalogContext.jsx';
import { fetchReservations } from '../lib/api.js';

const MINE_KEY = 'greenery-mine-v1';
const POLL_MS = 20000;

const NOOP = {
  until: {},
  reservedUntil: () => 0,
  isMine: () => false,
  modal: null,
  open: () => {},
  close: () => {},
  book: () => {},
  expire: () => {},
  sync: () => {},
};

const Ctx = createContext(null);
export const useReserve = () => useContext(Ctx) || NOOP;

// Забронирован ли товар прямо сейчас (on = у товара включена бронь)
export function useReservedKey(key, on = true) {
  const { reservedUntil } = useReserve();
  return Boolean(on) && reservedUntil(key) > 0;
}

// Какие брони сделал этот браузер: чтобы показать «Ваша бронь»
const readMine = () => {
  try {
    const o = JSON.parse(localStorage.getItem(MINE_KEY) || '{}');
    const now = Date.now();
    return Object.fromEntries(Object.entries(o).filter(([, u]) => Number(u) > now));
  } catch {
    return {};
  }
};
const writeMine = (m) => {
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(m));
  } catch {
    /* хранилище недоступно */
  }
};

export function ReserveProvider({ children }) {
  const { products, planters, fertilizers, loaded, source } = useCatalog();
  const [until, setUntil] = useState({}); // ключ товара -> время окончания брони (мс, по часам браузера)
  const [mine, setMine] = useState(readMine);
  const [modal, setModal] = useState(null);

  const anyReservable = useMemo(
    () => [products, planters, fertilizers].some((l) => l.some((p) => p.reservable)),
    [products, planters, fertilizers]
  );

  // Начальное состояние берём из каталога
  useEffect(() => {
    if (!loaded) return;
    const t = Date.now();
    const m = {};
    const add = (kind, list) =>
      list.forEach((p) => {
        if (p.reservable && p.reservedLeft > 0) m[`${kind}-${p.id}`] = t + p.reservedLeft * 1000;
      });
    add('plant', products);
    add('planter', planters);
    add('care', fertilizers);
    setUntil(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const sync = useCallback(async () => {
    const r = await fetchReservations();
    if (!r) return;
    const t = Date.now();
    const m = {};
    Object.entries(r).forEach(([k, s]) => {
      if (Number(s) > 0) m[k] = t + Number(s) * 1000;
    });
    setUntil(m);
  }, []);

  // Раз в 20 секунд и при возвращении на вкладку узнаём актуальное состояние
  useEffect(() => {
    if (!loaded || source !== 'api' || !anyReservable) return undefined;

    const id = setInterval(sync, POLL_MS);
    const onVis = () => document.visibilityState === 'visible' && sync();
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [loaded, source, anyReservable, sync]);

  const book = useCallback((key, leftSeconds) => {
    const u = Date.now() + Number(leftSeconds) * 1000;
    setUntil((s) => ({ ...s, [key]: u }));
    setMine((s) => {
      const n = { ...s, [key]: u };
      writeMine(n);
      return n;
    });
  }, []);

  // Время вышло: карточка снова активна, затем сверяемся с сервером
  const expire = useCallback(
    (key) => {
      setUntil((s) => {
        if (!(key in s)) return s;
        const n = { ...s };
        delete n[key];
        return n;
      });
      setMine((s) => {
        if (!(key in s)) return s;
        const n = { ...s };
        delete n[key];
        writeMine(n);
        return n;
      });
      sync();
    },
    [sync]
  );

  const open = useCallback((item) => setModal(item), []);
  const close = useCallback(() => setModal(null), []);

  const value = useMemo(
    () => ({
      until,
      reservedUntil: (key) => (until[key] && until[key] > Date.now() ? until[key] : 0),
      isMine: (key) => Boolean(mine[key] && mine[key] > Date.now()),
      modal,
      open,
      close,
      book,
      expire,
      sync,
    }),
    [until, mine, modal, open, close, book, expire, sync]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
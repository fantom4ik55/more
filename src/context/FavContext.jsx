import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { accountApi } from '../lib/account.js';
import { useAccount } from './AccountContext.jsx';

const LS = 'greenery-fav-v1';
const KEY_RE = /^(plant|planter|care)-\d{1,9}$/;

const readLocal = () => {
  try {
    const a = JSON.parse(localStorage.getItem(LS) || '[]');
    return Array.isArray(a) ? a.filter((k) => KEY_RE.test(k)) : [];
  } catch {
    return [];
  }
};
const writeLocal = (a) => {
  try {
    localStorage.setItem(LS, JSON.stringify(a));
  } catch {
    /* хранилище недоступно */
  }
};

const Ctx = createContext(null);
export const useFav = () => useContext(Ctx);

export function FavProvider({ children }) {
  const { status, user } = useAccount();
  const [keys, setKeys] = useState(readLocal);
  const ref = useRef(keys);
  ref.current = keys;
  const uid = user?.id || 0;

  // Гость: избранное в браузере. Вошёл: переносим его в аккаунт и дальше работаем с сервером
  useEffect(() => {
    if (status === 'loading') return undefined;
    let alive = true;

    if (status === 'user') {
      const local = readLocal();
      (local.length ? accountApi.favMerge(local) : accountApi.favorites())
        .then((d) => {
          if (!alive) return;
          setKeys(d.keys);
          writeLocal([]);
        })
        .catch(() => {});
    } else {
      setKeys(readLocal());
    }

    return () => {
      alive = false;
    };
  }, [status, uid]);

  const toggle = useCallback(
    async (key) => {
      if (!KEY_RE.test(key)) return;
      const before = ref.current;
      const next = before.includes(key) ? before.filter((k) => k !== key) : [...before, key];
      setKeys(next);

      if (status === 'user') {
        try {
          const d = await accountApi.favToggle(key);
          setKeys(d.keys);
        } catch {
          setKeys(before);
        }
      } else {
        writeLocal(next);
      }
    },
    [status]
  );

  const value = useMemo(() => ({ keys, has: (k) => keys.includes(k), toggle, count: keys.length }), [keys, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
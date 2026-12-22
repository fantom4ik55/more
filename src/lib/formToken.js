import { useCallback, useEffect, useRef } from 'react';
import { fetchFormToken } from './api.js';

const MIN_WAIT = 3300; // сервер не принимает форму раньше 3 секунд после выдачи токена
const MAX_AGE = 12 * 3600 * 1000;

// const ftoken = useFormToken();  …  const token = await ftoken.get();
export default function useFormToken() {
  const ref = useRef({ token: null, at: 0, pending: null });

  const load = useCallback(() => {
    const s = ref.current;
    if (!s.pending) {
      s.pending = fetchFormToken()
        .then((t) => {
          s.token = t;
          s.at = Date.now();
          return t;
        })
        .finally(() => {
          s.pending = null;
        });
    }
    return s.pending;
  }, []);

  // Токен запрашиваем сразу, как только открылась форма
  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  // Токен, который сервер примет: если он выдан слишком недавно, чуть ждём
  const get = useCallback(async () => {
    const s = ref.current;
    try {
      if (!s.token || Date.now() - s.at > MAX_AGE) await load();
    } catch {
      if (import.meta.env.DEV) return ''; // локально PHP нет: токен не нужен
      throw new Error('Не удалось подготовить форму. Проверьте интернет и попробуйте ещё раз.');
    }
    const wait = s.at + MIN_WAIT - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    return s.token;
  }, [load]);

  // После отказа сервера просим новый токен
  const renew = useCallback(() => {
    ref.current.token = null;
    return load().catch(() => {});
  }, [load]);

  return { get, renew };
}
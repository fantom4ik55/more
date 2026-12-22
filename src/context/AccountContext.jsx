import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { accountApi, setUserCsrf } from '../lib/account.js';

const Ctx = createContext(null);
export const useAccount = () => useContext(Ctx);

export function AccountProvider({ children }) {
  // status: 'loading' | 'guest' | 'user'
  const [state, setState] = useState({ status: 'loading', user: null });

  const refresh = useCallback(async () => {
    try {
      const d = await accountApi.me();
      if (d.user) {
        setUserCsrf(d.csrf);
        setState({ status: 'user', user: d.user });
      } else {
        setUserCsrf('');
        setState({ status: 'guest', user: null });
      }
    } catch {
      setState({ status: 'guest', user: null });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = useCallback((user, csrf) => {
    setUserCsrf(csrf);
    setState({ status: 'user', user });
  }, []);

  const signOut = useCallback(async () => {
    try {
      await accountApi.logout();
    } catch {
      /* сессия могла уже закончиться */
    }
    setUserCsrf('');
    setState({ status: 'guest', user: null });
  }, []);

  const update = useCallback((user) => setState({ status: 'user', user }), []);

  const value = useMemo(() => ({ ...state, signIn, signOut, update, refresh }), [state, signIn, signOut, update, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
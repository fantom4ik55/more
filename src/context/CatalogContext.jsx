import { createContext, useContext, useEffect, useState } from 'react';
import * as fallback from '../data/products.js';
import { fetchCatalog } from '../lib/api.js';

const FALLBACK = {
  products: fallback.products,
  planters: fallback.planters,
  fertilizers: fallback.fertilizers,
  banners: fallback.heroSlides,
  fair: null,
  settings: {
    phone: '+79787184929',
    tg_bot: 'fantom4ik55bot',
    email: 'hello@greenery.lv',
    address: 'Россия, г.Севастополь ул. Примерная 1',
    hours: '',
  },
};

const Ctx = createContext(null);

export function CatalogProvider({ children }) {
  const [state, setState] = useState({ loaded: false, source: 'static', ...FALLBACK });

  useEffect(() => {
    let alive = true;

    fetchCatalog()
      .then((d) => {
        if (!alive) return;
        setState({
          loaded: true,
          source: 'api',
          ...d,
          // Слайдер не может быть пустым: если баннеров нет, берём встроенные
          banners: d.banners.length ? d.banners : FALLBACK.banners,
          settings: { ...FALLBACK.settings, ...d.settings },
        });
      })
      .catch((err) => {
        console.warn('Каталог из API недоступен, показываю встроенные данные:', err.message);
        if (alive) setState((s) => ({ ...s, loaded: true, source: 'static' }));
      });

    return () => {
      alive = false;
    };
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useCatalog = () => useContext(Ctx);
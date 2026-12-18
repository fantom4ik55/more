import { createContext, useContext, useEffect, useState } from 'react';
import * as fallback from '../data/products.js';
import { fetchCatalog } from '../lib/api.js';

const FALLBACK = {
  products: fallback.products,
  planters: fallback.planters,
  fertilizers: fallback.fertilizers,
  banners: fallback.heroSlides,
};

const Ctx = createContext(null);

export function CatalogProvider({ children }) {
  const [state, setState] = useState({ loaded: false, source: 'static', ...FALLBACK });

  useEffect(() => {
    let alive = true;

    fetchCatalog()
      .then((d) => {
        if (!alive) return;
        // Слайдер не может быть пустым: если баннеров нет, берём встроенные
        setState({
          loaded: true,
          source: 'api',
          ...d,
          banners: d.banners.length ? d.banners : FALLBACK.banners,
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
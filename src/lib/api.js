const API = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

export async function fetchCatalog() {
  const res = await fetch(`${API}/catalog.php`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) throw new Error(`catalog: HTTP ${res.status}`);
  if (!(res.headers.get('content-type') || '').includes('json')) throw new Error('catalog: not json');

  const d = await res.json();
  if (!d?.ok) throw new Error('catalog: bad response');

  return {
    products: d.products || [],
    planters: d.planters || [],
    fertilizers: d.fertilizers || [],
    banners: d.banners || [],
    settings: d.settings || {},
  };
}
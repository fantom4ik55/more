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
    fair: d.fair || null,
  };
}

export async function fetchPage(slug) {
  try {
    const res = await fetch(`${API}/page.php?slug=${encodeURIComponent(slug)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
    const d = await res.json();
    return d?.ok && typeof d.body === 'string' ? d.body : null;
  } catch {
    return null;
  }
}

// Какие товары забронированы: { 'plant-3': секунд до конца брони }
export async function fetchReservations() {
  try {
    const res = await fetch(`${API}/reservations.php`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
    const d = await res.json();
    return d?.ok ? d.reserved || {} : null;
  } catch {
    return null;
  }
}

export async function reserveItem(payload) {
  let res;
  try {
    res = await fetch(`${API}/reserve.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Нет соединения с сервером. Проверьте интернет и попробуйте ещё раз.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* ответ не JSON */
  }

  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || 'Не удалось забронировать. Попробуйте ещё раз.');
    err.fields = data?.fields || null;
    err.status = res.status;
    err.code = data?.code || null;
    throw err;
  }
  return data;
}

// Временный токен формы заказа или брони (защита от автоматического спама)
export async function fetchFormToken() {
  const res = await fetch(`${API}/form-token.php`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) throw new Error('token');
  const d = await res.json();
  if (!d?.ok || !d.token) throw new Error('token');
  return d.token;
}

// Запись выбора в плашке cookie. Возвращает true, если сервер сохранил запись
export async function sendConsent(payload) {
  try {
    const res = await fetch(`${API}/consent.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'same-origin',
      signal: AbortSignal.timeout(8000),
    });
    const d = await res.json().catch(() => null);
    return Boolean(res.ok && d?.ok);
  } catch {
    return false;
  }
}

// Проверка промокода для корзины. Возвращает { promo, discount } или бросает ошибку с текстом
export async function promoCheck(code, items) {
  let res;
  try {
    res = await fetch(`${API}/promo.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ code, items: items.map((i) => ({ key: i.key, qty: i.qty })) }),
      credentials: 'same-origin',
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error('Нет соединения с сервером. Попробуйте ещё раз.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* ответ не JSON */
  }
  if (!res.ok || !data?.ok) throw new Error(data?.error || 'Не удалось проверить промокод');
  return data;
}
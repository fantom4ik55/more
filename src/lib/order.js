import { getUserCsrf } from './account.js';

const ENDPOINT = import.meta.env.DEV ? '/api/order' : '/order.php';

export async function sendOrder(payload) {
  const headers = { 'Content-Type': 'application/json' };
  const csrf = getUserCsrf();
  if (csrf) headers['X-CSRF-Token'] = csrf;

  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers,
      credentials: 'same-origin',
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
    const err = new Error(data?.error || 'Не удалось отправить заказ. Попробуйте ещё раз.');
    err.fields = data?.fields || null;
    err.code = data?.code || null;
    throw err;
  }
  return data;
}
const API = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

let csrf = '';
export const getUserCsrf = () => csrf;
export const setUserCsrf = (t) => {
  csrf = t || '';
};

export class AccountError extends Error {
  constructor(message, status = 0, fields = {}, code = null, data = null) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.code = code;
    this.data = data;
  }
}

// keepalive: запрос дойдёт до сервера, даже если страница в этот момент перейдёт по ссылке
async function req(path, { method = 'GET', body, keepalive = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (csrf) headers['X-CSRF-Token'] = csrf;

  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers,
      body: payload,
      keepalive,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new AccountError('Нет соединения с сервером', 0);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* ответ не JSON */
  }

  if (!res.ok || !data?.ok) {
    throw new AccountError(data?.error || `Ошибка сервера (${res.status})`, res.status, data?.fields || {}, data?.code || null, data);
  }
  return data;
}

const post = (path, body = {}, opts = {}) => req(path, { method: 'POST', body, ...opts });

export const accountApi = {
  me: () => req('/account/me.php'),
  loginStart: (body = {}) => post('/account/login-start.php', body, { keepalive: true }),
  loginCheck: (token) => post('/account/login-check.php', { token }),
  emailStart: (body) => post('/account/email-start.php', body),
  emailVerify: (email, code) => post('/account/email-verify.php', { email, code }),
  logout: () => post('/account/logout.php'),

  saveProfile: (values) => post('/account/profile.php?action=save', values),
  deleteAccount: () => post('/account/profile.php?action=delete'),
  orders: () => req('/account/orders.php'),
  orderReply: (id, reply) => post('/account/order-reply.php', { id, reply }),

  favorites: () => req('/account/favorites.php'),
  favToggle: (key) => post('/account/favorites.php?action=toggle', { key }),
  favMerge: (keys) => post('/account/favorites.php?action=merge', { keys }),

  comments: (kind, id) => req(`/comments.php?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`),
  commentAdd: (payload) => post('/account/comment.php?action=add', payload),
  commentDelete: (id) => post(`/account/comment.php?action=delete&id=${id}`),
};
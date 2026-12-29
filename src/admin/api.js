let csrf = '';
export const setCsrf = (t) => {
  csrf = t || '';
};

export class ApiError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

async function request(path, { method = 'GET', body, form } = {}) {
  const headers = { Accept: 'application/json' };
  if (csrf) headers['X-CSRF-Token'] = csrf;

  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError('Нет соединения с сервером', 0);
  }

    let data = null;
  let raw = '';
  try {
    raw = await res.text();
    data = JSON.parse(raw);
  } catch {
    /* ответ не JSON */
  }

  if (!res.ok || !data?.ok) {
    // Если сервер ответил не JSON, показываем начало его ответа: так видно настоящую причину
    const peek = !data && raw ? raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) : '';
    const text = data?.error || `Ошибка сервера (${res.status})`;
    throw new ApiError(peek ? `${text}. Ответ сервера: «${peek}»` : text, res.status, data?.fields || {});
  }
  return data;
}

const post = (path, body = {}) => request(path, { method: 'POST', body });

// Скачивание файла (копия базы): возвращает Blob
async function download(path) {
  const headers = {};
  if (csrf) headers['X-CSRF-Token'] = csrf;

  let res;
  try {
    res = await fetch(`/api${path}`, { method: 'POST', headers, body: '{}', credentials: 'same-origin' });
  } catch {
    throw new ApiError('Нет соединения с сервером', 0);
  }

  if (!res.ok) {
    let msg = '';
    try {
      msg = (await res.json()).error;
    } catch {
      /* ответ не JSON */
    }
    throw new ApiError(msg || `Ошибка сервера (${res.status})`, res.status);
  }
  return res.blob();
}
export const api = {
  me: () => request('/auth.php?action=me'),
  login: (login, password) => post('/auth.php?action=login', { login, password }),
  logout: () => post('/auth.php?action=logout'),

  list: (type) => request(`/admin/items.php?type=${type}`),
  create: (type, item) => post(`/admin/items.php?type=${type}`, item),
  update: (type, id, patch) => post(`/admin/items.php?type=${type}&id=${id}`, patch),
  remove: (type, id) => post(`/admin/items.php?type=${type}&id=${id}&action=delete`),

  getSettings: () => request('/admin/settings.php'),
  saveSettings: (values) => post('/admin/settings.php', values),

  upload: (file, size) => {
    const form = new FormData();
    form.append('file', file);
    return request(`/admin/upload.php${size ? `?size=${size}` : ''}`, { method: 'POST', form });
  },

  tgStatus: () => request('/admin/telegram.php'),
  tgSetup: () => post('/admin/telegram.php?action=setup'),
  tgPoll: () => post('/admin/telegram.php?action=poll'),
  bcList: () => request('/admin/broadcast.php'),
  bcTest: (m) => post('/admin/broadcast.php?action=test', m),
  bcCreate: (m) => post('/admin/broadcast.php?action=create', m),
  bcSend: (id) => post(`/admin/broadcast.php?action=send&id=${id}`),
  bcCancel: (id) => post(`/admin/broadcast.php?action=cancel&id=${id}`),

  subs: () => request('/admin/subscribers.php'),
  subDelete: (id) => post(`/admin/subscribers.php?action=delete&id=${id}`),

  orders: () => request('/admin/orders.php'),
  orderStatus: (id, status) => post(`/admin/orders.php?action=status&id=${id}`, { status }),
    pages: () => request('/admin/pages.php'),
  pageSave: (slug, body) => post(`/admin/pages.php?action=save&slug=${slug}`, { body }),
  pageReset: (slug) => post(`/admin/pages.php?action=reset&slug=${slug}`),
    changePassword: (current, next, repeat) => post('/admin/password.php?action=change', { current, new: next, repeat }),
  logoutAll: () => post('/admin/password.php?action=logout_all'),
  security: () => request('/admin/security.php'),
  securityFix: () => post('/admin/security.php?action=harden'),
  uploadsInfo: () => request('/admin/uploads.php'),
  uploadsClean: () => post('/admin/uploads.php?action=clean'),
  backup: () => download('/admin/backup.php'),
  reservations: () => request('/admin/reservations.php'),
  reservationRelease: (id) => post(`/admin/reservations.php?action=release&id=${id}`),
  reservationExtend: (id) => post(`/admin/reservations.php?action=extend&id=${id}`),
  users: () => request('/admin/users.php'),
  userAction: (id, action) => post(`/admin/users.php?action=${action}&id=${id}`),
  comments: () => request('/admin/comments.php'),
  commentAction: (id, action) => post(`/admin/comments.php?action=${action}&id=${id}`),
  antispam: () => request('/admin/antispam.php'),
  consents: () => request('/admin/consents.php'),
  counts: () => request('/admin/counts.php'),
  orderRemove: (id, keys, reason) => post(`/admin/orders.php?action=remove&id=${id}`, { keys, reason }),
  promos: () => request('/admin/promos.php'),
  promoSave: (v) => post('/admin/promos.php?action=save', v),
  promoToggle: (id) => post(`/admin/promos.php?action=toggle&id=${id}`),
  promoDelete: (id) => post(`/admin/promos.php?action=delete&id=${id}`),
  promoBulk: (on) => post('/admin/promos.php?action=bulk', { on }),
  mailTest: () => post('/admin/mail-test.php'),
    fair: () => request('/admin/fair.php'),
  fairSave: (v) => post('/admin/fair.php?action=save', v),
  fairToggle: (on) => post('/admin/fair.php?action=toggle', { on }),
  uploadVideo: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/admin/upload-video.php', { method: 'POST', form });
  },
};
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
  try {
    data = await res.json();
  } catch {
    /* ответ не JSON */
  }

  if (!res.ok || !data?.ok) {
    throw new ApiError(data?.error || `Ошибка сервера (${res.status})`, res.status, data?.fields || {});
  }
  return data;
}

export const api = {
  me: () => request('/auth.php?action=me'),
  login: (login, password) => request('/auth.php?action=login', { method: 'POST', body: { login, password } }),
  logout: () => request('/auth.php?action=logout', { method: 'POST', body: {} }),

  list: (type) => request(`/admin/items.php?type=${type}`),
  create: (type, item) => request(`/admin/items.php?type=${type}`, { method: 'POST', body: item }),
  update: (type, id, patch) => request(`/admin/items.php?type=${type}&id=${id}`, { method: 'POST', body: patch }),
  remove: (type, id) => request(`/admin/items.php?type=${type}&id=${id}&action=delete`, { method: 'POST', body: {} }),

  getSettings: () => request('/admin/settings.php'),
  saveSettings: (values) => request('/admin/settings.php', { method: 'POST', body: values }),

  upload: (file, size) => {
    const form = new FormData();
    form.append('file', file);
    return request(`/admin/upload.php${size ? `?size=${size}` : ''}`, { method: 'POST', form });
  },
};
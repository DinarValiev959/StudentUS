// Клиент для связи с сервером. Все запросы идут через request().
const TOKEN_KEY = 'studentos.token';
const BASE = (import.meta.env && import.meta.env.VITE_API_URL) || '';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'unknown', network = false } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.network = network; // true — до сервера не достучались (нет интернета/сервер выключен)
  }
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* приватный режим: токен проживёт до закрытия вкладки не будет — не критично */
  }
}

export function createApi({ fetchImpl = (...a) => fetch(...a), getTokenFn = getToken, onUnauthorized = () => {} } = {}) {
  async function request(path, { method = 'GET', body, raw, headers = {}, auth = true, as = 'json', keepalive } = {}) {
    const h = { ...headers };
    const token = auth ? getTokenFn() : null;
    if (token) h.Authorization = `Bearer ${token}`;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetchImpl(BASE + path, { method, headers: h, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined), keepalive });
    } catch {
      throw new ApiError('Нет связи с сервером', { network: true });
    }
    if (!res.ok) {
      let data = {};
      try {
        data = await res.json();
      } catch {
        /* тело не JSON */
      }
      if (res.status === 401 && auth) onUnauthorized();
      const network = res.status >= 500 || res.status === 0;
      throw new ApiError(data.error || (network ? 'Сервер временно недоступен' : 'Запрос отклонён'), { status: res.status, code: data.code, network });
    }
    if (as === 'blob') return res.blob();
    return res.json();
  }

  return {
    request,
    register: (email, password, name) => request('/api/auth/register', { method: 'POST', body: { email, password, name }, auth: false }),
    login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password }, auth: false }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
    me: () => request('/api/auth/me'),
    getState: async () => (await request('/api/state')).state,
    sync: (payload, opts) => request('/api/sync', { method: 'POST', body: payload, ...opts }),
    uploadFile: (id, file, meta = {}) => {
      const q = new URLSearchParams({ name: meta.name || file.name || 'file', mime: meta.mime || file.type || '' });
      if (meta.subjectId) q.set('subjectId', meta.subjectId);
      if (meta.homeworkId) q.set('homeworkId', meta.homeworkId);
      return request(`/api/files/${encodeURIComponent(id)}?${q}`, { method: 'PUT', raw: file, headers: { 'Content-Type': 'application/octet-stream' } });
    },
    downloadFile: (id) => request(`/api/files/${encodeURIComponent(id)}/content`, { as: 'blob' }),
  };
}

/** Хранилище файлов с тем же интерфейсом, что и раньше (put/get/remove), но на сервере. */
export function createServerBlobs(api) {
  return {
    put: (id, file, meta) => api.uploadFile(id, file, meta),
    get: (id) => api.downloadFile(id),
    remove: async () => {}, // файл удалится на сервере сам, когда запись о нём исчезнет при синхронизации
  };
}

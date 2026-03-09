import axios from 'axios';

const apiClient = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// ── Request interceptor: attach JWT ──
let getTokenFn: (() => string | null) | null = null;

export function setTokenGetter(fn: () => string | null) {
  getTokenFn = fn;
}

apiClient.interceptors.request.use((config) => {
  const token = getTokenFn?.();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ── Response interceptor: handle 401 ──
let onUnauthorizedFn: (() => void) | null = null;

export function setOnUnauthorized(fn: () => void) {
  onUnauthorizedFn = fn;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      onUnauthorizedFn?.();
    }
    return Promise.reject(error);
  },
);

export default apiClient;

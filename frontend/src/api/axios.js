import axios from 'axios';
import {
  useAuthStore,
  getStoredAccessToken,
  getStoredRefreshToken,
  getRemember,
} from '../store/authStore';

// Resolve the API base URL so the app works whether it's opened on this PC
// (localhost) or from another office PC via the LAN IP. We take the host the
// browser is currently on and swap any localhost in the configured URL for it.
function resolveBaseURL() {
  const envUrl = import.meta.env.VITE_API_URL;
  const host = window.location.hostname; // localhost OR 192.168.x.x
  if (envUrl) {
    return envUrl.replace('localhost', host).replace('127.0.0.1', host);
  }
  const port = import.meta.env.VITE_API_PORT || '5000';
  return `${window.location.protocol}//${host}:${port}/api/v1`;
}

const baseURL = resolveBaseURL();

const api = axios.create({
  baseURL,
});

// Attach the access token (from local or session storage) to every request.
// For FormData, never force Content-Type — the browser must set multipart + boundary.
api.interceptors.request.use((config) => {
  const token = getStoredAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  const isFormData =
    typeof FormData !== 'undefined' && config.data instanceof FormData;
  if (isFormData) {
    if (config.headers && typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else if (config.headers) {
      delete config.headers['Content-Type'];
      delete config.headers['content-type'];
    }
  } else if (!config.headers?.['Content-Type'] && !config.headers?.['content-type']) {
    config.headers = config.headers || {};
    config.headers['Content-Type'] = 'application/json';
  }

  return config;
});

// On 401: refresh the access token once and retry. On a second 401
// (or if refresh fails), clear the session and redirect to /login.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';
    const skipRefresh =
      url.includes('/auth/login') || url.includes('/auth/refresh');

    if (status !== 401 || skipRefresh) {
      return Promise.reject(error);
    }

    // The retried request failed again -> give up.
    if (originalRequest._retry) {
      forceLogout();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    const refreshToken = getStoredRefreshToken();
    if (!refreshToken) {
      forceLogout();
      return Promise.reject(error);
    }

    try {
      const { data } = await axios.post(`${baseURL}/auth/refresh`, {
        refreshToken,
      });
      const newAccessToken = data?.data?.accessToken ?? data?.accessToken;
      if (!newAccessToken) {
        throw new Error('No access token returned from refresh');
      }

      // Persist the new access token to the same storage the user chose.
      const { user, refreshToken: rt, setAuth } = useAuthStore.getState();
      setAuth(user, newAccessToken, rt, getRemember());

      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api(originalRequest);
    } catch (refreshError) {
      forceLogout();
      return Promise.reject(refreshError);
    }
  }
);

function forceLogout() {
  useAuthStore.getState().clearAuth();
  if (window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
}

export default api;

import { create } from 'zustand';

export const ACCESS_TOKEN_KEY = 'cp_access_token';
export const REFRESH_TOKEN_KEY = 'cp_refresh_token';
export const USER_KEY = 'cp_user';
export const REMEMBER_KEY = 'cp_remember';

const TOKEN_KEYS = [ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY];

// --- Storage helpers (read from localStorage first, then sessionStorage) ---

export function getStoredAccessToken() {
  try {
    return (
      localStorage.getItem(ACCESS_TOKEN_KEY) ??
      sessionStorage.getItem(ACCESS_TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

export function getStoredRefreshToken() {
  try {
    return (
      localStorage.getItem(REFRESH_TOKEN_KEY) ??
      sessionStorage.getItem(REFRESH_TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

export function getRemember() {
  try {
    return localStorage.getItem(REMEMBER_KEY) === 'true';
  } catch {
    return false;
  }
}

function removeFromBothStorages() {
  for (const store of [localStorage, sessionStorage]) {
    try {
      TOKEN_KEYS.forEach((k) => store.removeItem(k));
    } catch {
      /* ignore */
    }
  }
}

export const useAuthStore = create((set) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isAuthenticated: false,

  /**
   * Persist the session.
   *  remember=true  -> tokens kept in localStorage (survive browser restart)
   *  remember=false -> tokens kept in sessionStorage (cleared on tab close)
   * The remember preference itself is always saved in localStorage.
   */
  setAuth: (user, accessToken, refreshToken, remember = true) => {
    const primary = remember ? localStorage : sessionStorage;
    const other = remember ? sessionStorage : localStorage;
    try {
      // Avoid stale duplicates in the other storage.
      TOKEN_KEYS.forEach((k) => other.removeItem(k));
      if (accessToken) primary.setItem(ACCESS_TOKEN_KEY, accessToken);
      if (refreshToken) primary.setItem(REFRESH_TOKEN_KEY, refreshToken);
      if (user) primary.setItem(USER_KEY, JSON.stringify(user));
      localStorage.setItem(REMEMBER_KEY, remember ? 'true' : 'false');
    } catch {
      /* ignore storage errors */
    }
    set({
      user: user ?? null,
      accessToken: accessToken ?? null,
      refreshToken: refreshToken ?? null,
      isAuthenticated: Boolean(accessToken),
    });
  },

  /** Wipe the session from BOTH storages. */
  clearAuth: () => {
    removeFromBothStorages();
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
    });
  },

  /** Rehydrate from localStorage first, then sessionStorage. */
  loadFromStorage: () => {
    try {
      const accessToken = getStoredAccessToken();
      const refreshToken = getStoredRefreshToken();
      const rawUser =
        localStorage.getItem(USER_KEY) ?? sessionStorage.getItem(USER_KEY);
      const user = rawUser ? JSON.parse(rawUser) : null;
      set({
        user,
        accessToken,
        refreshToken,
        isAuthenticated: Boolean(accessToken),
      });
    } catch {
      set({
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
      });
    }
  },
}));

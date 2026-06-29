import { useEffect, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import router from './router';
import api from './api/axios';
import {
  useAuthStore,
  getStoredAccessToken,
  getStoredRefreshToken,
  getRemember,
} from './store/authStore';

export default function App() {
  const loadFromStorage = useAuthStore((s) => s.loadFromStorage);
  const setAuth = useAuthStore((s) => s.setAuth);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    loadFromStorage();
    setHydrated(true);

    // If a session exists, refresh the user (role + permissions) so any
    // permission changes take effect on reload.
    if (getStoredAccessToken()) {
      api
        .get('/auth/me')
        .then(({ data }) => {
          const me = data?.data ?? data;
          if (me) {
            setAuth(
              me,
              getStoredAccessToken(),
              getStoredRefreshToken(),
              getRemember()
            );
          }
        })
        .catch(() => {
          /* token may be invalid; interceptor handles refresh/redirect */
        });
    }
  }, [loadFromStorage, setAuth]);

  // Wait for the session to rehydrate so protected routes don't flash /login.
  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-slate-400">
        Loading…
      </div>
    );
  }

  return <RouterProvider router={router} />;
}

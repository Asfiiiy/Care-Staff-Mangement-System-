import { Outlet, useNavigate } from 'react-router-dom';
import { LogOut, UserCircle2 } from 'lucide-react';
import Sidebar from '../components/ui/Sidebar';
import { useAuthStore } from '../store/authStore';
import api from '../api/axios';

export default function DashboardLayout() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const roleName = user?.role?.name || 'Member';

  async function handleLogout() {
    try {
      await api.post('/auth/logout', { refreshToken });
    } catch {
      /* ignore network errors on logout */
    } finally {
      clearAuth();
      navigate('/login', { replace: true });
    }
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="text-sm text-slate-500">
            Welcome back,{' '}
            <span className="font-medium text-slate-800">
              {user?.name || user?.email || 'User'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm">
              <UserCircle2 className="h-7 w-7 text-slate-400" />
              <div className="leading-tight">
                <div className="font-medium text-slate-800">
                  {user?.name || user?.email}
                </div>
                <div className="text-xs text-slate-400">{roleName}</div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

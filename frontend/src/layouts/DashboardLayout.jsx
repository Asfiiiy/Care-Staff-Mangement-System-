import { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { LogOut, Menu } from 'lucide-react';
import Sidebar from '../components/ui/Sidebar';
import Footer from '../components/ui/Footer';
import { useAuthStore } from '../store/authStore';
import api from '../api/axios';
import Avatar from '../components/ui/Avatar';

const SIDEBAR_COLLAPSED_KEY = 'carepulse-sidebar-collapsed';

function readSidebarCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function DashboardLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);

  const roleName = user?.role?.name || 'Member';
  const displayName = user?.name || user?.email || 'User';

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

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
      <Sidebar
        mobileOpen={sidebarOpen}
        collapsed={sidebarCollapsed}
        onClose={() => setSidebarOpen(false)}
        onToggleCollapsed={toggleSidebarCollapsed}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:h-16 sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:inline-flex"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Sidebar on' : 'Sidebar off'}
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="hidden truncate text-sm text-slate-500 sm:block">
              Welcome back,{' '}
              <span className="font-medium text-slate-800">{displayName}</span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            <div className="flex items-center gap-2 text-sm">
              <Avatar
                name={displayName}
                profilePicture={user?.profile_picture}
                className="h-8 w-8 rounded-full border border-slate-200"
              />
              <div className="hidden leading-tight md:block">
                <div className="max-w-[10rem] truncate font-medium text-slate-800 lg:max-w-none">
                  {displayName}
                </div>
                <div className="text-xs text-slate-400">{roleName}</div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 sm:px-3"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col sm:min-h-[calc(100dvh-4rem)]">
            <main className="flex-1 p-3 sm:p-4 lg:p-6">
              <Outlet />
            </main>
            <Footer />
          </div>
        </div>
      </div>
    </div>
  );
}

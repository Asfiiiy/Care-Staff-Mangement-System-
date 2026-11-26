import { Outlet } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import Footer from '../components/ui/Footer';

export default function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-sidebar to-primary">
      <div className="flex flex-1 items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 backdrop-blur">
            <HeartPulse className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-2xl font-semibold text-white">CarePulse</h1>
          <p className="text-sm text-indigo-200">Rota Management System</p>
        </div>

        <div className="rounded-2xl bg-white p-8 shadow-xl">
          <Outlet />
        </div>
      </div>
      </div>
      <Footer />
    </div>
  );
}

import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { ToastContainer } from '@/components/ui/toast';
import { useAuthStore } from '@/stores/auth.store';
import { useNavigate } from 'react-router-dom';

export const AppLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  if (user?.role === 'viewer') {
    return (
      <div className="min-h-screen bg-bg-base text-fg-primary flex items-center justify-center p-6">
        <div className="max-w-lg rounded-[12px] border border-border-default bg-bg-card p-8 text-center space-y-4">
          <h1 className="text-title font-[510]">Tu cuenta espera aprobación</h1>
          <p className="text-body text-fg-secondary">
            Un administrador debe asignarte un rol antes de que puedas acceder a los datos y herramientas del espacio de trabajo.
          </p>
          <button
            className="rounded-[6px] bg-bg-brand px-4 py-2 text-body text-white"
            onClick={() => { logout(); navigate('/login'); }}
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-bg-base text-fg-primary">
      {/* Sidebar Navigation */}
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(!collapsed)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Header with integrated simulation badge */}
        <Header onOpenMobile={() => setMobileOpen(true)} />

        {/* Page View Container */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>

        {/* Global Toast Notifications */}
        <ToastContainer />
      </div>
    </div>
  );
};

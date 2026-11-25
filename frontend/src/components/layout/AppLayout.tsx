import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import ToastContainer from '../ui/Toast';
import ConfirmModal from '../ui/ConfirmModal';
import { useAuth } from '../../hooks/useAuth';

export const AppLayout: React.FC = () => {
  const { logout } = useAuth();
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const location = useLocation();
  const [isNavigating, setIsNavigating] = useState<boolean>(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState<boolean>(false);

  // Trigger brief smooth transition on route changes
  useEffect(() => {
    setIsNavigating(true);
    const timer = setTimeout(() => {
      setIsNavigating(false);
    }, 280);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-100 font-sans relative">
      {/* Top Route Loading Indicator Bar */}
      {isNavigating && (
        <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-gradient-to-r from-brand-500 via-purple-500 to-brand-400 animate-pulse" />
      )}

      {/* Toast Notification Container */}
      <ToastContainer />

      {/* Persistent Left Sidebar */}
      <Sidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        onLogoutClick={() => setIsLogoutConfirmOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Header */}
        <Header onLogoutClick={() => setIsLogoutConfirmOpen(true)} />

        {/* Dynamic Page Outlet with smooth transition */}
        <main className={`flex-1 overflow-y-auto bg-slate-50 p-6 transition-opacity duration-200 ${isNavigating ? 'opacity-60' : 'opacity-100'}`}>
          <Outlet />
        </main>
      </div>

      {/* Modal Warning Konfirmasi Logout */}
      <ConfirmModal
        isOpen={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        onConfirm={logout}
        title="Konfirmasi Keluar"
        message="Apakah Anda yakin untuk keluar dari sistem Fidelia POS?"
        confirmText="Ya, Keluar"
        cancelText="Batal"
        variant="warning"
      />
    </div>
  );
};

export default AppLayout;

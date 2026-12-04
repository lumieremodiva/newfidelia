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
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const location = useLocation();
  const [isNavigating, setIsNavigating] = useState<boolean>(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState<boolean>(false);

  // Close the mobile navigation whenever the user moves to another page.
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname]);

  // Close the mobile drawer with Escape without affecting the desktop sidebar.
  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileSidebarOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [mobileSidebarOpen]);

  // Trigger brief smooth transition on route changes
  useEffect(() => {
    setIsNavigating(true);
    const timer = setTimeout(() => {
      setIsNavigating(false);
    }, 280);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-slate-100 font-sans">
      {/* Top Route Loading Indicator Bar */}
      {isNavigating && (
        <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-gradient-to-r from-brand-500 via-purple-500 to-brand-400 animate-pulse" />
      )}

      {/* Toast Notification Container */}
      <ToastContainer />

      {/* Mobile drawer overlay */}
      <button
        type="button"
        aria-label="Tutup menu"
        aria-hidden={!mobileSidebarOpen}
        tabIndex={mobileSidebarOpen ? 0 : -1}
        onClick={() => setMobileSidebarOpen(false)}
        className={`fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-[2px] transition-opacity duration-200 lg:hidden ${
          mobileSidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Persistent Left Sidebar / mobile drawer */}
      <Sidebar
        collapsed={mobileSidebarOpen ? false : collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
        onLogoutClick={() => setIsLogoutConfirmOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Header */}
        <Header
          onMenuClick={() => setMobileSidebarOpen(true)}
          onLogoutClick={() => setIsLogoutConfirmOpen(true)}
        />

        {/* Dynamic Page Outlet with smooth transition */}
        <main
          className={`flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] transition-opacity duration-200 sm:p-6 ${
            isNavigating ? 'opacity-60' : 'opacity-100'
          }`}
        >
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

import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Bell, LogOut } from 'lucide-react';

interface HeaderProps {
  onLogoutClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onLogoutClick }) => {
  const { user, logout } = useAuth();

  return (
    <header className="h-16 bg-slate-900 border-b border-slate-800 px-6 flex items-center justify-between shrink-0 z-20 text-slate-300 select-none">
      {/* Left empty container to keep right actions aligned */}
      <div />

      {/* Right Actions */}
      <div className="flex items-center gap-3">
        {/* Notification bell */}
        <button className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors relative">
          <Bell className="w-4 h-4" />
          <span className="w-2 h-2 bg-brand-500 rounded-full absolute top-1.5 right-1.5 ring-2 ring-slate-900" />
        </button>

        <div className="h-6 w-px bg-slate-800 mx-1" />

        {/* Active Role Badge */}
        <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-600/20 text-brand-300 border border-brand-500/30">
          {user?.roles?.[0]?.name || 'Staf'}
        </span>

        {/* Logout */}
        <button
          onClick={onLogoutClick || logout}
          className="p-2 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors"
          title="Keluar / Logout"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};

export default Header;

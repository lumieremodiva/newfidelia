import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Bell, LogOut, Menu } from 'lucide-react';

interface HeaderProps {
  onMenuClick?: () => void;
  onLogoutClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onMenuClick, onLogoutClick }) => {
  const { user, logout } = useAuth();

  return (
    <header className="z-20 flex h-14 shrink-0 select-none items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 text-slate-300 sm:h-16 sm:px-6">
      {/* Mobile brand + drawer trigger. The desktop sidebar carries the brand instead. */}
      <div className="flex min-w-0 items-center gap-2 lg:hidden">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Buka menu navigasi"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-slate-800 hover:text-white active:bg-slate-700"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-brand-600 to-brand-400 text-sm font-black text-white shadow-lg shadow-brand-600/30">
          F
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold leading-tight tracking-tight text-white">
            FIDELIA <span className="text-brand-400">POS</span>
          </p>
          <p className="truncate text-[10px] font-medium leading-tight text-slate-400">
            {user?.roles?.[0]?.name || 'Staf'}
          </p>
        </div>
      </div>

      {/* Keeps the desktop actions aligned to the right. */}
      <div className="hidden lg:block" />

      {/* Right Actions */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-3">
        {/* Notification bell */}
        <button
          type="button"
          aria-label="Notifikasi"
          className="relative hidden h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white sm:flex"
        >
          <Bell className="w-4 h-4" />
          <span className="w-2 h-2 bg-brand-500 rounded-full absolute top-1.5 right-1.5 ring-2 ring-slate-900" />
        </button>

        <div className="mx-1 hidden h-6 w-px bg-slate-800 sm:block" />

        {/* Active Role Badge */}
        <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-600/20 text-brand-300 border border-brand-500/30">
          {user?.roles?.[0]?.name || 'Staf'}
        </span>

        {/* Logout */}
        <button
          onClick={onLogoutClick || logout}
          aria-label="Keluar"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-400 active:bg-slate-700"
          title="Keluar / Logout"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};

export default Header;

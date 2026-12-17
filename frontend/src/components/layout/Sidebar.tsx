import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { SHOW_APPOINTMENTS } from '../../config/features';
import {
  LayoutDashboard,
  Store,
  History,
  Camera,
  Scissors,
  Package,
  Percent,
  BadgeDollarSign,
  Calendar,
  Users,
  ShieldCheck,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Tag,
  Briefcase,
  Shield,
  Scale,
  LogOut,
  Coins,
  DollarSign,
  Calculator,
  CreditCard,
  Receipt,
  Wallet,
  FileText,
  X
} from 'lucide-react';
import { clsx } from 'clsx';

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  onLogoutClick?: () => void;
}

const turnoverLinks = [
  { to: '/laporan/omset', label: 'Tahun 2027' },
  { to: '/laporan/2022-2026', label: 'Tahun 2022-2026' },
  { to: '/laporan/2014-2022', label: 'Tahun 2014-2022' },
];

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  setCollapsed,
  mobileOpen = false,
  onMobileClose,
  onLogoutClick,
}) => {
  const { user, hasPermission, hasAnyPermission, isCashier, isStylist: isEmployee, logout } = useAuth();

  const showMasterData = !isCashier && !isEmployee;

  // Pemisah "MASTER DATA" hanya tampil bila akun ini memang punya akses ke salah satu menu
  // master data di bawahnya, supaya tidak ada judul menggantung untuk akun staf biasa.
  const canSeeMasterData = showMasterData && hasAnyPermission([
    'report:view',
    'commission:view',
    'commission:manage',
    'service:view',
    'service:manage',
    'category:view',
    'product:view',
    'unit:view',
    'discount:view',
    'charge:view',
    'payroll:view',
    'payroll:manage',
    'customer:view',
    'customer:manage',
    'membership:view',
    'payment_method:view',
    'user:view',
    'rbac:manage',
  ]);
  const location = useLocation();

  const isTurnoverActive = turnoverLinks.some(link => link.to === location.pathname);
  const [isTurnoverOpen, setIsTurnoverOpen] = useState(isTurnoverActive);
  useEffect(() => {
    if (isTurnoverActive) setIsTurnoverOpen(true);
  }, [isTurnoverActive, location.pathname]);

  // Expand services dropdown automatically if on a /services subroute
  const isServicesActive = location.pathname.startsWith('/services') || location.pathname === '/products';
  const [isServicesOpen, setIsServicesOpen] = useState<boolean>(isServicesActive);

  // Expand Charges & Discounts dropdown automatically
  const isDiscountsActive = location.pathname === '/discounts' || location.pathname === '/charges';
  const [isDiscountsOpen, setIsDiscountsOpen] = useState<boolean>(isDiscountsActive);

  // Expand Payroll dropdown automatically if on a /payroll subroute
  const isPayrollActive = location.pathname.startsWith('/payroll');
  const [isPayrollOpen, setIsPayrollOpen] = useState<boolean>(isPayrollActive);

  // Expand User & Access Management dropdown automatically if on an /access/* route
  const isAccessActive =
    location.pathname.startsWith('/access') ||
    location.pathname === '/rbac' ||
    location.pathname === '/users' ||
    location.pathname === '/roles' ||
    location.pathname === '/positions';
  const [isAccessOpen, setIsAccessOpen] = useState<boolean>(isAccessActive);

  useEffect(() => {
    if (isServicesActive && !isServicesOpen) {
      setIsServicesOpen(true);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (isPayrollActive && !isPayrollOpen) {
      setIsPayrollOpen(true);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (isDiscountsActive && !isDiscountsOpen) {
      setIsDiscountsOpen(true);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (isAccessActive && !isAccessOpen) {
      setIsAccessOpen(true);
    }
  }, [location.pathname]);

  return (
    <aside
      className={clsx(
        'fixed inset-y-0 left-0 z-40 flex h-[100dvh] w-[86vw] max-w-[320px] select-none flex-col border-r border-slate-800 bg-slate-900 text-slate-300 transition-transform duration-300 lg:relative lg:inset-auto lg:z-30 lg:h-screen lg:max-w-none lg:translate-x-0 lg:shrink-0 lg:transition-none',
        mobileOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full',
        collapsed ? 'lg:w-20' : 'lg:w-64'
      )}
    >
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800 bg-slate-950/40">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-brand-400 flex items-center justify-center text-white font-black shadow-lg shadow-brand-600/30 shrink-0">
            F
          </div>
          {!collapsed && (
            <div className="truncate">
              <h1 className="font-extrabold text-base text-white tracking-tight leading-none">
                FIDELIA <span className="text-brand-400">POS</span>
              </h1>
              <p className="text-[10px] text-slate-400 font-medium tracking-wider uppercase mt-0.5">
                Salon Management
              </p>
            </div>
          )}
        </div>

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="hidden rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white lg:block"
          title={collapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        {onMobileClose && (
          <button
            type="button"
            onClick={onMobileClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white lg:hidden"
            title="Tutup menu"
            aria-label="Tutup menu navigasi"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        {/* Dashboard */}
        {!isEmployee && (
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">Dashboard</span>}
          </NavLink>
        )}

        {/* POS Kasir */}
        {!isEmployee && hasAnyPermission(['pos:view', 'pos:checkout', 'pos:access']) && (
          <NavLink
            to="/pos"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <Store className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">POS Kasir</span>}
          </NavLink>
        )}

        {/* History Transaksi */}
        {(!isEmployee || isCashier) && hasAnyPermission(['pos:history', 'pos:view', 'pos:access']) && (
          <NavLink
            to="/pos/history"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <History className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">History Transaksi</span>}
          </NavLink>
        )}

        {/* Closing Kasir / Rekap Shift */}
        {(!isEmployee || isCashier) && hasAnyPermission(['pos:history', 'pos:view', 'pos:access', 'report:view']) && (
          <NavLink
            to="/pos/closing"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <Calculator className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">Closing Kasir</span>}
          </NavLink>
        )}

        {(!isEmployee && hasPermission('cash:manage')) && (
          <NavLink
            to="/pengeluaran"
            title={collapsed ? 'Pengeluaran' : undefined}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <Wallet className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">Pengeluaran</span>}
          </NavLink>
        )}

        {/* Absensi Kamera */}
        <NavLink
          to="/attendance"
          className={({ isActive }) =>
            clsx(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
              isActive
                ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
            )
          }
        >
          <div className="shrink-0 transition-transform group-hover:scale-110">
            <Camera className="w-5 h-5" />
          </div>
          {!collapsed && <span className="truncate">Absensi Kamera</span>}
        </NavLink>

        {/* Komisi Saya - data pribadi akun yang login (komisi, absensi, slip gaji).
            Admin boleh membuka, tetapi isinya selalu data milik akun itu sendiri. */}
        {(
          hasPermission('commission:view_own') ||
          hasPermission('attendance:view_own') ||
          hasPermission('payroll:view_own')
        ) && (
          <NavLink
            to="/komisi-saya"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <Sparkles className="w-5 h-5 text-amber-400" />
            </div>
            {!collapsed && <span className="truncate">Komisi Saya</span>}
          </NavLink>
        )}

        {/* Booking & Jadwal — disembunyikan lewat feature flag (kode tetap utuh) */}
        {!isEmployee && SHOW_APPOINTMENTS &&
          hasAnyPermission(['appointment:view', 'appointment:view_own', 'appointment:manage']) && (
          <NavLink
            to="/appointments"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <Calendar className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">Booking & Jadwal</span>}
          </NavLink>
        )}

        {/* Stok Barang */}
        {!isEmployee && hasPermission('inventory:view') && (
          <NavLink
            to="/inventory"
            title={collapsed ? 'Stok Barang' : undefined}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <Package className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">Stok Barang</span>}
          </NavLink>
        )}

        {/* Pemisah: bagian aplikasi (operasional) vs MASTER DATA */}
        {canSeeMasterData && (
          <div className={clsx('pt-4 pb-1', collapsed && 'pt-3')} role="separator" aria-label="Master Data">
            <div className="flex items-center gap-2 px-1">
              <span className="h-px flex-1 bg-slate-700" />
              {!collapsed && (
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 whitespace-nowrap">
                  Master Data
                </span>
              )}
              <span className={clsx('h-px bg-slate-700', collapsed ? 'flex-1' : 'w-8')} />
            </div>
          </div>
        )}

        {showMasterData && hasPermission('report:view') && (
          <div className="space-y-1">
            <button
              type="button"
              aria-expanded={!collapsed && isTurnoverOpen}
              aria-controls="turnover-menu"
              aria-label="Laporan Tahunan"
              title={collapsed ? 'Laporan Tahunan' : undefined}
              onClick={() => {
                if (collapsed) {
                  setCollapsed(false);
                  setIsTurnoverOpen(true);
                } else {
                  setIsTurnoverOpen(open => !open);
                }
              }}
              className={clsx(
                'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isTurnoverActive && !isTurnoverOpen
                  ? 'bg-brand-600/20 text-brand-300'
                  : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
              )}
            >
              <span className="flex items-center gap-3">
                <FileText className="h-5 w-5 shrink-0 text-brand-400" aria-hidden="true" />
                {!collapsed && <span className="truncate">Laporan Tahunan</span>}
              </span>
              {!collapsed && <ChevronDown className={clsx('h-4 w-4 transition-transform', isTurnoverOpen && 'rotate-180')} aria-hidden="true" />}
            </button>
            {!collapsed && isTurnoverOpen && (
              <div id="turnover-menu" className="my-1 ml-5 space-y-1 border-l-2 border-slate-800 pl-6 pr-1">
                {turnoverLinks.map(link => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    className={({ isActive }) => clsx(
                      'block rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                      isActive ? 'bg-brand-600 font-bold text-white' : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                    )}
                  >
                    {link.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        )}

        {showMasterData && hasAnyPermission(['commission:view', 'commission:manage']) && (
          <NavLink
            to="/laporan-komisi"
            title={collapsed ? 'Laporan Komisi' : undefined}
            className={({ isActive }) => clsx(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
              isActive ? 'bg-brand-600 text-white' : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
            )}
          >
            <Coins className="h-5 w-5 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">Laporan Komisi</span>}
          </NavLink>
        )}

        {/* DROPDOWN: Layanan & Produk */}
        {showMasterData && hasAnyPermission(['service:view', 'service:manage']) && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                if (collapsed) {
                  setCollapsed(false);
                  setIsServicesOpen(true);
                } else {
                  setIsServicesOpen(!isServicesOpen);
                }
              }}
              className={clsx(
                'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isServicesActive && !isServicesOpen
                  ? 'bg-brand-600/20 text-brand-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )}
            >
              <div className="flex items-center gap-3">
                <div className="shrink-0 transition-transform group-hover:scale-110 text-brand-400">
                  <Scissors className="w-5 h-5" />
                </div>
                {!collapsed && <span className="truncate">Layanan & Produk</span>}
              </div>
              {!collapsed && (
                <ChevronDown
                  className={clsx(
                    'w-4 h-4 text-slate-400 transition-transform duration-200',
                    isServicesOpen ? 'rotate-180 text-brand-400' : ''
                  )}
                />
              )}
            </button>

            {/* Submenu Links */}
            {isServicesOpen && !collapsed && (
              <div className="pl-6 pr-1 space-y-1 border-l-2 border-slate-800 ml-5 my-1 animate-in fade-in slide-in-from-top-2 duration-150">
                {/* 1. Kategori */}
                <NavLink
                  to="/services/categories"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>Kategori</span>
                </NavLink>

                {/* 2. Layanan */}
                <NavLink
                  to="/services/list"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive || location.pathname === '/services'
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Layanan</span>
                </NavLink>

                {/* 3. Produk */}
                <NavLink
                  to="/services/products"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive || location.pathname === '/products'
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Produk</span>
                </NavLink>

                {/* 4. Satuan / Tolok Ukur */}
                <NavLink
                  to="/services/units"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive || location.pathname === '/units'
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Satuan</span>
                </NavLink>
              </div>
            )}
          </div>
        )}

        {/* DROPDOWN: Charge & Diskon */}
        {showMasterData && hasAnyPermission(['discount:view', 'charge:view', 'charge:manage']) && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                if (collapsed) {
                  setCollapsed(false);
                  setIsDiscountsOpen(true);
                } else {
                  setIsDiscountsOpen(!isDiscountsOpen);
                }
              }}
              className={clsx(
                'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isDiscountsActive && !isDiscountsOpen
                  ? 'bg-brand-600/20 text-brand-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )}
            >
              <div className="flex items-center gap-3">
                <div className="shrink-0 transition-transform group-hover:scale-110 text-amber-400">
                  <Tag className="w-5 h-5" />
                </div>
                {!collapsed && <span className="truncate">Charge & Diskon</span>}
              </div>
              {!collapsed && (
                <ChevronDown
                  className={clsx(
                    'w-4 h-4 text-slate-400 transition-transform duration-200',
                    isDiscountsOpen ? 'rotate-180 text-amber-400' : ''
                  )}
                />
              )}
            </button>

            {/* Submenu Links */}
            {isDiscountsOpen && !collapsed && (
              <div className="pl-6 pr-1 space-y-1 border-l-2 border-slate-800 ml-5 my-1 animate-in fade-in slide-in-from-top-2 duration-150">
                {/* 1. Diskon Dinamis */}
                {hasPermission('discount:view') && (
                  <NavLink
                    to="/discounts"
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                        isActive
                          ? 'bg-brand-600 text-white font-bold shadow-sm'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                      )
                    }
                  >
                    <Percent className="w-3.5 h-3.5" />
                    <span>Diskon Dinamis</span>
                  </NavLink>
                )}

                {/* 2. Biaya Tambahan & Pajak */}
                <NavLink
                  to="/charges"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Biaya & Pajak</span>
                </NavLink>
              </div>
            )}
          </div>
        )}

        {/* DROPDOWN: Gaji & Komisi (Khusus Administrator / Manager dengan payroll:manage) */}
        {showMasterData && hasAnyPermission(['payroll:view', 'payroll:create', 'payroll:update', 'payroll:manage']) && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                if (collapsed) {
                  setCollapsed(false);
                  setIsPayrollOpen(true);
                } else {
                  setIsPayrollOpen(!isPayrollOpen);
                }
              }}
              className={clsx(
                'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isPayrollActive && !isPayrollOpen
                  ? 'bg-brand-600/20 text-brand-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )}
            >
              <div className="flex items-center gap-3">
                <div className="shrink-0 transition-transform group-hover:scale-110 text-emerald-400">
                  <BadgeDollarSign className="w-5 h-5" />
                </div>
                {!collapsed && <span className="truncate">Gaji & Komisi</span>}
              </div>
              {!collapsed && (
                <ChevronDown
                  className={clsx(
                    'w-4 h-4 text-slate-400 transition-transform duration-200',
                    isPayrollOpen ? 'rotate-180 text-emerald-400' : ''
                  )}
                />
              )}
            </button>

            {/* Submenu Links */}
            {isPayrollOpen && !collapsed && (
              <div className="pl-6 pr-1 space-y-1 border-l-2 border-slate-800 ml-5 my-1 animate-in fade-in slide-in-from-top-2 duration-150">
                {/* 1. Periode Penggajian & Slip */}
                <NavLink
                  to="/payroll/periods"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive || location.pathname === '/payroll'
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Periode Penggajian</span>
                </NavLink>

                {/* 2. Struktur Gaji Pokok (Base Salary) */}
                <NavLink
                  to="/payroll/structure"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Struktur Gaji Pokok</span>
                </NavLink>

                {/* 3. Komponen Gaji (Kasbon, Tunjangan, Denda) */}
                <NavLink
                  to="/payroll/components"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>Komponen Gaji</span>
                </NavLink>

                {/* 4. Formula & Rumus Gaji */}
                <NavLink
                  to="/payroll/formulas"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Formula & Rumus Gaji</span>
                </NavLink>
              </div>
            )}
          </div>
        )}

        {/* Slip gaji pribadi untuk akun dengan akses Master Data tanpa akses kelola payroll */}
        {showMasterData && !hasAnyPermission(['payroll:view', 'payroll:create', 'payroll:update', 'payroll:manage']) && hasPermission('payroll:view_own') && (
          <NavLink
            to="/payroll/my-slips"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive || location.pathname === '/payroll/my-slips'
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110 text-emerald-400">
              <BadgeDollarSign className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">Gaji</span>}
          </NavLink>
        )}

        {/* Membership */}
        {showMasterData && hasAnyPermission(['customer:view', 'customer:create', 'customer:update', 'customer:delete', 'customer:manage']) && (
          <NavLink
            to="/customers"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <Users className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">Membership</span>}
          </NavLink>
        )}

        {/* Metode Pembayaran Master Data */}
        {showMasterData && hasAnyPermission(['payment_method:view', 'payment_method:manage', 'pos:checkout']) && (
          <NavLink
            to="/payment-methods"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )
            }
          >
            <div className="shrink-0 transition-transform group-hover:scale-110">
              <CreditCard className="w-5 h-5" />
            </div>
            {!collapsed && <span className="truncate">Metode Pembayaran</span>}
          </NavLink>
        )}

        {/* DROPDOWN: User & Access Management */}
        {showMasterData && hasAnyPermission(['user:view', 'role:view', 'matrix:view', 'position:view', 'rbac:manage', 'user:manage']) && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                if (collapsed) {
                  setCollapsed(false);
                  setIsAccessOpen(true);
                } else {
                  setIsAccessOpen(!isAccessOpen);
                }
              }}
              className={clsx(
                'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isAccessActive && !isAccessOpen
                  ? 'bg-brand-600/20 text-brand-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
              )}
            >
              <div className="flex items-center gap-3">
                <div className="shrink-0 transition-transform group-hover:scale-110 text-indigo-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                {!collapsed && <span className="truncate">User & Access Management</span>}
              </div>
              {!collapsed && (
                <ChevronDown
                  className={clsx(
                    'w-4 h-4 text-slate-400 transition-transform duration-200',
                    isAccessOpen ? 'rotate-180 text-brand-400' : ''
                  )}
                />
              )}
            </button>

            {/* Submenu Links */}
            {isAccessOpen && !collapsed && (
              <div className="pl-6 pr-1 space-y-1 border-l-2 border-slate-800 ml-5 my-1 animate-in fade-in slide-in-from-top-2 duration-150">
                {/* 1. Users */}
                <NavLink
                  to="/access/users"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive || location.pathname === '/users' || location.pathname === '/rbac'
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Users (Pengguna)</span>
                </NavLink>

                {/* 2. Roles */}
                <NavLink
                  to="/access/roles"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive || location.pathname === '/roles'
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Roles (Peran Akses)</span>
                </NavLink>

                {/* 3. Access Matrix */}
                <NavLink
                  to="/access/matrix"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Access (Hak Akses)</span>
                </NavLink>

                {/* 4. Jabatan (Positions) */}
                <NavLink
                  to="/access/positions"
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                      isActive || location.pathname === '/positions'
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    )
                  }
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Jabatan (Master Jabatan)</span>
                </NavLink>
              </div>
            )}
          </div>
        )}
      </nav>

      {/* User Footer Profile */}
      <div className="p-3 border-t border-slate-800 bg-slate-950/50">
        <div className={clsx('flex items-center gap-3', collapsed ? 'justify-center' : 'justify-between')}>
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-full bg-slate-700 text-white font-bold flex items-center justify-center shrink-0 text-xs border border-slate-600">
              {user?.username?.slice(0, 2).toUpperCase() || 'US'}
            </div>
            {!collapsed && (
              <div className="truncate">
                <p className="text-xs font-semibold text-white truncate">{user?.full_name || user?.employee?.name || user?.username}</p>
                <p className="text-[10px] text-brand-400 font-medium truncate">
                  {user?.roles?.[0]?.name || 'Staff'} {user?.position?.name ? `• ${user?.position?.name}` : ''}
                </p>
              </div>
            )}
          </div>

          {!collapsed && (
            <button
              onClick={onLogoutClick || logout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;

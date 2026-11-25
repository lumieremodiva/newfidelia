import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { ShieldAlert } from 'lucide-react';
import Button from '../ui/Button';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /**
   * A single permission code, or a list of alternatives (any one grants access). Passing an
   * array mirrors the backend's RequireAnyPermission and avoids relying on umbrella codes
   * such as "product:manage" that are not part of the permission catalogue.
   */
  requiredPermission?: string | string[];
  requiredRole?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredPermission,
  requiredRole,
}) => {
  const { isAuthenticated, isLoading, hasPermission, hasAnyPermission, hasRole, isStylist } = useAuth();
  const location = useLocation();

  const permissionCodes =
    requiredPermission === undefined
      ? []
      : Array.isArray(requiredPermission)
        ? requiredPermission
        : [requiredPermission];

  const isAllowed =
    permissionCodes.length === 0 ||
    (permissionCodes.length === 1 ? hasPermission(permissionCodes[0]) : hasAnyPermission(permissionCodes));

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-900">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-300">Memuat Sistem Fidelia POS...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Permission Check
  if (!isAllowed) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Akses Ditolak (403 Forbidden)</h2>
        <p className="text-sm text-slate-500 max-w-md mt-2">
          Akun Anda tidak memiliki izin akses (<code>{permissionCodes.join(' / ')}</code>) untuk membuka halaman ini.
        </p>
        <div className="mt-6 flex gap-3">
          <Button variant="outline" onClick={() => window.history.back()}>
            Kembali
          </Button>
          {isStylist && (
            <Button variant="primary" onClick={() => window.location.href = '/stylist-portal'}>
              Buka Komisi Saya
            </Button>
          )}
        </div>
      </div>
    );
  }


  // Role Check
  if (requiredRole && !hasRole(requiredRole)) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Akses Khusus Role (403 Forbidden)</h2>
        <p className="text-sm text-slate-500 max-w-md mt-2">
          Halaman ini khusus untuk role <code>{requiredRole}</code>.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};

export default ProtectedRoute;

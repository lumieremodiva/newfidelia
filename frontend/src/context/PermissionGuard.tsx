import React from 'react';
import { useAuthStore } from '../store/useAuthStore';

interface PermissionGuardProps {
  permission?: string;
  role?: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export const Can: React.FC<PermissionGuardProps> = ({ permission, role, children, fallback = null }) => {
  const { hasPermission, hasRole } = useAuthStore();

  if (permission && !hasPermission(permission)) {
    return <>{fallback}</>;
  }

  if (role && !hasRole(role)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};

export default Can;

import { useAuthStore } from '../store/useAuthStore';

/**
 * Convenience flags derived from the permission catalogue that the backend seeds.
 * Every code below exists in the catalogue; umbrella codes such as "product:manage" or
 * "attendance:view_all" never existed and therefore always evaluated to false.
 */
export const usePermissions = () => {
  const { hasPermission, hasAnyPermission, hasRole, user } = useAuthStore();

  const canAccessPOS = hasAnyPermission(['pos:view', 'pos:checkout', 'pos:access']);
  const canCheckout = hasPermission('pos:checkout');
  const canVoid = hasPermission('pos:void');
  const canManageRBAC = hasAnyPermission(['role:view', 'role:create', 'role:update', 'matrix:view', 'matrix:update']);
  const canManageServices = hasAnyPermission(['service:create', 'service:update', 'service:delete']);
  const canManageInventory = hasAnyPermission(['inventory:create', 'inventory:update']);
  const canManageDiscounts = hasAnyPermission(['discount:create', 'discount:update', 'discount:delete']);
  const canManagePayroll = hasAnyPermission(['payroll:view', 'payroll:create', 'payroll:update']);
  const canManageDayOff = hasAnyPermission(['day_off:create', 'day_off:delete']);
  const canViewAllAttendance = hasPermission('attendance:view');

  return {
    permissions: user?.permissions || [],
    hasPermission,
    hasAnyPermission,
    hasRole,
    canAccessPOS,
    canCheckout,
    canVoid,
    canManageRBAC,
    canManageServices,
    canManageInventory,
    canManageDiscounts,
    canManagePayroll,
    canManageDayOff,
    canViewAllAttendance,
  };
};

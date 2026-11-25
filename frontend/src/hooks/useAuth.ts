import { useAuthStore } from '../store/useAuthStore';

export const useAuth = () => {
  const {
    user,
    token,
    isAuthenticated,
    isLoading,
    setAuth,
    logout,
    hasPermission,
    hasAnyPermission,
    hasRole,
  } = useAuthStore();

  return {
    user,
    token,
    isAuthenticated,
    isLoading,
    setAuth,
    logout,
    hasPermission,
    hasAnyPermission,
    hasRole,
    employeeId: user?.employee_id || user?.employee?.id,
    isSuperAdmin: hasRole('super_admin'),
    isCashier: hasRole('cashier'),
    // The seeded role catalogue only has super_admin / manager / cashier / employee.
    // "employee" is the staff-level role used by the stylist portal.
    isStylist: hasRole('employee'),
  };
};

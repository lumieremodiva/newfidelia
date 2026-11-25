import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from './useAuthStore';
import type { Role, User } from '../types';

const buildRole = (slug: string): Role => ({
  id: `role-${slug}`,
  name: slug,
  slug,
});

const buildUser = (overrides: Partial<User> = {}): User => ({
  id: 'user-1',
  username: 'kasir',
  email: 'kasir@fidelia.test',
  is_active: true,
  roles: [],
  permissions: [],
  ...overrides,
});

describe('useAuthStore permission helpers', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false, isLoading: false });
  });

  describe('hasPermission', () => {
    it('grants every code when the user holds the *:* wildcard', () => {
      useAuthStore.setState({ user: buildUser({ permissions: ['*:*'] }) });

      const { hasPermission } = useAuthStore.getState();
      expect(hasPermission('pos:checkout')).toBe(true);
      expect(hasPermission('payroll:manage')).toBe(true);
      expect(hasPermission('something:entirely-made-up')).toBe(true);
    });

    it('grants every code to a super_admin role even without the wildcard', () => {
      useAuthStore.setState({
        user: buildUser({ permissions: [], roles: [buildRole('super_admin')] }),
      });

      const { hasPermission } = useAuthStore.getState();
      expect(hasPermission('user:delete')).toBe(true);
      expect(hasPermission('rbac:manage')).toBe(true);
    });

    it('treats sysadmin and owner as super roles as well', () => {
      useAuthStore.setState({
        user: buildUser({ roles: [buildRole('sysadmin')] }),
      });
      expect(useAuthStore.getState().hasPermission('inventory:update')).toBe(true);

      useAuthStore.setState({
        user: buildUser({ roles: [buildRole('owner')] }),
      });
      expect(useAuthStore.getState().hasPermission('inventory:update')).toBe(true);
    });

    it('only grants codes present in the permission list', () => {
      useAuthStore.setState({
        user: buildUser({ permissions: ['pos:view', 'pos:checkout'] }),
      });

      const { hasPermission } = useAuthStore.getState();
      expect(hasPermission('pos:view')).toBe(true);
      expect(hasPermission('pos:checkout')).toBe(true);
      expect(hasPermission('pos:refund')).toBe(false);
      expect(hasPermission('user:delete')).toBe(false);
    });

    it('denies everything when there is no user', () => {
      expect(useAuthStore.getState().hasPermission('pos:view')).toBe(false);
    });
  });

  describe('hasAnyPermission', () => {
    it('accepts when at least one of the codes matches', () => {
      useAuthStore.setState({ user: buildUser({ permissions: ['appointment:view_own'] }) });

      const { hasAnyPermission } = useAuthStore.getState();
      expect(hasAnyPermission(['appointment:view', 'appointment:view_own'])).toBe(true);
      expect(hasAnyPermission(['appointment:manage', 'appointment:create'])).toBe(false);
    });

    it('denies when the user holds none of the codes', () => {
      useAuthStore.setState({ user: buildUser({ permissions: ['pos:view'] }) });

      expect(useAuthStore.getState().hasAnyPermission(['payroll:view', 'payroll:manage'])).toBe(
        false,
      );
    });

    it('lets a wildcard user pass any permission gate', () => {
      useAuthStore.setState({ user: buildUser({ permissions: ['*:*'] }) });

      expect(useAuthStore.getState().hasAnyPermission(['rbac:manage', 'matrix:update'])).toBe(true);
    });

    it('treats an empty requirement list as "no gate"', () => {
      useAuthStore.setState({ user: buildUser() });

      expect(useAuthStore.getState().hasAnyPermission([])).toBe(true);
    });
  });

  describe('hasRole', () => {
    it('matches the role slug exactly', () => {
      useAuthStore.setState({
        user: buildUser({ roles: [buildRole('cashier'), buildRole('stylist')] }),
      });

      const { hasRole } = useAuthStore.getState();
      expect(hasRole('cashier')).toBe(true);
      expect(hasRole('stylist')).toBe(true);
      expect(hasRole('super_admin')).toBe(false);
    });

    it('is case sensitive and does not match partial slugs', () => {
      useAuthStore.setState({ user: buildUser({ roles: [buildRole('cashier')] }) });

      const { hasRole } = useAuthStore.getState();
      expect(hasRole('Cashier')).toBe(false);
      expect(hasRole('cash')).toBe(false);
    });

    it('returns false when there is no user', () => {
      expect(useAuthStore.getState().hasRole('cashier')).toBe(false);
    });
  });
});

import { create } from 'zustand';
import { User } from '../types';
import { authService } from '../services/authService';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setAuth: (user: User, token: string) => void;
  logout: () => void;
  hasPermission: (permissionCode: string) => boolean;
  /**
   * hasAnyPermission returns true when the user holds at least one of the codes, mirroring the
   * backend's RequireAnyPermission. Use it instead of inventing an umbrella code such as
   * "product:manage" that does not exist in the permission catalogue.
   */
  hasAnyPermission: (permissionCodes: string[]) => boolean;
  hasRole: (roleSlug: string) => boolean;
  initializeAuth: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: sessionStorage.getItem('fidelia_token'),
  isAuthenticated: false,
  isLoading: true,

  setAuth: (user: User, token: string) => {
    sessionStorage.setItem('fidelia_token', token);
    sessionStorage.setItem('fidelia_user', JSON.stringify(user));
    set({ user, token, isAuthenticated: true, isLoading: false });
  },

  logout: () => {
    authService.logout();
    set({ user: null, token: null, isAuthenticated: false, isLoading: false });
  },

  hasPermission: (permissionCode: string): boolean => {
    const { user } = get();
    if (!user) return false;
    // Super roles get the server issued wildcard; honour it explicitly instead of relying on
    // the role slug alone.
    if (user.permissions?.includes('*:*')) return true;
    if (user.roles?.some(r => r.slug === 'super_admin' || r.slug === 'sysadmin' || r.slug === 'owner')) return true;
    return user.permissions?.includes(permissionCode) || false;
  },

  hasRole: (roleSlug: string): boolean => {
    const { user } = get();
    if (!user) return false;
    return user.roles?.some(r => r.slug === roleSlug) || false;
  },

  hasAnyPermission: (permissionCodes: string[]): boolean => {
    if (!permissionCodes || permissionCodes.length === 0) return true;
    return permissionCodes.some(code => get().hasPermission(code));
  },

  initializeAuth: async () => {
    const token = sessionStorage.getItem('fidelia_token');
    if (!token) {
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
      return;
    }

    try {
      // Verifikasi token aktif langsung ke backend /api/v1/auth/me
      const userData = await authService.getCurrentUser();
      if (userData && userData.id) {
        set({ user: userData, token, isAuthenticated: true, isLoading: false });
      } else {
        throw new Error('Sesi tidak valid');
      }
    } catch {
      // Jika token kedaluwarsa atau invalid, bersihkan sesi
      authService.logout();
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
    }
  }
}));

import apiClient from './api';
import { AuthResponse, LoginCredentials, User } from '../types';

export const authService = {
  login: async (credentials: LoginCredentials): Promise<AuthResponse> => {
    const payload = {
      identifier: credentials.username_or_email,
      username_or_email: credentials.username_or_email,
      password: credentials.password,
    };
    const response = await apiClient.post<any>('/auth/login', payload);
    const authData: AuthResponse = response.data?.data || response.data;
    if (authData?.token) {
      sessionStorage.setItem('fidelia_token', authData.token);
      sessionStorage.setItem('fidelia_user', JSON.stringify(authData.user));
    }
    return authData;
  },

  getCurrentUser: async (): Promise<User> => {
    const response = await apiClient.get<any>('/auth/me');
    const userData: User = response.data?.data || response.data;
    if (userData && userData.id) {
      sessionStorage.setItem('fidelia_user', JSON.stringify(userData));
      return userData;
    }
    throw new Error('Data profil pengguna tidak valid');
  },

  verifyPassword: async (password: string, usernameOrEmail?: string): Promise<boolean> => {
    try {
      const savedUserStr = sessionStorage.getItem('fidelia_user');
      const user = savedUserStr ? JSON.parse(savedUserStr) : null;
      const identifier = usernameOrEmail || user?.username || user?.email;
      if (!identifier) return false;

      const payload = {
        identifier,
        username_or_email: identifier,
        password,
      };
      const response = await apiClient.post<any>('/auth/login', payload);
      const authData = response.data?.data || response.data;
      return !!(authData && authData.token);
    } catch {
      return false;
    }
  },

  logout: () => {
    sessionStorage.removeItem('fidelia_token');
    sessionStorage.removeItem('fidelia_user');
    localStorage.removeItem('fidelia_token');
    localStorage.removeItem('fidelia_user');
  }
};

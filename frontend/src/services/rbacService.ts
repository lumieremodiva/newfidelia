import apiClient from './api';
import { Role, Permission, User, Employee } from '../types';

export interface UserProfilePayload {
  username: string;
  email: string;
  password?: string;
  full_name?: string;
  nik?: string;
  phone?: string;
  address?: string;
  birth_date?: string;
  joined_date?: string;
  position_id?: string | null;
  job_title?: string;
  bank_name?: string;
  bank_account_number?: string;
  bank_account_holder?: string;
  base_salary?: number;
  is_active?: boolean;
  role_ids: string[];
}

export const rbacService = {
  getPermissions: async (): Promise<Permission[]> => {
    const response = await apiClient.get<Permission[]>('/permissions');
    return response.data;
  },

  getRoles: async (): Promise<Role[]> => {
    const response = await apiClient.get<Role[]>('/roles');
    return response.data;
  },

  createRole: async (role: {
    name: string;
    slug: string;
    description: string;
    hierarchy_level?: number;
    permission_ids: string[];
  }): Promise<Role> => {
    const response = await apiClient.post<Role>('/roles', role);
    return response.data;
  },

  updateRole: async (
    roleId: string,
    role: {
      name: string;
      description: string;
      hierarchy_level?: number;
      permission_ids: string[];
    }
  ): Promise<Role> => {
    const response = await apiClient.put<Role>(`/roles/${roleId}`, role);
    return response.data;
  },

  updateRolePermissions: async (roleId: string, permissionIds: string[]): Promise<Role> => {
    const response = await apiClient.put<Role>(`/roles/${roleId}/permissions`, { permission_ids: permissionIds });
    return response.data;
  },

  deleteRole: async (roleId: string): Promise<void> => {
    await apiClient.delete(`/roles/${roleId}`);
  },

  getUsers: async (): Promise<User[]> => {
    const response = await apiClient.get<User[]>('/users');
    return response.data;
  },

  getEmployees: async (): Promise<Employee[]> => {
    const response = await apiClient.get<Employee[]>('/employees');
    return response.data;
  },

  createUser: async (userData: UserProfilePayload): Promise<User> => {
    const response = await apiClient.post<User>('/users', userData);
    return response.data;
  },

  updateUser: async (userId: string, userData: UserProfilePayload): Promise<User> => {
    const response = await apiClient.put<User>(`/users/${userId}`, userData);
    return response.data;
  },

  deleteUser: async (userId: string): Promise<void> => {
    await apiClient.delete(`/users/${userId}`);
  },
};

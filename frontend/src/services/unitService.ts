import apiClient from './api';
import { Unit } from '../types';

export const unitService = {
  getUnits: async (activeOnly: boolean = false): Promise<Unit[]> => {
    // Always send the flag explicitly: the backend default is active-only, which would hide
    // deactivated units from the master-data screen.
    const response = await apiClient.get<any>('/units', {
      params: { active_only: activeOnly },
    });
    const data = response.data?.data || response.data;
    return Array.isArray(data) ? data : [];
  },

  getUnitById: async (id: string): Promise<Unit> => {
    const response = await apiClient.get<any>(`/units/${id}`);
    return response.data?.data || response.data;
  },

  createUnit: async (data: Partial<Unit>): Promise<Unit> => {
    const response = await apiClient.post<any>('/units', data);
    return response.data?.data || response.data;
  },

  updateUnit: async (id: string, data: Partial<Unit>): Promise<Unit> => {
    const response = await apiClient.put<any>(`/units/${id}`, data);
    return response.data?.data || response.data;
  },

  deleteUnit: async (id: string): Promise<void> => {
    await apiClient.delete(`/units/${id}`);
  },
};

export default unitService;

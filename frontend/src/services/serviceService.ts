import apiClient from './api';
import { Service, ServiceRecipe } from '../types';

export const serviceService = {
  getServices: async (): Promise<Service[]> => {
    const response = await apiClient.get<Service[]>('/services');
    return response.data;
  },

  createService: async (service: Omit<Service, 'id' | 'created_at' | 'updated_at'>): Promise<Service> => {
    const response = await apiClient.post<Service>('/services', service);
    return response.data;
  },

  updateService: async (id: string, service: Partial<Service>): Promise<Service> => {
    const response = await apiClient.put<Service>(`/services/${id}`, service);
    return response.data;
  },

  saveRecipes: async (serviceId: string, recipes: ServiceRecipe[]): Promise<ServiceRecipe[]> => {
    const response = await apiClient.post<ServiceRecipe[]>(`/services/${serviceId}/recipes`, { recipes });
    return response.data;
  },

  /** Returns true when the row was removed permanently, false when it was only deactivated. */
  deleteService: async (id: string): Promise<boolean> => {
    const response = await apiClient.delete<{ permanently_deleted?: boolean }>(`/services/${id}`);
    return Boolean(response.data?.permanently_deleted);
  },

  /** Deactivates selected services; sales history stays intact. */
  deleteSelectedServices: async (ids: string[]): Promise<number> => {
    const response = await apiClient.post<any>('/services/bulk-delete', { ids });
    const data = response.data?.data || response.data || {};
    return Number(data.deleted || 0);
  }
};

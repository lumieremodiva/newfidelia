import apiClient from './api';
import { Category, CreateCategoryPayload, UpdateCategoryPayload } from '../types';

export const categoryService = {
  getCategories: async (type?: 'SERVICE' | 'PRODUCT' | 'BOTH'): Promise<Category[]> => {
    const response = await apiClient.get<any>('/categories', { params: { type } });
    const data = response.data?.data || response.data;
    return Array.isArray(data) ? data : [];
  },

  getCategoryById: async (id: string): Promise<Category> => {
    const response = await apiClient.get<any>(`/categories/${id}`);
    return response.data?.data || response.data;
  },

  createCategory: async (payload: CreateCategoryPayload): Promise<Category> => {
    const response = await apiClient.post<any>('/categories', payload);
    return response.data?.data || response.data;
  },

  updateCategory: async (id: string, payload: UpdateCategoryPayload): Promise<Category> => {
    const response = await apiClient.put<any>(`/categories/${id}`, payload);
    return response.data?.data || response.data;
  },

  /** Returns true when the row was removed permanently. */
  deleteCategory: async (id: string): Promise<boolean> => {
    const response = await apiClient.delete<{ permanently_deleted?: boolean }>(`/categories/${id}`);
    return Boolean(response.data?.permanently_deleted);
  },

  /** Deletes every category that is not used by any service or product. */
  deleteAllCategories: async (): Promise<number> => {
    const response = await apiClient.delete<any>('/categories/all');
    const data = response.data?.data || response.data || {};
    return Number(data.deleted || 0);
  },

  addItem: async (categoryId: string, itemType: 'SERVICE' | 'PRODUCT', itemId: string): Promise<void> => {
    await apiClient.post(`/categories/${categoryId}/items`, {
      item_type: itemType,
      item_id: itemId,
    });
  },

  removeItem: async (categoryId: string, itemType: 'SERVICE' | 'PRODUCT', itemId: string): Promise<void> => {
    await apiClient.delete(`/categories/${categoryId}/items/${itemId}`, {
      params: { item_type: itemType },
    });
  },
};

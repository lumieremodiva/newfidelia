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

  /**
   * Deletes selected categories. Services and products attached to a category are detached
   * (their data is kept) before the category rows are removed.
   */
  deleteSelectedCategories: async (ids: string[]): Promise<{
    deleted: number;
    detachedServices: number;
    detachedProducts: number;
  }> => {
    const response = await apiClient.post<any>('/categories/bulk-delete', { ids });
    const data = response.data?.data || response.data || {};
    return {
      deleted: Number(data.deleted || 0),
      detachedServices: Number(data.detached_services || 0),
      detachedProducts: Number(data.detached_products || 0),
    };
  },

  /** Menyimpan urutan tab katalog kasir hasil drag & drop (1 = paling kiri). */
  setPosTabOrder: async (items: { id: string; order: number }[]): Promise<void> => {
    await apiClient.put('/categories/pos-tab-order', items);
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

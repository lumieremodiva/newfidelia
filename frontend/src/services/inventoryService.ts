import apiClient from './api';
import { Product, StockMovement, StockAdjustmentRequest } from '../types';

/**
 * Inventory & product API contract.
 *
 * No mock catalogue anymore: a failed request must reach the page (toast) instead of silently
 * rendering fake stock levels - wrong stock data drives wrong purchasing decisions.
 */
export const inventoryService = {
  getProducts: async (category?: 'RETAIL' | 'BACKBAR'): Promise<Product[]> => {
    const response = await apiClient.get<Product[]>('/products', { params: { category } });
    return Array.isArray(response.data) ? response.data : [];
  },

  createProduct: async (product: Omit<Product, 'id' | 'created_at' | 'updated_at'>): Promise<Product> => {
    const response = await apiClient.post<Product>('/products', product);
    return response.data;
  },

  updateProduct: async (id: string, product: Partial<Product>): Promise<Product> => {
    const response = await apiClient.put<Product>(`/products/${id}`, product);
    return response.data;
  },

  getStockMovements: async (productId?: string): Promise<StockMovement[]> => {
    const response = await apiClient.get<StockMovement[]>('/inventory/movements', {
      params: { product_id: productId }
    });
    return Array.isArray(response.data) ? response.data : [];
  },

  restock: async (data: { product_id: string; quantity: number; cost_price?: number; notes?: string }): Promise<any> => {
    const response = await apiClient.post<any>('/inventory/restock', data);
    return response.data;
  },

  /**
   * Stock opname. The UI (and this service's signature) talks about the counted "actual_stock",
   * while POST /inventory/opname expects `actual_qty`; the translation happens here so the page
   * does not have to know about the transport contract.
   */
  adjustStock: async (data: StockAdjustmentRequest): Promise<StockMovement> => {
    const response = await apiClient.post<StockMovement>('/inventory/opname', {
      product_id: data.product_id,
      actual_qty: data.actual_stock,
      notes: data.notes
    });
    return response.data;
  },

  /** Returns true when the row was removed permanently, false when it was only deactivated. */
  deleteProduct: async (id: string): Promise<boolean> => {
    const response = await apiClient.delete<{ permanently_deleted?: boolean }>(`/products/${id}`);
    return Boolean(response.data?.permanently_deleted);
  },

  /** Deactivates every active product; sales history stays intact. */
  deleteAllProducts: async (): Promise<number> => {
    const response = await apiClient.delete<any>('/products/all');
    const data = response.data?.data || response.data || {};
    return Number(data.deleted || 0);
  }
};

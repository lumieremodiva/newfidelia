import apiClient from './api';
import { Customer, MembershipTier } from '../types';

/**
 * Customer & membership-tier API contract.
 *
 * Errors are deliberately propagated: the pages already show the backend message in a toast,
 * and a silent in-memory "success" would make the cashier believe data was persisted.
 */
export const customerService = {
  getCustomers: async (): Promise<Customer[]> => {
    const response = await apiClient.get<Customer[]>('/customers');
    return Array.isArray(response.data) ? response.data : [];
  },

  getMembershipTiers: async (): Promise<MembershipTier[]> => {
    const response = await apiClient.get<MembershipTier[]>('/membership-tiers');
    return Array.isArray(response.data) ? response.data : [];
  },

  updateTierDiscount: async (id: string, percent: number): Promise<MembershipTier> => {
    const response = await apiClient.patch<MembershipTier>('/membership-tiers/' + id + '/discount', { discount_percentage: percent });
    return response.data;
  },

  createCustomer: async (customer: Omit<Customer, 'id' | 'created_at' | 'updated_at'>): Promise<Customer> => {
    const response = await apiClient.post<Customer>('/customers', customer);
    return response.data;
  },

  updateCustomer: async (id: string, customer: Partial<Customer>): Promise<Customer> => {
    const response = await apiClient.put<Customer>(`/customers/${id}`, customer);
    return response.data;
  },

  /** Backend route: POST /customers/:id/topup with body { amount }. */
  topupDeposit: async (id: string, amount: number): Promise<Customer> => {
    const response = await apiClient.post<Customer>(`/customers/${id}/topup`, { amount });
    return response.data;
  },

  deleteCustomer: async (id: string): Promise<void> => {
    await apiClient.delete(`/customers/${id}`);
  }
};

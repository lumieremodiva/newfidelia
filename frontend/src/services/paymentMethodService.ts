import apiClient from './api';
import {
  PaymentMethodItem,
  CreatePaymentMethodPayload,
  UpdatePaymentMethodPayload
} from '../types';

/**
 * Payment method master data.
 *
 * The local-storage mirror (and the hardcoded fallback list) has been removed: a payment method
 * that only exists in the browser would produce a checkout that the backend cannot resolve.
 * Failures now propagate to the page, which already renders the error toast.
 */
export const paymentMethodService = {
  getPaymentMethods: async (activeOnly = false): Promise<PaymentMethodItem[]> => {
    const response = await apiClient.get<PaymentMethodItem[]>('/payment-methods', {
      params: { active_only: activeOnly }
    });
    return Array.isArray(response.data) ? response.data : [];
  },

  getPaymentMethodById: async (id: string): Promise<PaymentMethodItem> => {
    const response = await apiClient.get<PaymentMethodItem>(`/payment-methods/${id}`);
    return response.data;
  },

  createPaymentMethod: async (payload: CreatePaymentMethodPayload): Promise<PaymentMethodItem> => {
    const response = await apiClient.post<PaymentMethodItem>('/payment-methods', payload);
    return response.data;
  },

  updatePaymentMethod: async (id: string, payload: UpdatePaymentMethodPayload): Promise<PaymentMethodItem> => {
    const response = await apiClient.put<PaymentMethodItem>(`/payment-methods/${id}`, payload);
    return response.data;
  },

  deletePaymentMethod: async (id: string): Promise<void> => {
    await apiClient.delete(`/payment-methods/${id}`);
  },

  toggleActive: async (id: string): Promise<PaymentMethodItem> => {
    const response = await apiClient.patch<PaymentMethodItem>(`/payment-methods/${id}/toggle`);
    return response.data;
  },

  calculateNetto: (amount: number, pm?: PaymentMethodItem | null) => {
    if (!pm || pm.charge_rate <= 0) {
      return {
        chargeAmount: 0,
        netAmount: amount,
        chargeLabel: '0%',
      };
    }

    let charge = 0;
    let label = '';
    if (pm.charge_type === 'FIXED') {
      charge = pm.charge_rate;
      label = `Rp ${pm.charge_rate.toLocaleString('id-ID')}`;
    } else {
      charge = (pm.charge_rate / 100) * amount;
      label = `${pm.charge_rate}%`;
    }

    charge = Math.min(amount, Math.round(charge));
    const netto = amount - charge;

    return {
      chargeAmount: charge,
      netAmount: netto,
      chargeLabel: label,
    };
  }
};

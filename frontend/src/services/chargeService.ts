import apiClient from './api';
import { AdditionalCharge, CreateAdditionalChargeDTO, UpdateAdditionalChargeDTO } from '../types';

/**
 * Additional charges / taxes master data (PPN, service charge, ...).
 *
 * Source of truth is the backend only: the previous localStorage mirror has been removed, so a
 * failed request surfaces to the page instead of silently using a hardcoded 11% PPN.
 *
 * /charges answers with the standard `{ success, data }` envelope which api.ts already unwraps,
 * therefore `response.data` is the charge object / array itself.
 */

/** Legacy `{ data: ... }` body (no `success` key, so the interceptor leaves it wrapped). */
type ChargeEnvelope = { data?: unknown };

const isCharge = (value: unknown): value is AdditionalCharge =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  typeof (value as { id?: unknown }).id === 'string';

const unwrapChargeList = (payload: unknown): AdditionalCharge[] => {
  if (Array.isArray(payload)) return payload.filter(isCharge);
  const nested = (payload as ChargeEnvelope | null | undefined)?.data;
  return Array.isArray(nested) ? nested.filter(isCharge) : [];
};

const unwrapCharge = (payload: unknown): AdditionalCharge | null => {
  if (isCharge(payload)) return payload;
  const nested = (payload as ChargeEnvelope | null | undefined)?.data;
  return isCharge(nested) ? nested : null;
};

export const chargeService = {
  getAll: async (activeOnly = false): Promise<AdditionalCharge[]> => {
    const response = await apiClient.get<unknown>('/charges', {
      params: { active_only: activeOnly }
    });
    return unwrapChargeList(response.data);
  },

  getByID: async (id: string): Promise<AdditionalCharge | null> => {
    const response = await apiClient.get<unknown>(`/charges/${id}`);
    return unwrapCharge(response.data);
  },

  create: async (data: CreateAdditionalChargeDTO): Promise<AdditionalCharge> => {
    const response = await apiClient.post<unknown>('/charges', data);
    const created = unwrapCharge(response.data);
    if (!created) throw new Error('Respons server untuk biaya tambahan tidak valid.');
    return created;
  },

  update: async (id: string, data: UpdateAdditionalChargeDTO): Promise<AdditionalCharge> => {
    const response = await apiClient.put<unknown>(`/charges/${id}`, data);
    const updated = unwrapCharge(response.data);
    if (!updated) throw new Error('Respons server untuk biaya tambahan tidak valid.');
    return updated;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/charges/${id}`);
  },

  toggleActive: async (id: string): Promise<AdditionalCharge> => {
    const response = await apiClient.patch<unknown>(`/charges/${id}/toggle`);
    const toggled = unwrapCharge(response.data);
    if (!toggled) throw new Error('Respons server untuk biaya tambahan tidak valid.');
    return toggled;
  },

  /** Pure calculation helper, reused by the POS local estimate. No I/O, no side effects. */
  calculateTotalCharges: (subtotalAfterDiscount: number, charges: AdditionalCharge[]) => {
    const activeCharges = charges.filter(c => c.is_active && c.rate > 0);
    let totalTaxAmount = 0;
    const breakdown = activeCharges.map(charge => {
      let amount = 0;
      if (charge.charge_type === 'FIXED') {
        amount = charge.rate;
      } else {
        // PERCENT
        amount = Math.round((subtotalAfterDiscount * charge.rate) / 100);
      }
      totalTaxAmount += amount;
      return {
        id: charge.id,
        name: charge.name,
        code: charge.code,
        charge_type: charge.charge_type,
        rate: charge.rate,
        amount,
      };
    });

    return {
      totalChargeAmount: totalTaxAmount,
      breakdown,
    };
  },
};

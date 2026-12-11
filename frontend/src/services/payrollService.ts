import apiClient from './api';
import {
  PayrollComponent,
  PayrollPeriod,
  PayrollRecord,
  Commission,
  StylistCommissionSummary
} from '../types';

/**
 * Payroll API contract.
 *
 * Every mutation/report request propagates the backend error; a fabricated local payroll run
 * would produce payslips that do not exist in the database.
 */
export const payrollService = {
  getComponents: async (): Promise<PayrollComponent[]> => {
    const response = await apiClient.get<PayrollComponent[]>('/payroll/components');
    return Array.isArray(response.data) ? response.data : [];
  },

  createComponent: async (component: Omit<PayrollComponent, 'id' | 'created_at'>): Promise<PayrollComponent> => {
    const response = await apiClient.post<PayrollComponent>('/payroll/components', component);
    return response.data;
  },

  updateComponent: async (id: string, component: Partial<PayrollComponent>): Promise<PayrollComponent> => {
    const response = await apiClient.put<PayrollComponent>(`/payroll/components/${id}`, component);
    return response.data;
  },

  deleteComponent: async (id: string): Promise<void> => {
    await apiClient.delete(`/payroll/components/${id}`);
  },

  deletePeriod: async (id: string): Promise<void> => {
    await apiClient.delete('/payroll/periods/' + id);
  },

  getPeriods: async (): Promise<PayrollPeriod[]> => {
    const response = await apiClient.get<PayrollPeriod[]>('/payroll/periods');
    return Array.isArray(response.data) ? response.data : [];
  },

  /** Backend route: GET /payroll/periods/:periodId/records. */
  getPeriodRecords: async (periodId: string): Promise<PayrollRecord[]> => {
    const response = await apiClient.get<PayrollRecord[]>(`/payroll/periods/${periodId}/records`);
    return Array.isArray(response.data) ? response.data : [];
  },

  generatePayroll: async (periodName: string, startDate: string, endDate: string): Promise<PayrollPeriod> => {
    const response = await apiClient.post<PayrollPeriod>('/payroll/generate', {
      period_name: periodName,
      start_date: startDate,
      end_date: endDate
    });
    return response.data;
  },

  getMySlips: async (): Promise<PayrollRecord[]> => {
    const response = await apiClient.get<PayrollRecord[]>('/payroll/my-slips');
    return Array.isArray(response.data) ? response.data : [];
  }
};

export const commissionService = {
  getMySummary: async (startDate?: string, endDate?: string): Promise<StylistCommissionSummary> => {
    const response = await apiClient.get<Partial<StylistCommissionSummary> & Record<string, unknown>>(
      '/commissions/my-summary',
      { params: { start_date: startDate, end_date: endDate } }
    );
    const raw = (response.data ?? {}) as Record<string, unknown>;
    // Backend CommissionSummary emits { total_commission, paid_commission, unpaid_amount,
    // total_services } with no recent_commissions list; map it to the frontend contract and
    // coerce everything to numbers/arrays so a shape mismatch can never crash the render.
    const num = (v: unknown): number => {
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      const parsed = Number(v);
      return Number.isFinite(parsed) ? parsed : 0;
    };
    return {
      total_commission_unpaid: num(raw.total_commission_unpaid ?? raw.unpaid_amount),
      total_commission_paid: num(raw.total_commission_paid ?? raw.paid_commission),
      current_month_total: num(raw.current_month_total ?? raw.total_commission),
      commissions_count: num(raw.commissions_count ?? raw.total_services),
      recent_commissions: Array.isArray(raw.recent_commissions)
        ? (raw.recent_commissions as StylistCommissionSummary['recent_commissions'])
        : [],
    };
  },

  getMyHistory: async (startDate?: string, endDate?: string, isPaid?: boolean): Promise<Commission[]> => {
    const response = await apiClient.get<any[]>('/commissions/my-history', {
      params: {
        start_date: startDate,
        end_date: endDate,
        is_paid: isPaid === undefined ? undefined : String(isPaid)
      }
    });
    const list = Array.isArray(response.data) ? response.data : [];
    // Backend mengirim relasi bersarang (transaction_item.service / transaction_item.transaction);
    // ratakan di sini supaya tabel rincian bisa langsung membacanya.
    return list.map((raw: any) => {
      const item = raw?.transaction_item ?? {};
      const trx = item?.transaction ?? {};
      return {
        ...raw,
        service_name: raw?.service_name || item?.service?.name || item?.name || '-',
        invoice_no: raw?.invoice_no || trx?.invoice_no || '-',
        customer_name: raw?.customer_name || trx?.customer_name || '',
      } as Commission;
    });
  }
};

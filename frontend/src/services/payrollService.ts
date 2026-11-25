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
    const response = await apiClient.get<StylistCommissionSummary>('/commissions/my-summary', {
      params: { start_date: startDate, end_date: endDate }
    });
    return response.data;
  },

  getMyHistory: async (startDate?: string, endDate?: string, isPaid?: boolean): Promise<Commission[]> => {
    const response = await apiClient.get<Commission[]>('/commissions/my-history', {
      params: {
        start_date: startDate,
        end_date: endDate,
        is_paid: isPaid === undefined ? undefined : String(isPaid)
      }
    });
    return Array.isArray(response.data) ? response.data : [];
  }
};

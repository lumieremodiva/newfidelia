import apiClient from './api';
import { StylistSummary } from '../types';

/**
 * employeeService holds the STAFF-FACING employee endpoints (the ones any authenticated
 * account may call). Administrative employee CRUD lives in rbacService because it requires
 * employee:view / employee:update.
 */
export const employeeService = {
  /**
   * Staff picker source for the cashier and booking screens.
   * Uses /employees/stylists, not /employees: the latter requires employee:view, which a
   * cashier does not hold, and it also exposes salary and bank details.
   */
  getStylists: async (): Promise<StylistSummary[]> => {
    const response = await apiClient.get<StylistSummary[]>('/employees/stylists');
    return response.data;
  },
};

export default employeeService;

import apiClient from './api';
import { Appointment, AppointmentStatus } from '../types';

/**
 * Appointment API contract.
 *
 * Booking conflicts, double-booking and invalid staff are decided by the backend; the service
 * forwards the payload untouched and lets the error bubble up so the page can show it.
 */
export const appointmentService = {
  /**
   * GET /appointments expects a `start_date`/`end_date` range, while the caller passes one
   * specific day; that day is used as both bounds of the range.
   */
  getAppointments: async (date?: string, stylistId?: string): Promise<Appointment[]> => {
    const response = await apiClient.get<Appointment[]>('/appointments', {
      params: {
        start_date: date,
        end_date: date,
        stylist_id: stylistId
      }
    });
    return Array.isArray(response.data) ? response.data : [];
  },

  getMySchedule: async (): Promise<Appointment[]> => {
    const response = await apiClient.get<Appointment[]>('/appointments/my-schedule');
    return Array.isArray(response.data) ? response.data : [];
  },

  createAppointment: async (appData: Omit<Appointment, 'id' | 'created_at' | 'updated_at'>): Promise<Appointment> => {
    const response = await apiClient.post<Appointment>('/appointments', appData);
    return response.data;
  },

  updateStatus: async (id: string, status: AppointmentStatus): Promise<Appointment> => {
    const response = await apiClient.patch<Appointment>(`/appointments/${id}/status`, { status });
    return response.data;
  }
};

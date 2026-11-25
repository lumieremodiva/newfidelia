import apiClient from './api';
import { Attendance, EmployeeDayOff, ClockInRequest, ClockOutRequest } from '../types';

/**
 * Attendance & day-off API contract.
 *
 * There is no offline fallback anymore: every failure is surfaced to the caller so the page
 * can render the real backend message (e.g. "Anda sudah clock in hari ini").
 */
export const attendanceService = {
  clockIn: async (data: ClockInRequest): Promise<Attendance> => {
    const formData = new FormData();
    formData.append('employee_id', data.employee_id);
    formData.append('photo', data.photo_blob, `clockin-${data.employee_id}-${Date.now()}.jpg`);
    if (data.notes) formData.append('notes', data.notes);

    const response = await apiClient.post<Attendance>('/attendance/clock-in', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  clockOut: async (data: ClockOutRequest): Promise<Attendance> => {
    const formData = new FormData();
    formData.append('employee_id', data.employee_id);
    formData.append('photo', data.photo_blob, `clockout-${data.employee_id}-${Date.now()}.jpg`);
    if (data.notes) formData.append('notes', data.notes);

    const response = await apiClient.post<Attendance>('/attendance/clock-out', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  getMyHistory: async (): Promise<Attendance[]> => {
    const response = await apiClient.get<Attendance[]>('/attendance/my-history');
    return Array.isArray(response.data) ? response.data : [];
  },

  getAllAttendances: async (date?: string): Promise<Attendance[]> => {
    const response = await apiClient.get<Attendance[]>('/attendance', { params: { date } });
    return Array.isArray(response.data) ? response.data : [];
  },

  getDayOffs: async (): Promise<EmployeeDayOff[]> => {
    const response = await apiClient.get<EmployeeDayOff[]>('/day-offs');
    return Array.isArray(response.data) ? response.data : [];
  },

  createDayOff: async (dayOff: Omit<EmployeeDayOff, 'id' | 'created_at'>): Promise<EmployeeDayOff> => {
    const response = await apiClient.post<EmployeeDayOff>('/day-offs', dayOff);
    return response.data;
  }
};

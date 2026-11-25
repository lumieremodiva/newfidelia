export interface Employee {
  id: string;
  nik: string;
  name: string;
  phone?: string;
  email?: string;
  job_title: string; // e.g. 'Senior Stylist', 'Junior Stylist', 'Capster', 'Cashier', 'Branch Manager'
  base_salary: number;
  is_active: boolean;
  joined_date: string;
  created_at?: string;
  updated_at?: string;
}

/**
 * Lean staff projection returned by GET /employees/stylists. The endpoint is available to
 * every authenticated account (it feeds the cashier and booking pickers), so the backend
 * deliberately omits salary, NIK, phone, email and bank details.
 */
export interface StylistSummary {
  id: string;
  name: string;
  job_title: string;
  is_active: boolean;
}

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'EARLY_LEAVE' | 'OFF' | 'ALPHA';

export interface Attendance {
  id: string;
  employee_id: string;
  employee_name?: string;
  employee_job_title?: string;
  attendance_date: string;
  clock_in_at?: string | null;
  clock_in_photo_url?: string | null;
  clock_in_notes?: string | null;
  clock_out_at?: string | null;
  clock_out_photo_url?: string | null;
  clock_out_notes?: string | null;
  work_duration_minutes: number;
  status: AttendanceStatus;
  created_at?: string;
  updated_at?: string;
}

export interface EmployeeDayOff {
  id: string;
  employee_id: string;
  employee_name?: string;
  off_date: string;
  reason: 'SCHEDULED_DAY_OFF' | 'ANNUAL_LEAVE' | 'SICK_LEAVE' | 'OTHER';
  approved_by?: string;
  created_at?: string;
}

export interface ClockInRequest {
  employee_id: string;
  photo_blob: Blob | File;
  notes?: string;
}

export interface ClockOutRequest {
  employee_id: string;
  photo_blob: Blob | File;
  notes?: string;
}

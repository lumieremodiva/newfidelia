export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface Appointment {
  id: string;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
  stylist_id: string;
  stylist_name?: string;
  service_id: string;
  service_name?: string;
  service_duration_minutes?: number;
  service_price?: number;
  start_time: string; // ISO String
  end_time: string;   // ISO String
  status: AppointmentStatus;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AppointmentSlotCheck {
  stylist_id: string;
  start_time: string;
  end_time: string;
  exclude_appointment_id?: string;
}

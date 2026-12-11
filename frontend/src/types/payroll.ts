export type PayrollComponentType = 'EARNING' | 'DEDUCTION';

export type PayrollCalculationType =
  | 'FORMULA'
  | 'FIXED'
  | 'LATE_PENALTY'
  | 'OVERTIME'
  | 'MEAL_ALLOWANCE'
  | 'WEEKEND_ABSENCE_PENALTY';

export interface PayrollComponent {
  id: string;
  name: string;
  type: PayrollComponentType;
  calculation_type?: PayrollCalculationType;
  formula?: string;
  description?: string;
  parameter_json?: string;
  is_recurring?: boolean;
  default_amount: number;
  is_active: boolean;
  created_at?: string;
}

export interface PayrollPeriod {
  id: string;
  period_name: string; // e.g. 'Gaji Periode Agustus 2026'
  start_date: string;
  end_date: string;
  is_closed: boolean;
  can_delete?: boolean;
  processed_at?: string;
  processed_by?: string;
  total_payout?: number;
  records_count?: number;
  created_at?: string;
}

export interface PayrollRecordItem {
  id?: string;
  payroll_record_id?: string;
  component_id?: string;
  name: string;
  type: PayrollComponentType;
  amount: number;
  notes?: string;
}

export interface PayrollRecord {
  id: string;
  payroll_period_id: string;
  payroll_period_name?: string;
  employee_id: string;
  employee_nik?: string;
  employee_name?: string;
  employee_job_title?: string;
  base_salary: number;
  total_commission: number;
  total_earnings: number;
  total_deductions: number;
  net_salary: number;
  status: 'DRAFT' | 'APPROVED' | 'PAID';
  items?: PayrollRecordItem[];
  created_at?: string;
}

export interface Commission {
  id: string;
  employee_id: string;
  employee_name?: string;
  transaction_item_id?: string;
  service_name?: string;
  invoice_no?: string;
  customer_name?: string;
  amount: number;
  earned_date: string;
  is_paid: boolean;
  payroll_record_id?: string;
  created_at?: string;
  transaction_item?: {
    name?: string;
    final_price?: number;
    base_price?: number;
    service?: {
      name?: string;
      price?: number;
    };
    transaction?: {
      invoice_no?: string;
      customer_name?: string;
      created_at?: string;
    };
  };
}

export interface StylistCommissionSummary {
  total_commission_unpaid: number;
  total_commission_paid: number;
  current_month_total: number;
  commissions_count: number;
  recent_commissions: Commission[];
}

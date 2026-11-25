export type PaymentCategory = 
  | 'CASH' 
  | 'QRIS' 
  | 'CARD' 
  | 'TRANSFER' 
  | 'EWALLET' 
  | 'DEPOSIT' 
  | 'OTHER';

export type PaymentChargeType = 'PERCENTAGE' | 'FIXED';

export interface PaymentMethodItem {
  id: string;
  name: string;
  code: string;
  category: PaymentCategory;
  charge_type: PaymentChargeType;
  charge_rate: number; // e.g. 0.7 for 0.7%, or 2500 for Rp 2.500 fixed
  account_number?: string;
  account_name?: string;
  is_active: boolean;
  sort_order: number;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreatePaymentMethodPayload {
  name: string;
  code: string;
  category: PaymentCategory;
  charge_type: PaymentChargeType;
  charge_rate: number;
  account_number?: string;
  account_name?: string;
  is_active?: boolean;
  sort_order?: number;
  notes?: string;
}

export interface UpdatePaymentMethodPayload {
  name: string;
  code: string;
  category: PaymentCategory;
  charge_type: PaymentChargeType;
  charge_rate: number;
  account_number?: string;
  account_name?: string;
  is_active?: boolean;
  sort_order?: number;
  notes?: string;
}

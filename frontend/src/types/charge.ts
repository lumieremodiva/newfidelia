export type ChargeType = 'PERCENT' | 'FIXED';

export interface AdditionalCharge {
  id: string;
  name: string;
  code: string;
  charge_type: ChargeType;
  rate: number;
  is_active: boolean;
  sort_order: number;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateAdditionalChargeDTO {
  name: string;
  code?: string;
  charge_type: ChargeType;
  rate: number;
  is_active?: boolean;
  sort_order?: number;
  description?: string;
}

export interface UpdateAdditionalChargeDTO extends Partial<CreateAdditionalChargeDTO> {}

export interface MembershipTier {
  id: string;
  name: string; // 'Bronze', 'Silver', 'Gold', 'Platinum'
  min_spend: number;
  discount_percentage: number;
  point_multiplier: number;
  color_code?: string;
  created_at?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  membership_tier_id?: string | null;
  membership_tier?: MembershipTier | null;
  deposit_balance: number;
  total_points: number;
  total_spend: number;
  notes?: string; // Hair color formula, scalp preference, allergies, etc.
  created_at?: string;
  updated_at?: string;
}

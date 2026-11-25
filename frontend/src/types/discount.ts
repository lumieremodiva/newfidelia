import { MembershipTier } from './customer';

export type DiscountScope = 'ALL_ITEMS' | 'SPECIFIC_ITEMS' | 'TOTAL_BILL';
export type DiscountType = 'PERCENT' | 'FIXED_AMOUNT';

export interface DiscountRuleItem {
  discount_rule_id?: string;
  item_type: 'SERVICE' | 'PRODUCT';
  item_id: string;
  item_name?: string;
}

export interface DiscountRule {
  id: string;
  name: string;
  scope: DiscountScope;
  discount_type: DiscountType;
  discount_value: number;
  min_order_amount?: number;
  max_discount_amount?: number | null; // Cap for percentage discount
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
  start_time?: string | null; // HH:mm:ss
  end_time?: string | null;   // HH:mm:ss
  applicable_days?: string; // Comma separated: '1,2,3,4,5' (1=Monday... 7=Sunday)
  is_active: boolean;
  target_items?: DiscountRuleItem[];
  membership_tier_ids?: string[];
  membership_tier_names?: string[];
  created_at?: string;
}

/* ------------------------------------------------------------------------------------------------
 * Wire contracts for the /discounts endpoints.
 * The backend stores the targets as `items` + `tiers`, the UI speaks `target_items` +
 * `membership_tier_ids`; discountService is the only place that translates between them.
 * ---------------------------------------------------------------------------------------------- */

export interface DiscountRuleItemDTO {
  item_type: 'SERVICE' | 'PRODUCT';
  item_id: string;
}

export interface DiscountRuleTierDTO {
  discount_rule_id?: string;
  membership_tier_id: string;
  membership_tier?: MembershipTier | null;
}

/** Body accepted by POST /discounts and PUT /discounts/:id. */
export interface DiscountRuleRequestDTO {
  name: string;
  scope: DiscountScope;
  discount_type: DiscountType;
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  applicable_days: string;
  is_active: boolean;
  items: DiscountRuleItemDTO[];
  tier_ids: string[];
}

/** Shape returned by GET /discounts and GET /discounts/:id. */
export interface DiscountRuleResponseDTO {
  id: string;
  name: string;
  scope: DiscountScope;
  discount_type: DiscountType;
  discount_value: number;
  min_order_amount?: number;
  max_discount_amount?: number | null;
  start_date: string;
  end_date: string;
  start_time?: string | null;
  end_time?: string | null;
  applicable_days?: string;
  is_active: boolean;
  created_at?: string;
  items?: DiscountRuleItemDTO[] | null;
  tiers?: DiscountRuleTierDTO[] | null;
}

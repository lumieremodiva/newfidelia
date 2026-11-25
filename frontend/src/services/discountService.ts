import apiClient from './api';
import {
  DiscountRule,
  DiscountRuleRequestDTO,
  DiscountRuleResponseDTO
} from '../types';

/** Backend date columns arrive as ISO timestamps; the UI inputs want plain YYYY-MM-DD. */
const toDateOnly = (value?: string | null): string => (value ? String(value).slice(0, 10) : '');

/** Backend time columns arrive as HH:MM:SS; keep that shape (the UI slices to HH:MM). */
const toTimeOnly = (value?: string | null): string | null =>
  value ? String(value).slice(0, 8) : null;

/**
 * UI -> backend. `target_items` becomes `items` and `membership_tier_ids` becomes `tier_ids`,
 * exactly as the POST/PUT /discounts DTO expects.
 */
export const toRequestDTO = (
  rule: Omit<DiscountRule, 'id' | 'created_at'> | Partial<DiscountRule>
): DiscountRuleRequestDTO => ({
  name: rule.name ?? '',
  scope: rule.scope ?? 'ALL_ITEMS',
  discount_type: rule.discount_type ?? 'PERCENT',
  discount_value: Number(rule.discount_value ?? 0),
  min_order_amount: Number(rule.min_order_amount ?? 0),
  max_discount_amount:
    rule.max_discount_amount === undefined || rule.max_discount_amount === null
      ? null
      : Number(rule.max_discount_amount),
  start_date: toDateOnly(rule.start_date),
  end_date: toDateOnly(rule.end_date),
  start_time: rule.start_time ?? null,
  end_time: rule.end_time ?? null,
  applicable_days: rule.applicable_days ?? '',
  is_active: rule.is_active ?? true,
  items: (rule.target_items ?? []).map((item) => ({
    item_type: item.item_type,
    item_id: item.item_id
  })),
  tier_ids: rule.membership_tier_ids ?? []
});

/**
 * backend -> UI. The promo edit form reads `target_items` and `membership_tier_ids`, so both are
 * rebuilt from the `items` / `tiers` relations the API returns.
 */
export const fromResponseDTO = (dto: DiscountRuleResponseDTO): DiscountRule => {
  const items = Array.isArray(dto.items) ? dto.items : [];
  const tiers = Array.isArray(dto.tiers) ? dto.tiers : [];

  return {
    id: dto.id,
    name: dto.name,
    scope: dto.scope,
    discount_type: dto.discount_type,
    discount_value: Number(dto.discount_value ?? 0),
    min_order_amount: Number(dto.min_order_amount ?? 0),
    max_discount_amount:
      dto.max_discount_amount === undefined || dto.max_discount_amount === null
        ? null
        : Number(dto.max_discount_amount),
    start_date: toDateOnly(dto.start_date),
    end_date: toDateOnly(dto.end_date),
    start_time: toTimeOnly(dto.start_time),
    end_time: toTimeOnly(dto.end_time),
    applicable_days: dto.applicable_days ?? '',
    is_active: Boolean(dto.is_active),
    target_items: items.map((item) => ({
      item_type: item.item_type,
      item_id: item.item_id
    })),
    membership_tier_ids: tiers.map((tier) => tier.membership_tier_id),
    membership_tier_names: tiers
      .map((tier) => tier.membership_tier?.name)
      .filter((name): name is string => Boolean(name)),
    created_at: dto.created_at
  };
};

export const discountService = {
  getDiscounts: async (): Promise<DiscountRule[]> => {
    const response = await apiClient.get<DiscountRuleResponseDTO[]>('/discounts');
    if (!Array.isArray(response.data)) return [];
    return response.data.map(fromResponseDTO);
  },

  createDiscount: async (discount: Omit<DiscountRule, 'id' | 'created_at'>): Promise<DiscountRule> => {
    const response = await apiClient.post<DiscountRuleResponseDTO>('/discounts', toRequestDTO(discount));
    return fromResponseDTO(response.data);
  },

  updateDiscount: async (id: string, discount: Partial<DiscountRule>): Promise<DiscountRule> => {
    const response = await apiClient.put<DiscountRuleResponseDTO>(`/discounts/${id}`, toRequestDTO(discount));
    return fromResponseDTO(response.data);
  },

  deleteDiscount: async (id: string): Promise<void> => {
    await apiClient.delete(`/discounts/${id}`);
  }
};

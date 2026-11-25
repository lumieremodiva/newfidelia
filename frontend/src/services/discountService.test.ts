import { describe, expect, it } from 'vitest';
import { fromResponseDTO, toRequestDTO } from './discountService';
import type { DiscountRule, DiscountRuleResponseDTO } from '../types';

describe('discountService payload conversion', () => {
  describe('toRequestDTO (UI -> backend)', () => {
    it('renames target_items to items and membership_tier_ids to tier_ids', () => {
      const rule: Omit<DiscountRule, 'id' | 'created_at'> = {
        name: 'Promo Akhir Tahun',
        scope: 'SPECIFIC_ITEMS',
        discount_type: 'PERCENT',
        discount_value: 15,
        min_order_amount: 100000,
        max_discount_amount: 50000,
        start_date: '2026-11-01',
        end_date: '2026-11-30',
        start_time: '09:00:00',
        end_time: '21:00:00',
        applicable_days: '1,2,3,4,5',
        is_active: true,
        target_items: [
          { item_type: 'SERVICE', item_id: 'svc-1' },
          { item_type: 'PRODUCT', item_id: 'prd-9' },
        ],
        membership_tier_ids: ['tier-gold', 'tier-platinum'],
      };

      const dto = toRequestDTO(rule);

      expect(dto.items).toEqual([
        { item_type: 'SERVICE', item_id: 'svc-1' },
        { item_type: 'PRODUCT', item_id: 'prd-9' },
      ]);
      expect(dto.tier_ids).toEqual(['tier-gold', 'tier-platinum']);
      // The UI-only field names must not leak into the request body.
      expect(dto).not.toHaveProperty('target_items');
      expect(dto).not.toHaveProperty('membership_tier_ids');
      expect(dto.name).toBe('Promo Akhir Tahun');
      expect(dto.scope).toBe('SPECIFIC_ITEMS');
      expect(dto.discount_value).toBe(15);
    });

    it('trims ISO timestamps to plain dates and coerces numeric strings', () => {
      const dto = toRequestDTO({
        start_date: '2026-11-01T00:00:00Z',
        end_date: '2026-11-30T23:59:59.000Z',
        discount_value: '25000' as unknown as number,
        min_order_amount: undefined,
        max_discount_amount: undefined,
      });

      expect(dto.start_date).toBe('2026-11-01');
      expect(dto.end_date).toBe('2026-11-30');
      expect(dto.discount_value).toBe(25000);
      expect(dto.min_order_amount).toBe(0);
      expect(dto.max_discount_amount).toBeNull();
      expect(dto.items).toEqual([]);
      expect(dto.tier_ids).toEqual([]);
    });

    it('fills sensible defaults for a partial rule', () => {
      const dto = toRequestDTO({});

      expect(dto.name).toBe('');
      expect(dto.scope).toBe('ALL_ITEMS');
      expect(dto.discount_type).toBe('PERCENT');
      expect(dto.is_active).toBe(true);
      expect(dto.start_time).toBeNull();
      expect(dto.end_time).toBeNull();
    });
  });

  describe('fromResponseDTO (backend -> UI)', () => {
    const response: DiscountRuleResponseDTO = {
      id: 'rule-1',
      name: 'Promo Member',
      scope: 'TOTAL_BILL',
      discount_type: 'FIXED_AMOUNT',
      discount_value: 20000,
      min_order_amount: 150000,
      max_discount_amount: null,
      start_date: '2026-11-22T00:00:00Z',
      end_date: '2026-11-30T00:00:00Z',
      start_time: '10:00:00.000',
      end_time: '20:00:00',
      applicable_days: '6,7',
      is_active: 1 as unknown as boolean,
      created_at: '2026-10-01T08:00:00Z',
      items: [
        { item_type: 'SERVICE', item_id: 'svc-1' },
        { item_type: 'PRODUCT', item_id: 'prd-9' },
      ],
      tiers: [
        {
          membership_tier_id: 'tier-gold',
          membership_tier: {
            id: 'tier-gold',
            name: 'Gold',
            min_spend: 1000000,
            discount_percentage: 5,
            point_multiplier: 1.5,
          },
        },
        { membership_tier_id: 'tier-silver', membership_tier: null },
      ],
    };

    it('rebuilds target_items and membership_tier_ids from the relations', () => {
      const rule = fromResponseDTO(response);

      expect(rule.target_items).toEqual([
        { item_type: 'SERVICE', item_id: 'svc-1' },
        { item_type: 'PRODUCT', item_id: 'prd-9' },
      ]);
      expect(rule.membership_tier_ids).toEqual(['tier-gold', 'tier-silver']);
      expect(rule.membership_tier_names).toEqual(['Gold']);
      expect(rule).not.toHaveProperty('items');
      expect(rule).not.toHaveProperty('tiers');
    });

    it('normalises dates, times and numeric fields', () => {
      const rule = fromResponseDTO(response);

      expect(rule.start_date).toBe('2026-11-22');
      expect(rule.end_date).toBe('2026-11-30');
      expect(rule.start_time).toBe('10:00:00');
      expect(rule.end_time).toBe('20:00:00');
      expect(rule.is_active).toBe(true);
      expect(rule.discount_value).toBe(20000);
      expect(rule.max_discount_amount).toBeNull();
    });

    it('defaults missing relations to empty arrays', () => {
      const rule = fromResponseDTO({
        ...response,
        items: null,
        tiers: null,
        applicable_days: undefined,
      });

      expect(rule.target_items).toEqual([]);
      expect(rule.membership_tier_ids).toEqual([]);
      expect(rule.membership_tier_names).toEqual([]);
      expect(rule.applicable_days).toBe('');
    });
  });

  it('round-trips a rule through both converters without changing the target mapping', () => {
    const original: DiscountRule = {
      id: 'rule-1',
      name: 'Promo',
      scope: 'SPECIFIC_ITEMS',
      discount_type: 'PERCENT',
      discount_value: 10,
      start_date: '2026-11-01',
      end_date: '2026-11-30',
      is_active: true,
      target_items: [{ item_type: 'SERVICE', item_id: 'svc-1' }],
      membership_tier_ids: ['tier-gold'],
    };

    const dto = toRequestDTO(original);
    const back = fromResponseDTO({
      ...dto,
      id: original.id,
      created_at: '2026-10-01T00:00:00Z',
      tiers: [{ membership_tier_id: 'tier-gold' }],
    });

    expect(back.target_items).toEqual(original.target_items);
    expect(back.membership_tier_ids).toEqual(original.membership_tier_ids);
    expect(back.start_date).toBe('2026-11-01');
    expect(back.discount_value).toBe(10);
  });
});

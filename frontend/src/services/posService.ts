import apiClient from './api';
import {
  CheckoutPayload,
  Transaction,
  ShiftClosingSummary,
  ClosingSummaryResponse,
  POSCartSummary,
  CartItem,
  Customer,
  DiscountRule,
  AdditionalCharge
} from '../types';
import { chargeService } from './chargeService';
import { roundMoney } from '../utils/format';

/**
 * Maps the backend DiscountCalculationResult into the UI summary shape.
 * The backend is the single source of truth for every amount.
 */
const mapServerSummary = (data: any, fallbackRule: DiscountRule | null): POSCartSummary => ({
  subtotal: Number(data?.subtotal ?? 0),
  item_discounts_total: Number(data?.item_discount_total ?? 0),
  bill_discount_total: Number(data?.bill_discount_total ?? 0),
  applied_discount_rule: fallbackRule,
  tax_amount: Number(data?.tax_amount ?? 0),
  total_amount: Number(data?.total_amount ?? 0),
  discount_note:
    typeof data?.rejection_reason === 'string' && data.rejection_reason.trim() !== ''
      ? data.rejection_reason
      : undefined
});

const toNumber = (value: unknown): number => {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : 0;
};

/**
 * Maps the GET /pos/closing-summary aggregate into the ShiftClosingSummary consumed by the UI.
 * The endpoint only returns totals, so the shift identity fields (which no longer exist as a
 * backend concept) are left empty instead of being invented.
 */
const mapClosingSummary = (data: ClosingSummaryResponse | null | undefined): ShiftClosingSummary => {
  const breakdown = data?.payment_breakdown ?? {};
  const totalCash = toNumber(data?.total_cash);

  return {
    shift_id: '',
    cashier_name: '',
    opened_at: '',
    closed_at: '',
    initial_cash: 0,
    cash_sales: toNumber(breakdown.CASH),
    qris_sales: toNumber(breakdown.QRIS),
    card_sales: toNumber(breakdown.DEBIT_CARD) + toNumber(breakdown.CREDIT_CARD),
    deposit_sales: toNumber(breakdown.DEPOSIT),
    total_revenue: toNumber(data?.total_revenue),
    transactions_count: toNumber(data?.total_sales_count),
    expected_drawer_cash: totalCash,
    actual_drawer_cash: totalCash,
    difference: 0
  };
};

export const posService = {
  /**
   * Local, INSTANT estimate of the cart totals. It is only used as a provisional value while
   * the authoritative server calculation is on its way; it is never what gets charged.
   *
   * When the caller does not hand over the charge master data there is no tax rate to apply
   * locally - inventing one (a hardcoded 11% / stale localStorage copy) is exactly the kind of
   * wrong number this function must not show. POST /pos/calculate fills it in right after.
   */
  calculateCart: (
    items: CartItem[],
    customer?: Customer | null,
    activePromo?: DiscountRule | null,
    charges?: AdditionalCharge[]
  ): POSCartSummary => {
    let subtotal = 0;
    let itemDiscountsTotal = 0;

    // 1. Calculate base subtotal
    items.forEach(item => {
      subtotal += roundMoney(item.base_price * item.qty);
    });

    // 2. Member tier discount check
    const tierDiscountPercent = customer?.membership_tier?.discount_percentage || 0;

    // 3. Evaluate item-level discounts
    const evaluatedItems = items.map(item => {
      let itemDiscount = 0;

      // Tier discount
      if (tierDiscountPercent > 0) {
        itemDiscount = roundMoney(itemDiscount + (item.base_price * tierDiscountPercent) / 100);
      }

      // Promo rule discount on specific items or all items
      if (activePromo && activePromo.is_active) {
        if (activePromo.scope === 'ALL_ITEMS') {
          if (activePromo.discount_type === 'PERCENT') {
            itemDiscount = roundMoney(itemDiscount + (item.base_price * activePromo.discount_value) / 100);
          } else {
            itemDiscount = roundMoney(itemDiscount + activePromo.discount_value);
          }
        } else if (activePromo.scope === 'SPECIFIC_ITEMS' && activePromo.target_items) {
          const isTargeted = activePromo.target_items.some(
            t => (t.item_type === item.item_type) && (t.item_id === (item.service_id || item.product_id))
          );
          if (isTargeted) {
            if (activePromo.discount_type === 'PERCENT') {
              itemDiscount = roundMoney(itemDiscount + (item.base_price * activePromo.discount_value) / 100);
            } else {
              itemDiscount = roundMoney(itemDiscount + activePromo.discount_value);
            }
          }
        }
      }

      // Ensure discount doesn't exceed item base price
      itemDiscount = roundMoney(Math.min(itemDiscount, item.base_price));
      itemDiscountsTotal += roundMoney(itemDiscount * item.qty);
      return {
        ...item,
        discount_amount: itemDiscount,
        final_price: item.base_price - itemDiscount,
        subtotal: (item.base_price - itemDiscount) * item.qty
      };
    });

    // 4. Evaluate Total Bill Discount if applicable
    let billDiscountTotal = 0;
    if (activePromo && activePromo.is_active && activePromo.scope === 'TOTAL_BILL') {
      const minSpend = activePromo.min_order_amount || 0;
      if (subtotal >= minSpend) {
        if (activePromo.discount_type === 'PERCENT') {
          let calculated = (subtotal * activePromo.discount_value) / 100;
          if (activePromo.max_discount_amount && calculated > activePromo.max_discount_amount) {
            calculated = activePromo.max_discount_amount;
          }
          billDiscountTotal = roundMoney(calculated);
        } else {
          billDiscountTotal = roundMoney(activePromo.discount_value);
        }
      }
    }

    const totalDiscount = itemDiscountsTotal + billDiscountTotal;
    const taxableSubtotal = Math.max(0, subtotal - totalDiscount);

    // Dynamic Charges Calculation (PPN / Service Charge / etc) - only from the master data the
    // caller passes in; otherwise the provisional tax stays 0 until the server answers.
    let taxAmount = 0;
    if (charges && charges.length > 0) {
      const result = chargeService.calculateTotalCharges(taxableSubtotal, charges);
      taxAmount = result.totalChargeAmount;
    }

    const totalAmount = roundMoney(taxableSubtotal + taxAmount);

    return {
      subtotal,
      item_discounts_total: itemDiscountsTotal,
      bill_discount_total: billDiscountTotal,
      applied_discount_rule: activePromo,
      tax_amount: taxAmount,
      total_amount: totalAmount
    };
  },

  /**
   * Authoritative cart calculation (POST /pos/calculate).
   * The backend resolves prices from the database, applies the promo eligibility rules and
   * computes the tax from the AdditionalCharge master data, so the amount displayed here is
   * exactly the amount that will be charged on checkout.
   *
   * Only the cashier's intent is sent (which items, how many, which staff, which customer and
   * which promo) - never a price, discount or total.
   */
  calculateCartServer: async (
    items: CartItem[],
    customer?: Customer | null,
    activePromo?: DiscountRule | null,
    skipDiscounts = false
  ): Promise<POSCartSummary> => {
    const payload = {
      customer_id: customer?.id ?? null,
      discount_rule_id: activePromo?.id ?? null,
      skip_discounts: skipDiscounts,
      items: items.map(item => ({
        item_type: item.item_type,
        service_id: item.service_id,
        product_id: item.product_id,
        qty: item.qty,
        stock_usage: item.stock_usage?.map(({ product_id, quantity }) => ({ product_id, quantity })),
        staff: (item.staff_assignments || []).map(s => ({
          employee_id: s.employee_id,
          role_type: s.role_type,
          commission_split_percent: s.commission_split_percent
        }))
      }))
    };

    const response = await apiClient.post<any>('/pos/calculate', payload);
    return mapServerSummary(response.data, activePromo ?? null);
  },

  /**
   * Creates the transaction. Errors are propagated on purpose: a failed checkout must never
   * look like a successful one (no fake receipt, no phantom "PAID" transaction).
   */
  checkout: async (payload: CheckoutPayload): Promise<Transaction> => {
    const response = await apiClient.post<Transaction>('/pos/checkout', payload);
    return response.data;
  },

  /** GET /pos/transactions is paginated: { items, total_count, page, limit }. */
  getTransactions: async (): Promise<Transaction[]> => {
    const response = await apiClient.get<{ items?: Transaction[] } | Transaction[]>('/pos/transactions');
    const data = response.data;
    if (Array.isArray(data)) return data;
    if (data && Array.isArray((data as { items?: Transaction[] }).items)) {
      return (data as { items: Transaction[] }).items;
    }
    return [];
  },

  /** Riwayat transaksi dengan filter & pagination (untuk halaman History Transaksi). */
  getTransactionHistory: async (params: {
    start_date?: string;
    end_date?: string;
    status?: string;
    payment_method?: string;
    search?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<{ items: Transaction[]; total: number }> => {
    const response = await apiClient.get<any>('/pos/transactions', { params });
    const data = response.data || {};
    return {
      items: Array.isArray(data.items) ? data.items : Array.isArray(data) ? data : [],
      total: Number(data.total_count ?? data.total ?? 0),
    };
  },

  getTransactionById: async (id: string): Promise<Transaction> => {
    const response = await apiClient.get<any>(`/pos/transactions/${id}`);
    return response.data;
  },

  /** Koreksi data pelengkap transaksi (catatan / pelanggan). Nominal & item tidak bisa diubah. */
  updateTransaction: async (
    id: string,
    payload: {
      notes?: string;
      customer_id?: string;
      customer_name?: string;
      customer_phone?: string;
      payment_reference?: string;
    }
  ): Promise<Transaction> => {
    const response = await apiClient.put<any>(`/pos/transactions/${id}`, payload);
    return response.data;
  },

  voidTransaction: async (id: string, reason: string): Promise<Transaction> => {
    const response = await apiClient.post<Transaction>(`/pos/void/${id}`, { reason });
    return response.data;
  },

  /** GET /pos/closing-summary - backend aggregate mapped into the ShiftClosingSummary shape. */
  /**
   * Raw closing/shift summary for a date range (`GET /pos/closing-summary`).
   * The caller (Closing Kasir screen) renders the payment breakdown, so the untouched backend
   * shape is returned instead of the legacy ShiftClosingSummary projection.
   */
  getClosingSummary: async (startDate?: string, endDate?: string): Promise<ClosingSummaryResponse> => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    const response = await apiClient.get<ClosingSummaryResponse>('/pos/closing-summary', { params });
    return response.data;
  },

  getShiftSummary: async (): Promise<ShiftClosingSummary> => {
    const response = await apiClient.get<ClosingSummaryResponse>('/pos/closing-summary');
    return mapClosingSummary(response.data);
  }
};

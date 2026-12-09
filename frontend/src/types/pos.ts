import { Customer } from './customer';
import { DiscountRule } from './discount';

export type PaymentMethod = 
  | 'CASH' 
  | 'QRIS' 
  | 'DEBIT_CARD' 
  | 'CREDIT_CARD' 
  | 'BANK_TRANSFER' 
  | 'DEPOSIT';

export type PaymentStatus = 'PAID' | 'VOID' | 'REFUNDED';

export interface CartStaffAssignment {
  employee_id: string;
  employee_name: string;
  role_type: 'PRIMARY_STYLIST' | 'ASSISTANT';
  commission_split_percent: number; // e.g. 70 for primary, 30 for assistant
}

export interface ServiceStockUsage {
  product_id: string;
  name: string;
  unit: string;
  quantity: number;
}

export interface CartItem {
  cart_item_id: string; // Unique client UUID for cart item
  item_type: 'SERVICE' | 'PRODUCT';
  service_id?: string;
  product_id?: string;
  name: string;
  category?: string;
  base_price: number;
  qty: number;
  discount_amount: number;
  final_price: number;
  subtotal: number;
  staff_assignments: CartStaffAssignment[];
  stock_usage?: ServiceStockUsage[];
}

export interface POSCartSummary {
  subtotal: number;
  item_discounts_total: number;
  bill_discount_total: number;
  applied_discount_rule?: DiscountRule | null;
  tax_amount: number;
  total_amount: number;
  /**
   * Set when the promo the cashier picked cannot be applied (expired, outside happy hour,
   * wrong membership tier, below minimum spend...). Comes from the server calculation.
   */
  discount_note?: string;
}

/** One cart line sent to the server. Prices are resolved by the backend, never sent. */
export interface CheckoutItemPayload {
  item_type: 'SERVICE' | 'PRODUCT';
  service_id?: string;
  product_id?: string;
  qty: number;
  stock_usage?: Pick<ServiceStockUsage, 'product_id' | 'quantity'>[];
  staff: {
    employee_id: string;
    role_type: 'PRIMARY_STYLIST' | 'ASSISTANT';
    commission_split_percent: number;
  }[];
}

/**
 * What the cashier decides. Every monetary value (price, discount, tax, total, MDR charge,
 * net amount, commission) is computed by the backend from the database.
 */
export interface CheckoutPayload {
  customer_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  discount_rule_id?: string | null;
  skip_discounts?: boolean;
  payment_method: PaymentMethod;
  payment_method_id?: string | null;
  cash_received?: number;
  payment_reference?: string;
  notes?: string;
  items: CheckoutItemPayload[];
}

export interface Transaction {
  id: string;
  invoice_no: string;
  unique_code?: string;
  customer_id?: string | null;
  customer_name?: string;
  customer_phone?: string;
  cashier_id: string;
  cashier_name?: string;
  subtotal: number;
  discount_total: number;
  discount_rule_id?: string | null;
  tax_amount: number;
  total_amount: number;
  payment_method: PaymentMethod;
  payment_method_id?: string | null;
  charge_rate?: number;
  charge_amount?: number;
  net_amount?: number;
  payment_status: PaymentStatus;
  cash_received: number;
  change_given: number;
  payment_reference?: string;
  notes?: string;
  created_at: string;
  items: TransactionItem[];
  unassigned_stock_usage?: TransactionStockUsage[];
  /* Relasi yang ikut dikirim backend pada riwayat & detail transaksi. */
  customer?: {
    id: string;
    name: string;
    phone: string;
    membership_tier?: { id: string; name: string } | null;
  } | null;
  cashier?: { id: string; full_name?: string; username?: string } | null;
  voided_at?: string | null;
  void_reason?: string;
  points_earned?: number;
}

export interface TransactionStockUsage {
  id: string;
  name: string;
  quantity: number;
  unit: string;
}

export interface TransactionItem {
  id: string;
  transaction_id: string;
  item_type: 'SERVICE' | 'PRODUCT';
  service_id?: string;
  product_id?: string;
  name: string;
  base_price: number;
  discount_amount: number;
  final_price: number;
  qty: number;
  subtotal: number;
  stock_usage?: TransactionStockUsage[];
  staff?: {
    employee_id: string;
    employee_name?: string;
    employee?: { id: string; name: string; job_title?: string } | null;
    role_type: 'PRIMARY_STYLIST' | 'ASSISTANT';
    commission_split_percent: number;
    commission_earned: number;
  }[];
}

/**
 * Raw payload of GET /pos/closing-summary (the aggregation done by the backend).
 * It only carries totals, hence the mapping into the richer ShiftClosingSummary shape below.
 */
export interface ClosingSummaryResponse {
  total_sales_count?: number;
  total_revenue?: number;
  total_cash?: number;
  total_non_cash?: number;
  total_discount?: number;
  payment_breakdown?: Record<string, number> | null;
}

export interface ShiftClosingSummary {
  shift_id: string;
  cashier_name: string;
  opened_at: string;
  closed_at: string;
  initial_cash: number;
  cash_sales: number;
  qris_sales: number;
  card_sales: number;
  deposit_sales: number;
  total_revenue: number;
  transactions_count: number;
  expected_drawer_cash: number;
  actual_drawer_cash: number;
  difference: number;
  notes?: string;
}

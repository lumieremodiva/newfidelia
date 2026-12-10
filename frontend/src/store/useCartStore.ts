import { create } from 'zustand';
import { CartItem, Customer, DiscountRule, POSCartSummary, Service, Product, ServiceStockUsage } from '../types';
import { posService } from '../services/posService';

export interface OrderTab {
  id: string;
  name: string;
  items: CartItem[];
  selectedCustomer: Customer | null;
  guestCustomer: { name: string; phone: string } | null;
  appliedDiscountRule: DiscountRule | null;
  skipDiscounts: boolean;
  summary: POSCartSummary;
  createdAt: number;
}

/**
 * Incremented on every recalculation (and on any action that switches the active cart) so a
 * slower server response can never overwrite a newer cart total.
 */
let previewRequestId = 0;

interface CartState {
  tabs: OrderTab[];
  activeTabId: string;

  // Active Tab properties (synced with active tab in tabs array)
  items: CartItem[];
  selectedCustomer: Customer | null;
  guestCustomer: { name: string; phone: string } | null;
  appliedDiscountRule: DiscountRule | null;
  skipDiscounts: boolean;
  summary: POSCartSummary;

  // Multi-tab actions
  createTab: (name?: string) => string;
  switchTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  renameTab: (tabId: string, name: string) => void;

  // Cart actions on active tab
  addItem: (
    item: Service | Product,
    type: 'SERVICE' | 'PRODUCT',
    defaultStaffId?: string,
    defaultStaffName?: string,
    assistantStaffId?: string,
    assistantStaffName?: string,
    splitRatio?: number
  ) => void;
  addServiceWithStaff: (
    service: Service,
    primaryStaff: { id: string; name: string },
    assistantStaff?: { id: string; name: string } | null,
    splitRatio?: number,
    stockUsage?: ServiceStockUsage[]
  ) => void;
  removeItem: (cartItemId: string) => void;
  updateQty: (cartItemId: string, qty: number) => void;
  assignStaff: (
    cartItemId: string, 
    primaryStaff: { id: string; name: string }, 
    assistantStaff?: { id: string; name: string } | null, 
    splitRatio?: number
  ) => void;
  setCustomer: (customer: Customer | null) => void;
  setGuestCustomer: (guest: { name: string; phone: string } | null) => void;
  setDiscountRule: (rule: DiscountRule | null, skipDiscounts?: boolean) => void;
  clearCart: () => void;
  recalculate: () => void;
}

const initialSummary: POSCartSummary = {
  subtotal: 0,
  item_discounts_total: 0,
  bill_discount_total: 0,
  applied_discount_rule: null,
  tax_amount: 0,
  total_amount: 0
};

const initialTab: OrderTab = {
  id: 'tab-1',
  name: 'Order #1',
  items: [],
  selectedCustomer: null,
  guestCustomer: null,
  appliedDiscountRule: null,
  skipDiscounts: false,
  summary: { ...initialSummary },
  createdAt: Date.now()
};

export const useCartStore = create<CartState>((set, get) => ({
  tabs: [initialTab],
  activeTabId: 'tab-1',
  items: [],
  selectedCustomer: null,
  guestCustomer: null,
  appliedDiscountRule: null,
  skipDiscounts: false,
  summary: initialSummary,

  createTab: (name?: string) => {
    previewRequestId += 1;
    const { tabs } = get();
    const tabCount = tabs.length + 1;
    const newTabId = 'tab-' + Date.now();
    const newTab: OrderTab = {
      id: newTabId,
      name: name || `Order #${tabCount}`,
      items: [],
      selectedCustomer: null,
      guestCustomer: null,
      appliedDiscountRule: null,
      skipDiscounts: false,
      summary: { ...initialSummary },
      createdAt: Date.now()
    };

    set({
      tabs: [...tabs, newTab],
      activeTabId: newTabId,
      items: [],
      selectedCustomer: null,
      guestCustomer: null,
      appliedDiscountRule: null,
      skipDiscounts: false,
      summary: { ...initialSummary }
    });

    return newTabId;
  },

  switchTab: (tabId: string) => {
    const { tabs } = get();
    const target = tabs.find(t => t.id === tabId);
    if (!target) return;
    previewRequestId += 1;
    set({
      activeTabId: tabId,
      items: target.items,
      selectedCustomer: target.selectedCustomer,
      guestCustomer: target.guestCustomer,
      appliedDiscountRule: target.appliedDiscountRule,
      skipDiscounts: target.skipDiscounts ?? false,
      summary: target.summary
    });
  },

  closeTab: (tabId: string) => {
    previewRequestId += 1;
    const { tabs, activeTabId } = get();
    if (tabs.length <= 1) {
      // If closing the only tab, just reset it
      const resetTab: OrderTab = {
        id: 'tab-1',
        name: 'Order #1',
        items: [],
        selectedCustomer: null,
        guestCustomer: null,
        appliedDiscountRule: null,
        skipDiscounts: false,
        summary: { ...initialSummary },
        createdAt: Date.now()
      };
      set({
        tabs: [resetTab],
        activeTabId: 'tab-1',
        items: [],
        selectedCustomer: null,
        guestCustomer: null,
        appliedDiscountRule: null,
        skipDiscounts: false,
        summary: { ...initialSummary }
      });
      return;
    }

    const remaining = tabs.filter(t => t.id !== tabId);
    let nextActiveId = activeTabId;
    if (activeTabId === tabId) {
      const closedIndex = tabs.findIndex(t => t.id === tabId);
      const nextIndex = Math.max(0, closedIndex - 1);
      nextActiveId = remaining[nextIndex]?.id || remaining[0].id;
    }

    const nextActiveTab = remaining.find(t => t.id === nextActiveId) || remaining[0];
    set({
      tabs: remaining,
      activeTabId: nextActiveTab.id,
      items: nextActiveTab.items,
      selectedCustomer: nextActiveTab.selectedCustomer,
      guestCustomer: nextActiveTab.guestCustomer,
      appliedDiscountRule: nextActiveTab.appliedDiscountRule,
      skipDiscounts: nextActiveTab.skipDiscounts ?? false,
      summary: nextActiveTab.summary
    });
  },

  renameTab: (tabId: string, name: string) => {
    const { tabs } = get();
    set({
      tabs: tabs.map(t => (t.id === tabId ? { ...t, name } : t))
    });
  },

  recalculate: () => {
    const { items, selectedCustomer, appliedDiscountRule, skipDiscounts, activeTabId, tabs } = get();
    const requestId = ++previewRequestId;

    // 1. Provisional local estimate so the cashier never waits on the network to see a total.
    const estimate = posService.calculateCart(items, skipDiscounts ? null : selectedCustomer, appliedDiscountRule);

    // Sync active tab
    const updatedTabs = tabs.map(t => {
      if (t.id === activeTabId) {
        return {
          ...t,
          items,
          selectedCustomer,
          guestCustomer: get().guestCustomer,
          appliedDiscountRule,
          skipDiscounts,
          summary: estimate
        };
      }
      return t;
    });

    set({ summary: estimate, tabs: updatedTabs });

    if (items.length === 0) {
      return;
    }

    // 2. Authoritative calculation. Prices, promo eligibility and tax are resolved by the
    //    backend, so the total shown here is exactly what checkout will charge.
    posService
      .calculateCartServer(items, selectedCustomer, appliedDiscountRule, skipDiscounts)
      .then((serverSummary) => {
        if (requestId !== previewRequestId) return;
        const state = get();
        set({
          summary: serverSummary,
          tabs: state.tabs.map(t => (t.id === state.activeTabId ? { ...t, summary: serverSummary } : t))
        });
      })
      .catch(() => {
        // Keep the provisional estimate; checkout will surface the real validation error.
      });
  },

  addServiceWithStaff: (
    service: Service,
    primaryStaff: { id: string; name: string },
    assistantStaff?: { id: string; name: string } | null,
    splitRatio: number = 70,
    stockUsage: ServiceStockUsage[] = []
  ) => {
    const { items } = get();
    const cartItemId = 'c-item-' + Date.now() + '-' + Math.random().toString(36).substring(7);

    const staffAssignments: import('../types').CartStaffAssignment[] = [
      {
        employee_id: primaryStaff.id,
        employee_name: primaryStaff.name,
        role_type: 'PRIMARY_STYLIST',
        commission_split_percent: assistantStaff && assistantStaff.id ? splitRatio : 100
      }
    ];

    if (assistantStaff && assistantStaff.id) {
      staffAssignments.push({
        employee_id: assistantStaff.id,
        employee_name: assistantStaff.name,
        role_type: 'ASSISTANT',
        commission_split_percent: 100 - splitRatio
      });
    }

    const newItem: CartItem = {
      cart_item_id: cartItemId,
      item_type: 'SERVICE',
      service_id: service.id,
      name: service.name,
      category: (service as any).category,
      base_price: service.price,
      qty: 1,
      discount_amount: 0,
      final_price: service.price,
      subtotal: service.price,
      staff_assignments: staffAssignments,
      stock_usage: stockUsage
    };

    const newItems = [...items, newItem];
    set({ items: newItems });
    get().recalculate();
  },

  addItem: (
    item: Service | Product,
    type: 'SERVICE' | 'PRODUCT',
    defaultStaffId?: string,
    defaultStaffName?: string,
    assistantStaffId?: string,
    assistantStaffName?: string,
    splitRatio: number = 70
  ) => {
    const { items } = get();
    
    if (type === 'PRODUCT') {
      const existingIdx = items.findIndex(it => it.product_id === item.id);
      if (existingIdx >= 0) {
        const newItems = [...items];
        newItems[existingIdx].qty += 1;
        newItems[existingIdx].subtotal = newItems[existingIdx].final_price * newItems[existingIdx].qty;
        set({ items: newItems });
        get().recalculate();
        return;
      }
    }

    const price = type === 'SERVICE' ? (item as Service).price : (item as Product).sell_price;
    const cartItemId = 'c-item-' + Date.now() + '-' + Math.random().toString(36).substring(7);

    const staffAssignments: import('../types').CartStaffAssignment[] = [];
    if (type === 'SERVICE' && defaultStaffId) {
      staffAssignments.push({
        employee_id: defaultStaffId,
        employee_name: defaultStaffName || 'Stylist',
        role_type: 'PRIMARY_STYLIST',
        commission_split_percent: assistantStaffId ? splitRatio : 100
      });
      if (assistantStaffId) {
        staffAssignments.push({
          employee_id: assistantStaffId,
          employee_name: assistantStaffName || 'Asisten Stylist',
          role_type: 'ASSISTANT',
          commission_split_percent: 100 - splitRatio
        });
      }
    }

    const newItem: CartItem = {
      cart_item_id: cartItemId,
      item_type: type,
      service_id: type === 'SERVICE' ? item.id : undefined,
      product_id: type === 'PRODUCT' ? item.id : undefined,
      name: item.name,
      category: (item as any).category,
      base_price: price,
      qty: 1,
      discount_amount: 0,
      final_price: price,
      subtotal: price,
      staff_assignments: staffAssignments
    };

    const newItems = [...items, newItem];
    set({ items: newItems });
    get().recalculate();
  },

  removeItem: (cartItemId: string) => {
    const { items } = get();
    const newItems = items.filter(it => it.cart_item_id !== cartItemId);
    set({ items: newItems });
    get().recalculate();
  },

  updateQty: (cartItemId: string, qty: number) => {
    if (qty <= 0) {
      get().removeItem(cartItemId);
      return;
    }
    const { items } = get();
    const newItems = items.map(it => {
      if (it.cart_item_id === cartItemId) {
        return {
          ...it,
          qty,
          subtotal: it.final_price * qty
        };
      }
      return it;
    });
    set({ items: newItems });
    get().recalculate();
  },

  assignStaff: (
    cartItemId: string, 
    primaryStaff: { id: string; name: string }, 
    assistantStaff?: { id: string; name: string } | null, 
    splitRatio: number = 70
  ) => {
    const { items } = get();
    const newItems = items.map(it => {
      if (it.cart_item_id === cartItemId) {
        const assignments: import('../types').CartStaffAssignment[] = [
          {
            employee_id: primaryStaff.id,
            employee_name: primaryStaff.name,
            role_type: 'PRIMARY_STYLIST',
            commission_split_percent: assistantStaff ? splitRatio : 100
          }
        ];

        if (assistantStaff && assistantStaff.id) {
          assignments.push({
            employee_id: assistantStaff.id,
            employee_name: assistantStaff.name,
            role_type: 'ASSISTANT',
            commission_split_percent: 100 - splitRatio
          });
        }

        return {
          ...it,
          staff_assignments: assignments
        };
      }
      return it;
    });

    set({ items: newItems });
    get().recalculate();
  },

  setCustomer: (customer: Customer | null) => {
    const guestCustomer = customer ? { name: customer.name, phone: customer.phone || '' } : null;
    set({
      selectedCustomer: customer,
      guestCustomer,
    });
    get().recalculate();
  },

  setGuestCustomer: (guest: { name: string; phone: string } | null) => {
    set({
      guestCustomer: guest,
      selectedCustomer: null,
    });
    get().recalculate();
  },

  setDiscountRule: (rule: DiscountRule | null, skipDiscounts = false) => {
    set({ appliedDiscountRule: rule, skipDiscounts });
    get().recalculate();
  },

  clearCart: () => {
    previewRequestId += 1;
    const { activeTabId, tabs } = get();
    const updatedTabs = tabs.map(t => {
      if (t.id === activeTabId) {
        return {
          ...t,
          items: [],
          selectedCustomer: null,
          guestCustomer: null,
          appliedDiscountRule: null,
          skipDiscounts: false,
          summary: { ...initialSummary }
        };
      }
      return t;
    });

    set({
      items: [],
      selectedCustomer: null,
      guestCustomer: null,
      appliedDiscountRule: null,
      skipDiscounts: false,
      summary: { ...initialSummary },
      tabs: updatedTabs
    });
  }
}));

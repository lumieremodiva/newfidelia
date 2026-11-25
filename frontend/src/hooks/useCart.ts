import { useCartStore } from '../store/useCartStore';

export const useCart = () => {
  const {
    tabs,
    activeTabId,
    createTab,
    switchTab,
    closeTab,
    renameTab,
    items,
    selectedCustomer,
    guestCustomer,
    appliedDiscountRule,
    summary,
    addItem,
    addServiceWithStaff,
    removeItem,
    updateQty,
    assignStaff,
    setCustomer,
    setGuestCustomer,
    setDiscountRule,
    clearCart,
    recalculate
  } = useCartStore();

  const itemsCount = items.reduce((acc, item) => acc + item.qty, 0);

  return {
    tabs,
    activeTabId,
    createTab,
    switchTab,
    closeTab,
    renameTab,
    items,
    itemsCount,
    selectedCustomer,
    guestCustomer,
    appliedDiscountRule,
    summary,
    addItem,
    addServiceWithStaff,
    removeItem,
    updateQty,
    assignStaff,
    setCustomer,
    setGuestCustomer,
    setDiscountRule,
    clearCart,
    recalculate
  };
};


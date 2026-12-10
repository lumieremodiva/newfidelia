import React, { useState, useEffect } from 'react';
import { useCart } from '../../hooks/useCart';
import { ProductCatalog } from '../../components/pos/ProductCatalog';
import { CartPanel } from '../../components/pos/CartPanel';
import { PaymentModal } from '../../components/pos/PaymentModal';
import { ReceiptModal } from '../../components/pos/ReceiptModal';
import { CustomerSelectModal } from '../../components/pos/CustomerSelectModal';
import { ServiceStaffSelectModal } from '../../components/pos/ServiceStaffSelectModal';
import { serviceService } from '../../services/serviceService';
import { categoryService } from '../../services/categoryService';
import { inventoryService } from '../../services/inventoryService';
import { discountService } from '../../services/discountService';
import { customerService } from '../../services/customerService';
import { employeeService } from '../../services/employeeService';
import { posService } from '../../services/posService';
import { useToast } from '../../hooks/useToast';
import {
  Service,
  Product,
  Category,
  Customer,
  MembershipTier,
  DiscountRule,
  StylistSummary,
  ServiceStockUsage,
  Transaction,
} from '../../types';
import Button from '../../components/ui/Button';
import { Sparkles, DollarSign, Store, Plus, X, User } from 'lucide-react';

export const POSCashierPage: React.FC = () => {
  const toast = useToast();
  const {
    tabs,
    activeTabId,
    createTab,
    switchTab,
    closeTab,
    addItem,
    addServiceWithStaff,
    setCustomer,
    setGuestCustomer,
    clearCart,
    items,
    selectedCustomer,
    guestCustomer,
    summary,
    appliedDiscountRule,
    skipDiscounts,
    setDiscountRule,
  } = useCart();

  // Data states
  const [services, setServices] = useState<Service[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  // Kategori dari menu Kategori -> dipakai sebagai tab di katalog kasir.
  const [categories, setCategories] = useState<Category[]>([]);
  const [employees, setEmployees] = useState<StylistSummary[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [membershipTiers, setMembershipTiers] = useState<MembershipTier[]>([]);
  const [activeDiscounts, setActiveDiscounts] = useState<DiscountRule[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Modals
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState<boolean>(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<boolean>(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState<boolean>(false);

  // Service Staff Selection Modal
  const [isServiceStaffModalOpen, setIsServiceStaffModalOpen] = useState<boolean>(false);
  const [selectedServiceForStaff, setSelectedServiceForStaff] = useState<Service | null>(null);

  // Completed transaction for receipt preview
  const [completedTransaction, setCompletedTransaction] = useState<Transaction | null>(null);

  useEffect(() => {
    const loadPOSData = async () => {
      try {
        const [srvList, prodList, empList, custList, tierList, discList, catList] = await Promise.all([
          serviceService.getServices(),
          inventoryService.getProducts(),
          employeeService.getStylists(),
          customerService.getCustomers(),
          customerService.getMembershipTiers(),
          discountService.getDiscounts(),
          categoryService.getCategories('SERVICE'),
        ]);

        setServices(srvList.filter((s) => s.is_active));
        setProducts(prodList.filter((p) => p.is_active));
        setCategories(catList.filter((c) => c.is_active !== false));
        setEmployees(empList.filter((e) => e.is_active));
        setCustomers(custList);
        setMembershipTiers(tierList);
        setActiveDiscounts(discList.filter((d) => d.is_active));
      } catch (err: any) {
        toast.error('Gagal Memuat Data Kasir', err.message);
      } finally {
        setIsLoading(false);
      }
    };

    loadPOSData();
  }, []);

  /**
   * Menyimpan urutan tab hasil drag & drop. Kategori lama yang belum punya category_id
   * (kunci "name:...") tidak bisa disimpan karena tidak punya id.
   */
  const handleReorderTabs = async (keys: string[]) => {
    const items = keys
      .map((key, index) => (key.startsWith('id:') ? { id: key.slice(3), order: index + 1 } : null))
      .filter((item): item is { id: string; order: number } => item !== null);
    if (items.length === 0) return;

    try {
      await categoryService.setPosTabOrder(items);
      setCategories((prev) => {
        const position = new Map(items.map((item) => [item.id, item.order]));
        return prev.map((cat) =>
          position.has(cat.id) ? { ...cat, pos_tab_order: position.get(cat.id) } : cat
        );
      });
      toast.success('Urutan Tab Disimpan', 'Urutan tab katalog kasir berhasil diubah.');
    } catch (err: any) {
      toast.error('Gagal Menyimpan Urutan Tab', err.message || 'Terjadi kesalahan sistem.');
    }
  };

  const handleSelectItem = (item: Service | Product, type: 'SERVICE' | 'PRODUCT') => {
    if (type === 'SERVICE') {
      setSelectedServiceForStaff(item as Service);
      setIsServiceStaffModalOpen(true);
      return;
    }

    // For retail product
    addItem(item, 'PRODUCT');
    toast.info('Produk Ditambahkan', `${item.name} dimasukkan ke keranjang kasir.`);
  };

  const handleConfirmServiceStaff = (
    service: Service,
    primaryStaff: { id: string; name: string },
    assistantStaff?: { id: string; name: string } | null,
    splitRatio?: number,
    stockUsage?: ServiceStockUsage[]
  ) => {
    addServiceWithStaff(service, primaryStaff, assistantStaff, splitRatio, stockUsage);
    const assistantText = assistantStaff ? ` + Asisten: ${assistantStaff.name}` : '';
    toast.success('Layanan Ditambahkan', `${service.name} (Stylist: ${primaryStaff.name}${assistantText}) dimasukkan ke keranjang.`);
  };

  const handleTransactionSuccess = (tx: Transaction) => {
    setCompletedTransaction(tx);
    clearCart();
    setIsReceiptModalOpen(true);
    void inventoryService.getProducts()
      .then(list => setProducts(list.filter(product => product.is_active)))
      .catch(() => {
        // Checkout already succeeded. The backend still validates stock on subsequent sales.
      });
  };

  const handleSelectCustomerAndProceed = (cust: Customer) => {
    setCustomer(cust);
    setIsCustomerModalOpen(false);
    if (items.length > 0) {
      const unassignedService = items.find(
        (it) => it.item_type === 'SERVICE' && (!it.staff_assignments || it.staff_assignments.length === 0)
      );
      if (unassignedService) {
        const foundSrv = services.find((s) => s.id === unassignedService.service_id) || null;
        setSelectedServiceForStaff(foundSrv);
        setIsServiceStaffModalOpen(true);
      } else {
        setIsPaymentModalOpen(true);
      }
    }
  };

  const handleSelectGuestAndProceed = (guest: { name: string; phone: string }) => {
    setGuestCustomer(guest);
    setIsCustomerModalOpen(false);
    if (items.length > 0) {
      const unassignedService = items.find(
        (it) => it.item_type === 'SERVICE' && (!it.staff_assignments || it.staff_assignments.length === 0)
      );
      if (unassignedService) {
        const foundSrv = services.find((s) => s.id === unassignedService.service_id) || null;
        setSelectedServiceForStaff(foundSrv);
        setIsServiceStaffModalOpen(true);
      } else {
        setIsPaymentModalOpen(true);
      }
    }
  };

  if (isLoading) {
    return (
      <div className="h-[calc(100vh-8rem)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-500">Memuat Katalog POS Kasir...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-col gap-3 lg:h-[calc(100vh-7rem)]">
      {/* Top POS Action Toolbar */}
      <div className="flex shrink-0 flex-col gap-2 px-1 sm:flex-row sm:items-center sm:justify-between sm:px-2">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">Kasir Transaksi Salon</h1>
          <p className="text-xs text-slate-500">
            Penjualan Layanan & Produk Ritel • Single Payment Verification
          </p>
        </div>

        <div className="flex items-center gap-2">
          {completedTransaction && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-brand-50 border border-brand-200 rounded-xl text-xs">
              <span className="text-slate-500 text-[11px]">Invoice Terakhir:</span>
              <span className="font-mono font-black text-brand-700 bg-white px-2 py-0.5 rounded-lg border border-brand-100 shadow-xs">
                {completedTransaction.invoice_no}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsReceiptModalOpen(true)}
                className="text-[11px] font-bold text-brand-700 hover:bg-brand-100/50 py-0.5 px-2"
              >
                Struk
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Multi-Order Concurrent Tabs Bar */}
      <div className="no-scrollbar flex shrink-0 items-center gap-2 overflow-x-auto px-1 pb-1 sm:px-2">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const tabItemsCount = tab.items.reduce((sum, it) => sum + it.qty, 0);
          const customerLabel = tab.selectedCustomer?.name || tab.guestCustomer?.name;

          return (
            <div
              key={tab.id}
              onClick={() => switchTab(tab.id)}
              className={`group flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all duration-150 border select-none shrink-0 ${
                isActive
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm shadow-slate-900/20'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${isActive ? 'bg-brand-400 ring-2 ring-brand-400/30' : 'bg-slate-300'}`} />
                <span className="truncate max-w-[130px]">
                  {customerLabel ? customerLabel : tab.name}
                </span>
                {customerLabel && (
                  <span className={`text-[10px] font-normal truncate max-w-[70px] ${isActive ? 'text-slate-400' : 'text-slate-400'}`}>
                    ({tab.name})
                  </span>
                )}
              </div>

              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200'
                }`}
              >
                {tabItemsCount}
              </span>

              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (tabItemsCount > 0) {
                      if (window.confirm(`Tutup ${tab.name} (${customerLabel || 'Tanpa Customer'})? Keranjang ini akan dihapus.`)) {
                        closeTab(tab.id);
                      }
                    } else {
                      closeTab(tab.id);
                    }
                  }}
                  className={`p-0.5 rounded-md transition-colors ml-0.5 ${
                    isActive ? 'text-white/60 hover:text-white hover:bg-white/20' : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                  }`}
                  title="Tutup Transaksi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {/* New Order Tab Button */}
        <button
          type="button"
          onClick={() => {
            createTab();
            toast.info('Tab Transaksi Baru', 'Order kasir baru berhasil dibuat.');
          }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-brand-700 bg-brand-50/80 border border-dashed border-brand-300 hover:bg-brand-100/70 hover:border-brand-400 transition-all shrink-0 cursor-pointer shadow-2xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Order Baru</span>
        </button>
      </div>

      {/* Mobile-visible Last Transaction Banner */}
      {completedTransaction && (
        <div className="sm:hidden mx-2 px-3 py-2 bg-gradient-to-r from-brand-900 to-brand-950 text-white rounded-xl flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <div className="truncate text-xs">
              <span className="text-brand-300 font-semibold block text-[10px]">Invoice Terakhir:</span>
              <span className="font-mono font-bold text-white tracking-wider">
                {completedTransaction.invoice_no}
              </span>
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsReceiptModalOpen(true)}
            className="text-xs font-bold text-white hover:bg-white/10 py-1 px-2.5 shrink-0"
          >
            Lihat Struk
          </Button>
        </div>
      )}

      {/* Main Split Screen: Catalog on Left (60%), Cart on Right (40%) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Product & Service Catalog (7 Columns) */}
        <div className="h-[62vh] min-h-[360px] min-w-0 lg:col-span-7 lg:h-full lg:min-h-0">
          <ProductCatalog
            services={services}
            products={products}
            categories={categories}
            onReorderTabs={handleReorderTabs}
            onSelectItem={handleSelectItem}
          />
        </div>

        {/* Right: Cart & Payment Summary (5 Columns) */}
        <div className="min-h-[460px] min-w-0 lg:col-span-5 lg:h-full lg:min-h-0">
          <CartPanel
            employees={employees}
            activeDiscounts={activeDiscounts}
            onOpenCustomerModal={() => setIsCustomerModalOpen(true)}
            onOpenPaymentModal={() => setIsPaymentModalOpen(true)}
          />
        </div>
      </div>

      {/* Customer Selector Modal */}
      <CustomerSelectModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        customers={customers}
        membershipTiers={membershipTiers}
        selectedCustomer={selectedCustomer}
        guestCustomer={guestCustomer}
        onSelectCustomer={handleSelectCustomerAndProceed}
        onSelectGuest={handleSelectGuestAndProceed}
        onCustomerCreated={(newCust) => setCustomers((prev) => [newCust, ...prev])}
      />

      {/* Service Staff Selection Modal */}
      <ServiceStaffSelectModal
        isOpen={isServiceStaffModalOpen}
        onClose={() => {
          setIsServiceStaffModalOpen(false);
          setSelectedServiceForStaff(null);
        }}
        service={selectedServiceForStaff}
        products={products}
        employees={employees}
        onConfirm={handleConfirmServiceStaff}
      />

      {/* Single Payment Modal */}
      {isPaymentModalOpen && <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        items={items}
        customer={selectedCustomer}
        guestCustomer={guestCustomer}
        summary={summary}
        discounts={activeDiscounts}
        selectedDiscount={appliedDiscountRule}
        skipDiscounts={skipDiscounts}
        onDiscountChange={setDiscountRule}
        onSuccess={handleTransactionSuccess}
      />}

      {/* Thermal Receipt Preview Modal */}
      <ReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        transaction={completedTransaction}
      />
    </div>
  );
};

export default POSCashierPage;

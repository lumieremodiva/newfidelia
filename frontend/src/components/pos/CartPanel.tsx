import React, { useState } from 'react';
import { useCart } from '../../hooks/useCart';
import { StylistSummary, DiscountRule } from '../../types';
import {
  Trash2,
  Plus,
  Minus,
  User,
  Users,
  Percent,
  Receipt,
  Sparkles,
  UserPlus,
  X,
  CreditCard,
  Sliders
} from 'lucide-react';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import Modal from '../ui/Modal';
import SearchableInfiniteSelect from '../ui/SearchableInfiniteSelect';
import { useToast } from '../../hooks/useToast';

interface CartPanelProps {
  employees: StylistSummary[];
  activeDiscounts: DiscountRule[];
  onOpenCustomerModal: () => void;
  onOpenPaymentModal: () => void;
}

export const CartPanel: React.FC<CartPanelProps> = ({
  employees,
  activeDiscounts,
  onOpenCustomerModal,
  onOpenPaymentModal
}) => {
  const toast = useToast();
  const {
    items,
    itemsCount,
    selectedCustomer,
    guestCustomer,
    appliedDiscountRule,
    summary,
    removeItem,
    updateQty,
    assignStaff,
    setCustomer,
    setGuestCustomer,
    setDiscountRule,
    clearCart
  } = useCart();

  const [staffModalItemId, setStaffModalItemId] = useState<string | null>(null);
  const [selectedPrimaryStaff, setSelectedPrimaryStaff] = useState<string>('');
  const [selectedAssistantStaff, setSelectedAssistantStaff] = useState<string>('');
  const [splitRatio, setSplitRatio] = useState<number>(70); // 70% primary, 30% assistant

  const activeStaffItem = items.find(it => it.cart_item_id === staffModalItemId);

  const openStaffModal = (cartItemId: string) => {
    const item = items.find(it => it.cart_item_id === cartItemId);
    if (!item) return;
    setStaffModalItemId(cartItemId);
    const primary = item.staff_assignments.find(s => s.role_type === 'PRIMARY_STYLIST');
    const assistant = item.staff_assignments.find(s => s.role_type === 'ASSISTANT');
    setSelectedPrimaryStaff(primary?.employee_id || employees[0]?.id || '');
    setSelectedAssistantStaff(assistant?.employee_id || '');
    setSplitRatio(primary?.commission_split_percent || 70);
  };

  const handleSaveStaffAssignment = () => {
    if (!staffModalItemId) return;
    const primaryEmp = employees.find(e => e.id === selectedPrimaryStaff);
    const assistantEmp = selectedAssistantStaff ? employees.find(e => e.id === selectedAssistantStaff) : null;

    if (primaryEmp) {
      assignStaff(
        staffModalItemId,
        { id: primaryEmp.id, name: primaryEmp.name },
        assistantEmp ? { id: assistantEmp.id, name: assistantEmp.name } : null,
        splitRatio
      );
    }
    setStaffModalItemId(null);
  };

  const handleCheckoutClick = () => {
    // 1. Validate Customer Name & Phone (Compulsory for Member and Non-Member)
    const hasCustomer =
      selectedCustomer ||
      (guestCustomer && guestCustomer.name.trim() && guestCustomer.phone.trim());

    if (!hasCustomer) {
      toast.error(
        'Data Customer Wajib Diisi',
        'Kasir wajib memasukkan nama dan nomor HP customer sebelum membuka pembayaran!'
      );
      onOpenCustomerModal();
      return;
    }

    // 2. Validate Service Staff Assignment
    const unassignedService = items.find(
      (it) => it.item_type === 'SERVICE' && (!it.staff_assignments || it.staff_assignments.length === 0)
    );
    if (unassignedService) {
      toast.error(
        'Stylist Belum Dipilih',
        `Layanan "${unassignedService.name}" wajib memilih minimal 1 stylist sebelum pembayaran.`
      );
      openStaffModal(unassignedService.cart_item_id);
      return;
    }

    onOpenPaymentModal();
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Customer Header Bar */}
      <div className="p-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
        {selectedCustomer ? (
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xs shrink-0">
                {selectedCustomer.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 truncate">{selectedCustomer.name}</span>
                  {selectedCustomer.membership_tier && (
                    <Badge variant="brand" size="sm">
                      {selectedCustomer.membership_tier.name}
                    </Badge>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 font-mono">
                  {selectedCustomer.phone} • Saldo: Rp {selectedCustomer.deposit_balance.toLocaleString('id-ID')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button size="sm" variant="ghost" onClick={onOpenCustomerModal} className="text-[11px] py-1 px-2">
                Ubah
              </Button>
              <button
                onClick={() => setCustomer(null)}
                className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors"
                title="Hapus Pelanggan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : guestCustomer && guestCustomer.name ? (
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs shrink-0">
                {guestCustomer.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 truncate">{guestCustomer.name}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-200 text-slate-700">
                    Non-Member
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 font-mono">
                  {guestCustomer.phone}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button size="sm" variant="ghost" onClick={onOpenCustomerModal} className="text-[11px] py-1 px-2">
                Ubah
              </Button>
              <button
                onClick={() => setGuestCustomer(null)}
                className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors"
                title="Hapus Pelanggan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full flex items-center justify-between bg-amber-50/80 p-2 rounded-xl border border-amber-200/80">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-2 h-2 rounded-full bg-amber-500 shrink-0 animate-pulse" />
              <div className="truncate">
                <span className="text-xs font-bold text-amber-900 block truncate">Customer Belum Diisi *</span>
                <span className="text-[10px] text-amber-700 block truncate">Wajib nama & no. HP kasir</span>
              </div>
            </div>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<UserPlus className="w-3.5 h-3.5" />}
              onClick={onOpenCustomerModal}
              className="text-xs py-1 px-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0 shadow-sm"
            >
              Input Customer
            </Button>
          </div>
        )}
      </div>

      {/* Cart Items List */}
      <div className="flex-1 p-3.5 overflow-y-auto space-y-3">
        {items.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-6">
            <Receipt className="w-12 h-12 mb-3 stroke-1 text-slate-300" />
            <h4 className="font-bold text-slate-700 text-sm">Keranjang Kasir Kosong</h4>
            <p className="text-xs text-slate-400 mt-1 max-w-xs">
              Pilih layanan atau produk ritel dari katalog di sebelah kiri untuk memulai transaksi.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.cart_item_id}
              className="p-3 bg-slate-50/90 rounded-xl border border-slate-200/80 text-xs flex flex-col gap-2 relative group"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                        item.item_type === 'SERVICE' ? 'bg-brand-100 text-brand-700' : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {item.item_type}
                    </span>
                    <h5 className="font-bold text-slate-900 text-xs">{item.name}</h5>
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                    Rp {item.base_price.toLocaleString('id-ID')}
                    {item.discount_amount > 0 && (
                      <span className="text-rose-500 ml-1.5 font-sans">
                        (-Rp {item.discount_amount.toLocaleString('id-ID')})
                      </span>
                    )}
                  </p>
                </div>

                <button
                  onClick={() => removeItem(item.cart_item_id)}
                  className="text-slate-400 hover:text-rose-500 p-1 transition-colors"
                  title="Hapus Item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Staff Assignment Pill (Only for Services) */}
              {item.item_type === 'SERVICE' && (
                <div className="pt-1.5 border-t border-slate-200/60 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <User className="w-3 h-3 text-brand-600 shrink-0" />
                    <span className="font-medium text-slate-700">
                      {item.staff_assignments.length > 0
                        ? item.staff_assignments.map((s) => s.employee_name).join(' + ')
                        : 'Belum Assign Stylist'}
                    </span>
                  </div>
                  <button
                    onClick={() => openStaffModal(item.cart_item_id)}
                    className="text-[10px] font-bold text-brand-600 hover:text-brand-700 underline"
                  >
                    Ubah Stylist
                  </button>
                </div>
              )}

              {item.stock_usage?.map(stock => (
                <p key={stock.product_id} className="text-[11px] text-slate-600">
                  {stock.name} · {stock.quantity.toLocaleString('id-ID')} {stock.unit} per layanan
                </p>
              ))}

              {/* Qty & Subtotal */}
              <div className="pt-1.5 border-t border-slate-200/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateQty(item.cart_item_id, item.qty - 1)}
                    className="w-6 h-6 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-bold text-xs text-slate-800 w-5 text-center">{item.qty}</span>
                  <button
                    onClick={() => updateQty(item.cart_item_id, item.qty + 1)}
                    className="w-6 h-6 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <span className="font-extrabold text-xs text-slate-900">
                  Rp {item.subtotal.toLocaleString('id-ID')}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Dynamic Promo Selector */}
      {activeDiscounts.length > 0 && (
        <div className="px-3 py-1.5 bg-brand-50/50 border-t border-brand-100 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-brand-600 shrink-0" />
          <div className="flex-1">
            <SearchableInfiniteSelect
              placeholder="-- Pilih Promo Diskon Dinamis --"
              searchPlaceholder="Cari promo..."
              options={activeDiscounts.map((d) => ({
                value: d.id,
                label: `${d.name} (${d.discount_type === 'PERCENT' ? `${d.discount_value}%` : `Rp ${d.discount_value.toLocaleString('id-ID')}`})`,
                badge: d.scope,
                avatarText: 'PROMO',
              }))}
              value={appliedDiscountRule?.id || ''}
              onChange={(val) => {
                const rule = activeDiscounts.find((d) => d.id === val) || null;
                setDiscountRule(rule, !val);
              }}
              multiple={false}
              size="sm"
            />
          </div>
        </div>
      )}

      {/* Calculation Summary Footer */}
      <div className="p-4 bg-slate-900 text-white space-y-2 border-t border-slate-800 shrink-0">
        <div className="flex justify-between text-xs text-slate-300">
          <span>Subtotal Tagihan</span>
          <span className="font-mono font-semibold">Rp {summary.subtotal.toLocaleString('id-ID')}</span>
        </div>

        {(summary.item_discounts_total > 0 || summary.bill_discount_total > 0) && (
          <div className="flex justify-between text-xs text-rose-400">
            <span>Total Hemat (Diskon)</span>
            <span className="font-mono font-semibold">
              -Rp {(summary.item_discounts_total + summary.bill_discount_total).toLocaleString('id-ID')}
            </span>
          </div>
        )}

        {summary.discount_note && (
          <div className="text-[11px] leading-snug text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-lg px-2 py-1.5">
            Promo tidak diterapkan: {summary.discount_note}
          </div>
        )}

        <div className="flex justify-between text-xs text-slate-300">
          <span>Pajak & Biaya (Charge)</span>
          <span className="font-mono font-semibold">Rp {summary.tax_amount.toLocaleString('id-ID')}</span>
        </div>

        <div className="pt-2 border-t border-slate-800 flex justify-between items-baseline">
          <span className="text-xs font-bold text-slate-200">TOTAL AKHIR</span>
          <span className="text-lg font-black text-brand-400 font-mono">
            Rp {summary.total_amount.toLocaleString('id-ID')}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="pt-2 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={clearCart}
            disabled={items.length === 0}
            className="bg-transparent text-slate-400 border-slate-700 hover:bg-slate-800 hover:text-white"
          >
            Reset
          </Button>

          <Button
            variant="primary"
            size="lg"
            disabled={items.length === 0}
            onClick={handleCheckoutClick}
            leftIcon={<CreditCard className="w-5 h-5" />}
            className="flex-1 font-bold text-sm shadow-lg shadow-brand-600/30"
          >
            Bayar<span className="hidden sm:inline"> (Single Payment)</span>
          </Button>
        </div>
      </div>

      {/* Staff & Assistant Assignment Modal */}
      {staffModalItemId && activeStaffItem && (
        <Modal
          isOpen={true}
          onClose={() => setStaffModalItemId(null)}
          title="Penugasan Stylist & Asisten"
          description={`Atur pembagian komisi untuk item: ${activeStaffItem.name}`}
          footer={
            <>
              <Button variant="outline" onClick={() => setStaffModalItemId(null)}>
                Batal
              </Button>
              <Button variant="primary" onClick={handleSaveStaffAssignment}>
                Simpan Penugasan
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Stylist Utama (Primary Stylist)
              </label>
              <SearchableInfiniteSelect
                placeholder="Pilih Stylist Utama"
                searchPlaceholder="Cari nama stylist..."
                options={employees.map((emp) => ({
                  value: emp.id,
                  label: `${emp.name} — ${emp.job_title}`,
                  badge: emp.job_title,
                  avatarText: emp.name.slice(0, 2).toUpperCase(),
                }))}
                value={selectedPrimaryStaff}
                onChange={(val) => setSelectedPrimaryStaff(val || '')}
                multiple={false}
                clearable={false}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Asisten Stylist / Capster (Opsional)
              </label>
              <SearchableInfiniteSelect
                placeholder="-- Tanpa Asisten --"
                searchPlaceholder="Cari nama asisten..."
                options={[
                  { value: '', label: '-- Tanpa Asisten --' },
                  ...employees
                    .filter((e) => e.id !== selectedPrimaryStaff)
                    .map((emp) => ({
                      value: emp.id,
                      label: `${emp.name} — ${emp.job_title}`,
                      badge: emp.job_title,
                      avatarText: emp.name.slice(0, 2).toUpperCase(),
                    })),
                ]}
                value={selectedAssistantStaff}
                onChange={(val) => setSelectedAssistantStaff(val || '')}
                multiple={false}
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default CartPanel;

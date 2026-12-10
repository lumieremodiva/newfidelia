import React, { useState, useEffect, useRef } from 'react';
import { 
  PaymentMethod, 
  CheckoutPayload, 
  Transaction, 
  Customer, 
  POSCartSummary, 
  CartItem,
  PaymentMethodItem,
  DiscountRule
} from '../../types';
import { posService } from '../../services/posService';
import { paymentMethodService } from '../../services/paymentMethodService';
import { useToast } from '../../hooks/useToast';
import {
  CreditCard,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import Modal from '../ui/Modal';
import ConfirmModal from '../ui/ConfirmModal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { clsx } from 'clsx';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  customer: Customer | null;
  guestCustomer?: { name: string; phone: string } | null;
  summary: POSCartSummary;
  discounts: DiscountRule[];
  selectedDiscount: DiscountRule | null;
  skipDiscounts: boolean;
  onDiscountChange: (rule: DiscountRule | null, skipDiscounts: boolean) => void;
  onSuccess: (transaction: Transaction) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  items,
  customer,
  guestCustomer,
  summary: cartSummary,
  discounts,
  selectedDiscount,
  skipDiscounts,
  onDiscountChange,
  onSuccess
}) => {
  const toast = useToast();

  const discount = skipDiscounts ? 'none' : (selectedDiscount?.id ?? 'auto');
  const [preview, setPreview] = useState<{ choice: string; summary: POSCartSummary }>();
  const [previewError, setPreviewError] = useState('');
  const selectedPromo = selectedDiscount;
  const summary = preview?.choice === discount ? preview.summary : cartSummary;
  const previewReady = preview?.choice === discount && !previewError;
  const availableDiscounts = discounts.filter(rule =>
    !rule.membership_tier_ids?.length ||
    rule.membership_tier_ids.includes(customer?.membership_tier?.id ?? customer?.membership_tier_id ?? '')
  );

  useEffect(() => {
    let active = true;
    setPreview(undefined);
    setPreviewError('');
    posService.calculateCartServer(items, customer, selectedPromo, discount === 'none')
      .then(value => { if (active) setPreview({ choice: discount, summary: value }); })
      .catch(error => { if (active) setPreviewError(error instanceof Error ? error.message : 'Total pembayaran gagal dihitung.'); });
    return () => { active = false; };
  }, [items, customer, selectedPromo, discount]);

  const [paymentMethodsList, setPaymentMethodsList] = useState<PaymentMethodItem[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState<string>('');
  const [cashReceived, setCashReceived] = useState<number>(summary.total_amount);
  const [notes, setNotes] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isConfirmCheckoutOpen, setIsConfirmCheckoutOpen] = useState<boolean>(false);

  // Tracks the total the cash input was last synced to, so an asynchronous total update
  // never overwrites an amount the cashier already typed.
  const lastTotalRef = useRef<number>(summary.total_amount);

  useEffect(() => {
    if (!isOpen) return;

    paymentMethodService
      .getPaymentMethods(false)
      .then((methods) => {
        setPaymentMethodsList(methods);
        if (methods.length > 0) {
          const defaultCash = methods.find(m => m.code.toUpperCase() === 'CASH' || m.name.toLowerCase().includes('tunai')) || methods[0];
          setSelectedMethodId(defaultCash.id);
        }
      })
      .catch((err) => {
        // Without this the modal silently rendered an empty payment list and the cashier could
        // not complete a sale, with no explanation.
        setPaymentMethodsList([]);
        toast.error('Gagal Memuat Metode Pembayaran', err?.message || 'Periksa koneksi ke server.');
      });

    setNotes('');
    setCashReceived(summary.total_amount);
    lastTotalRef.current = summary.total_amount;
    // Only re-initialise when the modal is opened, not on every total refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Keep the "uang pas" default in sync with the authoritative total while untouched.
  useEffect(() => {
    setCashReceived((previous) => {
      const untouched = Math.abs(previous - lastTotalRef.current) < 0.005;
      const next = untouched ? summary.total_amount : previous;
      lastTotalRef.current = summary.total_amount;
      return next;
    });
  }, [summary.total_amount]);

  const selectedPM = paymentMethodsList.find(m => m.id === selectedMethodId);
  const isCash = selectedPM?.code.toUpperCase() === 'CASH' || selectedPM?.name.toLowerCase().includes('tunai');
  const isDeposit = selectedPM?.code.toUpperCase() === 'DEPOSIT' || selectedPM?.name.toLowerCase().includes('deposit');

  // Map to Legacy PaymentMethod enum for backend compatibility
  const legacyPaymentMethod: PaymentMethod = 
    isCash ? 'CASH' :
    selectedPM?.code.toUpperCase().includes('QRIS') ? 'QRIS' :
    selectedPM?.code.toUpperCase().includes('CREDIT') ? 'CREDIT_CARD' :
    selectedPM?.code.toUpperCase().includes('DEBIT') || selectedPM?.code.toUpperCase().includes('EDC') ? 'DEBIT_CARD' :
    selectedPM?.code.toUpperCase().includes('TRANSFER') ? 'BANK_TRANSFER' :
    isDeposit ? 'DEPOSIT' : 'CASH';

  // MDR/charge, tax and the net amount are resolved by the backend from the master data;
  // the browser only displays the total that the server calculated.

  const changeGiven = Math.max(0, cashReceived - summary.total_amount);
  const isCashInsufficient = isCash && cashReceived < summary.total_amount;
  const isDepositInsufficient = isDeposit && (customer?.deposit_balance || 0) < summary.total_amount;

  // Preset cash buttons
  const cashPresets = [
    { label: 'Uang Pas', value: summary.total_amount },
    { label: '50.000', value: 50000 },
    { label: '100.000', value: 100000 },
    { label: '200.000', value: 200000 },
    { label: '500.000', value: 500000 },
    { label: '1.000.000', value: 1000000 },
  ].filter(p => p.value >= summary.total_amount || p.label === 'Uang Pas');

  const handlePromptCheckout = () => {
    if (!previewReady) return;
    if (summary.discount_note) {
      toast.error('Promo Tidak Bisa Dipakai', summary.discount_note);
      return;
    }

    if (isCashInsufficient) {
      toast.error('Uang Tunai Kurang', 'Nominal uang tunai yang diterima kurang dari total tagihan.');
      return;
    }

    if (isDepositInsufficient) {
      toast.error('Saldo Deposit Tidak Cukup', `Saldo deposit pelanggan hanya Rp ${(customer?.deposit_balance ?? 0).toLocaleString('id-ID')}.`);
      return;
    }

    setIsConfirmCheckoutOpen(true);
  };

  const executeCheckout = async () => {
    if (!previewReady || summary.discount_note) return;
    setIsProcessing(true);
    try {
      // Only the cashier's intent is sent. Prices, discounts, tax, total, MDR charge, net
      // amount and commission are computed by the backend from the database.
      const payload: CheckoutPayload = {
        customer_id: customer?.id || null,
        customer_name: customer?.name || guestCustomer?.name || 'Pelanggan',
        customer_phone: customer?.phone || guestCustomer?.phone || '',
        discount_rule_id: selectedPromo?.id ?? summary.applied_discount_rule?.id ?? null,
        skip_discounts: discount === 'none',
        payment_method: legacyPaymentMethod,
        payment_method_id: selectedPM?.id || null,
        cash_received: isCash ? cashReceived : summary.total_amount,
        notes: notes,
        items: items.map(it => ({
          item_type: it.item_type,
          service_id: it.service_id,
          product_id: it.product_id,
          qty: it.qty,
          stock_usage: it.stock_usage?.map(({ product_id, quantity }) => ({ product_id, quantity })),
          staff: (it.staff_assignments || []).map(s => ({
            employee_id: s.employee_id,
            role_type: s.role_type,
            commission_split_percent: s.commission_split_percent
          }))
        }))
      };

      const tx = await posService.checkout(payload);
      toast.success('Pembayaran Berhasil!', `Transaksi ${tx.invoice_no} telah tersimpan.`);
      setIsConfirmCheckoutOpen(false);
      onSuccess(tx);
      onClose();
    } catch (err: any) {
      toast.error('Gagal Memproses Transaksi', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Pembayaran Tagihan (Single Payment)"
        description="Pilih metode pembayaran untuk menyelesaikan transaksi kasir."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={onClose} disabled={isProcessing}>
              Batal
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={!selectedPM || !previewReady || !!summary.discount_note || isCashInsufficient || isDepositInsufficient}
              leftIcon={<CheckCircle2 className="w-5 h-5" />}
              onClick={handlePromptCheckout}
              className="px-6 shadow-lg shadow-brand-600/30"
            >
              Selesaikan Transaksi (Rp {summary.total_amount.toLocaleString('id-ID')})
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Bill Total Banner */}
          <div className="p-4 bg-slate-900 rounded-2xl text-white flex items-center justify-between shadow-md">
            <div>
              <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Total Tagihan Kasir</span>
              <h2 className="text-2xl font-black text-brand-400 font-mono mt-0.5">
                Rp {summary.total_amount.toLocaleString('id-ID')}
              </h2>
            </div>
            {customer ? (
              <div className="text-right">
                <span className="text-[11px] text-slate-400">Member:</span>
                <p className="text-xs font-bold text-white">{customer.name}</p>
                <p className="text-[10px] text-slate-400 font-mono">{customer.phone}</p>
              </div>
            ) : guestCustomer && guestCustomer.name ? (
              <div className="text-right">
                <span className="text-[11px] text-slate-400">Non-Member:</span>
                <p className="text-xs font-bold text-white">{guestCustomer.name}</p>
                <p className="text-[10px] text-slate-400 font-mono">{guestCustomer.phone}</p>
              </div>
            ) : null}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            <label htmlFor="payment-discount" className="block text-xs font-bold text-slate-700">Diskon</label>
            <select id="payment-discount" value={discount} disabled={isProcessing}
              onChange={event => {
                setPreview(undefined);
                setPreviewError('');
                const choice = event.target.value;
                onDiscountChange(discounts.find(rule => rule.id === choice) ?? null, choice === 'none');
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="auto">Otomatis</option>
              <option value="none">Tanpa diskon</option>
              {selectedPromo && !availableDiscounts.some(rule => rule.id === selectedPromo.id) &&
                <option value={selectedPromo.id}>{selectedPromo.name}</option>}
              {availableDiscounts.map(rule => (
                <option key={rule.id} value={rule.id}>
                  {rule.name} · {rule.discount_type === 'PERCENT'
                    ? `${rule.discount_value}%`
                    : `Rp ${rule.discount_value.toLocaleString('id-ID')}`}
                </option>
              ))}
            </select>
            {previewError || (previewReady && summary.discount_note) ? (
              <p role="alert" className="text-xs text-rose-700">{previewError || summary.discount_note}</p>
            ) : !previewReady ? (
              <p role="status" className="text-xs text-slate-500">Menghitung total pembayaran…</p>
            ) : !skipDiscounts && summary.item_discounts_total + summary.bill_discount_total > 0 ? (
              <p className="text-xs text-slate-600">
                Potongan Rp {(summary.item_discounts_total + summary.bill_discount_total).toLocaleString('id-ID')}
              </p>
            ) : null}
          </div>

          {/* Payment Methods Grid */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              Pilih Metode Pembayaran:
            </label>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {paymentMethodsList.map((m) => {
                const isSelected = selectedMethodId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMethodId(m.id)}
                    className={clsx(
                      'p-3 rounded-xl border text-xs font-bold flex flex-col items-start text-left gap-1.5 transition-all relative overflow-hidden',
                      isSelected
                        ? 'border-brand-600 bg-brand-50/70 text-brand-900 shadow-sm ring-2 ring-brand-500/20'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <div className="p-1 rounded-lg bg-slate-100 text-brand-700">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <span className="truncate w-full font-bold text-xs mt-0.5">{m.name}</span>
                    {m.account_number && (
                      <span className="text-[10px] text-slate-400 font-mono truncate w-full">
                        {m.account_number}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cash Input Details */}
          {isCash && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
              <Input
                label="Uang Tunai Diterima (Rp)"
                type="number"
                value={cashReceived}
                onChange={(e) => setCashReceived(Number(e.target.value))}
                className="text-base font-bold font-mono"
              />

              {/* Cash Presets */}
              <div className="flex flex-wrap gap-1.5">
                {cashPresets.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCashReceived(preset.value)}
                    className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-brand-50 hover:border-brand-300 rounded-lg text-xs font-semibold text-slate-700 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Change calculation */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Uang Kembalian:</span>
                <span
                  className={clsx(
                    'text-base font-extrabold font-mono',
                    isCashInsufficient ? 'text-rose-600' : 'text-emerald-600'
                  )}
                >
                  {isCashInsufficient
                    ? `Kurang Rp ${(summary.total_amount - cashReceived).toLocaleString('id-ID')}`
                    : `Rp ${changeGiven.toLocaleString('id-ID')}`}
                </span>
              </div>
            </div>
          )}

          {/* Non-cash account information info strip */}
          {!isCash && !isDeposit && selectedPM?.account_number && (
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-700">
              <span className="font-bold text-slate-800 block">Informasi Pembayaran ({selectedPM.name}):</span>
              <span className="font-mono text-slate-600 mt-0.5 block">
                {selectedPM.account_number} {selectedPM.account_name ? `a/n ${selectedPM.account_name}` : ''}
              </span>
            </div>
          )}

          {/* Deposit Member Details */}
          {isDeposit && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-600">Saldo Deposit Member:</span>
                <span className="font-bold text-slate-900 font-mono">
                  Rp {(customer?.deposit_balance ?? 0).toLocaleString('id-ID')}
                </span>
              </div>
              {isDepositInsufficient ? (
                <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-lg flex items-center gap-2 border border-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Saldo deposit tidak mencukupi untuk tagihan ini.</span>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 text-emerald-700 text-xs rounded-lg flex items-center gap-2 border border-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Sisa saldo setelah transaksi: Rp{' '}
                    {((customer?.deposit_balance || 0) - summary.total_amount).toLocaleString('id-ID')}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Transaction Memo */}
          <Input
            label="Catatan Transaksi (Opsional)"
            placeholder="Catatan tambahan..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </Modal>

      {/* Modal Afirmasi Pembayaran Kasir */}
      <ConfirmModal
        isOpen={isConfirmCheckoutOpen}
        onClose={() => setIsConfirmCheckoutOpen(false)}
        onConfirm={executeCheckout}
        title="Konfirmasi Pembayaran Transaksi"
        message={`Apakah Anda yakin ingin memproses pembayaran sebesar Rp ${summary.total_amount.toLocaleString('id-ID')} menggunakan metode "${selectedPM?.name}"?`}
        confirmText="Ya, Selesaikan Pembayaran"
        isLoading={isProcessing}
      />
    </>
  );
};

export default PaymentModal;

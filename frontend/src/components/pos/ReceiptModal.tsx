import React, { useState } from 'react';
import { Transaction } from '../../types';
import { Printer, Copy, Check, FileText, CheckCircle2 } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { useToast } from '../../hooks/useToast';
import { printArea, THERMAL_PRINT_CLASS } from '../../utils/print';

interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: Transaction | null;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  isOpen,
  onClose,
  transaction,
}) => {
  const toast = useToast();
  const [copiedInvoice, setCopiedInvoice] = useState<boolean>(false);

  if (!isOpen) return null;

  const invoiceNo = transaction?.invoice_no || 'FIDELIA-260901XX';
  const customerName = transaction?.customer_name || (transaction as any)?.customer?.name || 'Pelanggan Umum';
  const customerPhone = transaction?.customer_phone || (transaction as any)?.customer?.phone || '';
  const cashierName = transaction?.cashier_name || (transaction as any)?.cashier?.employee?.name || (transaction as any)?.cashier?.name || 'Kasir Fidelia';
  const items = transaction?.items || [];
  const subtotal = transaction?.subtotal || 0;
  const discountTotal = transaction?.discount_total || 0;
  const taxAmount = transaction?.tax_amount || 0;
  const calculatedTotal = Math.max(0, subtotal - discountTotal + taxAmount);
  const totalAmount = transaction?.total_amount ? transaction.total_amount : calculatedTotal;
  const paymentMethod = transaction?.payment_method || 'CASH';
  const cashReceived = transaction?.cash_received || totalAmount;
  const changeGiven = transaction?.change_given !== undefined ? transaction.change_given : Math.max(0, cashReceived - totalAmount);
  const paymentRef = transaction?.payment_reference || '';

  const handlePrint = () => {
    printArea(THERMAL_PRINT_CLASS);
  };

  const handleCopyInvoice = () => {
    navigator.clipboard.writeText(invoiceNo);
    setCopiedInvoice(true);
    toast.success('No. Invoice Disalin', `Nomor invoice ${invoiceNo} disalin ke clipboard.`);
    setTimeout(() => setCopiedInvoice(false), 2000);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="w-4 h-4" />
          </span>
          <span className="font-bold text-slate-900 text-base">Pembayaran Berhasil</span>
        </div>
      }
      size="md"
      footer={
        <div className="w-full">
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={onClose}
            className="w-full text-sm font-semibold justify-center py-2.5"
          >
            Selesai (Transaksi Baru)
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center space-y-4 text-xs">
        {/* Invoice Highlight Banner */}
        <div className="w-full p-3.5 bg-gradient-to-r from-brand-900 via-brand-950 to-brand-900 rounded-2xl text-white flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-brand-200 border border-white/10 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] text-brand-300 uppercase tracking-wider font-semibold block">
                Nomor Invoice Transaksi
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-sm font-black font-mono tracking-wider text-white">
                  {invoiceNo}
                </span>
                <button
                  type="button"
                  onClick={handleCopyInvoice}
                  className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-brand-200 hover:text-white transition-all flex items-center justify-center"
                  title={copiedInvoice ? 'Nomor invoice tersalin' : 'Salin nomor invoice'}
                >
                  {copiedInvoice ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-xs font-bold text-white flex items-center gap-2 transition-all shadow-md shadow-brand-950/40 border border-brand-400/30 active:scale-95"
              title="Cetak Struk Thermal"
            >
              <Printer className="w-4 h-4 text-white" />
              <span>Cetak Struk</span>
            </button>
          </div>
        </div>

        {/* Printable Thermal Receipt Card (58mm / 80mm standard paper look) */}
        <div
          id="thermal-receipt"
          className="w-full max-w-[340px] bg-white p-4.5 rounded-2xl border border-slate-200 shadow-sm font-mono text-[11px] text-slate-800 space-y-3"
        >
          {/* Header */}
          <div className="text-center space-y-1 border-b border-dashed border-slate-300 pb-2.5">
            <h3 className="text-sm font-black tracking-wider font-sans text-slate-900 uppercase">
              FIDELIA SALON & SPA
            </h3>
            <p className="text-[10px] text-slate-500 font-sans">
              Ruko Sinpasa Blok A-31 Bekasi
            </p>
            <p className="text-[10px] text-slate-500 font-sans">
              Telp: (021) 29572232 • WA: 0851-7672-5707
            </p>
          </div>

          {/* Metadata */}
          <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-2.5 text-[10px]">
            <div className="flex justify-between items-center py-0.5 px-2 bg-slate-50 rounded-lg border border-slate-100">
              <span className="text-slate-500 font-semibold font-sans">No. Invoice:</span>
              <span className="font-black text-slate-900 tracking-wider text-[11px]">{invoiceNo}</span>
            </div>
            <div className="flex justify-between pt-0.5">
              <span className="text-slate-500">Waktu:</span>
              <span className="text-slate-800">
                {transaction?.created_at
                  ? new Date(transaction.created_at).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : new Date().toLocaleString('id-ID', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Kasir:</span>
              <span className="text-slate-800">{cashierName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Pelanggan:</span>
              <span className="font-bold text-slate-900">{customerName}</span>
            </div>
            {customerPhone && (
              <div className="flex justify-between">
                <span className="text-slate-500">No. HP / WA:</span>
                <span className="text-slate-800 font-mono">{customerPhone}</span>
              </div>
            )}
          </div>

          {/* Item List */}
          <div className="space-y-2 border-b border-dashed border-slate-300 pb-2.5">
            {items.length > 0 ? (
              items.map((item, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span className="truncate pr-2">{item.name}</span>
                    <span className="shrink-0">Rp {(item.subtotal || 0).toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>
                      {item.qty || 1} x Rp {(item.base_price || 0).toLocaleString('id-ID')}
                      {item.discount_amount && item.discount_amount > 0 ? ` (-Rp ${item.discount_amount.toLocaleString('id-ID')})` : ''}
                    </span>
                    {item.staff && item.staff.length > 0 && (
                      <span className="italic text-[9px] text-slate-600">
                        Stylist:{' '}
                        {item.staff
                          .map((s: any) => {
                            const name = s.employee_name || s.employee?.name || 'Stylist';
                            return typeof name === 'string' ? name.split(' ')[0] : 'Stylist';
                          })
                          .join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center text-slate-400 py-1">Item transaksi</div>
            )}
          </div>

          {/* Totals Breakdown */}
          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-[11px] text-slate-600">
              <span>Subtotal:</span>
              <span className="font-semibold text-slate-800">
                Rp {subtotal.toLocaleString('id-ID')}
              </span>
            </div>

            {discountTotal > 0 && (
              <div className="flex justify-between text-[11px] text-rose-600 font-semibold">
                <span>Diskon Promo:</span>
                <span>-Rp {discountTotal.toLocaleString('id-ID')}</span>
              </div>
            )}

            <div className="flex justify-between text-[11px] text-slate-600">
              <span>Pajak & Biaya (Charge):</span>
              <span className="font-semibold text-slate-800">
                Rp {taxAmount.toLocaleString('id-ID')}
              </span>
            </div>

            <div className="flex justify-between font-black text-sm pt-1.5 border-t border-slate-900 text-slate-900">
              <span>TOTAL BAYAR:</span>
              <span>Rp {totalAmount.toLocaleString('id-ID')}</span>
            </div>

            <div className="flex justify-between text-[11px] pt-1 text-slate-600">
              <span>Metode Pembayaran:</span>
              <span className="font-bold text-slate-900">{paymentMethod}</span>
            </div>

            {paymentMethod === 'CASH' && (
              <>
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>Uang Diterima:</span>
                  <span>Rp {cashReceived.toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between text-[10px] font-bold text-emerald-700">
                  <span>Kembalian:</span>
                  <span>Rp {changeGiven.toLocaleString('id-ID')}</span>
                </div>
              </>
            )}

            {paymentRef && (
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>Ref / Auth:</span>
                <span>{paymentRef}</span>
              </div>
            )}
          </div>

          {/* Footer Note */}
          <div className="text-center text-[10px] font-sans text-slate-500 pt-3 border-t border-dashed border-slate-300 space-y-1">
            <p className="font-bold text-slate-800">~ Terima Kasih Atas Kunjungan Anda ~</p>
            <p className="text-[9px] text-slate-400">
              Simpan struk ini sebagai bukti pembayaran resmi.
            </p>
            <p className="font-mono text-[9px] text-slate-400 uppercase tracking-widest pt-0.5">
              FIDELIA-POS • LUXURY SALON
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default ReceiptModal;

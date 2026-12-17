import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { posService } from '../../services/posService';
import { Transaction, TransactionStockUsage } from '../../types';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import Input from '../../components/ui/Input';
import { ReceiptModal } from '../../components/pos/ReceiptModal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  ArrowLeft,
  Printer,
  Pencil,
  Ban,
  Scissors,
  Package,
  User,
  CreditCard,
  Clock,
} from 'lucide-react';

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Tunai',
  QRIS: 'QRIS',
  DEBIT_CARD: 'Kartu Debit',
  CREDIT_CARD: 'Kartu Kredit',
  BANK_TRANSFER: 'Transfer Bank',
  DEPOSIT: 'Deposit Member',
};

const formatDateTime = (value?: string): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes} WIB`;
};

const formatRupiah = (value?: number): string => `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

function StockUsageList({ items, label = 'Stok keluar' }: { items: TransactionStockUsage[]; label?: string }) {
  return (
    <div className="mt-1 text-[11px] text-slate-600">
      <p className="font-semibold">{label}</p>
      <ul className="space-y-0.5">
        {items.map(item => (
          <li key={item.id}>
            {item.name} · {item.quantity.toLocaleString('id-ID', { maximumFractionDigits: 2 })}{item.unit ? ` ${item.unit}` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Nama terapis/stylist yang mengerjakan transaksi ini (unik). */
const therapistNamesOf = (transaction: Transaction): string[] => {
  const names: string[] = [];
  (transaction.items || []).forEach((item) => {
    (item.staff || []).forEach((staff) => {
      const name = staff.employee?.name || staff.employee_name || '';
      if (name && !names.includes(name)) names.push(name);
    });
  });
  return names;
};

export const TransactionDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { isCashier, hasPermission } = useAuth();
  const canVoid = !isCashier && hasPermission('pos:void');
  const canEdit = !isCashier && (hasPermission('pos:void') || hasPermission('pos:manage'));

  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [isEditOpen, setIsEditOpen] = useState<boolean>(false);
  const [editForm, setEditForm] = useState({ customer_name: '', customer_phone: '', notes: '' });
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [isVoidOpen, setIsVoidOpen] = useState<boolean>(false);
  const [voidReason, setVoidReason] = useState<string>('');

  const [isReceiptOpen, setIsReceiptOpen] = useState<boolean>(false);

  const loadTransaction = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const data = await posService.getTransactionById(id);
      setTransaction(data);
    } catch (err: any) {
      toast.error('Gagal Memuat Transaksi', err.message || 'Transaksi tidak ditemukan.');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTransaction();
  }, [loadTransaction]);

  const openEdit = () => {
    if (!canEdit) return;
    if (!transaction) return;
    setEditForm({
      customer_name: transaction.customer_name || '',
      customer_phone: transaction.customer_phone || '',
      notes: transaction.notes || '',
    });
    setIsEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!transaction) return;
    setIsSaving(true);
    try {
      await posService.updateTransaction(transaction.id, {
        customer_name: editForm.customer_name.trim(),
        customer_phone: editForm.customer_phone.trim(),
        notes: editForm.notes.trim(),
      });
      await loadTransaction();
      setIsEditOpen(false);
      toast.success('Transaksi Diperbarui', 'Perubahan berhasil disimpan.');
    } catch (err: any) {
      toast.error('Gagal Menyimpan', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleVoid = async () => {
    if (!canVoid || !transaction) return;
    setIsSaving(true);
    try {
      await posService.voidTransaction(transaction.id, voidReason.trim() || 'Dibatalkan dari detail transaksi');
      toast.success('Transaksi Dibatalkan', 'Transaksi ditandai VOID dan stok dikembalikan.');
      setIsVoidOpen(false);
      setVoidReason('');
      loadTransaction();
    } catch (err: any) {
      toast.error('Gagal Membatalkan', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16 text-center text-slate-400">
        <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" />
        <p className="text-xs">Memuat detail transaksi...</p>
      </div>
    );
  }

  if (!transaction) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm font-semibold text-slate-700">Transaksi tidak ditemukan</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/pos/history')}>
          Kembali ke History
        </Button>
      </div>
    );
  }

  const isVoid = transaction.payment_status === 'VOID';
  const items = transaction.items || [];
  const memberTier = (transaction as any).customer?.membership_tier?.name;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            className="p-2"
            onClick={() => navigate('/pos/history')}
            title="Kembali ke History Transaksi"
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-slate-900 font-mono tracking-tight">
                {transaction.invoice_no}
              </h1>
              <Badge variant={isVoid ? 'danger' : 'success'} size="sm">
                {isVoid ? 'VOID' : transaction.payment_status}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
              <Clock className="w-3.5 h-3.5" />
              {formatDateTime(transaction.created_at)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Pencil className="w-3.5 h-3.5" />}
              onClick={openEdit}
              disabled={isVoid}
            >
              Edit
            </Button>
          )}
          {canVoid && (
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Ban className="w-3.5 h-3.5" />}
              onClick={() => setIsVoidOpen(true)}
              disabled={isVoid}
            >
              Void
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Printer className="w-3.5 h-3.5" />}
            onClick={() => setIsReceiptOpen(true)}
          >
            Cetak Struk
          </Button>
        </div>
      </div>

      {isVoid && transaction.void_reason && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800">
          Transaksi dibatalkan{transaction.voided_at ? ` pada ${formatDateTime(transaction.voided_at)}` : ''}
          {transaction.void_reason ? ` — alasan: ${transaction.void_reason}` : ''}.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Items */}
        <Card className="lg:col-span-2 border-slate-200/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-sm">Item Transaksi</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead className="font-bold">Item</TableHead>
                  <TableHead className="font-bold text-center">Qty</TableHead>
                  <TableHead className="font-bold text-right">Harga</TableHead>
                  <TableHead className="font-bold text-right">Subtotal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-xs text-slate-400">
                      Tidak ada item tercatat.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => (
                    <TableRow key={item.id} className="text-xs">
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                            {item.item_type === 'SERVICE' ? (
                              <Scissors className="w-3.5 h-3.5" />
                            ) : (
                              <Package className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{item.name}</p>
                            {(item.staff || []).length > 0 && (
                              <p className="text-[10px] text-slate-500">
                                Terapis:{' '}
                                {(item.staff || [])
                                  .map((s) => s.employee?.name || s.employee_name || '')
                                  .filter(Boolean)
                                  .join(', ')}
                              </p>
                            )}
                            {!!item.stock_usage?.length && <StockUsageList items={item.stock_usage} />}
                            {item.discount_amount > 0 && (
                              <p className="text-[10px] text-rose-600">
                                diskon {formatRupiah(item.discount_amount)}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-center font-mono">{item.qty}</TableCell>
                      <TableCell className="text-right font-mono">{formatRupiah(item.final_price)}</TableCell>
                      <TableCell className="text-right font-mono font-bold">
                        {formatRupiah(item.subtotal)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            {!!transaction.unassigned_stock_usage?.length && (
              <div className="border-t border-slate-100 px-4 py-3">
                <StockUsageList label="Stok keluar tercatat pada transaksi" items={transaction.unassigned_stock_usage} />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Summary */}
        <div className="space-y-4">
          <Card className="border-slate-200/80 shadow-sm">
            <CardHeader>
              <CardTitle className="text-sm">Pelanggan, Kasir & Therapist</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <User className="w-3.5 h-3.5 text-slate-400 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900">
                    {transaction.customer_name || 'Pelanggan Umum'}
                  </p>
                  {transaction.customer_phone && (
                    <p className="text-[11px] text-slate-500">{transaction.customer_phone}</p>
                  )}
                  {memberTier && (
                    <Badge variant="brand" size="sm" className="mt-1">
                      Member {memberTier}
                    </Badge>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-slate-500 pt-1">
                Kasir: <span className="font-semibold text-slate-700">{transaction.cashier_name || '-'}</span>
              </p>
              <div className="pt-1">
                <p className="text-[11px] text-slate-500">Therapist / Stylist:</p>
                {therapistNamesOf(transaction).length > 0 ? (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {therapistNamesOf(transaction).map((name) => (
                      <Badge key={name} variant="purple" size="sm">
                        {name}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 font-semibold">-</p>
                )}
              </div>
              {transaction.notes && (
                <p className="text-[11px] text-slate-500">
                  Catatan: <span className="italic">{transaction.notes}</span>
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm">
            <CardHeader>
              <CardTitle className="text-sm">Pembayaran</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs">
              <Row label="Subtotal" value={formatRupiah(transaction.subtotal)} />
              <Row label="Diskon" value={`- ${formatRupiah(transaction.discount_total)}`} />
              {Number(transaction.tax_amount) > 0 && (
                <Row label="Pajak" value={formatRupiah(transaction.tax_amount)} />
              )}
              {Number(transaction.charge_amount) > 0 && (
                <Row label="Biaya Tambahan" value={formatRupiah(transaction.charge_amount)} />
              )}
              <div className="border-t border-slate-100 pt-1.5 mt-1.5 flex items-center justify-between">
                <span className="font-bold text-slate-900">Total</span>
                <span className="font-mono font-black text-slate-900">
                  {formatRupiah(transaction.total_amount)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-500 flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5" />
                  Metode
                </span>
                <span className="font-semibold text-slate-700">
                  {PAYMENT_LABELS[transaction.payment_method] || transaction.payment_method}
                </span>
              </div>
              {transaction.payment_method === 'CASH' && (
                <>
                  <Row label="Uang Diterima" value={formatRupiah(transaction.cash_received)} />
                  <Row label="Kembalian" value={formatRupiah(transaction.change_given)} />
                </>
              )}
              {transaction.payment_reference && (
                <Row label="Referensi" value={transaction.payment_reference} />
              )}
              {Number(transaction.points_earned) > 0 && (
                <Row label="Poin Didapat" value={`${transaction.points_earned} poin`} />
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit modal */}
      <Modal
        isOpen={canEdit && isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title={`Edit Transaksi ${transaction.invoice_no}`}
        description={canVoid
          ? "Hanya data pelengkap yang bisa dikoreksi. Gunakan Void lalu buat transaksi baru untuk mengoreksi nominal, item, atau komisi."
          : "Hanya data pelengkap yang bisa dikoreksi, seperti identitas pelanggan dan catatan."}
      >
        <div className="space-y-3">
          <Input
            label="Nama Pelanggan"
            value={editForm.customer_name}
            onChange={(event) => setEditForm({ ...editForm, customer_name: event.target.value })}
          />
          <Input
            label="No. Telepon"
            value={editForm.customer_phone}
            onChange={(event) => setEditForm({ ...editForm, customer_phone: event.target.value })}
          />
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Catatan
            </label>
            <textarea
              value={editForm.notes}
              onChange={(event) => setEditForm({ ...editForm, notes: event.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsEditOpen(false)} disabled={isSaving}>
              Batal
            </Button>
            <Button onClick={handleSaveEdit} disabled={isSaving}>
              {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Void confirm */}
      <ConfirmModal
        isOpen={canVoid && isVoidOpen}
        onClose={() => setIsVoidOpen(false)}
        onConfirm={handleVoid}
        title="Batalkan Transaksi (Void)"
        message={`Yakin membatalkan transaksi ${transaction.invoice_no} senilai ${formatRupiah(
          transaction.total_amount
        )}? Stok dan poin member akan dikembalikan.`}
        confirmText="Ya, Batalkan"
        variant="danger"
        isLoading={isSaving}
      />

      {/* Receipt */}
      <ReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
        transaction={transaction}
      />
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between">
    <span className="text-slate-500">{label}</span>
    <span className="font-mono text-slate-800">{value}</span>
  </div>
);

export default TransactionDetailPage;

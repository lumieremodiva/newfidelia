import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { DateRangePicker, type DateRange } from '../../components/ui/DateRangePicker';
import { useNavigate } from 'react-router-dom';
import { posService } from '../../services/posService';
import { Transaction } from '../../types';
import { Card, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import { ReceiptModal } from '../../components/pos/ReceiptModal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  History,
  Search,
  Printer,
  Pencil,
  Ban,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  FileText,
  ReceiptText,
} from 'lucide-react';

const PAGE_SIZE = 20;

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
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

const formatRupiah = (value?: number): string =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const todayKey = (): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

/** Nama terapis/stylist yang mengerjakan item transaksi (unik, urut kemunculan). */
const therapistNamesOf = (transaction: Transaction): string => {
  const names: string[] = [];
  (transaction.items || []).forEach((item) => {
    (item.staff || []).forEach((staff) => {
      const name = staff.employee?.name || staff.employee_name || '';
      if (name && !names.includes(name)) names.push(name);
    });
  });
  return names.join(', ');
};

const memberNameOf = (transaction: Transaction): string => {
  const tier = (transaction as any).customer?.membership_tier?.name;
  return tier || (transaction.customer_id ? 'Member' : '-');
};

export const TransactionHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { isCashier, hasPermission } = useAuth();
  const canVoid = !isCashier && hasPermission('pos:void');
  const canEdit = !isCashier && (hasPermission('pos:void') || hasPermission('pos:manage'));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const earliestDate = format(subDays(parseISO(today), 29), 'yyyy-MM-dd');

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [search, setSearch] = useState<string>('');
  const [range, setRange] = useState<DateRange>({ startDate: today, endDate: today });
  const { startDate, endDate } = range;
  const [status, setStatus] = useState<string>('');

  // Modal state
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editForm, setEditForm] = useState({ customer_name: '', customer_phone: '', notes: '' });
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [voidingTransaction, setVoidingTransaction] = useState<Transaction | null>(null);
  const [voidReason, setVoidReason] = useState<string>('');

  const [receiptTransaction, setReceiptTransaction] = useState<Transaction | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState<boolean>(false);

  const loadTransactions = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await posService.getTransactionHistory({
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        search: search.trim() || undefined,
        status: status || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setTransactions(result.items);
      setTotal(result.total);
    } catch (err: any) {
      toast.error('Gagal Memuat Riwayat', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate, search, status, page]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  // Kembali ke halaman 1 saat filter berubah.
  useEffect(() => {
    setPage(1);
  }, [search, startDate, endDate, status]);

  const totalPages = useMemo(() => Math.max(1, Math.ceil(total / PAGE_SIZE)), [total]);

  const openEditModal = (transaction: Transaction) => {
    if (!canEdit) return;
    setEditingTransaction(transaction);
    setEditForm({
      customer_name: transaction.customer_name || '',
      customer_phone: transaction.customer_phone || '',
      notes: transaction.notes || '',
    });
  };

  const handleSaveEdit = async () => {
    if (!editingTransaction) return;
    setIsSaving(true);
    try {
      await posService.updateTransaction(editingTransaction.id, {
        customer_name: editForm.customer_name.trim(),
        customer_phone: editForm.customer_phone.trim(),
        notes: editForm.notes.trim(),
      });
      toast.success('Transaksi Diperbarui', 'Perubahan data transaksi berhasil disimpan.');
      setEditingTransaction(null);
      loadTransactions();
    } catch (err: any) {
      toast.error('Gagal Menyimpan', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmVoid = async () => {
    if (!canVoid || !voidingTransaction) return;
    setIsSaving(true);
    try {
      await posService.voidTransaction(
        voidingTransaction.id,
        voidReason.trim() || 'Dibatalkan dari History Transaksi'
      );
      toast.success('Transaksi Dibatalkan', `Transaksi ${voidingTransaction.invoice_no} ditandai VOID.`);
      setVoidingTransaction(null);
      setVoidReason('');
      loadTransactions();
    } catch (err: any) {
      toast.error('Gagal Membatalkan', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrint = async (transaction: Transaction) => {
    try {
      const detail = await posService.getTransactionById(transaction.id);
      setReceiptTransaction(detail);
      setIsReceiptOpen(true);
    } catch (err: any) {
      toast.error('Gagal Memuat Struk', err.message || 'Terjadi kesalahan sistem.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-700 border border-brand-100 flex items-center justify-center">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">History Transaksi</h1>
            <p className="text-xs text-slate-500">
              Semua transaksi yang sudah selesai. Klik kode transaksi untuk melihat detailnya.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={loadTransactions}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Filters */}
      <Card className="relative z-10 overflow-visible border-slate-200/80 shadow-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_auto_minmax(10rem,16rem)]">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Cari
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Kode transaksi atau nama pelanggan..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900"
                />
              </div>
            </div>
            <div className="text-right">
              <span className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Periode Transaksi
              </span>
              <DateRangePicker
                value={range}
                onChange={setRange}
                minDate={isCashier ? earliestDate : undefined}
                maxDate={isCashier ? today : undefined}
                align="right"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900"
              >
                <option value="">Semua Status</option>
                <option value="PAID">Lunas (PAID)</option>
                <option value="VOID">Dibatalkan (VOID)</option>
                <option value="REFUNDED">Refund</option>
              </select>
            </div>
          </div>
          {(search || startDate !== today || endDate !== today || status) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setRange({ startDate: today, endDate: today });
                setStatus('');
              }}
              className="mt-3 text-[11px] font-semibold text-brand-700 hover:text-brand-800"
            >
              Reset filter
            </button>
          )}
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="border-slate-200/80 shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 text-xs">
                  <TableHead className="font-bold w-12">No</TableHead>
                  <TableHead className="font-bold whitespace-nowrap">Tanggal</TableHead>
                  <TableHead className="font-bold whitespace-nowrap">Kode Transaksi</TableHead>
                  <TableHead className="font-bold">Nama</TableHead>
                  <TableHead className="font-bold">Member</TableHead>
                  <TableHead className="font-bold">Metode Pembayaran</TableHead>
                  <TableHead className="font-bold text-right">Total Pembayaran</TableHead>
                  <TableHead className="font-bold">Kasir</TableHead>
                  <TableHead className="font-bold">Therapist / Stylist</TableHead>
                  <TableHead className="font-bold text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-12 text-slate-400">
                      <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" />
                      <p className="text-xs">Memuat riwayat transaksi...</p>
                    </TableCell>
                  </TableRow>
                ) : transactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-12 text-slate-400">
                      <ReceiptText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold text-slate-600">Belum ada transaksi</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Transaksi yang selesai di kasir akan otomatis muncul di sini.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  transactions.map((transaction, index) => (
                    <TableRow key={transaction.id} className="hover:bg-slate-50/60 transition-colors text-xs">
                      <TableCell className="text-slate-500 font-mono">
                        {(page - 1) * PAGE_SIZE + index + 1}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-slate-600">
                        {formatDateTime(transaction.created_at)}
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => navigate(`/pos/history/${transaction.id}`)}
                          className="inline-flex items-center gap-1.5 font-mono font-bold text-brand-700 hover:text-brand-900 hover:underline"
                          title="Klik untuk melihat detail transaksi"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {transaction.invoice_no}
                        </button>
                        {transaction.payment_status === 'VOID' && (
                          <Badge variant="danger" size="sm" className="ml-1.5">
                            VOID
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900">
                        {transaction.customer_name || 'Pelanggan Umum'}
                      </TableCell>
                      <TableCell className="text-slate-600">{memberNameOf(transaction)}</TableCell>
                      <TableCell className="text-slate-600">
                        {PAYMENT_LABELS[transaction.payment_method] || transaction.payment_method}
                      </TableCell>

                      <TableCell className="text-right font-mono font-bold text-slate-900">
                        {formatRupiah(transaction.total_amount)}
                      </TableCell>
                      <TableCell className="text-slate-600">{transaction.cashier_name || '-'}</TableCell>
                      <TableCell className="text-slate-700 font-medium">
                        {therapistNamesOf(transaction) || '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="p-1.5 text-slate-500 hover:text-brand-700 hover:bg-brand-50"
                              onClick={() => openEditModal(transaction)}
                              disabled={transaction.payment_status === 'VOID'}
                              title={
                                transaction.payment_status === 'VOID'
                                  ? 'Transaksi VOID tidak bisa diubah'
                                  : 'Edit data transaksi (pelanggan & catatan)'
                              }
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          {canVoid && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              onClick={() => {
                                setVoidingTransaction(transaction);
                                setVoidReason('');
                              }}
                              disabled={transaction.payment_status === 'VOID'}
                              title={
                                transaction.payment_status === 'VOID'
                                  ? 'Transaksi sudah dibatalkan'
                                  : 'Batalkan transaksi (void)'
                              }
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                            onClick={() => handlePrint(transaction)}
                            title="Cetak struk"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 bg-slate-50/40">
            <p className="text-[11px] text-slate-500">
              Menampilkan{' '}
              <span className="font-bold text-slate-700">
                {total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, total)}
              </span>{' '}
              dari <span className="font-bold text-slate-700">{total}</span> transaksi
            </p>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
              >
                Sebelumnya
              </Button>
              <span className="text-[11px] font-semibold text-slate-600">
                {page} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit modal */}
      <Modal
        isOpen={canEdit && Boolean(editingTransaction)}
        onClose={() => setEditingTransaction(null)}
        title={`Edit Transaksi ${editingTransaction?.invoice_no || ''}`}
        description={canVoid
          ? "Hanya data pelengkap yang bisa dikoreksi. Gunakan Void lalu buat transaksi baru untuk mengoreksi nominal, item, atau komisi."
          : "Hanya data pelengkap yang bisa dikoreksi, seperti identitas pelanggan dan catatan."}
      >
        <div className="space-y-3">
          <Input
            label="Nama Pelanggan"
            value={editForm.customer_name}
            onChange={(event) => setEditForm({ ...editForm, customer_name: event.target.value })}
            placeholder="Pelanggan Umum"
          />
          <Input
            label="No. Telepon"
            value={editForm.customer_phone}
            onChange={(event) => setEditForm({ ...editForm, customer_phone: event.target.value })}
            placeholder="08xxxxxxxxxx"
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
              placeholder="Catatan tambahan..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditingTransaction(null)} disabled={isSaving}>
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
        isOpen={canVoid && Boolean(voidingTransaction)}
        onClose={() => setVoidingTransaction(null)}
        onConfirm={handleConfirmVoid}
        title="Batalkan Transaksi (Void)"
        message={`Yakin membatalkan transaksi ${voidingTransaction?.invoice_no || ''} senilai ${formatRupiah(
          voidingTransaction?.total_amount
        )}? Stok dan poin member akan dikembalikan, dan transaksi tetap tercatat sebagai VOID.`}
        confirmText="Ya, Batalkan"
        variant="danger"
        isLoading={isSaving}
      />

      {/* Print */}
      <ReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => {
          setIsReceiptOpen(false);
          setReceiptTransaction(null);
        }}
        transaction={receiptTransaction}
      />
    </div>
  );
};

export default TransactionHistoryPage;

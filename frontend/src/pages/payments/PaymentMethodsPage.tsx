import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  Plus, 
  Search, 
  Edit2, 
  Trash2,
  Calculator
} from 'lucide-react';
import { 
  PaymentMethodItem, 
  PaymentChargeType 
} from '../../types';
import { paymentMethodService } from '../../services/paymentMethodService';
import { useToast } from '../../hooks/useToast';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';

export const PaymentMethodsPage: React.FC = () => {
  const toast = useToast();
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Form Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState<string>('');
  const [chargeType, setChargeType] = useState<PaymentChargeType>('PERCENTAGE');
  const [chargeRate, setChargeRate] = useState<number>(0);
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [accountName, setAccountName] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [simulationAmount, setSimulationAmount] = useState<number>(500000);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Confirmation Modals State
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState<boolean>(false);
  const [deletingMethod, setDeletingMethod] = useState<PaymentMethodItem | null>(null);

  const loadPaymentMethods = async () => {
    setIsLoading(true);
    try {
      const data = await paymentMethodService.getPaymentMethods(false);
      setPaymentMethods(data);
    } catch (err: any) {
      toast.error('Gagal Memuat Data', err.message || 'Tidak dapat memuat metode pembayaran');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPaymentMethods();
  }, []);

  const handleOpenCreate = () => {
    setEditingId(null);
    setName('');
    setChargeType('PERCENTAGE');
    setChargeRate(0);
    setAccountNumber('');
    setAccountName('');
    setSortOrder(paymentMethods.length + 1);
    setSimulationAmount(500000);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (pm: PaymentMethodItem) => {
    setEditingId(pm.id);
    setName(pm.name);
    setChargeType(pm.charge_type || 'PERCENTAGE');
    setChargeRate(pm.charge_rate || 0);
    setAccountNumber(pm.account_number || '');
    setAccountName(pm.account_name || '');
    setSortOrder(pm.sort_order || 1);
    setSimulationAmount(500000);
    setIsModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Data Belum Lengkap', 'Nama metode pembayaran wajib diisi.');
      return;
    }
    setIsSaveConfirmOpen(true);
  };

  const executeSave = async () => {
    setIsSubmitting(true);
    try {
      const autoCode = name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_');
      const payload = {
        name: name.trim(),
        code: autoCode || `PM_${Date.now()}`,
        category: 'OTHER' as any,
        charge_type: chargeType,
        charge_rate: Number(chargeRate) || 0,
        account_number: accountNumber.trim(),
        account_name: accountName.trim(),
        is_active: true,
        sort_order: Number(sortOrder) || 1,
        notes: '',
      };

      if (editingId) {
        await paymentMethodService.updatePaymentMethod(editingId, payload);
        toast.success('Metode Diperbarui', `Metode pembayaran ${name} berhasil disimpan.`);
      } else {
        await paymentMethodService.createPaymentMethod(payload);
        toast.success('Metode Ditambahkan', `Metode pembayaran ${name} berhasil dibuat.`);
      }

      setIsSaveConfirmOpen(false);
      setIsModalOpen(false);
      loadPaymentMethods();
    } catch (err: any) {
      toast.error('Gagal Menyimpan', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptDelete = (pm: PaymentMethodItem) => {
    setDeletingMethod(pm);
    setIsDeleteConfirmOpen(true);
  };

  const executeDelete = async () => {
    if (!deletingMethod) return;
    try {
      await paymentMethodService.deletePaymentMethod(deletingMethod.id);
      toast.success('Metode Dihapus', `${deletingMethod.name} telah dihapus.`);
      setIsDeleteConfirmOpen(false);
      setDeletingMethod(null);
      loadPaymentMethods();
    } catch (err: any) {
      toast.error('Gagal Menghapus', err.message || 'Metode pembayaran tidak dapat dihapus.');
    }
  };

  // Filtered List
  const filteredMethods = paymentMethods.filter(pm => {
    return (
      pm.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (pm.account_number && pm.account_number.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (pm.account_name && pm.account_name.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  });

  // Modal Calculator Simulator Calculation
  const simDeduction = chargeType === 'FIXED' 
    ? Math.min(simulationAmount, chargeRate) 
    : Math.round((chargeRate / 100) * simulationAmount);
  const simNetto = Math.max(0, simulationAmount - simDeduction);
  const simNettoPercentage = simulationAmount > 0 ? ((simNetto / simulationAmount) * 100).toFixed(1) : '100';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-brand-50 text-brand-700 rounded-xl border border-brand-200 shadow-xs">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">Metode Pembayaran</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar metode pembayaran transaksi dan pengaturan persentase potongan charge.
              </p>
            </div>
          </div>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={handleOpenCreate}
          className="shadow-sm"
        >
          Tambah Metode Pembayaran
        </Button>
      </div>

      {/* Search Bar */}
      <div className="relative w-full">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Cari metode pembayaran atau nomor rekening..."
          value={searchQuery}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
          className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-xs"
        />
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16 text-center">Urutan</TableHead>
              <TableHead>Nama Metode</TableHead>
              <TableHead>Potongan Charge</TableHead>
              <TableHead>Nomor Akun / Rekening</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-10 text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                    <span>Memuat data metode pembayaran...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : filteredMethods.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-10 text-slate-400 text-xs">
                  Tidak ada metode pembayaran ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              filteredMethods.map((pm) => (
                <TableRow key={pm.id}>
                  {/* 1. Urutan */}
                  <TableCell className="text-center font-mono font-bold text-xs text-slate-400">
                    {pm.sort_order}
                  </TableCell>

                  {/* 2. Nama Metode */}
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center shrink-0 border border-brand-200/60 shadow-xs">
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-xs text-slate-900">{pm.name}</span>
                    </div>
                  </TableCell>

                  {/* 3. Potongan Charge */}
                  <TableCell>
                    {pm.charge_rate > 0 ? (
                      <span className="font-mono font-bold text-xs text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-100">
                        {pm.charge_type === 'PERCENTAGE' ? `${pm.charge_rate}%` : `Rp ${pm.charge_rate.toLocaleString('id-ID')}`}
                      </span>
                    ) : (
                      <span className="font-mono font-semibold text-xs text-slate-500">
                        0% (Tanpa Potongan)
                      </span>
                    )}
                  </TableCell>

                  {/* 4. Akun / Rekening */}
                  <TableCell>
                    {pm.account_number ? (
                      <div className="space-y-0.5">
                        <span className="font-mono font-semibold text-xs text-slate-800">{pm.account_number}</span>
                        {pm.account_name && <p className="text-[11px] text-slate-400">a/n {pm.account_name}</p>}
                      </div>
                    ) : (
                      <span className="text-slate-400 text-xs">-</span>
                    )}
                  </TableCell>

                  {/* 5. Aksi */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => handleOpenEdit(pm)}
                        className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-lg transition-colors"
                        title="Ubah Metode"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handlePromptDelete(pm)}
                        className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors"
                        title="Hapus Metode"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create / Edit Payment Method Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingId ? 'Ubah Metode Pembayaran' : 'Tambah Metode Pembayaran Baru'}
        size="md"
      >
        <form onSubmit={handleFormSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Input
                label="Nama Metode Pembayaran *"
                placeholder="Contoh: QRIS BCA, Transfer Mandiri, EDC Debit"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <Input
              label="Urutan Tampilan"
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(parseInt(e.target.value) || 1)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Tipe Potongan (Charge)</label>
              <SearchableInfiniteSelect
                options={[
                  { value: 'PERCENTAGE', label: 'Persentase (%)' },
                  { value: 'FIXED', label: 'Nominal Tetap (Rp)' },
                ]}
                value={chargeType}
                onChange={(val: any) => setChargeType((val as PaymentChargeType) || 'PERCENTAGE')}
                multiple={false}
                clearable={false}
              />
            </div>

            <Input
              label={chargeType === 'PERCENTAGE' ? 'Tarif Potongan / Charge (%)' : 'Nominal Potongan (Rp)'}
              type="number"
              step={chargeType === 'PERCENTAGE' ? '0.01' : '1'}
              placeholder={chargeType === 'PERCENTAGE' ? 'Contoh: 0.7' : 'Contoh: 2500'}
              value={chargeRate}
              onChange={(e) => setChargeRate(parseFloat(e.target.value) || 0)}
            />
          </div>

          {/* Interactive Live Netto Simulator Widget inside Form */}
          <div className="p-3.5 bg-slate-900 rounded-xl text-white space-y-2.5 border border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-1.5">
                <Calculator className="w-3.5 h-3.5 text-brand-400" />
                <span className="font-bold text-[11px] text-white">Simulasi Netto Transaksi</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">Nominal Uji:</span>
                <input
                  type="number"
                  value={simulationAmount}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSimulationAmount(Number(e.target.value) || 0)}
                  className="w-24 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[11px] font-mono font-bold text-right text-brand-300 focus:outline-none focus:ring-1 focus:ring-brand-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 bg-white/5 rounded-lg border border-white/10">
                <span className="text-[9px] text-slate-400 block">Total Bruto</span>
                <span className="text-[11px] font-bold font-mono text-white mt-0.5 block truncate">
                  Rp {simulationAmount.toLocaleString('id-ID')}
                </span>
              </div>

              <div className="p-2 bg-rose-500/10 rounded-lg border border-rose-500/20">
                <span className="text-[9px] text-rose-300 block">
                  Potongan ({chargeType === 'PERCENTAGE' ? `${chargeRate}%` : `Rp ${chargeRate}`})
                </span>
                <span className="text-[11px] font-bold font-mono text-rose-400 mt-0.5 block truncate">
                  -Rp {simDeduction.toLocaleString('id-ID')}
                </span>
              </div>

              <div className="p-2 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
                <span className="text-[9px] text-emerald-300 block">Netto Salon</span>
                <span className="text-[11px] font-black font-mono text-emerald-400 mt-0.5 block truncate">
                  Rp {simNetto.toLocaleString('id-ID')}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Nomor Akun / Rekening / EDC"
              placeholder="Contoh: 7120-8899-00"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
            />

            <Input
              label="Atas Nama Pemilik Akun"
              placeholder="Contoh: FIDELIA SALON"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Metode Pembayaran
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Afirmasi Simpan / Ubah Metode */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={executeSave}
        title={editingId ? 'Konfirmasi Perubahan Metode' : 'Konfirmasi Tambah Metode Pembayaran'}
        message={`Apakah Anda yakin ingin ${editingId ? 'menyimpan perubahan pada' : 'menambahkan'} metode pembayaran "${name}"?`}
        confirmText={editingId ? 'Ya, Simpan Perubahan' : 'Ya, Tambahkan Metode'}
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Hapus Metode */}
      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => {
          setIsDeleteConfirmOpen(false);
          setDeletingMethod(null);
        }}
        onConfirm={executeDelete}
        title="Konfirmasi Hapus Metode Pembayaran"
        message={`Apakah Anda yakin ingin menghapus metode pembayaran "${deletingMethod?.name}"?`}
        confirmText="Ya, Hapus Metode"
        variant="danger"
      />
    </div>
  );
};

export default PaymentMethodsPage;

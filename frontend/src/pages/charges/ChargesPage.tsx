import React, { useState, useEffect } from 'react';
import { AdditionalCharge, ChargeType, CreateAdditionalChargeDTO, UpdateAdditionalChargeDTO } from '../../types';
import { chargeService } from '../../services/chargeService';
import {
  Tag,
  Plus,
  Edit2,
  Trash2,
  Receipt,
  Percent,
  Coins,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';

export const ChargesPage: React.FC = () => {
  const toast = useToast();
  const [charges, setCharges] = useState<AdditionalCharge[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Form Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState<string>('');
  const [chargeType, setChargeType] = useState<ChargeType>('PERCENT');
  const [rate, setRate] = useState<number | string>(11);
  const [sortOrder, setSortOrder] = useState<number | string>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Confirmations
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState<boolean>(false);
  const [deletingCharge, setDeletingCharge] = useState<AdditionalCharge | null>(null);

  const loadCharges = async () => {
    setIsLoading(true);
    try {
      const data = await chargeService.getAll(false);
      setCharges(data);
    } catch (err: any) {
      toast.error('Gagal Memuat Data', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCharges();
  }, []);

  const handleOpenCreate = () => {
    setEditingId(null);
    setName('');
    setChargeType('PERCENT');
    setRate('');
    setSortOrder((charges.length + 1) * 10);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (c: AdditionalCharge) => {
    setEditingId(c.id);
    setName(c.name);
    setChargeType(c.charge_type);
    setRate(c.rate !== undefined && c.rate !== 0 ? c.rate : '');
    setSortOrder(c.sort_order);
    setIsModalOpen(true);
  };

  const handlePromptSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Validasi Gagal', 'Nama biaya tambahan wajib diisi.');
      return;
    }
    const numRate = typeof rate === 'string' ? parseFloat(rate) : rate;
    if (isNaN(numRate) || numRate < 0) {
      toast.error('Validasi Gagal', 'Besaran nilai biaya tidak boleh negatif.');
      return;
    }
    setIsSaveConfirmOpen(true);
  };

  const executeSave = async () => {
    setIsSubmitting(true);
    try {
      const numRate = typeof rate === 'string' ? (parseFloat(rate) || 0) : (rate || 0);
      const numSort = typeof sortOrder === 'string' ? (parseInt(sortOrder) || 1) : (sortOrder || 1);

      if (editingId) {
        const payload: UpdateAdditionalChargeDTO = {
          name: name.trim(),
          charge_type: chargeType,
          rate: numRate,
          sort_order: numSort,
          is_active: true,
        };
        await chargeService.update(editingId, payload);
        toast.success('Berhasil Diperbarui', `Biaya "${name}" berhasil disimpan.`);
      } else {
        const payload: CreateAdditionalChargeDTO = {
          name: name.trim(),
          charge_type: chargeType,
          rate: Number(rate),
          sort_order: Number(sortOrder),
          is_active: true,
        };
        await chargeService.create(payload);
        toast.success('Berhasil Dibuat', `Biaya "${name}" berhasil ditambahkan.`);
      }

      setIsSaveConfirmOpen(false);
      setIsModalOpen(false);
      loadCharges();
    } catch (err: any) {
      toast.error('Gagal Menyimpan', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptDelete = (c: AdditionalCharge) => {
    setDeletingCharge(c);
    setIsDeleteConfirmOpen(true);
  };

  const executeDelete = async () => {
    if (!deletingCharge) return;
    try {
      await chargeService.delete(deletingCharge.id);
      toast.success('Biaya Dihapus', `Biaya "${deletingCharge.name}" berhasil dihapus.`);
      setIsDeleteConfirmOpen(false);
      setDeletingCharge(null);
      loadCharges();
    } catch (err: any) {
      toast.error('Gagal Menghapus', err.message || 'Terjadi kesalahan sistem.');
    }
  };

  // Type Options for Select
  const typeOptions = [
    { value: 'PERCENT', label: 'Persentase (%)' },
    { value: 'FIXED', label: 'Nominal Tetap (Rp)' },
  ];

  // Simulation preview
  const simSubtotal = 100000;
  const simChargeAmount = chargeType === 'PERCENT' ? (simSubtotal * (Number(rate) || 0)) / 100 : Number(rate) || 0;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-brand-400 flex items-center justify-center text-white shadow-lg shadow-brand-600/20">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Biaya Tambahan & Pajak (Charges)</h1>
            <p className="text-xs text-slate-500">
              Kelola komponen biaya dinamis kasir POS seperti PPN 11%, Service Charge, atau Biaya Layanan.
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={handleOpenCreate}
          className="shadow-sm"
        >
          Tambah Biaya Baru
        </Button>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16 text-center">Urutan</TableHead>
              <TableHead>Nama Biaya</TableHead>
              <TableHead>Tipe</TableHead>
              <TableHead>Besaran Nilai</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-12 text-slate-400">
                  Memuat daftar biaya tambahan...
                </TableCell>
              </TableRow>
            ) : charges.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-12 text-slate-400">
                  Belum ada komponen biaya tambahan. Klik tombol di atas untuk menambahkan.
                </TableCell>
              </TableRow>
            ) : (
              charges.map((c, idx) => (
                <TableRow key={c.id} className="hover:bg-slate-50/80 transition-colors">
                  <TableCell className="text-center font-mono text-xs text-slate-400">
                    {c.sort_order || idx + 1}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{c.name}</span>
                      <span className="text-[10px] font-mono text-slate-400 uppercase bg-slate-100 px-1.5 py-0.5 rounded">
                        {c.code}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={c.charge_type === 'PERCENT' ? 'brand' : 'warning'}>
                      {c.charge_type === 'PERCENT' ? 'Persentase (%)' : 'Nominal Tetap (Rp)'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="font-extrabold text-slate-900 text-sm">
                      {c.charge_type === 'PERCENT' ? `${c.rate}%` : `Rp ${c.rate.toLocaleString('id-ID')}`}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(c)}
                        leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                        className="text-xs text-slate-600 hover:text-brand-600"
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePromptDelete(c)}
                        leftIcon={<Trash2 className="w-3.5 h-3.5 text-rose-500" />}
                        className="text-xs text-rose-600 hover:bg-rose-50"
                      >
                        Hapus
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Form Modal: Create / Edit */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingId ? 'Edit Komponen Biaya Tambahan' : 'Tambah Biaya Tambahan Baru'}
        description="Atur nama biaya, tipe perhitungan, dan tarif yang akan diterapkan secara otomatis di kasir POS."
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handlePromptSave}
              isLoading={isSubmitting}
            >
              {editingId ? 'Simpan Perubahan' : 'Simpan Biaya'}
            </Button>
          </div>
        }
      >
        <form onSubmit={handlePromptSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nama Biaya / Pajak <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="Contoh: PPN 11%, Service Charge 5%"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tipe Biaya <span className="text-rose-500">*</span>
              </label>
              <SearchableInfiniteSelect
                options={typeOptions}
                value={chargeType}
                onChange={(val) => setChargeType(val as ChargeType)}
                placeholder="Pilih tipe..."
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Besaran Nilai ({chargeType === 'PERCENT' ? '%' : 'Rp'}) <span className="text-rose-500">*</span>
              </label>
              <Input
                type="number"
                min={0}
                step={chargeType === 'PERCENT' ? '0.1' : '100'}
                placeholder="0"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Urutan Tampil
            </label>
            <Input
              type="number"
              min={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(parseInt(e.target.value) || 1)}
            />
          </div>

          {/* Simulator Box */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-700 font-bold">
              <span>Simulasi Perhitungan Tagihan:</span>
              <span className="text-[11px] text-slate-500 font-normal">Contoh Subtotal: Rp 100.000</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Tambahan {name || 'Biaya'}:</span>
              <span className="font-bold text-slate-900 font-mono">
                +Rp {simChargeAmount.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="flex items-center justify-between font-bold text-brand-700 pt-1 border-t border-slate-200">
              <span>Total Akhir Pelanggan:</span>
              <span className="font-mono">
                Rp {(simSubtotal + simChargeAmount).toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        </form>
      </Modal>

      {/* Confirmation Modals */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={executeSave}
        title={editingId ? 'Konfirmasi Perubahan Biaya' : 'Konfirmasi Pembuatan Biaya'}
        message={`Apakah Anda yakin ingin menyimpan pengaturan biaya "${name}"? Pengaturan ini akan langsung mempengaruhi kasir POS.`}
        confirmText="Ya, Simpan"
        cancelText="Periksa Lagi"
        variant="primary"
        isLoading={isSubmitting}
      />

      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={executeDelete}
        title="Hapus Komponen Biaya"
        message={`Apakah Anda yakin ingin menghapus biaya "${deletingCharge?.name}"? Komponen ini tidak akan lagi dihitung pada transaksi baru.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        variant="danger"
      />
    </div>
  );
};

export default ChargesPage;

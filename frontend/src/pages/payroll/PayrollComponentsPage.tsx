import React, { useState, useEffect } from 'react';
import { payrollService } from '../../services/payrollService';
import {
  PayrollComponent,
  PayrollComponentType,
} from '../../types';
import {
  Coins,
  Plus,
  TrendingUp,
  TrendingDown,
  Eye,
  Edit2,
  Trash2,
  Search,
  CheckCircle,
  XCircle,
  Calculator,
  ArrowRight,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';

export const PayrollComponentsPage: React.FC = () => {
  const toast = useToast();
  const [components, setComponents] = useState<PayrollComponent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  // Detail Modal State
  const [selectedCompDetail, setSelectedCompDetail] = useState<PayrollComponent | null>(null);

  // Create / Edit Modal State
  const [isCompModalOpen, setIsCompModalOpen] = useState<boolean>(false);
  const [editingComp, setEditingComp] = useState<PayrollComponent | null>(null);
  const [compName, setCompName] = useState<string>('');
  const [compType, setCompType] = useState<PayrollComponentType>('EARNING');
  const [compAmount, setCompAmount] = useState<number | string>('');
  const [description, setDescription] = useState<string>('');
  const [isCompActive, setIsCompActive] = useState<boolean>(true);
  const [isSavingComp, setIsSavingComp] = useState<boolean>(false);
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);

  // Delete State
  const [deletingComp, setDeletingComp] = useState<PayrollComponent | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadComponentsData = async () => {
    setIsLoading(true);
    try {
      const cList = await payrollService.getComponents();
      setComponents(cList || []);
      if (selectedCompDetail) {
        const updated = cList?.find((c) => c.id === selectedCompDetail.id);
        if (updated) setSelectedCompDetail(updated);
      }
    } catch (err: any) {
      toast.error('Gagal Memuat Komponen Gaji', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadComponentsData();
  }, []);

  const handleOpenAddModal = () => {
    setEditingComp(null);
    setCompName('');
    setCompType('EARNING');
    setCompAmount('');
    setDescription('');
    setIsCompActive(true);
    setIsCompModalOpen(true);
  };

  const handleOpenEditModal = (comp: PayrollComponent) => {
    setEditingComp(comp);
    setCompName(comp.name);
    setCompType(comp.type);
    setCompAmount(comp.default_amount !== undefined && comp.default_amount !== 0 ? comp.default_amount : '');
    setDescription(comp.description || '');
    setIsCompActive(comp.is_active);
    setIsCompModalOpen(true);
  };

  const handleSaveComponent = async () => {
    if (!compName.trim()) {
      toast.warning('Validasi Gagal', 'Nama komponen wajib diisi.');
      return;
    }

    const amountNum = typeof compAmount === 'string' ? (parseFloat(compAmount) || 0) : (compAmount || 0);

    setIsSavingComp(true);
    try {
      if (editingComp) {
        await payrollService.updateComponent(editingComp.id, {
          name: compName.trim(),
          type: compType,
          calculation_type: editingComp.calculation_type || 'FIXED',
          default_amount: amountNum,
          description: description.trim(),
          is_active: isCompActive,
        });
        toast.success('Berhasil', 'Komponen gaji berhasil diperbarui.');
      } else {
        await payrollService.createComponent({
          name: compName.trim(),
          type: compType,
          calculation_type: 'FIXED',
          default_amount: amountNum,
          description: description.trim(),
          is_active: isCompActive,
        });
        toast.success('Berhasil', 'Komponen gaji baru berhasil ditambahkan.');
      }
      setIsCompModalOpen(false);
      setIsSaveConfirmOpen(false);
      loadComponentsData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan', err.message);
    } finally {
      setIsSavingComp(false);
    }
  };

  const handleDeleteComponent = async () => {
    if (!deletingComp) return;
    setIsDeleting(true);
    try {
      await payrollService.deleteComponent(deletingComp.id);
      toast.success('Berhasil', `Komponen "${deletingComp.name}" telah dihapus.`);
      setDeletingComp(null);
      loadComponentsData();
    } catch (err: any) {
      toast.error('Gagal Menghapus', err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter components
  const filteredComponents = components.filter((comp) => {
    const matchesSearch =
      comp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (comp.description && comp.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesType =
      typeFilter === 'ALL' || comp.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const totalEarnings = components.filter((c) => c.type === 'EARNING').length;
  const totalDeductions = components.filter((c) => c.type === 'DEDUCTION').length;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto animate-in fade-in duration-300">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-center gap-4 relative z-10">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/30 shrink-0">
            <Coins className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Master Komponen Gaji
            </h1>
            <p className="text-slate-400 text-sm mt-0.5">
              Kelola master komponen tunjangan, bonus, kasbon, denda, dan potongan gaji staf
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 relative z-10">
          <Link to="/payroll/formulas">
            <Button
              variant="outline"
              className="flex items-center gap-2 border-slate-700 hover:border-brand-500 hover:text-brand-300"
            >
              <Calculator className="w-4 h-4 text-brand-400" />
              <span>Formula & Rumus Gaji</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
          <Button
            variant="primary"
            onClick={handleOpenAddModal}
            className="flex items-center gap-2 shadow-lg shadow-brand-600/30"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Komponen</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Total Komponen</p>
            <p className="text-2xl font-bold text-white mt-0.5">{components.length}</p>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Pendapatan / Tunjangan</p>
            <p className="text-2xl font-bold text-emerald-400 mt-0.5">{totalEarnings}</p>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-400">
            <TrendingDown className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Potongan / Denda</p>
            <p className="text-2xl font-bold text-rose-400 mt-0.5">{totalDeductions}</p>
          </div>
        </div>
      </div>

      {/* Table Container & Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari komponen gaji..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-medium">Tipe:</span>
            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                onClick={() => setTypeFilter('ALL')}
                className={`px-3 py-1 rounded-lg font-medium transition-all ${
                  typeFilter === 'ALL'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Semua
              </button>
              <button
                onClick={() => setTypeFilter('EARNING')}
                className={`px-3 py-1 rounded-lg font-medium transition-all ${
                  typeFilter === 'EARNING'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Pendapatan
              </button>
              <button
                onClick={() => setTypeFilter('DEDUCTION')}
                className={`px-3 py-1 rounded-lg font-medium transition-all ${
                  typeFilter === 'DEDUCTION'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Potongan
              </button>
            </div>
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 text-center font-bold">#</TableHead>
              <TableHead className="font-bold">Nama Komponen</TableHead>
              <TableHead className="font-bold">Tipe Komponen</TableHead>
              <TableHead className="font-bold">Nominal / Nilai Acuan</TableHead>
              <TableHead className="font-bold">Keterangan</TableHead>
              <TableHead className="font-bold text-center">Status</TableHead>
              <TableHead className="font-bold text-center w-36">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-slate-500">
                  Memuat data komponen gaji...
                </TableCell>
              </TableRow>
            ) : filteredComponents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-slate-500">
                  {searchQuery || typeFilter !== 'ALL'
                    ? 'Tidak ada komponen yang cocok dengan filter pencarian.'
                    : 'Belum ada komponen gaji yang ditambahkan.'}
                </TableCell>
              </TableRow>
            ) : (
              filteredComponents.map((comp, idx) => (
                <TableRow key={comp.id} className="hover:bg-slate-800/40 transition-colors">
                  <TableCell className="text-center text-xs text-slate-500 font-mono">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="font-semibold text-slate-200">
                    {comp.name}
                  </TableCell>
                  <TableCell>
                    <Badge variant={comp.type === 'EARNING' ? 'success' : 'danger'}>
                      {comp.type === 'EARNING' ? (
                        <span className="flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" /> Pendapatan / Tambahan
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <TrendingDown className="w-3 h-3" /> Potongan / Denda
                        </span>
                      )}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {comp.calculation_type === 'FORMULA' || (comp.formula && comp.formula.trim().length > 0) ? (
                      <span className="font-mono text-xs text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                        Formula Dinamis
                      </span>
                    ) : (
                      <span className="font-medium text-slate-200">
                        Rp {(comp.default_amount || 0).toLocaleString('id-ID')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-slate-400 max-w-xs truncate">
                    {comp.description || '-'}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant={comp.is_active ? 'success' : 'default'}>
                      {comp.is_active ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {/* 1. Detail Button (Far Left) */}
                      <button
                        title="Lihat Detail"
                        onClick={() => setSelectedCompDetail(comp)}
                        className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {/* 2. Edit Button (Middle) */}
                      <button
                        title="Edit Komponen"
                        onClick={() => handleOpenEditModal(comp)}
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {/* 3. Delete Button (Far Right, Red) */}
                      <button
                        title="Hapus Komponen"
                        onClick={() => setDeletingComp(comp)}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors"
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

      {/* Modal Tambah / Edit Komponen */}
      <Modal
        isOpen={isCompModalOpen}
        onClose={() => setIsCompModalOpen(false)}
        title={editingComp ? 'Edit Komponen Gaji' : 'Tambah Komponen Gaji'}
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Nama Komponen <span className="text-rose-400">*</span>
            </label>
            <Input
              placeholder="Contoh: Tunjangan Makan, Denda Keterlambatan, Kasbon"
              value={compName}
              onChange={(e) => setCompName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Tipe Komponen <span className="text-rose-400">*</span>
              </label>
              <SearchableInfiniteSelect
                options={[
                  { label: 'Pendapatan (EARNING)', value: 'EARNING' },
                  { label: 'Potongan (DEDUCTION)', value: 'DEDUCTION' },
                ]}
                value={compType}
                onChange={(val) => setCompType(val as PayrollComponentType)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Nominal Acuan (Rp)
              </label>
              <Input
                type="number"
                placeholder="0"
                value={compAmount}
                onChange={(e) => setCompAmount(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Keterangan
            </label>
            <Input
              placeholder="Catatan atau rincian komponen..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <input
              type="checkbox"
              id="is_active_check_comp"
              checked={isCompActive}
              onChange={(e) => setIsCompActive(e.target.checked)}
              className="w-4 h-4 text-brand-600 rounded bg-slate-800 border-slate-700 focus:ring-brand-500"
            />
            <label htmlFor="is_active_check_comp" className="text-sm font-medium text-slate-200 cursor-pointer select-none">
              Aktifkan komponen gaji ini
            </label>
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs text-slate-400 flex items-start gap-2.5">
            <Calculator className="w-4 h-4 text-brand-400 shrink-0 mt-0.5" />
            <span>
              Untuk perhitungan berbasis rumus otomatis (jam lembur, kehadiran, denda keterlambatan), silakan gunakan menu{' '}
              <Link to="/payroll/formulas" className="text-brand-400 hover:underline font-semibold">
                Formula & Rumus Gaji
              </Link>.
            </span>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
            <Button variant="ghost" onClick={() => setIsCompModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={() => setIsSaveConfirmOpen(true)}
              isLoading={isSavingComp}
            >
              Simpan Komponen
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Detail Komponen */}
      <Modal
        isOpen={!!selectedCompDetail}
        onClose={() => setSelectedCompDetail(null)}
        title="Detail Komponen Gaji"
        size="md"
      >
        {selectedCompDetail && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-white">{selectedCompDetail.name}</h3>
                <p className="text-xs text-slate-400">{selectedCompDetail.description || 'Tidak ada deskripsi'}</p>
              </div>
              <Badge variant={selectedCompDetail.type === 'EARNING' ? 'success' : 'danger'}>
                {selectedCompDetail.type === 'EARNING' ? '+ Pendapatan / Tambahan' : '- Potongan / Denda'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-xs text-slate-400 font-medium">Nominal Acuan</span>
                <p className="text-base font-bold text-white mt-1">
                  Rp {(selectedCompDetail.default_amount || 0).toLocaleString('id-ID')}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-xs text-slate-400 font-medium">Status</span>
                <p className="text-base font-bold text-white mt-1 flex items-center gap-1.5">
                  {selectedCompDetail.is_active ? (
                    <>
                      <CheckCircle className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-400">Aktif</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-rose-400" />
                      <span className="text-rose-400">Nonaktif</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {selectedCompDetail.formula && (
              <div className="space-y-1.5">
                <span className="text-xs text-slate-400 font-medium">Formula Terkait:</span>
                <div className="p-2.5 bg-slate-950 font-mono text-xs text-emerald-400 rounded-lg border border-slate-800 break-all">
                  {selectedCompDetail.formula}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <Button variant="ghost" onClick={() => setSelectedCompDetail(null)}>
                Tutup
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const comp = selectedCompDetail;
                  setSelectedCompDetail(null);
                  handleOpenEditModal(comp);
                }}
              >
                Edit Komponen
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Simpan */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={handleSaveComponent}
        title="Simpan Komponen Gaji?"
        message={`Apakah Anda yakin ingin menyimpan komponen "${compName}"?`}
        confirmText="Ya, Simpan"
        cancelText="Batal"
        variant="primary"
        isLoading={isSavingComp}
      />

      {/* Modal Konfirmasi Hapus */}
      <ConfirmModal
        isOpen={!!deletingComp}
        onClose={() => setDeletingComp(null)}
        onConfirm={handleDeleteComponent}
        title="Hapus Komponen Gaji"
        message={`Apakah Anda yakin ingin menghapus komponen "${deletingComp?.name}"?`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};

export default PayrollComponentsPage;

import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { unitService } from '../../services/unitService';
import { Unit } from '../../types';
import {
  Scale,
  Plus,
  Edit2,
  Trash2,
  Search,
  CheckCircle2,
  XCircle,
  Filter
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';

export const UnitsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const toast = useToast();

  const [units, setUnits] = useState<Unit[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Modal Create / Edit State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [formData, setFormData] = useState<{
    code: string;
    name: string;
    symbol: string;
    description: string;
    is_active: boolean;
  }>({
    code: '',
    name: '',
    symbol: '',
    description: '',
    is_active: true,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Confirmation Modals State
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState<boolean>(false);
  const [deletingUnit, setDeletingUnit] = useState<Unit | null>(null);

  const loadUnits = async () => {
    try {
      const data = await unitService.getUnits();
      setUnits(data || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Satuan', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUnits();
  }, []);

  const handleOpenCreate = () => {
    setEditingUnit(null);
    setFormData({
      code: '',
      name: '',
      symbol: '',
      description: '',
      is_active: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (unit: Unit) => {
    setEditingUnit(unit);
    setFormData({
      code: unit.code,
      name: unit.name,
      symbol: unit.symbol,
      description: unit.description || '',
      is_active: unit.is_active,
    });
    setIsModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('Data Belum Lengkap', 'Nama satuan / tolok ukur wajib diisi.');
      return;
    }
    setIsSaveConfirmOpen(true);
  };

  const executeSave = async () => {
    setIsSubmitting(true);
    try {
      if (editingUnit) {
        await unitService.updateUnit(editingUnit.id, {
          name: formData.name.trim(),
          code: formData.code.trim().toUpperCase(),
          symbol: formData.symbol.trim() || undefined,
          description: formData.description.trim(),
          is_active: formData.is_active,
        });
        toast.success('Satuan Diperbarui', `Tolok ukur "${formData.name}" berhasil disimpan.`);
      } else {
        await unitService.createUnit({
          name: formData.name.trim(),
          code: formData.code.trim().toUpperCase() || undefined,
          symbol: formData.symbol.trim() || undefined,
          description: formData.description.trim(),
          is_active: formData.is_active,
        });
        toast.success('Satuan Dibuat', `Tolok ukur "${formData.name}" berhasil ditambahkan.`);
      }

      setIsSaveConfirmOpen(false);
      setIsModalOpen(false);
      setEditingUnit(null);
      loadUnits();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Satuan', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptDelete = (unit: Unit) => {
    setDeletingUnit(unit);
    setIsDeleteConfirmOpen(true);
  };

  const executeDelete = async () => {
    if (!deletingUnit) return;
    try {
      await unitService.deleteUnit(deletingUnit.id);
      toast.success('Satuan Dihapus', `Satuan "${deletingUnit.name}" telah dihapus.`);
      setIsDeleteConfirmOpen(false);
      setDeletingUnit(null);
      loadUnits();
    } catch (err: any) {
      toast.error('Gagal Menghapus Satuan', err.message || 'Satuan tidak dapat dihapus.');
    }
  };

  const filteredUnits = units.filter((u) => {
    const query = searchQuery.toLowerCase().trim();
    const matchSearch =
      u.name.toLowerCase().includes(query) ||
      u.code.toLowerCase().includes(query) ||
      u.symbol.toLowerCase().includes(query) ||
      (u.description && u.description.toLowerCase().includes(query));

    const matchActive =
      activeFilter === 'ALL' ||
      (activeFilter === 'ACTIVE' && u.is_active) ||
      (activeFilter === 'INACTIVE' && !u.is_active);

    return matchSearch && matchActive;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Master Tolok Ukur & Satuan
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Pengaturan Master Satuan Takaran Bahan Baku Salon (Gram, Mililiter, Pump, Sachet, dll)
          </p>
        </div>

        {hasPermission('unit:create') && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleOpenCreate}
            className="shadow-sm font-bold text-xs"
          >
            Tambah Satuan Baru
          </Button>
        )}
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari satuan berdasarkan nama, kode, simbol, atau deskripsi..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div className="w-full sm:w-56">
          <SearchableInfiniteSelect
            placeholder="Semua Status"
            searchPlaceholder="Cari status..."
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'ACTIVE', label: 'Hanya Aktif', badge: 'Aktif' },
              { value: 'INACTIVE', label: 'Nonaktif', badge: 'Nonaktif' },
            ]}
            value={activeFilter}
            onChange={(val) => setActiveFilter((val || 'ALL') as any)}
            multiple={false}
            clearable={false}
          />
        </div>
      </div>

      {/* Units Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama Satuan</TableHead>
              <TableHead>Simbol / Singkatan</TableHead>
              <TableHead>Kode</TableHead>
              <TableHead>Deskripsi Pemakaian</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-slate-400 text-xs">
                  Memuat data master tolok ukur...
                </TableCell>
              </TableRow>
            ) : filteredUnits.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-slate-400">
                  <Scale className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-1" />
                  <p className="text-sm font-semibold text-slate-600">Belum ada satuan ditemukan</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Klik tombol Tambah Satuan Baru untuk membuat tolok ukur baru.
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              filteredUnits.map((u) => (
                <TableRow key={u.id} className="hover:bg-slate-50/60 transition-colors">
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center font-bold text-xs border border-brand-100 shrink-0">
                        <Scale className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-xs text-slate-900">{u.name}</p>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <Badge variant="brand" size="sm">
                      {u.symbol}
                    </Badge>
                  </TableCell>

                  <TableCell className="font-mono text-xs font-bold text-slate-600">
                    {u.code}
                  </TableCell>

                  <TableCell className="text-xs text-slate-500 max-w-xs truncate">
                    {u.description || '-'}
                  </TableCell>

                  <TableCell>
                    {u.is_active ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400">
                        <XCircle className="w-3.5 h-3.5" />
                        Nonaktif
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {hasPermission('unit:update') && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEdit(u)}
                          className="p-1.5 text-slate-600 hover:text-brand-600 hover:border-brand-300"
                          title="Edit Satuan"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {hasPermission('unit:delete') && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handlePromptDelete(u)}
                          className="p-1.5 text-slate-600 hover:text-rose-600 hover:border-rose-300"
                          title="Hapus Satuan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal Tambah / Edit Satuan */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingUnit(null);
        }}
        title={editingUnit ? `Edit Satuan: ${editingUnit.name}` : 'Tambah Master Satuan Baru'}
        description="Tolok ukur satuan takaran yang digunakan pada formulir resep layanan dan manajemen inventori."
        size="md"
      >
        <form onSubmit={handleFormSubmit} className="space-y-4 text-xs">
          <Input
            label="Nama Satuan *"
            placeholder="Contoh: Gram, Mililiter, Pump, Tetes, Sachet, dll"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            autoFocus
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Simbol / Singkatan"
              placeholder="Contoh: g, ml, pump, tetes"
              value={formData.symbol}
              onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
            />
            <Input
              label="Kode Satuan"
              placeholder="Contoh: GR, ML, PMP (Otomatis jika kosong)"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Deskripsi Pemakaian
            </label>
            <textarea
              rows={3}
              placeholder="Contoh: Digunakan untuk takaran bahan cair seperti oxydant atau bleaching..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="unit-is-active"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300"
            />
            <label htmlFor="unit-is-active" className="text-xs font-semibold text-slate-700 cursor-pointer">
              Status Satuan Aktif (Dapat dipilih pada formulir resep layanan)
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsModalOpen(false);
                setEditingUnit(null);
              }}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              {editingUnit ? 'Simpan Perubahan' : 'Tambah Satuan'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Afirmasi Simpan */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={executeSave}
        title={editingUnit ? 'Konfirmasi Perubahan Satuan' : 'Konfirmasi Pembuatan Satuan'}
        message={`Apakah Anda yakin ingin ${editingUnit ? 'menyimpan perubahan pada' : 'menambahkan'} satuan "${formData.name}"?`}
        confirmText={editingUnit ? 'Ya, Simpan Perubahan' : 'Ya, Tambahkan Satuan'}
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Hapus */}
      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => {
          setIsDeleteConfirmOpen(false);
          setDeletingUnit(null);
        }}
        onConfirm={executeDelete}
        title="Konfirmasi Hapus Satuan"
        message={`Apakah Anda yakin ingin menghapus master satuan "${deletingUnit?.name}"?`}
        confirmText="Ya, Hapus Satuan"
        variant="danger"
      />
    </div>
  );
};

export default UnitsPage;

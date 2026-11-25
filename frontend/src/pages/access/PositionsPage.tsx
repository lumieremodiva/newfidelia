import React, { useState, useEffect, useMemo } from 'react';
import { positionService } from '../../services/positionService';
import { rbacService } from '../../services/rbacService';
import { Position, User } from '../../types';
import {
  Briefcase,
  Plus,
  Edit2,
  Trash2,
  Search,
  CheckCircle2,
  XCircle,
  Users,
  UserPlus,
  UserMinus,
  Shield,
  Mail,
  Phone,
  ArrowRight,
  Eye,
  Info
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import ConfirmModal from '../../components/ui/ConfirmModal';
import SearchableInfiniteSelect, { InfiniteSelectItem } from '../../components/ui/SearchableInfiniteSelect';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';

export const PositionsPage: React.FC = () => {
  const toast = useToast();
  const [positions, setPositions] = useState<Position[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Unified Modal State (Create / Edit Position & Manage Staff)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingPos, setEditingPos] = useState<Position | null>(null);
  const [formData, setFormData] = useState<{
    name: string;
    is_active: boolean;
  }>({
    name: '',
    is_active: true,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Read-Only View Staff Modal State (Triggered by clicking staff count)
  const [viewingPosForStaff, setViewingPosForStaff] = useState<Position | null>(null);
  const [isViewStaffModalOpen, setIsViewStaffModalOpen] = useState<boolean>(false);

  // Staff Management within Edit Modal
  const [selectedUserIdsToAdd, setSelectedUserIdsToAdd] = useState<string[]>([]);
  const [selectedStaffIdsToRemove, setSelectedStaffIdsToRemove] = useState<string[]>([]);
  const [isProcessingStaff, setIsProcessingStaff] = useState<boolean>(false);

  // Confirmation Modals
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState<boolean>(false);
  const [deletingPos, setDeletingPos] = useState<Position | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [isAddStaffConfirmOpen, setIsAddStaffConfirmOpen] = useState<boolean>(false);
  const [isRemoveStaffConfirmOpen, setIsRemoveStaffConfirmOpen] = useState<boolean>(false);
  const [isBatchRemoveStaffConfirmOpen, setIsBatchRemoveStaffConfirmOpen] = useState<boolean>(false);
  const [removingUser, setRemovingUser] = useState<User | null>(null);

  const loadPositions = async () => {
    setIsLoading(true);
    try {
      const data = await positionService.getPositions();
      setPositions(data || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Jabatan', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPositions();
  }, []);

  const handleOpenCreate = () => {
    setEditingPos(null);
    setFormData({
      name: '',
      is_active: true,
    });
    setSelectedUserIdsToAdd([]);
    setSelectedStaffIdsToRemove([]);
    setIsModalOpen(true);
  };

  const handleOpenEdit = async (pos: Position) => {
    setEditingPos(pos);
    setFormData({
      name: pos.name,
      is_active: pos.is_active,
    });
    setSelectedUserIdsToAdd([]);
    setSelectedStaffIdsToRemove([]);
    setIsModalOpen(true);

    try {
      const usersData = await rbacService.getUsers();
      setAllUsers(usersData || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Data Pengguna', err.message);
    }
  };

  const handleOpenViewStaffModal = (pos: Position) => {
    setViewingPosForStaff(pos);
    setIsViewStaffModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('Data Belum Lengkap', 'Nama jabatan wajib diisi.');
      return;
    }
    // Open confirmation modal for saving/updating
    setIsSaveConfirmOpen(true);
  };

  const executeSave = async () => {
    setIsSubmitting(true);
    try {
      if (editingPos) {
        await positionService.updatePosition(editingPos.id, {
          name: formData.name.trim(),
          is_active: formData.is_active,
        });
        toast.success('Jabatan Diperbarui', `Jabatan "${formData.name}" berhasil disimpan.`);
        setEditingPos((prev) => (prev ? { ...prev, name: formData.name.trim(), is_active: formData.is_active } : null));
      } else {
        await positionService.createPosition({
          name: formData.name.trim(),
        });
        toast.success('Jabatan Dibuat', `Jabatan baru "${formData.name}" berhasil ditambahkan.`);
        setIsModalOpen(false);
      }
      setIsSaveConfirmOpen(false);
      loadPositions();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Jabatan', err.response?.data?.error || err.message || 'Terjadi kesalahan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptDelete = (pos: Position) => {
    if (pos.users && pos.users.length > 0) {
      toast.error('Tidak Dapat Dihapus', `Masih ada ${pos.users.length} akun staf yang menggunakan jabatan "${pos.name}".`);
      return;
    }
    setDeletingPos(pos);
    setIsDeleteConfirmOpen(true);
  };

  const executeDelete = async () => {
    if (!deletingPos) return;
    setIsDeleting(true);
    try {
      await positionService.deletePosition(deletingPos.id);
      toast.success('Jabatan Dihapus', `Jabatan "${deletingPos.name}" berhasil dihapus.`);
      setIsDeleteConfirmOpen(false);
      setDeletingPos(null);
      loadPositions();
    } catch (err: any) {
      toast.error('Gagal Menghapus Jabatan', err.response?.data?.error || err.message || 'Terjadi kesalahan.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePromptAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUserIdsToAdd.length === 0) {
      toast.error('Pilih Staf', 'Silakan cari dan pilih satu atau beberapa akun staf yang ingin ditambahkan.');
      return;
    }

    const invalidStaff = selectedUserIdsToAdd
      .map((id) => availableStaffOptions.find((o) => o.id === id))
      .filter((opt) => opt?.rawData?.hasOtherPosition);

    if (invalidStaff.length > 0) {
      toast.error(
        'Tidak Dapat Ditetapkan',
        `Staf "${invalidStaff[0]?.label}" sudah memiliki jabatan "${invalidStaff[0]?.rawData?.currentPosName}". Satu staf hanya dapat memiliki 1 jabatan.`
      );
      return;
    }

    setIsAddStaffConfirmOpen(true);
  };

  const executeAddStaff = async () => {
    if (!editingPos || selectedUserIdsToAdd.length === 0) return;

    setIsProcessingStaff(true);
    let successCount = 0;
    const errors: string[] = [];

    for (const userId of selectedUserIdsToAdd) {
      try {
        await positionService.addStaff(editingPos.id, userId);
        successCount++;
      } catch (err: any) {
        const u = allUsers.find((user) => user.id === userId);
        errors.push(`${u?.full_name || u?.username}: ${err.response?.data?.error || err.message}`);
      }
    }

    if (successCount > 0) {
      toast.success(
        'Staf Ditetapkan',
        `${successCount} akun staf berhasil ditetapkan ke jabatan "${editingPos.name}".`
      );
    }
    if (errors.length > 0) {
      toast.error('Gagal Menetapkan Sebagian Staf', errors.join(', '));
    }

    setIsAddStaffConfirmOpen(false);
    setSelectedUserIdsToAdd([]);

    // Refresh positions and update current editing position
    const updatedPositions = await positionService.getPositions();
    setPositions(updatedPositions || []);
    const currentUpdatedPos = (updatedPositions || []).find((p) => p.id === editingPos.id);
    if (currentUpdatedPos) {
      setEditingPos(currentUpdatedPos);
    }
    const usersData = await rbacService.getUsers();
    setAllUsers(usersData || []);
    setIsProcessingStaff(false);
  };

  const handlePromptRemoveStaff = (u: User) => {
    setRemovingUser(u);
    setIsRemoveStaffConfirmOpen(true);
  };

  const executeRemoveStaff = async () => {
    if (!editingPos || !removingUser) return;
    setIsProcessingStaff(true);
    try {
      await positionService.removeStaff(editingPos.id, removingUser.id);
      toast.success('Staf Dikeluarkan', `${removingUser.full_name || removingUser.username} telah dilepaskan dari jabatan "${editingPos.name}".`);
      setIsRemoveStaffConfirmOpen(false);
      setRemovingUser(null);
      setSelectedStaffIdsToRemove((prev) => prev.filter((id) => id !== removingUser.id));

      // Refresh positions and update current editing position
      const updatedPositions = await positionService.getPositions();
      setPositions(updatedPositions || []);
      const currentUpdatedPos = (updatedPositions || []).find((p) => p.id === editingPos.id);
      if (currentUpdatedPos) {
        setEditingPos(currentUpdatedPos);
      }
      const usersData = await rbacService.getUsers();
      setAllUsers(usersData || []);
    } catch (err: any) {
      toast.error('Gagal Mengeluarkan Staf', err.response?.data?.error || err.message || 'Terjadi kesalahan.');
    } finally {
      setIsProcessingStaff(false);
    }
  };

  const handleSelectAllStaffToRemove = () => {
    if (!editingPos?.users) return;
    if (selectedStaffIdsToRemove.length === editingPos.users.length) {
      setSelectedStaffIdsToRemove([]);
    } else {
      setSelectedStaffIdsToRemove(editingPos.users.map((u) => u.id));
    }
  };

  const handleToggleStaffToRemove = (userId: string) => {
    setSelectedStaffIdsToRemove((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const executeBatchRemoveStaff = async () => {
    if (!editingPos || selectedStaffIdsToRemove.length === 0) return;
    setIsProcessingStaff(true);
    let successCount = 0;
    const errors: string[] = [];

    for (const userId of selectedStaffIdsToRemove) {
      try {
        await positionService.removeStaff(editingPos.id, userId);
        successCount++;
      } catch (err: any) {
        const u = allUsers.find((user) => user.id === userId);
        errors.push(`${u?.full_name || u?.username}: ${err.response?.data?.error || err.message}`);
      }
    }

    if (successCount > 0) {
      toast.success(
        'Staf Dikeluarkan',
        `${successCount} staf berhasil dilepaskan dari jabatan "${editingPos.name}".`
      );
    }
    if (errors.length > 0) {
      toast.error('Sebagian Staf Gagal Dilepaskan', errors.join(', '));
    }

    setIsBatchRemoveStaffConfirmOpen(false);
    setSelectedStaffIdsToRemove([]);

    // Refresh positions and update current editing position
    const updatedPositions = await positionService.getPositions();
    setPositions(updatedPositions || []);
    const currentUpdatedPos = (updatedPositions || []).find((p) => p.id === editingPos.id);
    if (currentUpdatedPos) {
      setEditingPos(currentUpdatedPos);
    }
    const usersData = await rbacService.getUsers();
    setAllUsers(usersData || []);
    setIsProcessingStaff(false);
  };

  const filteredPositions = positions.filter((p) => {
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q);
  });

  // Dynamic available staff options for searchable infinite select dropdown
  const availableStaffOptions: InfiniteSelectItem[] = useMemo(() => {
    if (!editingPos) return [];
    const currentAssignedUserIds = new Set((editingPos.users || []).map((u) => u.id));
    return allUsers
      .filter((u) => !currentAssignedUserIds.has(u.id))
      .map((u) => {
        const currentPosName = u.job_title || u.position?.name;
        const hasOtherPosition = Boolean(u.position_id && u.position_id !== editingPos.id);
        return {
          id: u.id,
          label: u.full_name || u.username,
          subLabel: `@${u.username}${
            hasOtherPosition
              ? ` • (Jabatan: ${currentPosName})`
              : ' • Belum Ada Jabatan'
          }`,
          badge: hasOtherPosition ? 'Sudah Ada Jabatan' : (u.roles?.[0]?.name || 'Employee'),
          avatarText: (u.full_name || u.username).slice(0, 2).toUpperCase(),
          disabled: hasOtherPosition,
          rawData: { user: u, currentPosName, hasOtherPosition },
        };
      });
  }, [allUsers, editingPos]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-brand-50 text-brand-600 border border-brand-100">
              <Briefcase className="w-5 h-5" />
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Master Data Jabatan
            </h1>
          </div>
          <p className="text-xs text-slate-500">
            Kelola nama-nama jabatan kerja staf salon (Senior Hair Stylist, Hair Colorist, Capster, Beautician, Kasir, dll).
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={handleOpenCreate}
          className="shadow-sm font-bold text-xs"
        >
          Tambah Jabatan Baru
        </Button>
      </div>

      {/* Search Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama jabatan..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>Total: <strong className="text-slate-800 font-mono">{positions.length}</strong> jabatan</span>
        </div>
      </div>

      {/* Positions Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="font-bold">Nama Jabatan</TableHead>
              <TableHead className="font-bold">Jumlah Staf Terhubung</TableHead>
              <TableHead className="font-bold">Status</TableHead>
              <TableHead className="text-right font-bold">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-12 text-slate-400">
                  <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" />
                  <p className="text-xs">Memuat master jabatan...</p>
                </TableCell>
              </TableRow>
            ) : filteredPositions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-12 text-slate-400">
                  <Briefcase className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-600">Belum ada jabatan ditemukan</p>
                  <p className="text-xs text-slate-400 mt-0.5">Klik tombol Tambah Jabatan Baru untuk membuat jabatan staf.</p>
                </TableCell>
              </TableRow>
            ) : (
              filteredPositions.map((pos) => {
                const userCount = pos.users?.length || 0;
                return (
                  <TableRow key={pos.id} className="hover:bg-slate-50/60 transition-colors">
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs border border-indigo-100 shrink-0">
                          <Briefcase className="w-4 h-4" />
                        </div>
                        <p className="font-bold text-xs text-slate-900">{pos.name}</p>
                      </div>
                    </TableCell>

                    <TableCell>
                      <button
                        type="button"
                        onClick={() => handleOpenViewStaffModal(pos)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-50 text-slate-800 border border-slate-200 hover:bg-brand-50 hover:border-brand-300 hover:text-brand-700 transition-all cursor-pointer shadow-xs group"
                        title="Klik untuk melihat daftar staf yang terhubung (Hanya Lihat)"
                      >
                        <Users className="w-3.5 h-3.5 text-slate-400 group-hover:text-brand-600" />
                        <span>{userCount}</span>
                        <Eye className="w-3 h-3 text-slate-400 group-hover:text-brand-600 opacity-0 group-hover:opacity-100 transition-opacity ml-0.5" />
                      </button>
                    </TableCell>

                    <TableCell>
                      {pos.is_active ? (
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
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEdit(pos)}
                          className="p-1.5 text-slate-600 hover:text-brand-600 hover:border-brand-300"
                          title="Edit Jabatan & Kelola Staf"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handlePromptDelete(pos)}
                          className="p-1.5 text-slate-600 hover:text-rose-600 hover:border-rose-300"
                          title="Hapus Jabatan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal Unified: Tambah / Edit Jabatan & Kelola Staf */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingPos(null);
        }}
        title={editingPos ? `Edit Jabatan & Kelola Staf: ${editingPos.name}` : 'Tambah Master Jabatan Baru'}
        description={
          editingPos
            ? 'Perbarui data master jabatan serta kelola akun staf salon yang terhubung pada jabatan ini.'
            : 'Buat master nama jabatan kerja baru yang dapat dipilih oleh staf salon.'
        }
        size="lg"
        footer={
          <Button
            variant="outline"
            onClick={() => {
              setIsModalOpen(false);
              setEditingPos(null);
            }}
          >
            Tutup
          </Button>
        }
      >
        <div className="space-y-6 text-xs">
          {/* Section 1: Form Edit / Buat Master Jabatan */}
          <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-brand-600" />
                <h3 className="font-bold text-slate-900 text-xs">Informasi Master Jabatan</h3>
              </div>
              {editingPos && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Total Staf Terhubung:</span>
                  <span className="font-bold font-mono text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                    {editingPos.users?.length || 0} Staf
                  </span>
                </div>
              )}
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3.5">
              <Input
                label="Nama Jabatan *"
                placeholder="Contoh: Senior Hair Stylist, Hair Colorist, Beautician..."
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                autoFocus
              />

              {editingPos && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="pos_is_active"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                  />
                  <label htmlFor="pos_is_active" className="text-xs font-semibold text-slate-700 cursor-pointer">
                    Jabatan Aktif (Tersedia untuk dipilih staf baru)
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/60">
                <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
                  {editingPos ? 'Simpan Perubahan Jabatan' : 'Simpan Jabatan Baru'}
                </Button>
              </div>
            </form>
          </div>

          {/* Section 2: Kelola Staf Terhubung (Hanya muncul saat mode Edit) */}
          {editingPos && (
            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-brand-600" />
                  <h3 className="font-bold text-slate-900 text-xs">
                    Kelola Staf Terhubung ({editingPos.users?.length || 0})
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  Tetapkan akun baru atau lepaskan staf dari jabatan ini
                </span>
              </div>

              {/* Form Tambah Staf dengan Searchable Infinite Select (Multiple Select) */}
              <div className="p-3.5 bg-brand-50/40 rounded-2xl border border-brand-100/80 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-brand-900">
                  <UserPlus className="w-3.5 h-3.5 text-brand-600" />
                  <span>Tambahkan Staf ke Jabatan Ini</span>
                </div>
                <form onSubmit={handlePromptAddStaff} className="flex flex-col sm:flex-row items-center gap-2">
                  <div className="flex-1 w-full">
                    <SearchableInfiniteSelect
                      multiple={true}
                      placeholder="-- Cari & Pilih Akun Staf (Bisa Pilih Banyak) --"
                      searchPlaceholder="Ketik nama staf, @username, atau jabatan saat ini..."
                      items={availableStaffOptions}
                      values={selectedUserIdsToAdd}
                      onChangeValues={(vals) => setSelectedUserIdsToAdd(vals)}
                      pageSize={6}
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    leftIcon={<UserPlus className="w-4 h-4" />}
                    disabled={selectedUserIdsToAdd.length === 0 || isProcessingStaff}
                    className="w-full sm:w-auto text-xs whitespace-nowrap shadow-sm h-9"
                  >
                    Tetapkan Staf {selectedUserIdsToAdd.length > 0 ? `(${selectedUserIdsToAdd.length})` : ''}
                  </Button>
                </form>
                <p className="text-[10px] text-slate-400">
                  Pilih satu atau beberapa akun staf yang belum memiliki jabatan. Staf yang sudah memiliki jabatan lain tidak dapat ditambahkan sebelum dilepaskan dari jabatan sebelumnya.
                </p>
              </div>

              {/* Batch Action Toolbar saat ada staf yang dicentang */}
              {selectedStaffIdsToRemove.length > 0 && (
                <div className="flex items-center justify-between p-2.5 px-3.5 bg-rose-50 border border-rose-200 rounded-xl animate-in fade-in-50">
                  <span className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    {selectedStaffIdsToRemove.length} dari {editingPos.users?.length || 0} staf dipilih
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsBatchRemoveStaffConfirmOpen(true)}
                    className="text-xs text-rose-700 bg-white hover:bg-rose-100 hover:text-rose-800 border-rose-300 shadow-xs h-7 px-2.5 font-bold"
                    leftIcon={<UserMinus className="w-3.5 h-3.5" />}
                  >
                    Keluarkan Terpilih ({selectedStaffIdsToRemove.length})
                  </Button>
                </div>
              )}

              {/* Tabel Daftar Staf yang Sedang Menjabat */}
              {(!editingPos.users || editingPos.users.length === 0) ? (
                <div className="p-6 text-center bg-white rounded-2xl border border-slate-200 border-dashed">
                  <Users className="w-8 h-8 mx-auto text-slate-300 mb-1.5 stroke-1" />
                  <p className="text-xs font-bold text-slate-600">Belum ada staf yang terhubung</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Gunakan dropdown di atas untuk menambahkan akun staf ke jabatan ini.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50 text-[11px]">
                        <TableHead className="w-10 text-center">
                          <input
                            type="checkbox"
                            checked={
                              (editingPos.users?.length || 0) > 0 &&
                              selectedStaffIdsToRemove.length === editingPos.users?.length
                            }
                            onChange={handleSelectAllStaffToRemove}
                            className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                            title="Pilih / Batalkan Semua Staf"
                          />
                        </TableHead>
                        <TableHead className="font-bold">Nama & Akun Staf</TableHead>
                        <TableHead className="font-bold">Role Akses</TableHead>
                        <TableHead className="font-bold">Kontak</TableHead>
                        <TableHead className="font-bold">Status</TableHead>
                        <TableHead className="text-right font-bold">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {editingPos.users.map((u) => {
                        const isChecked = selectedStaffIdsToRemove.includes(u.id);
                        return (
                          <TableRow
                            key={u.id}
                            className={`hover:bg-slate-50/70 text-xs transition-colors ${
                              isChecked ? 'bg-rose-50/40' : ''
                            }`}
                          >
                            <TableCell className="w-10 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleStaffToRemove(u.id)}
                                className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                              />
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2.5">
                                <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 font-bold flex items-center justify-center text-[10px] shrink-0">
                                  {(u.full_name || u.username).slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <p className="font-bold text-slate-900 text-xs">{u.full_name || u.username}</p>
                                  <p className="text-[10px] text-slate-500 font-mono">@{u.username}</p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1">
                                {u.roles && u.roles.length > 0 ? (
                                  u.roles.map((r) => (
                                    <Badge key={r.id} variant="brand" size="sm">
                                      {r.name}
                                    </Badge>
                                  ))
                                ) : (
                                  <Badge variant="default" size="sm">Employee</Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-slate-600 text-[11px]">
                              {u.phone && <p>{u.phone}</p>}
                              {u.email && <p className="text-[10px] text-slate-400">{u.email}</p>}
                              {!u.phone && !u.email && <span className="text-slate-400">-</span>}
                            </TableCell>
                            <TableCell>
                              {u.is_active ? (
                                <Badge variant="success" size="sm">Aktif</Badge>
                              ) : (
                                <Badge variant="default" size="sm">Nonaktif</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handlePromptRemoveStaff(u)}
                                className="text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-300 px-2 py-1"
                                title="Lepaskan Staf dari Jabatan Ini"
                              >
                                <UserMinus className="w-3.5 h-3.5 mr-1" />
                                Keluarkan
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Read-Only: List Staf Terhubung (Muncul Saat Klik Angka Jumlah Staf) */}
      {viewingPosForStaff && (
        <Modal
          isOpen={isViewStaffModalOpen}
          onClose={() => {
            setIsViewStaffModalOpen(false);
            setViewingPosForStaff(null);
          }}
          title={`Daftar Staf Jabatan: ${viewingPosForStaff.name}`}
          description={`Daftar akun staf salon yang saat ini bertugas pada jabatan "${viewingPosForStaff.name}".`}
          size="lg"
          footer={
            <Button
              variant="outline"
              onClick={() => {
                setIsViewStaffModalOpen(false);
                setViewingPosForStaff(null);
              }}
            >
              Tutup
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            {/* Header info badge */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-xs">{viewingPosForStaff.name}</h4>
                  <p className="text-[10px] text-slate-500">
                    Status: {viewingPosForStaff.is_active ? 'Jabatan Aktif' : 'Jabatan Nonaktif'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Total Staf:</span>
                <span className="font-bold font-mono text-xs text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                  {viewingPosForStaff.users?.length || 0}
                </span>
              </div>
            </div>

            {/* Read-Only Staff Table */}
            {(!viewingPosForStaff.users || viewingPosForStaff.users.length === 0) ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 border-dashed">
                <Users className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-1" />
                <p className="text-xs font-bold text-slate-600">Belum ada staf yang terhubung dengan jabatan ini</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Untuk menetapkan staf ke jabatan ini, gunakan tombol Edit pada tabel jabatan.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50 text-[11px]">
                      <TableHead className="font-bold">Nama & Akun Staf</TableHead>
                      <TableHead className="font-bold">Role Akses</TableHead>
                      <TableHead className="font-bold">Kontak</TableHead>
                      <TableHead className="font-bold">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {viewingPosForStaff.users.map((u) => (
                      <TableRow key={`ro-user-${u.id}`} className="hover:bg-slate-50/70 text-xs">
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 font-bold flex items-center justify-center text-[10px] shrink-0">
                              {(u.full_name || u.username).slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 text-xs">{u.full_name || u.username}</p>
                              <p className="text-[10px] text-slate-500 font-mono">@{u.username}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {u.roles && u.roles.length > 0 ? (
                              u.roles.map((r) => (
                                <Badge key={r.id} variant="brand" size="sm">
                                  {r.name}
                                </Badge>
                              ))
                            ) : (
                              <Badge variant="default" size="sm">Employee</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-600 text-[11px]">
                          {u.phone && <p>{u.phone}</p>}
                          {u.email && <p className="text-[10px] text-slate-400">{u.email}</p>}
                          {!u.phone && !u.email && <span className="text-slate-400">-</span>}
                        </TableCell>
                        <TableCell>
                          {u.is_active ? (
                            <Badge variant="success" size="sm">Aktif</Badge>
                          ) : (
                            <Badge variant="default" size="sm">Nonaktif</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="p-3 bg-brand-50/60 rounded-xl border border-brand-100 flex items-center gap-2 text-[11px] text-brand-800">
              <Info className="w-4 h-4 shrink-0 text-brand-600" />
              <span>Modal ini hanya menampilkan daftar staf terhubung (Read-Only). Untuk menambah atau melepaskan staf, gunakan tombol <strong>Edit</strong> pada tabel.</span>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Afirmasi Simpan/Ubah Data Jabatan */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={executeSave}
        title={editingPos ? 'Konfirmasi Perubahan Jabatan' : 'Konfirmasi Simpan Jabatan'}
        message={`Apakah Anda yakin ingin ${editingPos ? 'mengubah' : 'menambahkan'} master jabatan "${formData.name}"?`}
        confirmText={editingPos ? 'Ya, Ubah Data' : 'Ya, Simpan'}
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Hapus Data Jabatan */}
      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => {
          setIsDeleteConfirmOpen(false);
          setDeletingPos(null);
        }}
        onConfirm={executeDelete}
        title="Konfirmasi Hapus Jabatan"
        message={`Apakah Anda yakin ingin menghapus master jabatan "${deletingPos?.name}"? Data yang dihapus akan dialihkan ke arsip soft delete.`}
        confirmText="Ya, Hapus Jabatan"
        variant="danger"
        isLoading={isDeleting}
      />

      {/* Modal Afirmasi Tambah Staf ke Jabatan */}
      <ConfirmModal
        isOpen={isAddStaffConfirmOpen}
        onClose={() => setIsAddStaffConfirmOpen(false)}
        onConfirm={executeAddStaff}
        title="Konfirmasi Penetapan Jabatan Staf"
        message={
          selectedUserIdsToAdd.length === 1
            ? `Apakah Anda yakin ingin menetapkan akun "${allUsers.find((u) => u.id === selectedUserIdsToAdd[0])?.full_name || allUsers.find((u) => u.id === selectedUserIdsToAdd[0])?.username}" ke jabatan "${editingPos?.name}"?`
            : `Apakah Anda yakin ingin menetapkan ${selectedUserIdsToAdd.length} akun staf terpilih ke jabatan "${editingPos?.name}"?`
        }
        confirmText={selectedUserIdsToAdd.length === 1 ? 'Ya, Tetapkan Staf' : `Ya, Tetapkan ${selectedUserIdsToAdd.length} Staf`}
        isLoading={isProcessingStaff}
      />

      {/* Modal Afirmasi Hapus 1 Staf dari Jabatan */}
      <ConfirmModal
        isOpen={isRemoveStaffConfirmOpen}
        onClose={() => {
          setIsRemoveStaffConfirmOpen(false);
          setRemovingUser(null);
        }}
        onConfirm={executeRemoveStaff}
        title="Konfirmasi Lepas Staf dari Jabatan"
        message={`Apakah Anda yakin ingin melepaskan "${removingUser?.full_name || removingUser?.username}" (@${removingUser?.username}) dari jabatan "${editingPos?.name}"? Akun pengguna tidak dihapus, hanya jabatan yang dikosongkan.`}
        confirmText="Ya, Lepaskan dari Jabatan"
        variant="danger"
        isLoading={isProcessingStaff}
      />

      {/* Modal Afirmasi Hapus Banyak Staf (Batch Remove) */}
      <ConfirmModal
        isOpen={isBatchRemoveStaffConfirmOpen}
        onClose={() => setIsBatchRemoveStaffConfirmOpen(false)}
        onConfirm={executeBatchRemoveStaff}
        title="Konfirmasi Lepas Banyak Staf"
        message={`Apakah Anda yakin ingin melepaskan ${selectedStaffIdsToRemove.length} akun staf yang dipilih dari jabatan "${editingPos?.name}"? Akun staf tidak dihapus dari sistem, hanya jabatannya yang dikosongkan.`}
        confirmText={`Ya, Lepaskan ${selectedStaffIdsToRemove.length} Staf`}
        variant="danger"
        isLoading={isProcessingStaff}
      />
    </div>
  );
};

export default PositionsPage;

import React, { useState, useEffect } from 'react';
import { rbacService } from '../../services/rbacService';
import { User } from '../../types';
import {
  Search,
  Users,
  Eye,
  Calendar,
  CreditCard,
  Briefcase,
  UserCheck,
  Phone,
  Mail,
  Edit2,
  Banknote,
  Building2,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';

const formatRupiah = (value: string | number): string => {
  if (value === '' || value === undefined || value === null) return '';
  const numStr = String(value).replace(/[^0-9]/g, '');
  if (!numStr) return '';
  return new Intl.NumberFormat('id-ID').format(Number(numStr));
};

const parseRupiah = (formattedStr: string): number => {
  const cleanNumStr = String(formattedStr).replace(/[^0-9]/g, '');
  return cleanNumStr ? parseInt(cleanNumStr, 10) : 0;
};

export const PayrollSalaryStructurePage: React.FC = () => {
  const toast = useToast();
  const [staffList, setStaffList] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchStaffQuery, setSearchStaffQuery] = useState<string>('');

  // Detail Modal State
  const [selectedStaffDetail, setSelectedStaffDetail] = useState<User | null>(null);

  // Edit Staff Salary Modal State (accessible from detail modal or directly)
  const [editingStaffSalary, setEditingStaffSalary] = useState<User | null>(null);
  const [newBaseSalary, setNewBaseSalary] = useState<string>('');
  const [isSavingSalary, setIsSavingSalary] = useState<boolean>(false);
  const [isSalaryConfirmOpen, setIsSalaryConfirmOpen] = useState<boolean>(false);

  const loadStaffData = async () => {
    setIsLoading(true);
    try {
      const uList = await rbacService.getUsers();
      setStaffList(uList || []);
      // If a staff is currently being viewed in detail, update its state
      if (selectedStaffDetail) {
        const updated = uList?.find((u) => u.id === selectedStaffDetail.id);
        if (updated) setSelectedStaffDetail(updated);
      }
    } catch (err: any) {
      toast.error('Gagal Memuat Data Staf', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStaffData();
  }, []);

  const handleOpenEditSalary = (user: User) => {
    setEditingStaffSalary(user);
    setNewBaseSalary(user.base_salary !== undefined && user.base_salary !== 0 ? String(user.base_salary) : '');
  };

  const handleFormSubmitSalary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaffSalary) return;
    setIsSalaryConfirmOpen(true);
  };

  const executeSaveStaffSalary = async () => {
    if (!editingStaffSalary) return;

    const salaryAmount = parseRupiah(newBaseSalary);

    setIsSavingSalary(true);
    try {
      await rbacService.updateUser(editingStaffSalary.id, {
        username: editingStaffSalary.username,
        email: editingStaffSalary.email,
        full_name: editingStaffSalary.full_name,
        nik: editingStaffSalary.nik,
        phone: editingStaffSalary.phone,
        address: editingStaffSalary.address,
        birth_date: editingStaffSalary.birth_date,
        joined_date: editingStaffSalary.joined_date,
        job_title: editingStaffSalary.job_title,
        bank_name: editingStaffSalary.bank_name,
        bank_account_number: editingStaffSalary.bank_account_number,
        bank_account_holder: editingStaffSalary.bank_account_holder,
        base_salary: salaryAmount,
        is_active: editingStaffSalary.is_active,
        role_ids: editingStaffSalary.roles?.map((r) => r.id) || [],
      });
      toast.success(
        'Tarif Gaji Diperbarui',
        `Gaji pokok untuk ${editingStaffSalary.full_name || editingStaffSalary.username} disimpan: Rp ${salaryAmount.toLocaleString('id-ID')}`
      );
      setIsSalaryConfirmOpen(false);
      setEditingStaffSalary(null);
      await loadStaffData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Tarif Gaji', err.message);
    } finally {
      setIsSavingSalary(false);
    }
  };

  const filteredStaff = staffList.filter((s) => {
    const q = searchStaffQuery.toLowerCase();
    return (
      s.full_name?.toLowerCase().includes(q) ||
      s.username?.toLowerCase().includes(q) ||
      s.nik?.toLowerCase().includes(q)
    );
  });

  const formatJoinedDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
              Kompensasi & Profil Staf
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            Struktur Gaji Pokok Staf
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Daftar karyawan aktif salon beserta informasi masa kerja dan rincian konfigurasi payroll.
          </p>
        </div>

        <div className="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-3.5 py-2 rounded-2xl border border-slate-200">
          {staffList.length} Karyawan Terdaftar
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama karyawan, username, atau NIK..."
            value={searchStaffQuery}
            onChange={(e) => setSearchStaffQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium">
          Menampilkan <span className="font-bold text-slate-800">{filteredStaff.length}</span> staf
        </div>
      </div>

      {/* Staff Salary Structure Table (Columns: Nama Staf, Rekening Payroll, Employee Since, Detail) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="font-bold">Nama Staf & Identitas</TableHead>
              <TableHead className="font-bold">Rekening Payroll</TableHead>
              <TableHead className="font-bold">Employee Since</TableHead>
              <TableHead className="font-bold text-center">Status</TableHead>
              <TableHead className="font-bold text-center">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-slate-400">
                  Memuat data struktur staf...
                </TableCell>
              </TableRow>
            ) : filteredStaff.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-slate-400">
                  Tidak ada staf yang cocok dengan pencarian.
                </TableCell>
              </TableRow>
            ) : (
              filteredStaff.map((staff) => (
                <TableRow key={staff.id} className="hover:bg-slate-50/60 transition-colors">
                  {/* 1. Nama Staf & Identitas */}
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-brand-500 to-purple-600 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                        {(staff.full_name || staff.username).substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-bold text-xs text-slate-900">{staff.full_name || staff.username}</p>
                        <p className="text-[11px] text-slate-400 font-mono">@{staff.username} • NIK: {staff.nik || '-'}</p>
                      </div>
                    </div>
                  </TableCell>

                  {/* 2. Rekening Payroll */}
                  <TableCell>
                    {staff.bank_account_number ? (
                      <div className="text-xs">
                        <span className="font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] font-mono mr-1">
                          {staff.bank_name || 'BANK'}
                        </span>
                        <span className="font-mono text-slate-700">{staff.bank_account_number}</span>
                        {staff.bank_account_holder && (
                          <p className="text-[10px] text-slate-500">a.n {staff.bank_account_holder}</p>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400 text-xs italic">- Belum ada rekening -</span>
                    )}
                  </TableCell>

                  {/* 3. Employee Since */}
                  <TableCell>
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-medium">{formatJoinedDate(staff.joined_date)}</span>
                    </div>
                  </TableCell>

                  {/* 4. Status Akun */}
                  <TableCell className="text-center">
                    <Badge variant={staff.is_active ? 'success' : 'default'} size="sm">
                      {staff.is_active ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </TableCell>

                  {/* 5. Tombol Aksi: Detail (Paling Kiri) -> Edit/Ubah Gaji (Kanan/Tengah) */}
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {/* Detail selalu paling kiri */}
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Eye className="w-3.5 h-3.5 text-brand-600" />}
                        onClick={() => setSelectedStaffDetail(staff)}
                        className="text-xs font-semibold hover:text-brand-600 hover:border-brand-300"
                      >
                        Detail
                      </Button>
                      {/* Edit di kanan / tengah */}
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Edit2 className="w-3.5 h-3.5 text-emerald-600" />}
                        onClick={() => handleOpenEditSalary(staff)}
                        className="text-xs font-semibold hover:text-emerald-700 hover:border-emerald-300"
                      >
                        Ubah Gaji
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal Detail Staf & Struktur Gaji */}
      {selectedStaffDetail && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedStaffDetail(null)}
          title={`Detail Staf: ${selectedStaffDetail.full_name || selectedStaffDetail.username}`}
          description="Informasi lengkap profil karyawan, kompensasi gaji pokok, dan rekening payroll."
          size="md"
        >
          <div className="space-y-4 text-xs">
            {/* Profil Singkat Card */}
            <div className="flex items-center gap-3.5 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-600 to-purple-600 text-white flex items-center justify-center font-bold text-base shadow-sm shrink-0">
                {(selectedStaffDetail.full_name || selectedStaffDetail.username).substring(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="font-extrabold text-slate-900 text-sm truncate">
                  {selectedStaffDetail.full_name || selectedStaffDetail.username}
                </h4>
                <p className="text-slate-500 font-mono text-[11px]">
                  @{selectedStaffDetail.username} • NIK: {selectedStaffDetail.nik || '-'}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant={selectedStaffDetail.is_active ? 'success' : 'default'} size="sm">
                    {selectedStaffDetail.is_active ? 'Aktif Bekerja' : 'Nonaktif'}
                  </Badge>
                  <span className="text-[11px] text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md font-medium">
                    {selectedStaffDetail.job_title || selectedStaffDetail.position?.name || 'Staff Salon'}
                  </span>
                </div>
              </div>
            </div>

            {/* Informasi Detail Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Employee Since */}
              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-slate-400" />
                  Employee Since
                </span>
                <p className="font-semibold text-slate-800 text-xs">
                  {formatJoinedDate(selectedStaffDetail.joined_date)}
                </p>
              </div>

              {/* Kontak Staf */}
              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider flex items-center gap-1">
                  <Phone className="w-3 h-3 text-slate-400" />
                  Kontak / Telepon
                </span>
                <p className="font-semibold text-slate-800 text-xs font-mono">
                  {selectedStaffDetail.phone || selectedStaffDetail.email || '-'}
                </p>
              </div>
            </div>

            {/* Rekening Payroll Bank */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5">
              <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                Rekening Payroll Bank
              </span>
              {selectedStaffDetail.bank_account_number ? (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono font-bold text-slate-900 text-sm">
                      <span className="bg-white border border-slate-200 px-1.5 py-0.5 rounded text-xs mr-1.5">
                        {selectedStaffDetail.bank_name || 'BANK'}
                      </span>
                      {selectedStaffDetail.bank_account_number}
                    </p>
                    {selectedStaffDetail.bank_account_holder && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Atas Nama: <span className="font-semibold text-slate-700">{selectedStaffDetail.bank_account_holder}</span>
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-slate-400 text-xs italic">Belum ada data rekening bank yang dikonfigurasi.</p>
              )}
            </div>

            {/* Kompensasi Gaji Pokok */}
            <div className="p-4 bg-emerald-50/80 rounded-2xl border border-emerald-200 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-emerald-800 tracking-wider flex items-center gap-1.5">
                  <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                  Gaji Pokok (Base Salary)
                </span>
                <p className="text-xl font-black font-mono text-emerald-700 mt-0.5">
                  Rp {(selectedStaffDetail.base_salary || 0).toLocaleString('id-ID')}
                  <span className="text-xs font-normal text-emerald-600 ml-1">/ bulan</span>
                </p>
              </div>

              <Button
                variant="primary"
                size="sm"
                leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                onClick={() => {
                  handleOpenEditSalary(selectedStaffDetail);
                }}
                className="font-bold text-xs shadow-sm"
              >
                Ubah Gaji
              </Button>
            </div>

            {/* Footer Modal */}
            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <Button variant="outline" onClick={() => setSelectedStaffDetail(null)}>
                Tutup
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Staff Salary Modal */}
      {editingStaffSalary && (
        <Modal
          isOpen={!!editingStaffSalary}
          onClose={() => setEditingStaffSalary(null)}
          title={`Ubah Gaji Pokok: ${editingStaffSalary.full_name || editingStaffSalary.username}`}
          description={`Atur besaran tarif gaji dasar bulanan untuk karyawan ini.`}
          size="sm"
        >
          <form onSubmit={handleFormSubmitSalary} className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
              <p className="font-bold text-slate-800">{editingStaffSalary.full_name || editingStaffSalary.username}</p>
              <p className="text-slate-500 font-mono">@{editingStaffSalary.username} • NIK: {editingStaffSalary.nik || '-'}</p>
            </div>

            <Input
              label="Gaji Pokok Bulanan (IDR) *"
              leftIcon={<span className="text-xs font-bold text-slate-500 font-mono">Rp</span>}
              placeholder="0"
              value={formatRupiah(newBaseSalary)}
              onChange={(e) => {
                const rawVal = e.target.value.replace(/[^0-9]/g, '');
                setNewBaseSalary(rawVal);
              }}
              helperText={newBaseSalary ? `Format Rupiah: Rp ${formatRupiah(newBaseSalary)} per bulan` : undefined}
              required
              autoFocus
            />

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingStaffSalary(null)}>
                Batal
              </Button>
              <Button type="submit" variant="primary">
                Simpan Tarif Gaji
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={isSalaryConfirmOpen}
        onClose={() => setIsSalaryConfirmOpen(false)}
        onConfirm={executeSaveStaffSalary}
        title="Konfirmasi Perubahan Tarif Gaji"
        message={`Apakah Anda yakin ingin memperbarui gaji pokok untuk ${editingStaffSalary?.full_name || editingStaffSalary?.username} menjadi Rp ${formatRupiah(newBaseSalary)} per bulan?`}
        confirmText="Ya, Simpan Gaji Pokok"
        isLoading={isSavingSalary}
      />
    </div>
  );
};

export default PayrollSalaryStructurePage;

import React, { useState, useEffect } from 'react';
import { rbacService, UserProfilePayload } from '../../services/rbacService';
import { positionService } from '../../services/positionService';
import { Role, User, Position } from '../../types';
import {
  Users,
  UserPlus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Key,
  Shield,
  Phone,
  Mail,
  Calendar,
  CreditCard,
  Briefcase,
  IdCard,
  Eye,
  Sparkles,
  Award,
  ChevronRight
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';
import { SingleDatePicker } from '../../components/ui/SingleDatePicker';

export const UsersPage: React.FC = () => {
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Create / Edit User Modal
  const [isUserModalOpen, setIsUserModalOpen] = useState<boolean>(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userFormData, setUserFormData] = useState<UserProfilePayload>({
    username: '',
    email: '',
    password: '',
    full_name: '',
    nik: '',
    phone: '',
    address: '',
    birth_date: '',
    joined_date: new Date().toISOString().split('T')[0],
    position_id: '',
    job_title: '',
    bank_name: 'BCA',
    bank_account_number: '',
    bank_account_holder: '',
    role_ids: [],
    is_active: true,
  });
  const [isSubmittingUser, setIsSubmittingUser] = useState<boolean>(false);

  // Confirmation Modals State
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState<boolean>(false);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);

  // Detail Modal
  const [selectedUserDetail, setSelectedUserDetail] = useState<User | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [uList, rList, pList] = await Promise.all([
        rbacService.getUsers(),
        rbacService.getRoles(),
        positionService.getPositions(),
      ]);
      setUsers(uList || []);
      setRoles(rList || []);
      setPositions(pList || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Data Pengguna', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCreateUser = () => {
    setEditingUser(null);
    const defaultRole = roles.find((r) => r.slug === 'employee') || roles[0];
    const defaultPos = positions[0];
    setUserFormData({
      username: '',
      email: '',
      password: '',
      full_name: '',
      nik: '',
      phone: '',
      address: '',
      birth_date: '',
      joined_date: new Date().toISOString().split('T')[0],
      position_id: defaultRole?.slug === 'super_admin' ? '' : (defaultPos?.id || ''),
      job_title: defaultPos?.name || '',
      bank_name: 'BCA',
      bank_account_number: '',
      bank_account_holder: '',
      role_ids: defaultRole ? [defaultRole.id] : [],
      is_active: true,
    });
    setIsUserModalOpen(true);
  };

  const handleOpenEditUser = (u: User) => {
    setEditingUser(u);
    setUserFormData({
      username: u.username,
      email: u.email,
      password: '',
      full_name: u.full_name || u.username,
      nik: u.nik || '',
      phone: u.phone || '',
      address: u.address || '',
      birth_date: u.birth_date || '',
      joined_date: u.joined_date || '',
      position_id: u.position_id || '',
      job_title: u.job_title || u.position?.name || '',
      bank_name: u.bank_name || 'BCA',
      bank_account_number: u.bank_account_number || '',
      bank_account_holder: u.bank_account_holder || (u.full_name || u.username),
      role_ids: u.roles && u.roles.length > 0 ? u.roles.map((r) => r.id) : (roles[0] ? [roles[0].id] : []),
      is_active: u.is_active,
    });
    setIsUserModalOpen(true);
  };

  const handlePositionChange = (posId: string) => {
    const pos = positions.find((p) => p.id === posId);
    setUserFormData({
      ...userFormData,
      position_id: posId,
      job_title: pos ? pos.name : userFormData.job_title,
    });
  };

  const handleRoleChange = (roleId: string) => {
    const selectedRole = roles.find((r) => r.id === roleId);
    const isSuperAdmin = selectedRole?.slug === 'super_admin';

    setUserFormData({
      ...userFormData,
      role_ids: [roleId],
      position_id: isSuperAdmin ? '' : (userFormData.position_id || positions[0]?.id || ''),
      job_title: isSuperAdmin ? '' : (userFormData.job_title || positions[0]?.name || ''),
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userFormData.username) {
      toast.error('Data Belum Lengkap', 'Username login wajib diisi.');
      return;
    }
    if (userFormData.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(userFormData.email)) {
      toast.error('Format Email Salah', 'Masukkan alamat email yang valid, atau kosongkan kolom email.');
      return;
    }

    const selectedRole = roles.find((r) => r.id === userFormData.role_ids[0]);
    const isEmployee = selectedRole?.slug === 'employee';

    // Validation: Employee role must select a Position
    if (isEmployee && !userFormData.position_id) {
      toast.error('Jabatan Wajib Diisi', 'Akun dengan role Employee wajib memiliki jabatan kerja.');
      return;
    }

    // A new account needs an explicit password: the backend no longer invents
    // "<username>123" because administrators never saw those credentials.
    if (!editingUser) {
      if (!userFormData.password || userFormData.password.length < 8) {
        toast.error('Password Wajib Diisi', 'Password akun baru wajib diisi minimal 8 karakter.');
        return;
      }
    } else if (userFormData.password && userFormData.password.length < 8) {
      toast.error('Password Terlalu Pendek', 'Password baru minimal 8 karakter (kosongkan bila tidak ingin mengubah).');
      return;
    }

    // Open confirmation modal
    setIsSaveConfirmOpen(true);
  };

  const executeSaveUser = async () => {
    setIsSubmittingUser(true);
    try {
      const cleanUsername = userFormData.username.toLowerCase().trim();
      // Only send a password when the admin actually typed one. Sending a fallback on every
      // edit silently reset the user's password to "<username>123".
      const payload: UserProfilePayload = {
        ...userFormData,
        username: cleanUsername,
        full_name: userFormData.full_name || cleanUsername,
        password: userFormData.password || '',
        position_id: userFormData.position_id || null,
      };
      if (!userFormData.password) {
        delete (payload as unknown as Record<string, unknown>).password;
      }

      if (editingUser) {
        await rbacService.updateUser(editingUser.id, payload);
        toast.success('Profil User Diperbarui', `Data akun & profil "${payload.full_name}" berhasil disimpan.`);
      } else {
        await rbacService.createUser(payload);
        toast.success('User Berhasil Didaftarkan!', `Akun login "${cleanUsername}" siap digunakan.`);
      }
      setIsSaveConfirmOpen(false);
      setIsUserModalOpen(false);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan User', err.response?.data?.error || err.message || 'Terjadi kesalahan.');
    } finally {
      setIsSubmittingUser(false);
    }
  };

  const handlePromptDeleteUser = (u: User) => {
    if (u.username === 'admin') {
      toast.error('Tidak Dapat Dihapus', 'Akun master Super Admin bawaan tidak dapat dihapus.');
      return;
    }
    setDeletingUser(u);
    setIsDeleteConfirmOpen(true);
  };

  const executeDeleteUser = async () => {
    if (!deletingUser) return;
    try {
      await rbacService.deleteUser(deletingUser.id);
      toast.success('User Dihapus', `Akun ${deletingUser.username} berhasil dihapus.`);
      setIsDeleteConfirmOpen(false);
      setDeletingUser(null);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menghapus User', err.message || 'User tidak dapat dihapus.');
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    return (
      u.username?.toLowerCase().includes(q) ||
      u.full_name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.phone?.toLowerCase().includes(q) ||
      u.nik?.toLowerCase().includes(q) ||
      u.job_title?.toLowerCase().includes(q) ||
      u.position?.name?.toLowerCase().includes(q) ||
      u.roles?.some((r) => r.name.toLowerCase().includes(q))
    );
  });

  const selectedRole = roles.find((r) => r.id === userFormData.role_ids[0]);
  const isEmployeeRole = selectedRole?.slug === 'employee';
  const isSuperAdminRole = selectedRole?.slug === 'super_admin';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-brand-50 text-brand-600 border border-brand-100">
              <Users className="w-5 h-5" />
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Manajemen Data Pengguna (Users)
            </h1>
          </div>
          <p className="text-xs text-slate-500">
            Daftar akun login, penugasan role perizinan, jabatan operasional, dan kelengkapan profil staf salon.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<UserPlus className="w-4 h-4" />}
          onClick={handleOpenCreateUser}
          className="shadow-sm font-bold text-xs"
        >
          Tambah User Baru
        </Button>
      </div>

      {/* Search & Stats Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama, username, jabatan, WhatsApp, atau NIK..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
          {filteredUsers.length} Akun Terdaftar
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="font-bold">Pengguna & Akun</TableHead>
              <TableHead className="font-bold">Role Akses</TableHead>
              <TableHead className="font-bold">Jabatan Staf</TableHead>
              <TableHead className="font-bold">Kontak WhatsApp</TableHead>
              <TableHead className="font-bold">Identitas (NIK & Tgl Lahir)</TableHead>
              <TableHead className="font-bold">Rekening Bank</TableHead>
              <TableHead className="font-bold">Status</TableHead>
              <TableHead className="text-right font-bold">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-slate-400">
                  <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" />
                  <p className="text-xs">Memuat daftar pengguna...</p>
                </TableCell>
              </TableRow>
            ) : filteredUsers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-slate-400">
                  <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-600">Tidak ada user ditemukan</p>
                  <p className="text-xs text-slate-400 mt-0.5">Silakan klik tombol Tambah User Baru untuk membuat akun staf.</p>
                </TableCell>
              </TableRow>
            ) : (
              filteredUsers.map((u) => {
                const isSuperAdmin = u.roles?.some((r) => r.slug === 'super_admin');
                const cleanPhone = u.phone?.replace(/[^0-9]/g, '') || '';
                const waLink = cleanPhone ? `https://wa.me/${cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone}` : null;
                const posName = u.position?.name || u.job_title;

                return (
                  <TableRow key={u.id} className="hover:bg-slate-50/60 transition-colors">
                    {/* User & Avatar */}
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-brand-500 to-purple-600 text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0">
                          {(u.full_name || u.username).substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                            {u.full_name || u.username}
                            {isSuperAdmin && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/60" title="Full Access Administrator">
                                <Sparkles className="w-2.5 h-2.5 text-amber-500" /> Super Admin
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">@{u.username}</p>
                        </div>
                      </div>
                    </TableCell>

                    {/* Role */}
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {u.roles && u.roles.length > 0 ? (
                          u.roles.map((r) => (
                            <Badge
                              key={r.id}
                              variant={
                                r.slug === 'super_admin'
                                  ? 'brand'
                                  : r.slug === 'manager'
                                  ? 'warning'
                                  : r.slug === 'cashier'
                                  ? 'purple'
                                  : 'default'
                              }
                              size="sm"
                            >
                              {r.name}
                            </Badge>
                          ))
                        ) : (
                          <Badge variant="outline" size="sm">
                            Tanpa Role
                          </Badge>
                        )}
                      </div>
                    </TableCell>

                    {/* Jabatan */}
                    <TableCell>
                      {posName ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200/60">
                          <Briefcase className="w-3 h-3 text-slate-400" />
                          {posName}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs italic">- Tanpa Jabatan -</span>
                      )}
                    </TableCell>

                    {/* Kontak WhatsApp & Email */}
                    <TableCell>
                      <div className="space-y-0.5 text-xs">
                        {u.phone ? (
                          waLink ? (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline"
                              title="Buka WhatsApp"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{u.phone}</span>
                            </a>
                          ) : (
                            <span className="text-slate-700 flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {u.phone}
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">- No HP kosong -</span>
                        )}
                        <p className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Mail className="w-2.5 h-2.5 text-slate-400" />
                          {u.email}
                        </p>
                      </div>
                    </TableCell>

                    {/* NIK & Tanggal Lahir */}
                    <TableCell>
                      <div className="space-y-0.5 text-xs">
                        <p className="font-mono font-medium text-slate-800 flex items-center gap-1">
                          <IdCard className="w-3 h-3 text-slate-400" />
                          {u.nik || <span className="text-slate-400 italic font-sans text-[11px]">- Belum diisi -</span>}
                        </p>
                        {u.birth_date && (
                          <p className="text-[10px] text-slate-500 flex items-center gap-1">
                            <Calendar className="w-2.5 h-2.5 text-slate-400" />
                            Lahir: {u.birth_date}
                          </p>
                        )}
                      </div>
                    </TableCell>

                    {/* Rekening Bank */}
                    <TableCell>
                      {u.bank_account_number ? (
                        <div className="text-xs">
                          <span className="font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] font-mono mr-1">
                            {u.bank_name || 'BANK'}
                          </span>
                          <span className="font-mono text-slate-700">{u.bank_account_number}</span>
                          {u.bank_account_holder && (
                            <p className="text-[10px] text-slate-500">a.n {u.bank_account_holder}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 text-xs italic">- Belum diatur -</span>
                      )}
                    </TableCell>

                    {/* Status */}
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

                    {/* Actions */}
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedUserDetail(u)}
                          className="p-1.5 text-slate-600 hover:text-indigo-600 hover:border-indigo-300"
                          title="Lihat Detail Profil"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEditUser(u)}
                          className="p-1.5 text-slate-600 hover:text-brand-600 hover:border-brand-300"
                          title="Edit Profil User"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        {u.username !== 'admin' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handlePromptDeleteUser(u)}
                            className="p-1.5 text-slate-600 hover:text-rose-600 hover:border-rose-300"
                            title="Hapus User"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal Tambah / Edit User */}
      <Modal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        title={editingUser ? `Edit User: ${editingUser.full_name || editingUser.username}` : 'Tambah Akun User Baru'}
        description="Lengkapi kredensial login, pemilihan role & jabatan, identitas pribadi, dan kontak staf."
        size="lg"
      >
        <form onSubmit={handleFormSubmit} className="space-y-5 text-xs">
          {/* SECTION 1: Kredensial & Role Akses */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-xs border-b border-slate-200 pb-2">
              <Key className="w-4 h-4 text-brand-600" />
              <span>1. Kredensial Login & Role Akses</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Username Login *"
                placeholder="Contoh: jessica_stylist, rudi_kasir, manager_salon"
                value={userFormData.username}
                onChange={(e) => setUserFormData({ ...userFormData, username: e.target.value })}
                required
                autoFocus
              />

              <Input
                label="Alamat Email (opsional)"
                type="email"
                placeholder="Contoh: jessica@fideliasalon.com"
                value={userFormData.email}
                onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Input
                  label={editingUser ? 'Password Baru (Kosongkan jika tidak diubah)' : 'Password Login *'}
                  type="password"
                  placeholder={editingUser ? '••••••••' : 'Minimal 8 karakter'}
                  value={userFormData.password}
                  onChange={(e) => setUserFormData({ ...userFormData, password: e.target.value })}
                />
                {!editingUser && (
                  <p className="text-[10px] text-slate-500 mt-1">
                    💡 <em>Minimal 8 karakter. Password tidak lagi dibuat otomatis, jadi catat dan berikan ke pengguna.</em>
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Role Aplikasi (Tingkat Akses) *</label>
                <SearchableInfiniteSelect
                  placeholder="Pilih Role Pengguna"
                  searchPlaceholder="Cari role..."
                  options={roles.map((r) => ({
                    value: r.id,
                    label: `${r.name} ${r.slug === 'super_admin' ? '⭐ (Level 1 - Full Access)' : r.slug === 'manager' ? '👔 (Level 2 - Manager)' : r.slug === 'cashier' ? '💳 (Level 3 - Kasir)' : '✂️ (Level 4 - Employee)'}`,
                    badge: `Level ${r.hierarchy_level}`,
                    avatarText: r.name.slice(0, 2).toUpperCase(),
                  }))}
                  value={userFormData.role_ids[0] || ''}
                  onChange={(val) => handleRoleChange(val || '')}
                  multiple={false}
                  clearable={false}
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: Jabatan Staf Salon */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs">
                <Briefcase className="w-4 h-4 text-indigo-600" />
                <span>2. Penugasan Jabatan Staf</span>
              </div>
              {isEmployeeRole && (
                <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                  * Wajib untuk Role Employee
                </span>
              )}
              {isSuperAdminRole && (
                <span className="text-[10px] font-medium text-slate-500 bg-slate-200/60 px-2 py-0.5 rounded-full">
                  Opsional (Super Admin tanpa jabatan)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Pilih Jabatan {isEmployeeRole ? '*' : '(Opsional)'}
                </label>
                <SearchableInfiniteSelect
                  placeholder="-- Pilih Jabatan --"
                  searchPlaceholder="Cari jabatan staf..."
                  options={positions.map((pos) => ({
                    value: pos.id,
                    label: pos.name,
                    subLabel: pos.description,
                    avatarText: pos.name.slice(0, 2).toUpperCase(),
                  }))}
                  value={userFormData.position_id || ''}
                  onChange={(val) => handlePositionChange(val || '')}
                  disabled={isSuperAdminRole}
                  multiple={false}
                />
              </div>

              <SingleDatePicker
                label="Bekerja Sejak (Tanggal Masuk)"
                value={userFormData.joined_date}
                onChange={(val) => setUserFormData({ ...userFormData, joined_date: val })}
                placeholder="Pilih tanggal bergabung"
              />
            </div>
          </div>

          {/* SECTION 3: Identitas Pribadi & WhatsApp */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-xs border-b border-slate-200 pb-2">
              <IdCard className="w-4 h-4 text-purple-600" />
              <span>3. Identitas Pribadi & Kontak WhatsApp</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Nama Lengkap *"
                placeholder="Contoh: Jessica Melinda, S.Ds"
                value={userFormData.full_name}
                onChange={(e) => setUserFormData({ ...userFormData, full_name: e.target.value })}
                required
              />

              <Input
                label="Nomor WhatsApp Aktif"
                placeholder="Contoh: 081234567890"
                value={userFormData.phone}
                onChange={(e) => setUserFormData({ ...userFormData, phone: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="NIK (KTP / Identitas)"
                placeholder="Contoh: 3175020101950002"
                value={userFormData.nik}
                onChange={(e) => setUserFormData({ ...userFormData, nik: e.target.value })}
              />

              <SingleDatePicker
                label="Tanggal Lahir"
                value={userFormData.birth_date}
                onChange={(val) => setUserFormData({ ...userFormData, birth_date: val })}
                placeholder="Pilih tanggal lahir"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Alamat Tempat Tinggal</label>
              <textarea
                rows={2}
                placeholder="Contoh: Jl. Kemang Raya No. 45, Jakarta Selatan"
                value={userFormData.address}
                onChange={(e) => setUserFormData({ ...userFormData, address: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* SECTION 4: Rekening Bank */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-xs border-b border-slate-200 pb-2">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              <span>4. Rekening Bank Transfer</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nama Bank</label>
                <SearchableInfiniteSelect
                  placeholder="Pilih Bank"
                  searchPlaceholder="Cari bank..."
                  options={[
                    { value: 'BCA', label: 'BCA (Bank Central Asia)', badge: 'BCA' },
                    { value: 'Mandiri', label: 'Bank Mandiri', badge: 'Mandiri' },
                    { value: 'BRI', label: 'BRI (Bank Rakyat Indonesia)', badge: 'BRI' },
                    { value: 'BNI', label: 'BNI (Bank Negara Indonesia)', badge: 'BNI' },
                    { value: 'BSI', label: 'BSI (Bank Syariah Indonesia)', badge: 'BSI' },
                    { value: 'CIMB', label: 'CIMB Niaga', badge: 'CIMB' },
                    { value: 'Permata', label: 'Bank Permata', badge: 'Permata' },
                    { value: 'Jago', label: 'Bank Jago', badge: 'Jago' },
                    { value: 'SeaBank', label: 'SeaBank', badge: 'SeaBank' },
                    { value: 'Lainnya', label: 'Lain-lain', badge: 'Lainnya' },
                  ]}
                  value={userFormData.bank_name}
                  onChange={(val) => setUserFormData({ ...userFormData, bank_name: val || 'BCA' })}
                  multiple={false}
                  clearable={false}
                />
              </div>

              <Input
                label="Nomor Rekening Bank"
                placeholder="Contoh: 5410928374"
                value={userFormData.bank_account_number}
                onChange={(e) => setUserFormData({ ...userFormData, bank_account_number: e.target.value })}
              />

              <Input
                label="Atas Nama Rekening"
                placeholder="Contoh: Jessica Melinda"
                value={userFormData.bank_account_holder}
                onChange={(e) => setUserFormData({ ...userFormData, bank_account_holder: e.target.value })}
              />
            </div>
          </div>

          {editingUser && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="is_active"
                checked={userFormData.is_active}
                onChange={(e) => setUserFormData({ ...userFormData, is_active: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
              />
              <label htmlFor="is_active" className="text-xs font-semibold text-slate-700 cursor-pointer">
                Akun User Aktif (Bisa Login ke Sistem)
              </label>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsUserModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmittingUser}>
              {editingUser ? 'Simpan Perubahan' : 'Simpan User Baru'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail Profil Staf */}
      {selectedUserDetail && (
        <Modal
          isOpen={!!selectedUserDetail}
          onClose={() => setSelectedUserDetail(null)}
          title="Detail Profil Pengguna"
          description={`Informasi lengkap untuk ${selectedUserDetail.full_name || selectedUserDetail.username}`}
          size="md"
        >
          <div className="space-y-4 text-xs">
            {/* User Hero Banner */}
            <div className="p-4 bg-gradient-to-r from-brand-500 to-purple-600 rounded-2xl text-white flex items-center gap-3 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center font-extrabold text-lg border border-white/30">
                {(selectedUserDetail.full_name || selectedUserDetail.username).substring(0, 2).toUpperCase()}
              </div>
              <div>
                <h3 className="font-extrabold text-sm">{selectedUserDetail.full_name || selectedUserDetail.username}</h3>
                <p className="text-white/80 font-mono text-[11px]">
                  @{selectedUserDetail.username} • {selectedUserDetail.position?.name || selectedUserDetail.job_title || 'Staff'}
                </p>
                <div className="flex gap-1 mt-1">
                  {selectedUserDetail.roles?.map((r) => (
                    <span key={r.id} className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                      {r.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Profile Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Jabatan / Posisi</span>
                <p className="font-semibold text-slate-800 mt-0.5">
                  {selectedUserDetail.position?.name || selectedUserDetail.job_title || '-'}
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Kontak WhatsApp</span>
                <p className="font-semibold text-slate-800 mt-0.5">{selectedUserDetail.phone || '-'}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Email Login</span>
                <p className="font-semibold text-slate-800 mt-0.5">{selectedUserDetail.email}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">NIK (KTP)</span>
                <p className="font-mono font-semibold text-slate-800 mt-0.5">{selectedUserDetail.nik || '-'}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Tanggal Lahir</span>
                <p className="font-semibold text-slate-800 mt-0.5">{selectedUserDetail.birth_date || '-'}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Bekerja Sejak</span>
                <p className="font-semibold text-slate-800 mt-0.5">{selectedUserDetail.joined_date || '-'}</p>
              </div>
            </div>

            {/* Rekening Bank */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 block uppercase">Rekening Bank Transfer</span>
              <p className="font-bold text-slate-900 text-xs">
                {selectedUserDetail.bank_name || 'Bank'} - {selectedUserDetail.bank_account_number || '-'}
              </p>
              {selectedUserDetail.bank_account_holder && (
                <p className="text-slate-500 text-[11px]">Atas Nama: {selectedUserDetail.bank_account_holder}</p>
              )}
            </div>

            {/* Alamat */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 block uppercase">Alamat Domisili</span>
              <p className="text-slate-700 text-xs leading-relaxed">{selectedUserDetail.address || '-'}</p>
            </div>

            <div className="pt-2 flex justify-end">
              <Button variant="outline" onClick={() => setSelectedUserDetail(null)}>
                Tutup
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Afirmasi Simpan / Ubah Data Pengguna */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={executeSaveUser}
        title={editingUser ? 'Konfirmasi Perubahan Data User' : 'Konfirmasi Pendaftaran User'}
        message={`Apakah Anda yakin ingin ${editingUser ? 'menyimpan perubahan profil' : 'mendaftarkan akun pengguna baru'} untuk "${userFormData.full_name || userFormData.username}"?`}
        confirmText={editingUser ? 'Ya, Simpan Perubahan' : 'Ya, Daftarkan User'}
        isLoading={isSubmittingUser}
      />

      {/* Modal Afirmasi Hapus Data Pengguna */}
      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => {
          setIsDeleteConfirmOpen(false);
          setDeletingUser(null);
        }}
        onConfirm={executeDeleteUser}
        title="Konfirmasi Hapus Akun User"
        message={`Apakah Anda yakin ingin menghapus akun pengguna "${deletingUser?.full_name || deletingUser?.username}" (@${deletingUser?.username})? Data yang dihapus akan dialihkan ke arsip soft delete.`}
        confirmText="Ya, Hapus User"
        variant="danger"
      />
    </div>
  );
};

export default UsersPage;

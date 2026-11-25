import React, { useState, useEffect } from 'react';
import { rbacService } from '../../services/rbacService';
import { Role, User } from '../../types';
import {
  Shield,
  Edit2,
  Users,
  Crown,
  Briefcase,
  Layers,
  ArrowRight
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';
import { Link } from 'react-router-dom';

export const RolesPage: React.FC = () => {
  const toast = useToast();
  const [roles, setRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Role Edit Modal
  const [isRoleModalOpen, setIsRoleModalOpen] = useState<boolean>(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleName, setRoleName] = useState<string>('');
  const [roleDesc, setRoleDesc] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isConfirmSaveOpen, setIsConfirmSaveOpen] = useState<boolean>(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [rList, uList] = await Promise.all([
        rbacService.getRoles(),
        rbacService.getUsers(),
      ]);
      setRoles(rList || []);
      setUsers(uList || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Role', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenEditRole = (r: Role) => {
    setEditingRole(r);
    setRoleName(r.name);
    setRoleDesc(r.description || '');
    setIsRoleModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim() || !editingRole) return;
    setIsConfirmSaveOpen(true);
  };

  const executeSaveRole = async () => {
    if (!editingRole) return;
    setIsSubmitting(true);
    try {
      await rbacService.updateRole(editingRole.id, {
        name: roleName.trim(),
        description: roleDesc.trim(),
        hierarchy_level: editingRole.hierarchy_level || 4,
        permission_ids: editingRole.permission_ids || editingRole.permissions?.map((p) => p.id) || [],
      });
      toast.success('Role Diperbarui', `Informasi role ${roleName} berhasil disimpan.`);
      setIsConfirmSaveOpen(false);
      setIsRoleModalOpen(false);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Role', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Helper to count users in a role
  const getUsersInRole = (roleSlug: string, roleId: string) => {
    return users.filter((u) => u.roles?.some((r) => r.slug === roleSlug || r.id === roleId));
  };

  // 4 Official Canonical Roles ordered logically
  const canonicalOrder = ['super_admin', 'manager', 'cashier', 'employee'];
  const sortedRoles = [...roles]
    .filter((r) => canonicalOrder.includes(r.slug))
    .sort((a, b) => canonicalOrder.indexOf(a.slug) - canonicalOrder.indexOf(b.slug));

  const getRoleIcon = (slug: string) => {
    switch (slug) {
      case 'super_admin':
        return <Crown className="w-4 h-4 text-amber-500" />;
      case 'manager':
        return <Briefcase className="w-4 h-4 text-amber-600" />;
      case 'cashier':
        return <Layers className="w-4 h-4 text-blue-600" />;
      case 'employee':
      default:
        return <Users className="w-4 h-4 text-slate-500" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-brand-50 text-brand-600 border border-brand-100">
              <Shield className="w-5 h-5" />
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Role & Hak Akses Pengguna
            </h1>
          </div>
          <p className="text-xs text-slate-500">
            Daftar 4 role resmi salon untuk mengelompokkan wewenang staf dan perizinan fitur aplikasi.
          </p>
        </div>

        <Link to="/access/matrix">
          <Button variant="primary" rightIcon={<ArrowRight className="w-3.5 h-3.5" />} className="text-xs font-bold shadow-sm">
            Atur Matriks Perizinan (CRUD)
          </Button>
        </Link>
      </div>

      {/* Roles Datatable */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-900 text-white hover:bg-slate-900">
              <TableHead className="font-extrabold text-white uppercase tracking-wider py-4 pl-6">
                Nama Role
              </TableHead>
              <TableHead className="font-extrabold text-white uppercase tracking-wider py-4">
                Deskripsi & Wewenang Tanggung Jawab
              </TableHead>
              <TableHead className="font-extrabold text-white uppercase tracking-wider py-4">
                Staf Terhubung
              </TableHead>
              <TableHead className="text-right font-extrabold text-white uppercase tracking-wider py-4 pr-6">
                Aksi
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-16 text-slate-400">
                  <div className="inline-block w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" />
                  <p className="text-xs font-medium">Memuat data role...</p>
                </TableCell>
              </TableRow>
            ) : sortedRoles.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-16 text-slate-400">
                  <Shield className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-600">Belum ada role terdaftar</p>
                </TableCell>
              </TableRow>
            ) : (
              sortedRoles.map((r) => {
                const connectedUsers = getUsersInRole(r.slug, r.id);
                return (
                  <TableRow key={r.id} className="hover:bg-slate-50/70 transition-colors border-b border-slate-100 last:border-b-0">
                    {/* Nama Role */}
                    <TableCell className="py-4 pl-6">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 border border-slate-200/70">
                          {getRoleIcon(r.slug)}
                        </div>
                        <div>
                          <p className="font-bold text-xs text-slate-900">{r.name}</p>
                        </div>
                      </div>
                    </TableCell>

                    {/* Deskripsi */}
                    <TableCell className="py-4 max-w-xl">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {r.description || '-'}
                      </p>
                    </TableCell>

                    {/* Staf Terhubung */}
                    <TableCell className="py-4">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-bold text-slate-800">
                          {connectedUsers.length} staf
                        </span>
                        {connectedUsers.length > 0 && (
                          <span className="text-[10px] text-slate-400 truncate max-w-xs">
                            ({connectedUsers.map((u) => u.username).join(', ')})
                          </span>
                        )}
                      </div>
                    </TableCell>

                    {/* Aksi */}
                    <TableCell className="text-right py-4 pr-6">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenEditRole(r)}
                        className="p-1.5 text-slate-600 hover:text-brand-600 hover:border-brand-300"
                        title="Edit Deskripsi Role"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Edit Role Modal */}
      <Modal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        title={editingRole ? `Edit Role: ${editingRole.name}` : 'Edit Role'}
        description="Perbarui nama tampilan dan deskripsi wewenang role."
        size="md"
      >
        <form onSubmit={handleFormSubmit} className="space-y-4 text-xs">
          <Input
            label="Nama Role *"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            required
            autoFocus
          />

          <div>
            <label className="block font-bold text-slate-700 mb-1">Deskripsi & Wewenang</label>
            <textarea
              rows={3}
              placeholder="Deskripsikan wewenang role ini..."
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsRoleModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Afirmasi Simpan / Ubah Role */}
      <ConfirmModal
        isOpen={isConfirmSaveOpen}
        onClose={() => setIsConfirmSaveOpen(false)}
        onConfirm={executeSaveRole}
        title="Konfirmasi Perubahan Role"
        message={`Apakah Anda yakin ingin menyimpan perubahan nama/deskripsi untuk role "${roleName}"?`}
        confirmText="Ya, Simpan Perubahan"
        isLoading={isSubmitting}
      />
    </div>
  );
};

export default RolesPage;

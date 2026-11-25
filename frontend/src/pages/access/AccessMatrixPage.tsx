import React, { useState, useEffect } from 'react';
import { rbacService } from '../../services/rbacService';
import { Role, Permission } from '../../types';
import {
  ShieldCheck,
  Save,
  Check,
  Sparkles,
  Search,
  Key,
  Shield,
  Layers,
  ArrowLeft,
  CheckSquare,
  Square,
  Filter,
  RefreshCw,
  PlusCircle,
  Eye,
  Edit,
  Trash2
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import { useToast } from '../../hooks/useToast';
import { Link } from 'react-router-dom';

export const AccessMatrixPage: React.FC = () => {
  const toast = useToast();
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchPermQuery, setSearchPermQuery] = useState<string>('');
  const [selectedActionFilter, setSelectedActionFilter] = useState<string>('ALL');

  // Local state for role permission mappings: { [roleId]: string[] (permissionIds) }
  const [rolePermMap, setRolePermMap] = useState<{ [key: string]: string[] }>({});
  const [hasChanges, setHasChanges] = useState<boolean>(false);
  const [isSavingMatrix, setIsSavingMatrix] = useState<boolean>(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [rList, pList] = await Promise.all([
        rbacService.getRoles(),
        rbacService.getPermissions(),
      ]);

      setRoles(rList || []);
      setPermissions(pList || []);

      const mapping: { [key: string]: string[] } = {};
      (rList || []).forEach((r) => {
        mapping[r.id] = r.permission_ids || r.permissions?.map((p) => p.id) || [];
      });
      setRolePermMap(mapping);
      setHasChanges(false);
    } catch (err: any) {
      toast.error('Gagal Memuat Matriks Akses', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTogglePermission = (roleId: string, permId: string) => {
    const currentPerms = rolePermMap[roleId] || [];
    let updated: string[];

    if (currentPerms.includes(permId)) {
      updated = currentPerms.filter((id) => id !== permId);
    } else {
      updated = [...currentPerms, permId];
    }

    setRolePermMap({
      ...rolePermMap,
      [roleId]: updated,
    });
    setHasChanges(true);
  };

  // Bulk toggle all CRUD permissions in a module for a role
  const handleToggleModuleForRole = (roleId: string, moduleName: string) => {
    const modulePerms = permissions.filter((p) => p.module === moduleName);
    const modulePermIds = modulePerms.map((p) => p.id);
    const currentPerms = rolePermMap[roleId] || [];

    const allSelected = modulePermIds.every((id) => currentPerms.includes(id));
    let updated: string[];

    if (allSelected) {
      // Uncheck all module permissions
      updated = currentPerms.filter((id) => !modulePermIds.includes(id));
    } else {
      // Check all module permissions
      const toAdd = modulePermIds.filter((id) => !currentPerms.includes(id));
      updated = [...currentPerms, ...toAdd];
    }

    setRolePermMap({
      ...rolePermMap,
      [roleId]: updated,
    });
    setHasChanges(true);
  };

  const handleSaveMatrix = async () => {
    setIsSavingMatrix(true);
    try {
      for (const role of roles) {
        if (role.slug === 'super_admin') continue;
        const pIds = rolePermMap[role.id] || [];
        await rbacService.updateRolePermissions(role.id, pIds);
      }
      toast.success('Matriks Hak Akses Disimpan!', 'Seluruh entitas hak akses CRUD berhasil disinkronisasi ke sistem.');
      setHasChanges(false);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Matriks', err.message);
    } finally {
      setIsSavingMatrix(false);
    }
  };

  // Filtered Permissions
  const filteredPermissions = permissions.filter((p) => {
    const q = searchPermQuery.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.module.toLowerCase().includes(q) ||
      p.action?.toLowerCase().includes(q);

    const matchesAction =
      selectedActionFilter === 'ALL' ||
      (p.action && p.action.toUpperCase() === selectedActionFilter);

    return matchesSearch && matchesAction;
  });

  // Unique Modules from filtered permissions
  const filteredModules = Array.from(new Set(filteredPermissions.map((p) => p.module)));
  const sortedRoles = [...roles].sort((a, b) => (a.hierarchy_level || 4) - (b.hierarchy_level || 4));

  // Helper for action badge rendering
  const renderActionBadge = (action?: string) => {
    const act = (action || 'VIEW').toUpperCase();
    switch (act) {
      case 'CREATE':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
            <PlusCircle className="w-2.5 h-2.5" /> CREATE
          </span>
        );
      case 'VIEW':
      case 'READ':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black tracking-wider bg-sky-100 text-sky-800 border border-sky-300">
            <Eye className="w-2.5 h-2.5" /> VIEW
          </span>
        );
      case 'UPDATE':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
            <Edit className="w-2.5 h-2.5" /> UPDATE
          </span>
        );
      case 'DELETE':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black tracking-wider bg-rose-100 text-rose-800 border border-rose-300">
            <Trash2 className="w-2.5 h-2.5" /> DELETE
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-700">
            {act}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-brand-50 text-brand-600 border border-brand-100">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Matriks Entitlement Hak Akses (CRUD Matrix)
            </h1>
          </div>
          <p className="text-xs text-slate-500">
            Manajemen izin akses berbutir halus berdasarkan operasi <strong>Create (Buat)</strong>, <strong>View/Read (Lihat)</strong>, <strong>Update (Ubah)</strong>, dan <strong>Delete (Hapus)</strong> per modul salon.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/access/roles">
            <Button variant="outline" leftIcon={<ArrowLeft className="w-3.5 h-3.5" />} className="text-xs font-bold">
              Kembali ke Roles
            </Button>
          </Link>
          <Button
            variant="primary"
            leftIcon={<Save className="w-4 h-4" />}
            onClick={handleSaveMatrix}
            disabled={!hasChanges || isSavingMatrix}
            isLoading={isSavingMatrix}
            className="shadow-sm text-xs font-bold"
          >
            Simpan Matriks Perizinan
          </Button>
        </div>
      </div>

      {/* Info Banner for Super Admin Full Access */}
      <div className="p-4 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl flex items-start gap-3 text-emerald-900 shadow-sm">
        <Sparkles className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-extrabold text-emerald-950">
            Hak Akses Penuh Super Admin (*:*)
          </p>
          <p className="text-emerald-800 leading-relaxed">
            Role <strong>Super Admin</strong> secara otomatis memiliki seluruh hak akses CRUD pada seluruh modul tanpa perlu dicentang manual. Pengaturan matriks di bawah berlaku untuk role <strong>Manager</strong>, <strong>Cashier</strong>, <strong>Employee</strong>, dan role kustom lainnya.
          </p>
        </div>
      </div>

      {/* Search & Action Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari izin, modul, atau kode (misal: user:create, pos, salary)..."
            value={searchPermQuery}
            onChange={(e) => setSearchPermQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
          />
        </div>

        {/* CRUD Action Filter Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Aksi:
          </span>
          {[
            { id: 'ALL', label: 'Semua CRUD' },
            { id: 'CREATE', label: '+ CREATE' },
            { id: 'VIEW', label: '👁 VIEW' },
            { id: 'UPDATE', label: '✏️ UPDATE' },
            { id: 'DELETE', label: '🗑 DELETE' },
          ].map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => setSelectedActionFilter(act.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                selectedActionFilter === act.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {act.label}
            </button>
          ))}
        </div>

        {hasChanges && (
          <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-300 px-3 py-1.5 rounded-xl animate-pulse self-start md:self-auto">
            ⚠️ Perubahan belum disimpan
          </span>
        )}
      </div>

      {/* Matrix Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto max-h-[calc(100vh-260px)] overflow-y-auto relative scrollbar-thin">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-30 bg-slate-900 shadow-md">
              <tr className="bg-slate-900 text-white">
                <th className="p-4 font-extrabold uppercase tracking-wider sticky top-0 left-0 bg-slate-900 z-40 w-96 border-r border-slate-800 shadow-[1px_0_0_rgba(255,255,255,0.1)]">
                  Modul & Entitlement CRUD
                </th>
                {sortedRoles.map((r) => {
                  const isSuperAdmin = r.slug === 'super_admin';
                  const activePermCount = (rolePermMap[r.id] || []).length;

                  return (
                    <th key={r.id} className="p-4 text-center font-bold min-w-[150px] border-r border-slate-800 last:border-r-0 sticky top-0 bg-slate-900 z-30">
                      <div>
                        <span className="block text-slate-100 text-xs font-bold">{r.name}</span>
                        {isSuperAdmin ? (
                          <span className="inline-block mt-1 text-[9px] font-black text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-500/40">
                            FULL ACCESS
                          </span>
                        ) : (
                          <span className="block text-[10px] text-slate-400 font-mono mt-0.5">
                            Level {r.hierarchy_level || 4} • ({activePermCount} izin aktif)
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={sortedRoles.length + 1} className="text-center py-16 text-slate-400">
                    <div className="inline-block w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-xs font-medium">Memuat data matriks hak akses CRUD...</p>
                  </td>
                </tr>
              ) : filteredModules.length === 0 ? (
                <tr>
                  <td colSpan={sortedRoles.length + 1} className="text-center py-16 text-slate-400">
                    <p className="text-sm font-semibold text-slate-600">Tidak ada permission ditemukan</p>
                    <p className="text-xs text-slate-400 mt-0.5">Coba ubah kata kunci pencarian atau filter aksi.</p>
                  </td>
                </tr>
              ) : (
                filteredModules.map((mod) => {
                  const modulePerms = filteredPermissions.filter((p) => p.module === mod);

                  return (
                    <React.Fragment key={mod}>
                      {/* Module Header Bar */}
                      <tr className="bg-slate-100/90 font-extrabold text-slate-900 border-t-2 border-slate-200">
                        <td className="px-4 py-2.5 sticky left-0 bg-slate-100/90 z-10 border-r border-slate-200">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-brand-500" />
                            <span className="uppercase tracking-wider text-xs text-slate-900 font-black">
                              MODUL: {mod}
                            </span>
                            <span className="text-[10px] text-slate-500 font-normal font-mono">
                              ({modulePerms.length} izin)
                            </span>
                          </div>
                        </td>

                        {/* Quick Toggle Column for Module per Role */}
                        {sortedRoles.map((r) => {
                          const isSuperAdmin = r.slug === 'super_admin';
                          const modulePermIds = modulePerms.map((p) => p.id);
                          const currentRolePerms = rolePermMap[r.id] || [];
                          const allChecked = modulePermIds.length > 0 && modulePermIds.every((id) => currentRolePerms.includes(id));
                          const someChecked = modulePermIds.some((id) => currentRolePerms.includes(id)) && !allChecked;

                          return (
                            <td key={r.id} className="px-3 py-2 text-center align-middle border-r border-slate-200 last:border-r-0">
                              {!isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleModuleForRole(r.id, mod)}
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded transition-colors ${
                                    allChecked
                                      ? 'bg-brand-600 text-white hover:bg-brand-700'
                                      : someChecked
                                      ? 'bg-brand-100 text-brand-800 hover:bg-brand-200'
                                      : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                                  }`}
                                  title={`Pilih/Lepas seluruh izin pada modul ${mod} untuk role ${r.name}`}
                                >
                                  {allChecked ? 'Lepas Semua' : 'Pilih Semua'}
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Granular CRUD Permissions in this module */}
                      {modulePerms.map((perm) => (
                        <tr key={perm.id} className="hover:bg-slate-50/70 transition-colors">
                          {/* Permission Title, Action Badge, and Code */}
                          <td className="px-4 py-3 sticky left-0 bg-white z-10 border-r border-slate-100 shadow-[1px_0_3px_rgba(0,0,0,0.03)]">
                            <div className="flex items-center justify-between gap-2">
                              <div className="space-y-0.5">
                                <p className="font-bold text-xs text-slate-900">{perm.name}</p>
                                <p className="text-[10px] text-slate-400 font-mono">{perm.code}</p>
                              </div>
                              <div className="shrink-0">{renderActionBadge(perm.action)}</div>
                            </div>
                            {perm.description && (
                              <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                                {perm.description}
                              </p>
                            )}
                          </td>

                          {/* Role Checkboxes */}
                          {sortedRoles.map((r) => {
                            const isSuperAdmin = r.slug === 'super_admin';
                            const isChecked = isSuperAdmin || (rolePermMap[r.id]?.includes(perm.id) ?? false);

                            return (
                              <td key={r.id} className="p-3 text-center align-middle border-r border-slate-100 last:border-r-0">
                                {isSuperAdmin ? (
                                  <div className="flex items-center justify-center text-emerald-600" title="Full Access Super Admin (Otomatis)">
                                    <Check className="w-4 h-4 stroke-[3]" />
                                  </div>
                                ) : (
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => handleTogglePermission(r.id, perm.id)}
                                    className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                                  />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AccessMatrixPage;

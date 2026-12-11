import React, { useState, useEffect } from 'react';
import { customerService } from '../../services/customerService';
import { Customer, MembershipTier } from '../../types';
import {
  Users,
  Plus,
  Edit2,
  Wallet,
  Coins,
  Sparkles,
  Phone,
  Mail,
  Search,
  FileText,
  Eye,
  Calendar,
  Clock,
  Award,
  Trash2,
  AlertCircle
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input, { Textarea } from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';
import { useAuth } from '../../hooks/useAuth';
import ImportExportButtons from '../../components/ui/ImportExportButtons';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';

// Helper to calculate duration since becoming a member
const formatMemberDuration = (createdAt?: string): { joinedDateStr: string; durationStr: string } => {
  if (!createdAt) {
    return { joinedDateStr: '-', durationStr: 'Baru Bergabung' };
  }

  const joinDate = new Date(createdAt);
  if (isNaN(joinDate.getTime())) {
    return { joinedDateStr: '-', durationStr: 'Baru Bergabung' };
  }

  const joinedDateStr = joinDate.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  const now = new Date();
  const diffTime = Math.abs(now.getTime() - joinDate.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 1) {
    return { joinedDateStr, durationStr: 'Hari ini' };
  } else if (diffDays < 30) {
    return { joinedDateStr, durationStr: `${diffDays} hari yang lalu` };
  }

  const diffMonths = Math.floor(diffDays / 30.4375);
  if (diffMonths < 12) {
    return { joinedDateStr, durationStr: `${diffMonths} bulan` };
  }

  const years = Math.floor(diffMonths / 12);
  const remainingMonths = diffMonths % 12;

  if (remainingMonths === 0) {
    return { joinedDateStr, durationStr: `${years} tahun` };
  }
  return { joinedDateStr, durationStr: `${years} thn ${remainingMonths} bln` };
};

// Phone validator for Indonesian 628 format
const validateIndonesianPhone = (phoneNumber: string): { isValid: boolean; message: string } => {
  const cleanPhone = phoneNumber.trim().replace(/[\s\-\(\)]/g, '');
  if (!cleanPhone) {
    // Nomor HP/WhatsApp tidak wajib: kosong dianggap valid.
    return { isValid: true, message: '' };
  }
  if (cleanPhone && !/^628[0-9]{8,12}$/.test(cleanPhone)) {
    return {
      isValid: false,
      message: 'Format nomor wajib diawali 628 (contoh: 6281234567890, 10-14 digit angka)'
    };
  }
  return { isValid: true, message: '' };
};

export const CustomersPage: React.FC = () => {
  const toast = useToast();
  const { hasAnyPermission } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [membershipTiers, setMembershipTiers] = useState<MembershipTier[]>([]);
  const [editingTier, setEditingTier] = useState<MembershipTier | null>(null);
  const [tierDiscount, setTierDiscount] = useState('');
  const [savingTier, setSavingTier] = useState(false);
  const canEditTiers = hasAnyPermission(['membership:update', 'membership:manage']);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Create / Edit Member Modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState<boolean>(false);
  const [editingCustId, setEditingCustId] = useState<string | null>(null);
  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [phoneError, setPhoneError] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [tierId, setTierId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Detail Modal
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [selectedCustDetail, setSelectedCustDetail] = useState<Customer | null>(null);

  // Top Up Deposit Modal
  const [isDepositModalOpen, setIsDepositModalOpen] = useState<boolean>(false);
  const [selectedCustForDeposit, setSelectedCustForDeposit] = useState<Customer | null>(null);
  const [topupAmount, setTopupAmount] = useState<number>(200000);

  // Confirmation Modals State
  const [isSaveCustConfirmOpen, setIsSaveCustConfirmOpen] = useState<boolean>(false);
  const [isDeleteCustConfirmOpen, setIsDeleteCustConfirmOpen] = useState<boolean>(false);
  const [deletingCust, setDeletingCust] = useState<Customer | null>(null);
  const [isTopupConfirmOpen, setIsTopupConfirmOpen] = useState<boolean>(false);

  const selectDiscountTier = (tier: MembershipTier) => {
    setEditingTier(tier);
    setTierDiscount(String(tier.discount_percentage));
  };

  const saveTierDiscount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingTier || !canEditTiers || savingTier) return;
    setSavingTier(true);
    try {
      const updated = await customerService.updateTierDiscount(editingTier.id, Number(tierDiscount));
      setMembershipTiers(tiers => tiers.map(tier => tier.id === updated.id ? updated : tier));
      setCustomers(list => list.map(customer =>
        customer.membership_tier_id === updated.id ? { ...customer, membership_tier: updated } : customer
      ));
      setEditingTier(null);
      toast.success('Diskon Tier Diperbarui', updated.name + ': ' + updated.discount_percentage + '%');
    } catch (error) {
      toast.error('Gagal Menyimpan Diskon', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setSavingTier(false);
    }
  };

  const loadCustomerData = async () => {
    try {
      const [custList, tierList] = await Promise.all([
        customerService.getCustomers(),
        customerService.getMembershipTiers(),
      ]);
      setCustomers(custList);
      setMembershipTiers(tierList);
      if (tierList.length > 0 && !tierId) {
        setTierId(tierList[0].id);
      }
    } catch (err: any) {
      toast.error('Gagal Memuat Member', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCustomerData();
  }, []);

  const handleOpenCreate = () => {
    setEditingCustId(null);
    setName('');
    setPhone('');
    setPhoneError('');
    setEmail('');
    setTierId(membershipTiers[0]?.id || '');
    setNotes('');
    setIsCustomerModalOpen(true);
  };

  const handleOpenEdit = (c: Customer) => {
    setEditingCustId(c.id);
    setName(c.name);
    setPhone(c.phone);
    setPhoneError('');
    setEmail(c.email || '');
    setTierId(c.membership_tier_id || membershipTiers[0]?.id || '');
    setNotes(c.notes || '');
    setIsCustomerModalOpen(true);
  };

  const handleOpenDetail = (c: Customer) => {
    setSelectedCustDetail(c);
    setIsDetailModalOpen(true);
  };

  const handlePhoneChange = (val: string) => {
    // Only allow numbers
    const clean = val.replace(/[^0-9]/g, '');
    setPhone(clean);
    if (clean) {
      const check = validateIndonesianPhone(clean);
      setPhoneError(check.isValid ? '' : check.message);
    } else {
      setPhoneError('');
    }
  };

  const handleFormSubmitCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Nama Wajib Diisi', 'Mohon isi nama lengkap member.');
      return;
    }

    const phoneCheck = validateIndonesianPhone(phone);
    if (!phoneCheck.isValid) {
      setPhoneError(phoneCheck.message);
      toast.error('Format Nomor HP Tidak Valid', phoneCheck.message);
      return;
    }

    setPhoneError('');
    setIsSaveCustConfirmOpen(true);
  };

  const executeSaveCustomer = async () => {
    setIsSubmitting(true);
    try {
      const cleanPhone = phone.trim();
      if (editingCustId) {
        await customerService.updateCustomer(editingCustId, {
          name: name.trim(),
          phone: cleanPhone,
          email: email.trim(),
          membership_tier_id: tierId,
          notes: notes.trim(),
        });
        toast.success('Member Diperbarui', `${name} berhasil disimpan.`);
      } else {
        await customerService.createCustomer({
          name: name.trim(),
          phone: cleanPhone,
          email: email.trim(),
          membership_tier_id: tierId,
          deposit_balance: 0,
          total_points: 0,
          total_spend: 0,
          notes: notes.trim(),
        });
        toast.success('Member Didaftarkan', `${name} berhasil menjadi member.`);
      }

      setIsSaveCustConfirmOpen(false);
      setIsCustomerModalOpen(false);
      loadCustomerData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Member', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptDeleteCustomer = (c: Customer) => {
    setDeletingCust(c);
    setIsDeleteCustConfirmOpen(true);
  };

  const executeDeleteCustomer = async () => {
    if (!deletingCust) return;
    try {
      await customerService.deleteCustomer(deletingCust.id);
      toast.success('Member Dihapus', `${deletingCust.name} telah dihapus.`);
      setIsDeleteCustConfirmOpen(false);
      setDeletingCust(null);
      loadCustomerData();
    } catch (err: any) {
      toast.error('Gagal Menghapus Member', err.message || 'Member tidak dapat dihapus.');
    }
  };

  const handleFormSubmitTopup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustForDeposit || topupAmount <= 0) return;
    setIsTopupConfirmOpen(true);
  };

  const executeTopupDeposit = async () => {
    if (!selectedCustForDeposit || topupAmount <= 0) return;
    setIsSubmitting(true);
    try {
      await customerService.topupDeposit(selectedCustForDeposit.id, topupAmount);
      toast.success('Top-Up Berhasil!', `Saldo deposit ${selectedCustForDeposit.name} bertambah Rp ${topupAmount.toLocaleString('id-ID')}.`);
      setIsTopupConfirmOpen(false);
      setIsDepositModalOpen(false);
      loadCustomerData();
    } catch (err: any) {
      toast.error('Gagal Top-Up Deposit', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.phone.includes(searchQuery)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Membership
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Data Member • Tier Membership • Durasi Keanggotaan • Detail Profil & Formula
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ImportExportButtons
            entity="members"
            canImport={hasAnyPermission(['customer:create', 'customer:update', 'customer:delete', 'customer:manage'])}
            onImported={loadCustomerData}
          />
          {canEditTiers && (
            <Button variant="outline" size="sm" disabled={membershipTiers.length === 0}
              leftIcon={<Edit2 className="h-4 w-4" />} onClick={() => selectDiscountTier(membershipTiers[0])}>
              Edit Diskon Tier
            </Button>
          )}
          <Button
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleOpenCreate}
            className="shadow-sm font-bold text-xs"
          >
            Registrasi Member Baru
          </Button>
        </div>
      </div>

      <Modal isOpen={!!editingTier} onClose={() => { if (!savingTier) setEditingTier(null); }}
        title="Edit Diskon Tier Membership" size="sm">
        <form onSubmit={saveTierDiscount} className="space-y-4">
          <label className="block space-y-1 text-sm font-medium">
            <span>Tier Membership</span>
            <select value={editingTier?.id ?? ''} disabled={savingTier}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              onChange={event => {
                const tier = membershipTiers.find(item => item.id === event.target.value);
                if (tier) selectDiscountTier(tier);
              }}>
              {membershipTiers.map(tier => (
                <option key={tier.id} value={tier.id}>{tier.name} · {tier.discount_percentage}%</option>
              ))}
            </select>
          </label>
          <Input label="Diskon (%)" type="number" min={0} max={100} step={0.01} required
            value={tierDiscount} disabled={savingTier} onChange={event => setTierDiscount(event.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={savingTier} onClick={() => setEditingTier(null)}>Batal</Button>
            <Button type="submit" isLoading={savingTier}>Simpan</Button>
          </div>
        </form>
      </Modal>

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari member berdasarkan nama..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* Customers Table (Ringkas: Nama, Tier, Lama Jadi Member, Aksi) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama Member</TableHead>
              <TableHead>Tier Membership</TableHead>
              <TableHead>Member Sejak</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8 text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                    <span>Memuat data member...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : filteredCustomers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8 text-slate-400 text-xs">
                  Tidak ada member ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              filteredCustomers.map((c) => {
                const { joinedDateStr, durationStr } = formatMemberDuration(c.created_at);
                return (
                  <TableRow key={c.id}>
                    {/* 1. Nama Member */}
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-100 to-brand-50 text-brand-800 font-extrabold flex items-center justify-center text-xs border border-brand-200 shadow-xs shrink-0">
                          {c.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <span className="font-bold text-xs text-slate-900 block">{c.name}</span>
                          <span className="text-[11px] text-slate-500 font-medium">
                            {c.notes ? 'Ada catatan formula' : 'Tanpa catatan khusus'}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    {/* 2. Tier Membership */}
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="brand" size="sm" className="font-bold">
                          {c.membership_tier?.name || 'Bronze Member'}
                        </Badge>
                        {c.membership_tier?.discount_percentage ? (
                          <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                            Diskon {c.membership_tier.discount_percentage}%
                          </span>
                        ) : null}
                      </div>
                    </TableCell>

                    {/* 3. Member Sejak Kapan (Berapa lama jadi member) */}
                    <TableCell>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1 text-xs font-bold text-slate-800">
                          <Clock className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                          <span>{durationStr}</span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Bergabung: {joinedDateStr}
                        </p>
                      </div>
                    </TableCell>

                    {/* 4. Kolom Aksi */}
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Tombol Khusus Detail */}
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Eye className="w-3.5 h-3.5 text-brand-700" />}
                          onClick={() => handleOpenDetail(c)}
                          className="text-xs py-1 border-brand-200 text-brand-800 hover:bg-brand-50 shadow-xs"
                        >
                          Detail
                        </Button>

                        {/* Tombol Edit */}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenEdit(c)}
                          className="text-xs text-slate-600 hover:bg-slate-100"
                        >
                          Edit
                        </Button>

                        {/* Tombol Hapus */}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handlePromptDeleteCustomer(c)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Hapus Member"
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

      {/* Modal Khusus Detail Member */}
      {selectedCustDetail && (
        <Modal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          title="Detail Profil Member"
          description={`Informasi lengkap, kontak, saldo, dan catatan riwayat perawatan untuk ${selectedCustDetail.name}`}
          size="md"
          footer={
            <div className="flex items-center justify-between w-full">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsDetailModalOpen(false);
                  handleOpenEdit(selectedCustDetail);
                }}
                leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                className="text-xs"
              >
                Edit Data
              </Button>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setIsDetailModalOpen(false)}
                className="text-xs font-semibold"
              >
                Tutup
              </Button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            {/* Profile Header Card */}
            <div className="p-4 bg-gradient-to-r from-brand-900 to-brand-950 rounded-2xl text-white flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-brand-200 border border-white/15 text-base font-black shrink-0">
                  {selectedCustDetail.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">{selectedCustDetail.name}</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-bold text-brand-200 border border-white/10">
                      {selectedCustDetail.membership_tier?.name || 'Bronze Member'}
                    </span>
                    <span className="text-[11px] text-brand-300">
                      • {formatMemberDuration(selectedCustDetail.created_at).durationStr}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Contact Information (Kontak: WhatsApp & Email) */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Informasi Kontak
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center gap-2.5 p-2 bg-white rounded-xl border border-slate-200">
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium">Nomor WhatsApp</span>
                    <span className="font-mono font-bold text-slate-800 text-xs">{selectedCustDetail.phone}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 p-2 bg-white rounded-xl border border-slate-200">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-400 block font-medium">Alamat Email</span>
                    <span className="font-medium text-slate-800 text-xs truncate block">
                      {selectedCustDetail.email || 'Tidak dicantumkan'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Stats: Saldo Deposit & Poin & Total Belanja */}
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/70">
                <span className="text-[10px] text-emerald-800 font-semibold block">Saldo Deposit</span>
                <span className="text-xs font-bold text-emerald-700 font-mono">
                  Rp {selectedCustDetail.deposit_balance.toLocaleString('id-ID')}
                </span>
              </div>

              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/70">
                <span className="text-[10px] text-amber-800 font-semibold block">Total Poin</span>
                <span className="text-xs font-bold text-amber-700 font-mono">
                  {selectedCustDetail.total_points} Poin
                </span>
              </div>

              <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-200/70">
                <span className="text-[10px] text-indigo-800 font-semibold block">Total Belanja</span>
                <span className="text-xs font-bold text-indigo-700 font-mono">
                  Rp {selectedCustDetail.total_spend.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            {/* Formula Cat Rambut & Catatan Perawatan */}
            <div className="p-3.5 bg-brand-50/50 rounded-2xl border border-brand-200/70 space-y-2">
              <div className="flex items-center gap-2 text-brand-900">
                <FileText className="w-4 h-4 text-brand-700 shrink-0" />
                <span className="font-bold text-xs">Formula Cat Rambut & Catatan Khusus</span>
              </div>
              <div className="p-3 bg-white rounded-xl border border-brand-100 text-slate-800 whitespace-pre-wrap leading-relaxed text-[11px]">
                {selectedCustDetail.notes ? (
                  selectedCustDetail.notes
                ) : (
                  <span className="text-slate-400 italic">Belum ada catatan formula atau alergi yang ditambahkan.</span>
                )}
              </div>
            </div>

            {/* Membership Registration Date */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 px-1">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Tanggal Terdaftar:</span>
                <span className="font-semibold text-slate-700">
                  {formatMemberDuration(selectedCustDetail.created_at).joinedDateStr}
                </span>
              </div>
              <span className="text-brand-700 font-medium">
                {formatMemberDuration(selectedCustDetail.created_at).durationStr}
              </span>
            </div>
          </div>
        </Modal>
      )}

      {/* Customer Form Modal (Create & Edit) */}
      <Modal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        title={editingCustId ? 'Ubah Data Member' : 'Registrasi Member Baru'}
        description="Pastikan data member dan nomor WhatsApp diawali format 628."
        size="md"
      >
        <form onSubmit={handleFormSubmitCustomer} className="space-y-4 text-xs">
          <Input
            label="Nama Lengkap *"
            placeholder="Contoh: Amanda Valerie"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Input
                label="Nomor WhatsApp (Opsional, format 628 bila diisi)"
                placeholder="6281234567890"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                error={phoneError}
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Contoh: <code className="text-brand-700 font-bold font-mono">6281234567890</code>
              </p>
            </div>

            <Input
              label="Email (Opsional)"
              placeholder="member@email.com"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Tier Membership</label>
            <SearchableInfiniteSelect
              placeholder="Pilih Tier Membership"
              searchPlaceholder="Cari tier membership..."
              options={membershipTiers.map((t) => ({
                value: t.id,
                label: t.name,
                subLabel: `Diskon ${t.discount_percentage}% • Poin x${t.point_multiplier}`,
                badge: `${t.discount_percentage}%`,
                avatarText: t.name.slice(0, 2).toUpperCase(),
              }))}
              value={tierId}
              onChange={(val) => setTierId(val || '')}
              multiple={false}
              clearable={false}
            />
          </div>

          <Textarea
            label="Formula Cat Rambut & Catatan Khusus"
            placeholder="Contoh: Majirel 7.11 + Oxydant 20vol (1:1.5), alergi alkohol..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
          />

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsCustomerModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Member
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Afirmasi Simpan / Ubah Member */}
      <ConfirmModal
        isOpen={isSaveCustConfirmOpen}
        onClose={() => setIsSaveCustConfirmOpen(false)}
        onConfirm={executeSaveCustomer}
        title={editingCustId ? 'Konfirmasi Perubahan Member' : 'Konfirmasi Registrasi Member'}
        message={`Apakah Anda yakin ingin ${editingCustId ? 'menyimpan perubahan data' : 'mendaftarkan member baru'} "${name}" (${phone})?`}
        confirmText={editingCustId ? 'Ya, Simpan Perubahan' : 'Ya, Daftarkan Member'}
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Hapus Member */}
      <ConfirmModal
        isOpen={isDeleteCustConfirmOpen}
        onClose={() => {
          setIsDeleteCustConfirmOpen(false);
          setDeletingCust(null);
        }}
        onConfirm={executeDeleteCustomer}
        title="Konfirmasi Hapus Member"
        message={`Apakah Anda yakin ingin menghapus data member "${deletingCust?.name}" (${deletingCust?.phone})? Data yang dihapus akan dialihkan ke arsip soft delete.`}
        confirmText="Ya, Hapus Member"
        variant="danger"
      />
    </div>
  );
};

export default CustomersPage;

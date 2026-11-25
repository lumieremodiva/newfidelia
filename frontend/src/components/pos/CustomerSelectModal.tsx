import React, { useState, useEffect } from 'react';
import { Customer, MembershipTier } from '../../types';
import {
  Search,
  UserPlus,
  Check,
  Sparkles,
  Phone,
  Mail,
  User,
  Users,
  ShieldCheck,
  AlertCircle,
  ArrowRight
} from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input, { Textarea } from '../ui/Input';
import Badge from '../ui/Badge';
import { customerService } from '../../services/customerService';
import { useToast } from '../../hooks/useToast';
import SearchableInfiniteSelect from '../ui/SearchableInfiniteSelect';

interface CustomerSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  customers: Customer[];
  membershipTiers: MembershipTier[];
  selectedCustomer?: Customer | null;
  guestCustomer?: { name: string; phone: string } | null;
  onSelectCustomer: (customer: Customer) => void;
  onSelectGuest: (guest: { name: string; phone: string }) => void;
  onCustomerCreated: (newCustomer: Customer) => void;
}

export const CustomerSelectModal: React.FC<CustomerSelectModalProps> = ({
  isOpen,
  onClose,
  customers,
  membershipTiers,
  selectedCustomer,
  guestCustomer,
  onSelectCustomer,
  onSelectGuest,
  onCustomerCreated,
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'GUEST' | 'SEARCH_MEMBER' | 'CREATE_MEMBER'>('GUEST');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Guest Form State (Wajib Nama & Nomor HP)
  const [guestName, setGuestName] = useState<string>('');
  const [guestPhone, setGuestPhone] = useState<string>('');

  // New Member Form State
  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [phoneError, setPhoneError] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [tierId, setTierId] = useState<string>(membershipTiers[0]?.id || '');
  const [initialDeposit, setInitialDeposit] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      if (selectedCustomer) {
        setActiveTab('SEARCH_MEMBER');
      } else if (guestCustomer && guestCustomer.name) {
        setGuestName(guestCustomer.name);
        setGuestPhone(guestCustomer.phone);
        setActiveTab('GUEST');
      } else {
        setActiveTab('GUEST');
        setGuestName('');
        setGuestPhone('');
      }
    }
  }, [isOpen, selectedCustomer, guestCustomer]);

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.phone.includes(searchQuery)
  );

  const handleGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) {
      toast.error('Nama Wajib Diisi', 'Mohon masukkan nama customer.');
      return;
    }
    if (!guestPhone.trim()) {
      toast.error('Nomor HP Wajib Diisi', 'Mohon masukkan nomor HP / WhatsApp customer.');
      return;
    }

    onSelectGuest({
      name: guestName.trim(),
      phone: guestPhone.trim(),
    });
    toast.success('Pelanggan Terpilih', `${guestName} (${guestPhone}) berhasil disimpan untuk transaksi ini.`);
    onClose();
  };

  const handlePhoneChange = (val: string) => {
    const clean = val.replace(/[^0-9]/g, '');
    setPhone(clean);
    if (clean) {
      if (!/^628[0-9]{8,12}$/.test(clean)) {
        setPhoneError('Nomor wajib diawali 628 (contoh: 6281234567890)');
      } else {
        setPhoneError('');
      }
    } else {
      setPhoneError('');
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Data Belum Lengkap', 'Nama member wajib diisi.');
      return;
    }

    const cleanPhone = phone.trim();
    if (!cleanPhone) {
      toast.error('Data Belum Lengkap', 'Nomor WhatsApp wajib diisi.');
      return;
    }

    if (!/^628[0-9]{8,12}$/.test(cleanPhone)) {
      setPhoneError('Format nomor wajib diawali 628 (contoh: 6281234567890)');
      toast.error('Format Nomor HP Tidak Valid', 'Nomor WhatsApp wajib diawali 628 (contoh: 6281234567890).');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await customerService.createCustomer({
        name: name.trim(),
        phone: cleanPhone,
        email: email.trim(),
        membership_tier_id: tierId,
        deposit_balance: initialDeposit,
        total_points: 0,
        total_spend: 0,
        notes: notes.trim(),
      });

      toast.success('Member Terdaftar!', `${created.name} berhasil ditambahkan sebagai member.`);
      onCustomerCreated(created);
      onSelectCustomer(created);
      onClose();
    } catch (err: any) {
      toast.error('Gagal Mendaftarkan Pelanggan', err.message || 'Terjadi kesalahan');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Data Pelanggan / Customer Transaksi"
      description="Kasir wajib mengisi nama dan nomor HP customer (Non-Member atau Member terdaftar)."
      size="md"
    >
      <div className="space-y-4 text-xs">
        {/* Navigation Tabs */}
        <div className="flex bg-slate-100 p-1 rounded-xl gap-1 border border-slate-200/80">
          <button
            type="button"
            onClick={() => setActiveTab('GUEST')}
            className={`flex-1 py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'GUEST'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Non-Member (Guest) *</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('SEARCH_MEMBER')}
            className={`flex-1 py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'SEARCH_MEMBER'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Cari Member ({customers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('CREATE_MEMBER')}
            className={`flex-1 py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'CREATE_MEMBER'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Daftar Member</span>
          </button>
        </div>

        {/* TAB 1: Non-Member Guest (Wajib Nama & Nomor HP) */}
        {activeTab === 'GUEST' && (
          <form onSubmit={handleGuestSubmit} className="space-y-3.5">
            <div className="p-3 bg-brand-50/70 border border-brand-100 rounded-xl text-brand-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                Pelanggan yang tidak membuat member <strong>tetap wajib</strong> memberikan nama lengkap dan nomor HP aktif untuk pencatatan riwayat transaksi kasir.
              </p>
            </div>

            <Input
              label="Nama Lengkap Customer *"
              placeholder="Contoh: Bpk. Hendra Wijaya / Ibu Ratna"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              required
              autoFocus
            />

            <Input
              label="Nomor HP / WhatsApp Aktif *"
              placeholder="Contoh: 081234567890"
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              required
            />

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                leftIcon={<Check className="w-4 h-4" />}
                className="font-bold shadow-md shadow-brand-600/20"
              >
                Gunakan Data Customer Ini
              </Button>
            </div>
          </form>
        )}

        {/* TAB 2: Search Existing Member */}
        {activeTab === 'SEARCH_MEMBER' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Ketik nama atau nomor HP member..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900"
                autoFocus
              />
            </div>

            {/* Customer list */}
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1 divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  Tidak ada member yang cocok dengan "{searchQuery}".
                </div>
              ) : (
                filteredCustomers.map((cust) => {
                  const isSelected = selectedCustomer?.id === cust.id;
                  return (
                    <div
                      key={cust.id}
                      onClick={() => {
                        onSelectCustomer(cust);
                        toast.success('Member Terpilih', `${cust.name} (${cust.membership_tier?.name || 'General'}) berhasil dipilih.`);
                        onClose();
                      }}
                      className={`pt-2 p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? 'bg-brand-50 border-brand-500 ring-1 ring-brand-500'
                          : 'hover:bg-slate-50 border-transparent hover:border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xs shrink-0">
                          {cust.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-slate-900">{cust.name}</h4>
                            {cust.membership_tier && (
                              <Badge variant="brand" size="sm">
                                {cust.membership_tier.name}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {cust.phone} • Deposit: Rp {cust.deposit_balance.toLocaleString('id-ID')} • {cust.total_points} Poin
                          </p>
                        </div>
                      </div>

                      <Button size="sm" variant={isSelected ? 'primary' : 'ghost'} className="text-xs">
                        {isSelected ? 'Terpilih' : 'Pilih'}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: Register New Member */}
        {activeTab === 'CREATE_MEMBER' && (
          <form onSubmit={handleCreateCustomer} className="space-y-3">
            <Input
              label="Nama Lengkap Pelanggan *"
              placeholder="Contoh: Jessica Valerie"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Nomor WhatsApp (Wajib 628) *"
                placeholder="6281234567890"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                error={phoneError}
                required
              />
              <Input
                label="Email (Opsional)"
                placeholder="member@email.com"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tier Membership
                </label>
                <SearchableInfiniteSelect
                  placeholder="Pilih Tier"
                  searchPlaceholder="Cari tier..."
                  options={membershipTiers.map((t) => ({
                    value: t.id,
                    label: `${t.name} (Diskon ${t.discount_percentage}%)`,
                    badge: `${t.discount_percentage}%`,
                    avatarText: t.name.slice(0, 2).toUpperCase(),
                  }))}
                  value={tierId}
                  onChange={(val) => setTierId(val || '')}
                  multiple={false}
                  clearable={false}
                />
              </div>

              <Input
                label="Deposit Awal (Rp)"
                type="number"
                value={initialDeposit}
                onChange={(e) => setInitialDeposit(Number(e.target.value))}
              />
            </div>

            <Textarea
              label="Catatan Preferensi / Formula Cat Rambut"
              placeholder="Contoh: Alergi bleaching kuat, formula warna 7.11 cool ash..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveTab('GUEST')}
                disabled={isSubmitting}
              >
                Kembali
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={isSubmitting}
                leftIcon={<Check className="w-4 h-4" />}
              >
                Simpan & Pilih Member
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};

export default CustomerSelectModal;

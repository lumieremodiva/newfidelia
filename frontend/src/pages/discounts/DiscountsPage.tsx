import React, { useState, useEffect } from 'react';
import { discountService } from '../../services/discountService';
import { serviceService } from '../../services/serviceService';
import { inventoryService } from '../../services/inventoryService';
import { customerService } from '../../services/customerService';
import {
  DiscountRule,
  DiscountScope,
  DiscountType,
  Service,
  Product,
  MembershipTier,
} from '../../types';
import {
  Percent,
  Plus,
  Edit2,
  Trash2,
  Clock,
  Calendar,
  Sparkles,
  CheckCircle,
  Tag,
  Users,
  Search
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { DateRangePicker, DateRange } from '../../components/ui/DateRangePicker';
import { useToast } from '../../hooks/useToast';

export const DiscountsPage: React.FC = () => {
  const toast = useToast();
  const [discounts, setDiscounts] = useState<DiscountRule[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tiers, setTiers] = useState<MembershipTier[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Discount Rule Form Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState<string>('');
  const [scope, setScope] = useState<DiscountScope>('SPECIFIC_ITEMS');
  const [discountType, setDiscountType] = useState<DiscountType>('PERCENT');
  const [discountValue, setDiscountValue] = useState<number>(20);
  const [minOrder, setMinOrder] = useState<number>(100000);
  const [maxDiscount, setMaxDiscount] = useState<number | undefined>(50000);
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState<string>('2026-12-31');
  const [allDay, setAllDay] = useState(true);
  const [itemSearch, setItemSearch] = useState('');
  const [startTime, setStartTime] = useState<string>('11:00');
  const [endTime, setEndTime] = useState<string>('15:00');
  const [selectedDays, setSelectedDays] = useState<string[]>(['1', '2', '3', '4']); // Mon-Thu
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [selectedTierIds, setSelectedTierIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Confirmation Modals State
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState<boolean>(false);
  const [deletingDiscount, setDeletingDiscount] = useState<DiscountRule | null>(null);

  const loadDiscountData = async () => {
    try {
      const [discList, srvList, prodList, tierList] = await Promise.all([
        discountService.getDiscounts(),
        serviceService.getServices(),
        inventoryService.getProducts('RETAIL'),
        customerService.getMembershipTiers(),
      ]);
      setDiscounts(discList);
      setServices(srvList);
      setProducts(prodList);
      setTiers(tierList);
    } catch (err: any) {
      toast.error('Gagal Memuat Diskon', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDiscountData();
  }, []);

  const handleOpenCreate = () => {
    setEditingId(null);
    setName('Promo Spesial Baru');
    setScope('SPECIFIC_ITEMS');
    setDiscountType('PERCENT');
    setDiscountValue(20);
    setMinOrder(100000);
    setMaxDiscount(50000);
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate('2026-12-31');
    setAllDay(true);
    setItemSearch('');
    setStartTime('11:00');
    setEndTime('15:00');
    setSelectedDays(['1', '2', '3', '4']);
    setSelectedItemIds([]);
    setSelectedTierIds([]);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (disc: DiscountRule) => {
    setEditingId(disc.id);
    setName(disc.name);
    setScope(disc.scope);
    setDiscountType(disc.discount_type);
    setDiscountValue(disc.discount_value);
    setMinOrder(disc.min_order_amount || 0);
    setMaxDiscount(disc.max_discount_amount || 50000);
    setStartDate(disc.start_date || new Date().toISOString().slice(0, 10));
    setEndDate(disc.end_date || '2026-12-31');
    setAllDay(!disc.start_time || !disc.end_time);
    setItemSearch('');
    setStartTime(disc.start_time?.slice(0, 5) || '11:00');
    setEndTime(disc.end_time?.slice(0, 5) || '15:00');
    setSelectedDays(disc.applicable_days ? disc.applicable_days.split(',') : ['1', '2', '3', '4', '5', '6', '7']);
    setSelectedItemIds(disc.target_items?.map((t) => t.item_id) || []);
    setSelectedTierIds(disc.membership_tier_ids ?? []);
    setIsModalOpen(true);
  };

  const formatDateDMY = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const cleanStr = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.split(' ')[0];
      const parts = cleanStr.split('-');
      if (parts.length === 3) {
        const y = parts[0];
        const m = parts[1].padStart(2, '0');
        const d = parts[2].padStart(2, '0');
        return `${d}/${m}/${y}`;
      }
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return dateStr;
    }
  };

  const executeSaveDiscount = async () => {
    if (!name) {
      toast.error('Nama Promo Wajib Diisi');
      return;
    }

    setIsSubmitting(true);
    try {
      const targetItems = scope === 'SPECIFIC_ITEMS'
        ? selectedItemIds.map(id => {
            const item = catalogItems.find(candidate => candidate.id === id);
            const previous = discounts.find(discount => discount.id === editingId)?.target_items?.find(target => target.item_id === id);
            return {
              item_type: item?.type ?? previous?.item_type ?? 'PRODUCT',
              item_id: id,
              item_name: item?.name ?? previous?.item_name ?? 'Item',
            };
          })
        : [];

      const payload: Omit<DiscountRule, 'id' | 'created_at'> = {
        name,
        scope,
        discount_type: discountType,
        discount_value: discountValue,
        min_order_amount: minOrder,
        max_discount_amount: discountType === 'PERCENT' ? maxDiscount : null,
        start_date: startDate,
        end_date: endDate,
        start_time: allDay ? null : `${startTime}:00`,
        end_time: allDay ? null : `${endTime}:00`,
        applicable_days: selectedDays.join(','),
        is_active: true,
        target_items: targetItems,
        membership_tier_ids: selectedTierIds,
      };

      if (editingId) {
        await discountService.updateDiscount(editingId, payload);
        toast.success('Promo Diperbarui', `${name} berhasil diubah.`);
      } else {
        await discountService.createDiscount(payload);
        toast.success('Promo Dibuat', `${name} siap digunakan di kasir.`);
      }

      setIsSaveConfirmOpen(false);
      setIsModalOpen(false);
      loadDiscountData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Diskon', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFormSubmitDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Data Belum Lengkap', 'Nama promo wajib diisi.');
      return;
    }
    if (!allDay && (!startTime || !endTime || startTime >= endTime)) {
      toast.error('Jam Berlaku Tidak Valid', 'Jam selesai harus setelah jam mulai.');
      return;
    }
    if (scope === 'SPECIFIC_ITEMS' && selectedItemIds.length === 0) {
      toast.error('Pilih minimal satu layanan atau produk.');
      return;
    }
    setIsSaveConfirmOpen(true);
  };

  const handlePromptDeleteDiscount = (disc: DiscountRule) => {
    setDeletingDiscount(disc);
    setIsDeleteConfirmOpen(true);
  };

  const executeDeleteDiscount = async () => {
    if (!deletingDiscount) return;
    try {
      await discountService.deleteDiscount(deletingDiscount.id);
      toast.success('Diskon Dihapus', `Promo ${deletingDiscount.name} telah dihapus.`);
      setIsDeleteConfirmOpen(false);
      setDeletingDiscount(null);
      loadDiscountData();
    } catch (err: any) {
      toast.error('Gagal Menghapus Diskon', err.message || 'Diskon tidak dapat dihapus.');
    }
  };

  const handleToggleDay = (dayKey: string) => {
    if (selectedDays.includes(dayKey)) {
      setSelectedDays(selectedDays.filter((d) => d !== dayKey));
    } else {
      setSelectedDays([...selectedDays, dayKey]);
    }
  };

  const handleToggleItem = (itemId: string) => {
    if (selectedItemIds.includes(itemId)) {
      setSelectedItemIds(selectedItemIds.filter((id) => id !== itemId));
    } else {
      setSelectedItemIds([...selectedItemIds, itemId]);
    }
  };

  const catalogItems = [
    ...services.map(service => ({ id: service.id, name: service.name, sku: '', type: 'SERVICE' as const, price: service.price })),
    ...products.map(product => ({ id: product.id, name: product.name, sku: product.sku, type: 'PRODUCT' as const, price: product.sell_price })),
  ];
  const itemQuery = itemSearch.trim().toLocaleLowerCase('id-ID');
  const matchingItems = catalogItems.filter(item =>
    item.name.toLocaleLowerCase('id-ID').includes(itemQuery) ||
    item.sku?.toLocaleLowerCase('id-ID').includes(itemQuery)
  );

  const dayLabels = [
    { key: '1', label: 'Sen' },
    { key: '2', label: 'Sel' },
    { key: '3', label: 'Rab' },
    { key: '4', label: 'Kam' },
    { key: '5', label: 'Jum' },
    { key: '6', label: 'Sab' },
    { key: '7', label: 'Min' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Dynamic Discount Builder
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Happy Hour • Scope Target (All / Specific / Total Bill) • Tier Membership • Plafon Diskon Maksimal
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={handleOpenCreate}
          className="shadow-sm font-bold text-xs"
        >
          Buat Aturan Promo Baru
        </Button>
      </div>

      {/* Discount Rules Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama Promo</TableHead>
              <TableHead>Scope Diskon</TableHead>
              <TableHead>Besaran Diskon</TableHead>
              <TableHead>Min. Belanja & Cap</TableHead>
              <TableHead>Periode Aktif</TableHead>
              <TableHead>Jam & Hari</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {discounts.map((disc) => (
              <TableRow key={disc.id}>
                <TableCell>
                  <span className="font-bold text-xs text-slate-900">{disc.name}</span>
                  {disc.target_items && disc.target_items.length > 0 && (
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Target: {disc.target_items.map((t) => t.item_name).join(', ')}
                    </p>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="brand" size="sm">
                    {disc.scope}
                  </Badge>
                </TableCell>
                <TableCell className="font-mono font-bold text-xs text-emerald-600">
                  {disc.discount_type === 'PERCENT'
                    ? `${disc.discount_value}%`
                    : `Rp ${disc.discount_value.toLocaleString('id-ID')}`}
                </TableCell>
                <TableCell className="text-xs">
                  <p>Min: Rp {(disc.min_order_amount || 0).toLocaleString('id-ID')}</p>
                  {disc.max_discount_amount && (
                    <p className="text-[10px] text-slate-500 font-mono">
                      Max Cap: Rp {disc.max_discount_amount.toLocaleString('id-ID')}
                    </p>
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {formatDateDMY(disc.start_date)} - {formatDateDMY(disc.end_date)}
                </TableCell>
                <TableCell className="text-xs">
                  {disc.start_time && disc.end_time ? (
                    <span className="font-semibold text-brand-700">
                      {disc.start_time.slice(0, 5)} - {disc.end_time?.slice(0, 5)}
                    </span>
                  ) : (
                    <span className="text-slate-500">Sepanjang Hari</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={disc.is_active ? 'success' : 'default'} size="sm">
                    {disc.is_active ? 'AKTIF' : 'NON-AKTIF'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => handleOpenEdit(disc)}
                      className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-lg transition-colors"
                      title="Ubah Diskon"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handlePromptDeleteDiscount(disc)}
                      className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors"
                      title="Hapus Diskon"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Create / Edit Discount Rule Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingId ? 'Ubah Aturan Promo Diskon' : 'Buat Promo Diskon Dinamis Baru'}
        size="lg"
        overflowVisible={true}
      >
        <form onSubmit={handleFormSubmitDiscount} className="space-y-4">
          <Input
            label="Nama Promo Diskon *"
            placeholder="Contoh: Happy Hour Treatment Siang Hari"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Target Diskon (Scope)</label>
              <SearchableInfiniteSelect
                options={[
                  { value: 'SPECIFIC_ITEMS', label: 'Item & Layanan Tertentu', badge: 'ITEM' },
                  { value: 'ALL_ITEMS', label: 'Seluruh Katalog Layanan & Produk', badge: 'ALL' },
                  { value: 'TOTAL_BILL', label: 'Potongan Total Tagihan Akhir (Bill)', badge: 'BILL' },
                ]}
                value={scope}
                onChange={(val) => setScope((val || 'SPECIFIC_ITEMS') as DiscountScope)}
                multiple={false}
                clearable={false}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tipe Pemotongan</label>
              <SearchableInfiniteSelect
                options={[
                  { value: 'PERCENT', label: 'Persentase (%)', badge: '%' },
                  { value: 'FIXED_AMOUNT', label: 'Nominal Potongan (Rp)', badge: 'Rp' },
                ]}
                value={discountType}
                onChange={(val) => setDiscountType((val || 'PERCENT') as DiscountType)}
                multiple={false}
                clearable={false}
              />
            </div>
          </div>

          <Input
            label={discountType === 'PERCENT' ? 'Nilai Persen (%)' : 'Nominal Potongan (Rp)'}
            type="number"
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Minimal Belanja (Rp)"
              type="number"
              value={minOrder}
              onChange={(e) => setMinOrder(Number(e.target.value))}
            />
            {discountType === 'PERCENT' && (
              <Input
                label="Plafon Diskon Maksimal / Max Cap (Rp)"
                type="number"
                value={maxDiscount || 0}
                onChange={(e) => setMaxDiscount(Number(e.target.value))}
                helperText="Mencegah diskon membengkak pada transaksi besar"
              />
            )}
          </div>

          {/* Date & Happy Hour Range */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-800">Periode & Jam Berlaku (Happy Hour)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">Rentang Tanggal Promo *</label>
                <DateRangePicker
                  value={{ startDate, endDate }}
                  onChange={(r) => {
                    setStartDate(r.startDate);
                    setEndDate(r.endDate);
                  }}
                  align="left"
                  placeholder="Pilih rentang promo"
                />
              </div>
              <fieldset className="space-y-2">
                <legend className="mb-1 text-xs font-bold text-slate-700">Jam Berlaku (WIB)</legend>
                <div className="flex flex-wrap gap-3 text-xs text-slate-700">
                  <label className="flex items-center gap-1.5">
                    <input type="radio" name="discount-hours" checked={allDay} onChange={() => setAllDay(true)} />
                    All day
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="radio" name="discount-hours" checked={!allDay} onChange={() => setAllDay(false)} />
                    Atur jam
                  </label>
                </div>
                {!allDay && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input label="Jam Mulai" type="time" value={startTime} onChange={e => setStartTime(e.target.value)} required />
                    <Input label="Jam Selesai" type="time" value={endTime} onChange={e => setEndTime(e.target.value)} required />
                  </div>
                )}
              </fieldset>
            </div>

            {/* Applicable Days Selector */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">Hari Berlaku Promo</label>
              <div className="flex gap-2">
                {dayLabels.map((day) => {
                  const isSelected = selectedDays.includes(day.key);
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => handleToggleDay(day.key)}
                      className={`w-9 h-9 rounded-lg font-bold text-xs transition-colors ${
                        isSelected
                          ? 'bg-brand-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <legend className="px-1 text-xs font-bold text-slate-700">Pelanggan yang bisa memakai promo</legend>
            <p className="text-xs text-slate-600">
              Kosongkan pilihan tier agar promo berlaku untuk member dan non-member.
            </p>
            <div className="flex flex-wrap gap-3">
              {tiers.map(tier => (
                <label key={tier.id} className="flex items-center gap-1.5 text-xs text-slate-700">
                  <input type="checkbox" checked={selectedTierIds.includes(tier.id)} onChange={event => {
                    const checked = event.target.checked;
                    setSelectedTierIds(ids => checked ? [...ids, tier.id] : ids.filter(id => id !== tier.id));
                  }} />
                  {tier.name}
                </label>
              ))}
            </div>
            {selectedTierIds.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedTierIds([])}>
                Berlaku untuk semua pelanggan
              </Button>
            )}
          </fieldset>

          {/* Specific Item Checkbox Selector */}
          {scope === 'SPECIFIC_ITEMS' && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <h4 className="font-bold text-slate-800">Pilih Item Layanan / Produk Tertentu:</h4>
              <Input
                aria-label="Cari layanan atau produk"
                placeholder="Cari nama layanan, produk, atau SKU"
                value={itemSearch}
                onChange={event => setItemSearch(event.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
              <p className="text-xs text-slate-500">{selectedItemIds.length} item dipilih</p>
              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {matchingItems.map(item => (
                  <label key={item.id} className="flex items-center gap-2 text-xs text-slate-800 p-1.5 rounded hover:bg-slate-100 cursor-pointer">
                    <input type="checkbox" className="rounded accent-brand-600"
                      checked={selectedItemIds.includes(item.id)} onChange={() => handleToggleItem(item.id)} />
                    <span>{item.name} ({item.type === 'SERVICE' ? 'Layanan' : 'Produk'} · Rp {item.price.toLocaleString('id-ID')})</span>
                  </label>
                ))}
                {matchingItems.length === 0 && <p className="p-1.5 text-xs text-slate-500">Tidak ada layanan atau produk yang cocok.</p>}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Aturan Promo
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Afirmasi Simpan / Ubah Aturan Diskon */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={executeSaveDiscount}
        title={editingId ? 'Konfirmasi Perubahan Promo' : 'Konfirmasi Pembuatan Promo'}
        message={`Apakah Anda yakin ingin ${editingId ? 'menyimpan perubahan pada' : 'menerbitkan'} aturan diskon "${name}"?`}
        confirmText={editingId ? 'Ya, Simpan Perubahan' : 'Ya, Terbitkan Promo'}
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Hapus Aturan Diskon */}
      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => {
          setIsDeleteConfirmOpen(false);
          setDeletingDiscount(null);
        }}
        onConfirm={executeDeleteDiscount}
        title="Konfirmasi Hapus Promo Diskon"
        message={`Apakah Anda yakin ingin menghapus aturan promo "${deletingDiscount?.name}"? Data yang dihapus akan dialihkan ke arsip soft delete.`}
        confirmText="Ya, Hapus Promo"
        variant="danger"
      />
    </div>
  );
};

export default DiscountsPage;

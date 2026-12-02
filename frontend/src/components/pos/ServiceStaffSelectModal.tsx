import React, { useState, useMemo, useEffect } from 'react';
import { Product, Service, ServiceStockUsage, StylistSummary } from '../../types';
import {
  Scissors,
  User,
  Users,
  Search,
  CheckCircle2,
  Sparkles,
  Sliders,
  Clock,
  Check,
  AlertCircle,
  Plus,
  Package,
  Trash2
} from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import SearchableInfiniteSelect from '../ui/SearchableInfiniteSelect';

interface ServiceStaffSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  service: Service | null;
  employees: StylistSummary[];
  products: Product[];
  onConfirm: (
    service: Service,
    primaryStaff: { id: string; name: string },
    assistantStaff?: { id: string; name: string } | null,
    splitRatio?: number,
    stockUsage?: ServiceStockUsage[]
  ) => void;
}

export const ServiceStaffSelectModal: React.FC<ServiceStaffSelectModalProps> = ({
  isOpen,
  onClose,
  service,
  employees,
  products,
  onConfirm,
}) => {
  const [stockRows, setStockRows] = useState<{ product: Product; quantity: string }[]>([]);
  const stockOptions = products
    .filter(product => product.stock_qty > 0 && !stockRows.some(row => row.product.id === product.id))
    .map(product => ({
      value: product.id,
      label: product.name,
      subLabel: `${product.sku} · Stok ${product.stock_qty.toLocaleString('id-ID')} ${product.unit}`,
    }));
  const validStockRows = stockRows.every(row => {
    const quantity = Number(row.quantity);
    const cents = quantity * 100;
    return quantity >= 0.01 && quantity <= row.product.stock_qty && Math.abs(cents - Math.round(cents)) < 0.000001;
  });

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPrimaryStaffId, setSelectedPrimaryStaffId] = useState<string>('');
  const [includeAssistant, setIncludeAssistant] = useState<boolean>(false);
  const [selectedAssistantStaffId, setSelectedAssistantStaffId] = useState<string>('');
  const [splitRatio, setSplitRatio] = useState<number>(70); // 70% primary, 30% assistant

  // Reset or preselect when service opens
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setStockRows([]);
      setIncludeAssistant(false);
      setSelectedAssistantStaffId('');
      setSplitRatio(70);

      // Default select the first active employee if available
      if (employees.length > 0) {
        setSelectedPrimaryStaffId(employees[0].id);
      } else {
        setSelectedPrimaryStaffId('');
      }
    }
  }, [isOpen, service, employees]);

  // Filtered employees for primary stylist search
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        (emp.job_title && emp.job_title.toLowerCase().includes(q))
      );
    });
  }, [employees, searchQuery]);

  const selectedPrimaryStaff = useMemo(() => {
    return employees.find((e) => e.id === selectedPrimaryStaffId) || null;
  }, [employees, selectedPrimaryStaffId]);

  const availableAssistants = useMemo(() => {
    return employees.filter((e) => e.id !== selectedPrimaryStaffId);
  }, [employees, selectedPrimaryStaffId]);

  const selectedAssistantStaff = useMemo(() => {
    if (!includeAssistant) return null;
    return employees.find((e) => e.id === selectedAssistantStaffId) || null;
  }, [employees, includeAssistant, selectedAssistantStaffId]);

  const assistantSelectOptions = useMemo(() => {
    return [
      { value: '', label: '-- Pilih Asisten Stylist / Capster --' },
      ...availableAssistants.map((emp) => ({
        value: emp.id,
        label: emp.name,
        subLabel: emp.job_title,
        badge: emp.job_title,
        avatarText: emp.name.slice(0, 2).toUpperCase(),
      })),
    ];
  }, [availableAssistants]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!service || !selectedPrimaryStaff || !validStockRows) return;

    onConfirm(
      service,
      { id: selectedPrimaryStaff.id, name: selectedPrimaryStaff.name },
      includeAssistant && selectedAssistantStaff
        ? { id: selectedAssistantStaff.id, name: selectedAssistantStaff.name }
        : null,
      splitRatio,
      stockRows.map(({ product, quantity }) => ({
        product_id: product.id,
        name: product.name,
        unit: product.unit,
        quantity: Number(quantity),
      }))
    );
    onClose();
  };

  if (!service) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Pilih Pelaksana Layanan (Stylist)"
      description="Wajib memilih minimal 1 stylist yang mengerjakan layanan ini."
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            {selectedPrimaryStaff ? (
              <span className="flex items-center gap-1 text-emerald-600 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Stylist: <strong>{selectedPrimaryStaff.name}</strong>
                {includeAssistant && selectedAssistantStaff && (
                  <> + Asisten: <strong>{selectedAssistantStaff.name}</strong></>
                )}
              </span>
            ) : (
              <span className="flex items-center gap-1 text-rose-500 font-semibold">
                <AlertCircle className="w-4 h-4" />
                Pilih minimal 1 stylist pelaksana
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="text-xs">
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleSubmit}
              disabled={!selectedPrimaryStaff || !validStockRows}
              leftIcon={<Plus className="w-4 h-4" />}
              className="text-xs font-bold shadow-md shadow-brand-700/20"
            >
              Tambahkan ke Keranjang
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Service Header Info Card */}
        <div className="p-3.5 bg-gradient-to-r from-brand-900 to-brand-950 text-white rounded-2xl flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-brand-200 border border-white/10 shrink-0">
              <Scissors className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-500/30 text-brand-200 uppercase tracking-wider">
                  {(service as any).category || 'SERVICE'}
                </span>
                <span className="text-[11px] text-brand-200/80 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {service.duration_minutes} Menit
                </span>
              </div>
              <h3 className="font-extrabold text-sm text-white mt-0.5">{service.name}</h3>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] text-brand-200 uppercase block font-medium">Harga Layanan</span>
            <span className="text-base font-black text-white font-mono">
              Rp {service.price.toLocaleString('id-ID')}
            </span>
          </div>
        </div>

        {/* Section 1: Primary Stylist Selection */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
              <User className="w-4 h-4 text-brand-600" />
              <span>1. Stylist Utama / Pelaksana Layanan <span className="text-rose-500">* (Wajib)</span></span>
            </label>
            <span className="text-[11px] text-slate-400">
              Total {employees.length} staf aktif
            </span>
          </div>

          {/* Quick Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama stylist atau jabatan staf..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 text-slate-800"
            />
          </div>

          {/* Stylists Card Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
            {filteredEmployees.length > 0 ? (
              filteredEmployees.map((emp) => {
                const isSelected = selectedPrimaryStaffId === emp.id;
                return (
                  <div
                    key={emp.id}
                    onClick={() => {
                      setSelectedPrimaryStaffId(emp.id);
                      if (selectedAssistantStaffId === emp.id) {
                        setSelectedAssistantStaffId('');
                      }
                    }}
                    className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'bg-brand-50/80 border-brand-500 ring-1 ring-brand-500 shadow-sm'
                        : 'bg-white border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isSelected
                            ? 'bg-brand-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {emp.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="truncate">
                        <p className="font-bold text-slate-900 truncate text-xs">{emp.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">{emp.job_title || 'Stylist'}</p>
                      </div>
                    </div>

                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                        isSelected
                          ? 'bg-brand-600 border-brand-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="col-span-2 py-6 text-center text-slate-400 bg-slate-50 rounded-xl">
                <p className="text-xs">Tidak ada karyawan yang sesuai dengan kata kunci.</p>
              </div>
            )}
          </div>
        </div>

        {/* Section 2: Optional Assistant / Capster */}
        <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAssistant}
                onChange={(e) => {
                  setIncludeAssistant(e.target.checked);
                  if (e.target.checked && availableAssistants.length > 0 && !selectedAssistantStaffId) {
                    setSelectedAssistantStaffId(availableAssistants[0].id);
                  }
                }}
                className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 cursor-pointer"
              />
              <div className="flex items-center gap-1.5 font-bold text-slate-800 text-xs">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>2. Tambahkan Asisten Stylist / Capster (Opsional)</span>
              </div>
            </label>
          </div>

          {includeAssistant && (
            <div className="space-y-3 pt-2 border-t border-slate-200/60 animate-fadeIn">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Pilih Asisten / Capster:
                </label>
                <SearchableInfiniteSelect
                  placeholder="-- Pilih Asisten Stylist --"
                  searchPlaceholder="Cari nama asisten..."
                  options={assistantSelectOptions}
                  value={selectedAssistantStaffId}
                  onChange={(val) => setSelectedAssistantStaffId(val || '')}
                  multiple={false}
                  size="sm"
                />
              </div>
            </div>
          )}
        </div>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
          <h3 className="flex items-center gap-1.5 font-bold text-slate-800">
            <Package className="h-4 w-4 text-brand-600" />
            3. Penggunaan Stok Barang (Opsional)
          </h3>
          <p className="text-slate-600">Isi jumlah tambahan per layanan, di luar bahan yang sudah tercatat di resep.</p>
          {stockOptions.length > 0 && (
            <SearchableInfiniteSelect
              placeholder="Pilih barang yang digunakan"
              searchPlaceholder="Cari nama barang..."
              options={stockOptions}
              value=""
              onChange={id => {
                const product = products.find(item => item.id === id);
                if (product) setStockRows(rows => [...rows, { product, quantity: '' }]);
              }}
              multiple={false}
              size="sm"
            />
          )}
          {stockOptions.length === 0 && stockRows.length === 0 && (
            <p className="text-slate-500">Tidak ada barang dengan stok tersedia.</p>
          )}
          {stockRows.map(({ product, quantity }) => (
            <div key={product.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-800">{product.name}</p>
                <p className="text-slate-500">Stok {product.stock_qty.toLocaleString('id-ID')} {product.unit}</p>
              </div>
              <div className="w-28">
                <Input id={`stock-usage-${product.id}`} aria-label={`Jumlah ${product.name} dalam ${product.unit}`}
                  type="number" inputMode="decimal" min="0.01" step="0.01" max={product.stock_qty}
                  placeholder={product.unit} value={quantity} onChange={event => {
                    const value = event.target.value;
                    setStockRows(rows => rows.map(row => row.product.id === product.id ? { ...row, quantity: value } : row));
                  }} />
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label={`Hapus ${product.name}`}
                onClick={() => setStockRows(rows => rows.filter(row => row.product.id !== product.id))}>
                <Trash2 className="h-4 w-4 text-rose-600" />
              </Button>
            </div>
          ))}
          {!validStockRows && <p className="text-rose-600">Isi jumlah positif dengan maksimal 2 desimal dan sesuai stok tersedia.</p>}
        </section>
      </div>
    </Modal>
  );
};

export default ServiceStaffSelectModal;

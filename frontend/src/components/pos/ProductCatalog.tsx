import React, { useEffect, useMemo, useState } from 'react';
import { Service, Product, Category } from '../../types';
import { Search, Scissors, Package, Sparkles, Clock, Plus, X } from 'lucide-react';
import { clsx } from 'clsx';
import { ALL_CATEGORY, buildCategoryTabs, categoryKeyOf } from './catalogTabs';

interface ProductCatalogProps {
  services: Service[];
  products: Product[];
  /** Kategori dari menu Kategori; dipakai untuk menyusun tab secara dinamis. */
  categories?: Category[];
  /** Dipanggil setelah tab digeser; dipakai untuk menyimpan urutan ke server. */
  onReorderTabs?: (keys: string[]) => void;
  onSelectItem: (item: Service | Product, type: 'SERVICE' | 'PRODUCT') => void;
}

export const ProductCatalog: React.FC<ProductCatalogProps> = ({
  services,
  products,
  categories = [],
  onReorderTabs,
  onSelectItem
}) => {
  const [activeTab, setActiveTab] = useState<'SERVICES' | 'RETAIL'>('SERVICES');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_CATEGORY);

  // Drag & drop tab
  const [dragKey, setDragKey] = useState<string>('');
  const [dragOverKey, setDragOverKey] = useState<string>('');
  const [orderKeys, setOrderKeys] = useState<string[]>([]);

  // Tab kategori dibentuk dari layanan yang benar-benar ada, diurutkan mengikuti urutan
  // yang disimpan (hasil drag & drop) atau urutan menu Kategori.
  const categoryTabs = useMemo(
    () => buildCategoryTabs(services, categories),
    [services, categories]
  );

  // Urutan lokal hasil drag; kategori baru yang belum ada di daftar ditaruh paling belakang.
  const tabsView = useMemo(() => {
    if (orderKeys.length === 0) return categoryTabs;
    const position = new Map(orderKeys.map((key, index) => [key, index]));
    return [...categoryTabs].sort((a, b) => {
      const posA = position.get(a.key);
      const posB = position.get(b.key);
      if (posA === undefined && posB === undefined) return 0;
      if (posA === undefined) return 1;
      if (posB === undefined) return -1;
      return posA - posB;
    });
  }, [categoryTabs, orderKeys]);

  const handleDropTab = (targetKey: string) => {
    if (!dragKey || dragKey === targetKey) return;
    const keys = tabsView.map((tab) => tab.key);
    const from = keys.indexOf(dragKey);
    const to = keys.indexOf(targetKey);
    if (from < 0 || to < 0) return;

    const next = [...keys];
    next.splice(from, 1);
    next.splice(to, 0, dragKey);
    setOrderKeys(next);
    setDragKey('');
    setDragOverKey('');
    onReorderTabs?.(next);
  };

  // Kalau kategori terpilih hilang (mis. layanannya dinonaktifkan), kembali ke "Semua".
  useEffect(() => {
    if (
      selectedCategory !== ALL_CATEGORY &&
      !categoryTabs.some((tab) => tab.key === selectedCategory)
    ) {
      setSelectedCategory(ALL_CATEGORY);
    }
  }, [categoryTabs, selectedCategory]);

  const retailProducts = products.filter((p) => p.category === 'RETAIL');

  const query = searchQuery.trim().toLowerCase();

  // Saat mencari, pencarian berlaku ke SEMUA kategori supaya hasil tidak "hilang" hanya
  // karena tab yang sedang aktif berbeda. Tanpa kata kunci, filter mengikuti tab.
  const filteredServices = services.filter((service) => {
    if (query) {
      return (
        service.name.toLowerCase().includes(query) ||
        String(service.category || '').toLowerCase().includes(query)
      );
    }
    if (selectedCategory !== ALL_CATEGORY && categoryKeyOf(service) !== selectedCategory) {
      return false;
    }
    return true;
  });

  const filteredProducts = retailProducts.filter((product) => {
    if (!query) return true;
    return (
      product.name.toLowerCase().includes(query) ||
      (product.sku || '').toLowerCase().includes(query)
    );
  });

  const activeCategoryLabel =
    selectedCategory === ALL_CATEGORY
      ? 'Semua Kategori'
      : categoryTabs.find((tab) => tab.key === selectedCategory)?.label || 'Kategori';

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Top Search & Catalog Tabs */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/50 space-y-3">
        {/* Main Tab Switcher */}
        <div className="flex bg-slate-200/80 p-1 rounded-xl gap-1">
          <button
            onClick={() => { setActiveTab('SERVICES'); setSelectedCategory(ALL_CATEGORY); }}
            className={clsx(
              'flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all',
              activeTab === 'SERVICES'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Scissors className="w-4 h-4" />
            <span className="hidden sm:inline">Layanan Salon</span>
            <span className="sm:hidden">Layanan</span> ({services.length})
          </button>

          <button
            onClick={() => { setActiveTab('RETAIL'); setSelectedCategory(ALL_CATEGORY); }}
            className={clsx(
              'flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all',
              activeTab === 'RETAIL'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Package className="w-4 h-4" />
            <span className="hidden sm:inline">Produk Ritel</span>
            <span className="sm:hidden">Produk</span> ({retailProducts.length})
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={
              activeTab === 'SERVICES'
                ? 'Cari layanan salon (nama atau kategori)...'
                : 'Cari produk ritel (nama/SKU)...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-9 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              title="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Category Pills for Services (dinamis dari menu Kategori, bisa di-drag) */}
        {activeTab === 'SERVICES' && tabsView.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pb-1">
            <button
              onClick={() => setSelectedCategory(ALL_CATEGORY)}
              className={clsx(
                'px-3 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors',
                selectedCategory === ALL_CATEGORY
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              )}
            >
              Semua ({services.length})
            </button>
            {tabsView.map((tab) => (
              <button
                key={tab.key}
                draggable
                onDragStart={(event) => {
                  setDragKey(tab.key);
                  event.dataTransfer.effectAllowed = 'move';
                  // Firefox membutuhkan data agar drag dimulai.
                  event.dataTransfer.setData('text/plain', tab.key);
                }}
                onDragEnd={() => {
                  setDragKey('');
                  setDragOverKey('');
                }}
                onDragOver={(event) => {
                  if (!dragKey || dragKey === tab.key) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                  setDragOverKey(tab.key);
                }}
                onDragLeave={() => setDragOverKey((current) => (current === tab.key ? '' : current))}
                onDrop={(event) => {
                  event.preventDefault();
                  handleDropTab(tab.key);
                }}
                onClick={() => setSelectedCategory(tab.key)}
                title={`${tab.label} (${tab.count} layanan) — klik untuk membuka, tahan & geser untuk mengubah urutan`}
                className={clsx(
                  'px-3 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-grab active:cursor-grabbing select-none',
                  selectedCategory === tab.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100',
                  dragKey === tab.key && 'opacity-40',
                  dragOverKey === tab.key && 'ring-2 ring-brand-400 ring-offset-1'
                )}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        )}

        {/* Info hasil pencarian / tab aktif */}
        {(query || selectedCategory !== ALL_CATEGORY) && activeTab === 'SERVICES' && (
          <p className="text-[11px] text-slate-500">
            {query ? (
              <>
                Hasil pencarian <span className="font-bold text-slate-700">“{searchQuery.trim()}”</span> di
                semua kategori: <span className="font-bold text-slate-700">{filteredServices.length}</span> layanan
              </>
            ) : (
              <>
                Menampilkan <span className="font-bold text-slate-700">{activeCategoryLabel}</span> ·{' '}
                <span className="font-bold text-slate-700">{filteredServices.length}</span> layanan
              </>
            )}
          </p>
        )}
      </div>

      {/* Grid of Items */}
      <div className="flex-1 p-4 overflow-y-auto">
        {activeTab === 'SERVICES' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
            {filteredServices.map((srv) => (
              <div
                key={srv.id}
                onClick={() => onSelectItem(srv, 'SERVICE')}
                className="group relative bg-white p-2.5 rounded-xl border border-slate-200/80 hover:border-brand-500 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between active:scale-[0.98]"
              >
                <div>
                  <h4 className="text-[11px] sm:text-xs font-bold text-slate-900 line-clamp-2 group-hover:text-brand-600 transition-colors leading-snug">
                    {srv.name}
                  </h4>
                  <div className="flex items-center gap-1 text-[10px] text-slate-500 font-medium mt-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{srv.duration_minutes} menit</span>
                  </div>
                </div>

                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                  <span className="text-[11px] sm:text-xs font-black text-slate-900 font-mono truncate">
                    Rp {srv.price.toLocaleString('id-ID')}
                  </span>
                  <div className="w-6 h-6 shrink-0 rounded-lg bg-slate-100 group-hover:bg-brand-600 group-hover:text-white text-slate-600 flex items-center justify-center transition-colors">
                    <Plus className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredProducts.map((prod) => (
              <div
                key={prod.id}
                onClick={() => onSelectItem(prod, 'PRODUCT')}
                className="group relative bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-brand-500 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between active:scale-[0.98]"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-mono text-slate-400 font-medium">
                      {prod.sku || '—'}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${prod.stock_qty <= prod.min_stock_alert ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      Stok: {prod.stock_qty} {prod.unit}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-brand-600 transition-colors leading-snug">
                    {prod.name}
                  </h4>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-sm sm:text-base font-black text-slate-900 font-mono">
                    Rp {prod.sell_price.toLocaleString('id-ID')}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-slate-100 group-hover:bg-brand-600 group-hover:text-white text-slate-600 flex items-center justify-center transition-colors shadow-sm">
                    <Plus className="w-4 h-4" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {((activeTab === 'SERVICES' && filteredServices.length === 0) ||
          (activeTab === 'RETAIL' && filteredProducts.length === 0)) && (
          <div className="h-48 flex flex-col items-center justify-center text-center text-slate-400">
            <Sparkles className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-xs font-medium">
              {query
                ? 'Tidak ada item yang sesuai dengan pencarian.'
                : selectedCategory !== ALL_CATEGORY
                ? 'Belum ada layanan pada kategori ini.'
                : 'Belum ada item pada katalog.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductCatalog;

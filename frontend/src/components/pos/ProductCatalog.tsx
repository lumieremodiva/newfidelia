import React, { useState } from 'react';
import { Service, Product } from '../../types';
import { Search, Scissors, Package, Sparkles, Clock, Plus } from 'lucide-react';
import { clsx } from 'clsx';

interface ProductCatalogProps {
  services: Service[];
  products: Product[];
  onSelectItem: (item: Service | Product, type: 'SERVICE' | 'PRODUCT') => void;
}

export const ProductCatalog: React.FC<ProductCatalogProps> = ({
  services,
  products,
  onSelectItem
}) => {
  const [activeTab, setActiveTab] = useState<'SERVICES' | 'RETAIL'>('SERVICES');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Filter Services
  const serviceCategories = ['ALL', 'HAIRCUT', 'COLORING', 'TREATMENT', 'SPA', 'OTHER'];
  const retailProducts = products.filter(p => p.category === 'RETAIL');

  const filteredServices = services.filter(s => {
    // Search by name and category only: the internal service code is never shown to the cashier.
    const q = searchQuery.toLowerCase();
    const matchesSearch = s.name.toLowerCase().includes(q) || String(s.category || '').toLowerCase().includes(q);
    const matchesCat = selectedCategory === 'ALL' || s.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const filteredProducts = retailProducts.filter(p => {
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q);
  });

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Top Search & Catalog Tabs */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/50 space-y-3">
        {/* Main Tab Switcher */}
        <div className="flex bg-slate-200/80 p-1 rounded-xl gap-1">
          <button
            onClick={() => { setActiveTab('SERVICES'); setSelectedCategory('ALL'); }}
            className={clsx(
              'flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all',
              activeTab === 'SERVICES'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Scissors className="w-4 h-4" />
            Layanan Salon ({services.length})
          </button>

          <button
            onClick={() => { setActiveTab('RETAIL'); setSelectedCategory('ALL'); }}
            className={clsx(
              'flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all',
              activeTab === 'RETAIL'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Package className="w-4 h-4" />
            Produk Ritel ({retailProducts.length})
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={activeTab === 'SERVICES' ? "Cari layanan salon..." : "Cari produk ritel (nama/SKU)..."}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900"
          />
        </div>

        {/* Category Pills for Services */}
        {activeTab === 'SERVICES' && (
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {serviceCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={clsx(
                  'px-3 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors',
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                )}
              >
                {cat === 'ALL' ? 'Semua Kategori' : cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Grid of Items */}
      <div className="flex-1 p-4 overflow-y-auto">
        {activeTab === 'SERVICES' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredServices.map((srv) => (
              <div
                key={srv.id}
                onClick={() => onSelectItem(srv, 'SERVICE')}
                className="group relative bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-brand-500 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between active:scale-[0.98]"
              >
                <div>
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-900 line-clamp-2 group-hover:text-brand-600 transition-colors leading-snug tracking-tight">
                    {srv.name}
                  </h4>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mt-2">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{srv.duration_minutes} Menit</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-sm sm:text-base font-black text-slate-900 font-mono">
                    Rp {srv.price.toLocaleString('id-ID')}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-slate-100 group-hover:bg-brand-600 group-hover:text-white text-slate-600 flex items-center justify-center transition-colors shadow-sm">
                    <Plus className="w-4 h-4" />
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
            <p className="text-xs font-medium">Tidak ada item yang sesuai dengan pencarian.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductCatalog;

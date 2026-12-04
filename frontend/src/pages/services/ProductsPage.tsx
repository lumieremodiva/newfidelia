import React, { useState, useEffect, useMemo } from 'react';
import { inventoryService } from '../../services/inventoryService';
import { categoryService } from '../../services/categoryService';
import { unitService } from '../../services/unitService';
import { Product, Category, Unit } from '../../types';
import { useAuth } from '../../hooks/useAuth';
import ImportExportButtons from '../../components/ui/ImportExportButtons';
import { useToast } from '../../hooks/useToast';
import {
  Package,
  Plus,
  Edit2,
  Trash2,
  ArrowDownRight,
  AlertTriangle,
  Search,
  Filter,
  CheckCircle2,
  Sparkles,
  ShoppingBag,
  FlaskConical,
  Layers,
  ArrowUpRight
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';

export const ProductsPage: React.FC = () => {
  const { hasPermission, hasAnyPermission } = useAuth();
  const toast = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [selectedTab, setSelectedTab] = useState<'ALL' | 'RETAIL' | 'BACKBAR' | 'LOW_STOCK'>('ALL');

  // Modal State (Create / Edit)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    category_id: '',
    category: 'RETAIL' as 'RETAIL' | 'BACKBAR',
    unit: 'pcs',
    cost_price: 0,
    sell_price: 0,
    stock_qty: 0,
    min_stock_alert: 5,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Confirmation Modals State
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState<boolean>(false);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);

  // Restock Modal
  const [isRestockModalOpen, setIsRestockModalOpen] = useState<boolean>(false);
  const [restockProduct, setRestockProduct] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState<number>(10);
  const [restockCost, setRestockCost] = useState<number>(0);
  const [restockNotes, setRestockNotes] = useState<string>('Penerimaan stok dari supplier');

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [prodList, catList, unitList] = await Promise.all([
        inventoryService.getProducts(),
        categoryService.getCategories('PRODUCT'),
        unitService.getUnits(true),
      ]);
      setProducts(prodList);
      setCategories(catList);
      setUnits(unitList || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Produk', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const categoryFilterOptions = React.useMemo(() => {
    const allOpt = {
      value: 'ALL',
      label: 'Semua Kategori Produk',
      badge: `${products.length} Item`,
      avatarText: 'ALL',
    };
    const catOpts = categories.map((cat) => ({
      value: cat.id,
      label: cat.name,
      subLabel: cat.description || `Tipe: ${cat.type}`,
      badge: `${products.filter((p) => p.category_id === cat.id).length} Item`,
      avatarText: 'KT',
    }));
    return [allOpt, ...catOpts];
  }, [categories, products]);

  const categoryFormOptions = React.useMemo(() => {
    return categories.map((cat) => ({
      value: cat.id,
      label: cat.name,
      subLabel: cat.description || `Tipe: ${cat.type}`,
      badge: cat.type,
      avatarText: 'KT',
    }));
  }, [categories]);

  const unitFormOptions = React.useMemo(() => {
    if (units.length > 0) {
      return units.map((u) => ({
        value: u.symbol,
        label: `${u.name} (${u.symbol})`,
        subLabel: u.description,
        badge: u.code,
        avatarText: u.symbol.slice(0, 2).toUpperCase(),
      }));
    }
    return [
      { value: 'pcs', label: 'Pieces (pcs)', badge: 'PCS' },
      { value: 'bottle', label: 'Botol (btl)', badge: 'BTL' },
      { value: 'tube', label: 'Tube', badge: 'TB' },
      { value: 'gram', label: 'Gram (g)', badge: 'GR' },
      { value: 'ml', label: 'Mililiter (ml)', badge: 'ML' },
      { value: 'sachet', label: 'Sachet', badge: 'SCH' },
    ];
  }, [units]);

  const handleOpenCreateModal = () => {
    setEditingProduct(null);
    setFormData({
      // Empty SKU: the backend generates an internal one (PRD-xxxx) when it is left blank.
      sku: '',
      name: '',
      category_id: categories.length > 0 ? categories[0].id : '',
      category: 'RETAIL',
      unit: 'pcs',
      cost_price: 50000,
      sell_price: 85000,
      stock_qty: 10,
      min_stock_alert: 5,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setFormData({
      sku: prod.sku || '',
      name: prod.name,
      category_id: (prod as any).category_id || '',
      category: prod.category as 'RETAIL' | 'BACKBAR',
      unit: prod.unit,
      cost_price: prod.cost_price,
      sell_price: prod.sell_price,
      stock_qty: prod.stock_qty,
      min_stock_alert: prod.min_stock_alert,
    });
    setIsModalOpen(true);
  };

  const handleOpenRestock = (prod: Product) => {
    setRestockProduct(prod);
    setRestockQty(10);
    setRestockCost(prod.cost_price);
    setRestockNotes('Restock barang masuk dari supplier');
    setIsRestockModalOpen(true);
  };

  const handleFormSubmitProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('Validasi Gagal', 'Nama produk wajib diisi.');
      return;
    }
    setIsSaveConfirmOpen(true);
  };

  const executeSaveProduct = async () => {
    setIsSubmitting(true);
    try {
      if (editingProduct) {
        await inventoryService.updateProduct(editingProduct.id, {
          sku: formData.sku,
          name: formData.name,
          category: formData.category,
          unit: formData.unit,
          cost_price: Number(formData.cost_price),
          sell_price: Number(formData.sell_price),
          stock_qty: Number(formData.stock_qty),
          min_stock_alert: Number(formData.min_stock_alert),
        });
        toast.success('Produk Diperbarui', `Produk "${formData.name}" berhasil diupdate.`);
      } else {
        await inventoryService.createProduct({
          sku: formData.sku,
          name: formData.name,
          category: formData.category,
          unit: formData.unit,
          cost_price: Number(formData.cost_price),
          sell_price: Number(formData.sell_price),
          stock_qty: Number(formData.stock_qty),
          min_stock_alert: Number(formData.min_stock_alert),
          is_active: true,
        });
        toast.success('Produk Dibuat', `Produk "${formData.name}" berhasil ditambahkan.`);
      }
      setIsSaveConfirmOpen(false);
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockProduct || restockQty <= 0) {
      toast.error('Validasi Gagal', 'Kuantitas restock harus lebih dari 0.');
      return;
    }

    setIsSubmitting(true);
    try {
      await inventoryService.restock({
        product_id: restockProduct.id,
        quantity: Number(restockQty),
        cost_price: Number(restockCost),
        notes: restockNotes,
      });
      toast.success('Restock Berhasil', `+${restockQty} ${restockProduct.unit} berhasil ditambahkan ke stok.`);
      setIsRestockModalOpen(false);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Restock', err.message || 'Terjadi kesalahan saat restock.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptDeleteProduct = (prod: Product) => {
    setDeletingProduct(prod);
    setIsDeleteConfirmOpen(true);
  };

  const executeDeleteProduct = async () => {
    if (!deletingProduct) return;
    try {
      const permanent = await inventoryService.deleteProduct(deletingProduct.id);
      toast.success(
        permanent ? 'Produk Dihapus' : 'Produk Dinonaktifkan',
        permanent
          ? `Produk "${deletingProduct.name}" dihapus permanen.`
          : `Produk "${deletingProduct.name}" sudah dipakai (penjualan/mutasi/resep), jadi hanya dinonaktifkan.`
      );
      setIsDeleteConfirmOpen(false);
      setDeletingProduct(null);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menghapus', err.message || 'Produk tidak dapat dihapus.');
    }
  };

  const [isDeleteAllConfirmOpen, setIsDeleteAllConfirmOpen] = useState(false);

  const executeDeleteAllProducts = async () => {
    try {
      const count = await inventoryService.deleteAllProducts();
      toast.success(
        'Semua Produk Dinonaktifkan',
        count > 0
          ? `${count} produk berhasil dinonaktifkan. Riwayat penjualan tetap aman.`
          : 'Tidak ada produk aktif yang perlu dihapus.'
      );
      setIsDeleteAllConfirmOpen(false);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menghapus Semua', err.message || 'Terjadi kesalahan saat menghapus semua produk.');
    }
  };

  // Filtered list
  const filteredProducts = products.filter((prod) => {
    const matchesSearch =
      prod.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (prod.sku || '').toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (selectedCategoryFilter !== 'ALL') {
      if ((prod as any).category_id !== selectedCategoryFilter && prod.category !== selectedCategoryFilter) {
        return false;
      }
    }

    if (selectedTab === 'RETAIL') return prod.category === 'RETAIL';
    if (selectedTab === 'BACKBAR') return prod.category === 'BACKBAR';
    if (selectedTab === 'LOW_STOCK') return prod.stock_qty <= prod.min_stock_alert;
    return true;
  });

  const totalRetail = products.filter((p) => p.category === 'RETAIL').length;
  const totalBackbar = products.filter((p) => p.category === 'BACKBAR').length;
  const totalLowStock = products.filter((p) => p.stock_qty <= p.min_stock_alert).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:rounded-3xl sm:p-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-purple-50 text-purple-600 border border-purple-100">
              <Package className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight sm:text-2xl">
              Produk Salon & Obat Rambut
            </h1>
          </div>
          <p className="text-sm text-slate-500">
            Katalog barang ritel yang dijual ke pelanggan serta bahan baku kimia salon (cat rambut, bleaching, vitamin).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ImportExportButtons
            entity="products"
            canImport={hasAnyPermission(['product:create', 'product:update', 'product:delete', 'product:manage'])}
            onImported={loadData}
          />
          {hasAnyPermission(['product:delete', 'product:manage']) && products.length > 0 && (
            <Button
              variant="danger"
              leftIcon={<Trash2 className="w-4 h-4" />}
              onClick={() => setIsDeleteAllConfirmOpen(true)}
              className="font-bold shadow-md"
            >
              Hapus Semua
            </Button>
          )}
          {hasAnyPermission(['product:create', 'product:update', 'product:delete']) && (
            <Button
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={handleOpenCreateModal}
              className="font-bold shadow-md shadow-brand-500/20"
            >
              Tambah Produk / Obat Baru
            </Button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="border-slate-200/80">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Semua Item</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{products.length}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Layers className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Produk Ritel Dijual</p>
              <h3 className="text-2xl font-black text-brand-600 mt-1">{totalRetail}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <ShoppingBag className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Obat & Kimia Salon (BOM)</p>
              <h3 className="text-2xl font-black text-purple-600 mt-1">{totalBackbar}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <FlaskConical className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-500">Stok Menipis</p>
              <h3 className="text-2xl font-black text-rose-600 mt-1">{totalLowStock}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari SKU, nama obat rambut, shampoo, serum..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
          />
        </div>

        {/* Filter Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Dynamic Searchable Category Selector */}
          <div className="w-64">
            <SearchableInfiniteSelect
              placeholder="Semua Kategori Produk"
              searchPlaceholder="Cari kategori produk..."
              options={categoryFilterOptions}
              value={selectedCategoryFilter}
              onChange={(val) => setSelectedCategoryFilter(val || 'ALL')}
              multiple={false}
              clearable={false}
              size="sm"
            />
          </div>

          {/* Tab Buttons */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedTab('ALL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap transition-all ${
                selectedTab === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Semua ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedTab('RETAIL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 ${
                selectedTab === 'RETAIL' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Ritel ({totalRetail})
            </button>
            <button
              type="button"
              onClick={() => setSelectedTab('BACKBAR')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 ${
                selectedTab === 'BACKBAR' ? 'bg-white text-purple-600 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Obat & Kimia ({totalBackbar})
            </button>
            <button
              type="button"
              onClick={() => setSelectedTab('LOW_STOCK')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 ${
                selectedTab === 'LOW_STOCK' ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Menipis ({totalLowStock})
            </button>
          </div>
        </div>
      </div>

      {/* Products Table Card */}
      <Card className="border-slate-200/80 shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80">
                <TableHead className="font-bold">Item Produk / Obat</TableHead>
                <TableHead className="font-bold">Kategori & Tipe</TableHead>
                <TableHead className="font-bold">Harga Modal (HPP)</TableHead>
                <TableHead className="font-bold">Harga Jual</TableHead>
                <TableHead className="font-bold">Stok Saat Ini</TableHead>
                <TableHead className="text-right font-bold">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-slate-400">
                    <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-xs">Memuat katalog produk & obat salon...</p>
                  </TableCell>
                </TableRow>
              ) : filteredProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-slate-400">
                    <Package className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-semibold text-slate-600">Tidak ada produk ditemukan</p>
                    <p className="text-xs text-slate-400 mt-0.5">Coba ubah kata kunci pencarian atau tab filter.</p>
                  </TableCell>
                </TableRow>
              ) : (
                filteredProducts.map((prod) => {
                  const isLowStock = prod.stock_qty <= prod.min_stock_alert;
                  return (
                    <TableRow key={prod.id} className="hover:bg-slate-50/60 transition-colors">
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              prod.category === 'RETAIL'
                                ? 'bg-brand-50 text-brand-600'
                                : 'bg-purple-50 text-purple-600'
                            }`}
                          >
                            {prod.category === 'RETAIL' ? (
                              <ShoppingBag className="w-5 h-5" />
                            ) : (
                              <FlaskConical className="w-5 h-5" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-sm">{prod.name}</p>
                            <span className="text-[11px] font-mono text-slate-400 uppercase">
                              SKU: {prod.sku || '—'}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        {prod.category === 'RETAIL' ? (
                          <Badge variant="brand" className="text-xs">
                            Ritel Dijual
                          </Badge>
                        ) : (
                          <Badge variant="purple" className="text-xs bg-purple-50 text-purple-700 border-purple-200">
                            Obat Salon (Bahan Baku)
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className="font-mono text-xs text-slate-600">
                        Rp {prod.cost_price.toLocaleString('id-ID')}
                        <span className="text-[10px] text-slate-400"> /{prod.unit}</span>
                      </TableCell>

                      <TableCell className="font-mono text-sm font-bold text-slate-900">
                        {prod.category === 'RETAIL' ? (
                          <>Rp {prod.sell_price.toLocaleString('id-ID')}</>
                        ) : (
                          <span className="text-xs text-slate-400 font-sans italic">Bahan Internal</span>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-sm font-extrabold ${
                              isLowStock ? 'text-rose-600' : 'text-slate-900'
                            }`}
                          >
                            {prod.stock_qty} {prod.unit}
                          </span>
                          {isLowStock && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                              <AlertTriangle className="w-3 h-3" />
                              Min: {prod.min_stock_alert}
                            </span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {hasAnyPermission(['inventory:create', 'inventory:update']) && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenRestock(prod)}
                              className="text-xs font-semibold text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              leftIcon={<ArrowDownRight className="w-3.5 h-3.5" />}
                            >
                              Restock
                            </Button>
                          )}

                          {hasAnyPermission(['product:create', 'product:update', 'product:delete']) && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEditModal(prod)}
                                className="p-1.5 text-slate-600 hover:text-brand-600 hover:border-brand-300"
                                title="Edit Produk"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handlePromptDeleteProduct(prod)}
                                className="p-1.5 text-slate-600 hover:text-rose-600 hover:border-rose-300"
                                title="Hapus Produk"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal Tambah / Edit Produk */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingProduct ? `Edit Produk: ${editingProduct.name}` : 'Tambah Produk Baru'}
        size="lg"
      >
        <form onSubmit={handleFormSubmitProduct} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="SKU / Kode Item (opsional)"
              placeholder="Kosongkan agar dibuat otomatis"
              value={formData.sku}
              onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
            />

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Kategori Produk
              </label>
              <SearchableInfiniteSelect
                placeholder="Pilih Kategori Produk"
                searchPlaceholder="Cari kategori..."
                options={categoryFormOptions}
                value={formData.category_id}
                onChange={(val) => setFormData({ ...formData, category_id: val || '' })}
                multiple={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Nama Produk / Obat *"
              placeholder="Contoh: Keratin Hair Serum, Bleaching Powder 1000g, Cat Rambut Ash Brown..."
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              autoFocus
            />

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tipe Item *
              </label>
              <SearchableInfiniteSelect
                options={[
                  { value: 'RETAIL', label: 'Produk Ritel (Dijual ke Customer)', badge: 'RITEL' },
                  { value: 'BACKBAR', label: 'Obat / Bahan Baku Salon (Backbar BOM)', badge: 'BACKBAR' },
                ]}
                value={formData.category}
                onChange={(val) => setFormData({ ...formData, category: (val || 'RETAIL') as 'RETAIL' | 'BACKBAR' })}
                multiple={false}
                clearable={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Satuan Ukur *
              </label>
              <SearchableInfiniteSelect
                placeholder="Pilih Satuan"
                searchPlaceholder="Cari satuan..."
                options={unitFormOptions}
                value={formData.unit}
                onChange={(val) => setFormData({ ...formData, unit: val || 'pcs' })}
                multiple={false}
                clearable={false}
              />
            </div>

            <Input
              label="Harga Modal (HPP) *"
              type="number"
              value={formData.cost_price}
              onChange={(e) => setFormData({ ...formData, cost_price: Number(e.target.value) })}
              min={0}
              required
            />

            <Input
              label="Harga Jual *"
              type="number"
              value={formData.sell_price}
              onChange={(e) => setFormData({ ...formData, sell_price: Number(e.target.value) })}
              min={0}
              disabled={formData.category === 'BACKBAR'}
              helperText={formData.category === 'BACKBAR' ? 'Non-aktif untuk bahan baku' : undefined}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Stok Awal *"
              type="number"
              value={formData.stock_qty}
              onChange={(e) => setFormData({ ...formData, stock_qty: Number(e.target.value) })}
              min={0}
              required
            />

            <Input
              label="Peringatan Stok Minimum *"
              type="number"
              value={formData.min_stock_alert}
              onChange={(e) => setFormData({ ...formData, min_stock_alert: Number(e.target.value) })}
              min={1}
              required
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              className="font-bold"
            >
              {editingProduct ? 'Simpan Perubahan' : 'Buat Produk'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Restock Barang Masuk */}
      <Modal
        isOpen={isRestockModalOpen}
        onClose={() => setIsRestockModalOpen(false)}
        title={`Restock Stok Masuk: ${restockProduct?.name || ''}`}
      >
        <form onSubmit={handleSaveRestock} className="space-y-4">
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">Stok Saat Ini:</p>
              <p className="text-base font-extrabold text-slate-900 font-mono mt-0.5">
                {restockProduct?.stock_qty} {restockProduct?.unit}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500 font-medium">Kategori:</p>
              <span className="text-xs font-bold text-brand-600">
                {restockProduct?.category === 'RETAIL' ? 'Produk Ritel' : 'Bahan Baku Salon'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={`Jumlah Stok Masuk (${restockProduct?.unit || 'pcs'}) *`}
              type="number"
              value={restockQty}
              onChange={(e) => setRestockQty(Number(e.target.value))}
              min={1}
              required
              autoFocus
            />

            <Input
              label="Harga Beli Satuan (HPP)"
              type="number"
              value={restockCost}
              onChange={(e) => setRestockCost(Number(e.target.value))}
              min={0}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Catatan / No. Faktur Supplier
            </label>
            <Input
              placeholder="Contoh: Faktur #INV-SUPPLIER-881"
              value={restockNotes}
              onChange={(e) => setRestockNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsRestockModalOpen(false)}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-500 font-bold shadow-md shadow-emerald-600/20"
              leftIcon={<ArrowDownRight className="w-4 h-4" />}
            >
              Simpan Stok Masuk
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Afirmasi Simpan / Ubah Data Produk */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={executeSaveProduct}
        title={editingProduct ? 'Konfirmasi Perubahan Produk' : 'Konfirmasi Pembuatan Produk'}
        message={`Apakah Anda yakin ingin ${editingProduct ? 'menyimpan perubahan pada' : 'menambahkan'} produk "${formData.name}"${formData.sku ? ` (SKU: ${formData.sku})` : ''}?`}
        confirmText={editingProduct ? 'Ya, Simpan Perubahan' : 'Ya, Tambahkan Produk'}
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Hapus Produk */}
      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => {
          setIsDeleteConfirmOpen(false);
          setDeletingProduct(null);
        }}
        onConfirm={executeDeleteProduct}
        title="Konfirmasi Hapus Produk"
        message={`Apakah Anda yakin ingin menghapus produk "${deletingProduct?.name}"? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Ya, Hapus Produk"
        variant="danger"
      />

      {/* Modal Afirmasi Hapus Semua Produk */}
      <ConfirmModal
        isOpen={isDeleteAllConfirmOpen}
        onClose={() => setIsDeleteAllConfirmOpen(false)}
        onConfirm={executeDeleteAllProducts}
        title="Konfirmasi Hapus Semua Produk"
        message={`Apakah Anda yakin ingin menghapus SEMUA produk (${products.length} item)? Produk yang sudah terpakai di penjualan hanya akan dinonaktifkan, sehingga riwayat transaksi tetap aman.`}
        confirmText="Ya, Hapus Semua Produk"
        variant="danger"
      />
    </div>
  );
};

export default ProductsPage;

import React, { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import ImportExportButtons from '../../components/ui/ImportExportButtons';
import { useToast } from '../../hooks/useToast';
import { categoryService } from '../../services/categoryService';
import { serviceService } from '../../services/serviceService';
import { inventoryService } from '../../services/inventoryService';
import { Category, CreateCategoryPayload, Service, Product } from '../../types';
import {
  Tag,
  Plus,
  Edit2,
  Trash2,
  Scissors,
  Package,
  Layers,
  Search,
  CheckCircle2,
  XCircle,
  Eye,
  PlusCircle,
  MinusCircle,
  Info,
  PanelTop,
  PanelTopClose
} from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import BulkSelectActions, { useBulkSelection } from '../../components/ui/BulkSelectActions';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import SearchableInfiniteSelect, { InfiniteSelectItem } from '../../components/ui/SearchableInfiniteSelect';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';

export const CategoriesPage: React.FC = () => {
  const { hasPermission, hasAnyPermission } = useAuth();
  const toast = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [allServices, setAllServices] = useState<Service[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<'ALL' | 'SERVICE' | 'PRODUCT'>('ALL');

  // Unified Modal Form State (Create / Edit Category & Manage Items)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [formData, setFormData] = useState<CreateCategoryPayload>({
    name: '',
    type: 'SERVICE',
    description: '',
    is_active: true,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Item Assignment within Edit Modal
  const [selectedItemsToAdd, setSelectedItemsToAdd] = useState<string[]>([]);
  const [selectedItemsToRemove, setSelectedItemsToRemove] = useState<string[]>([]);
  const [isProcessingItem, setIsProcessingItem] = useState<boolean>(false);

  // Read-Only View Items Modal (When clicking item count)
  const [viewingCategory, setViewingCategory] = useState<Category | null>(null);
  const [isViewItemsModalOpen, setIsViewItemsModalOpen] = useState<boolean>(false);

  // Confirmation Modals State
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState<boolean>(false);
  const [deletingCat, setDeletingCat] = useState<Category | null>(null);

  const [isAddItemConfirmOpen, setIsAddItemConfirmOpen] = useState<boolean>(false);
  const [isRemoveItemConfirmOpen, setIsRemoveItemConfirmOpen] = useState<boolean>(false);
  const [isBatchRemoveItemConfirmOpen, setIsBatchRemoveItemConfirmOpen] = useState<boolean>(false);
  const [removingItem, setRemovingItem] = useState<{ id: string; name: string; type: 'SERVICE' | 'PRODUCT' } | null>(null);

  const fetchCategories = async () => {
    setIsLoading(true);
    try {
      const data = await categoryService.getCategories();
      setCategories(data || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Kategori', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Menentukan kategori mana yang muncul sebagai tab di katalog kasir. Hanya kategori yang
   * dicentang (show_in_pos) yang dibuatkan tab.
   */
  const [posTabPendingId, setPosTabPendingId] = useState<string>('');

  const handleTogglePosTab = async (cat: Category) => {
    const next = cat.show_in_pos === false;
    setPosTabPendingId(cat.id);
    // Optimistic update supaya tombol langsung terasa responsif.
    setCategories((prev) =>
      prev.map((item) => (item.id === cat.id ? { ...item, show_in_pos: next } : item))
    );
    try {
      await categoryService.updateCategory(cat.id, { show_in_pos: next });
      toast.success(
        next ? 'Tab Kasir Ditampilkan' : 'Tab Kasir Disembunyikan',
        next
          ? `Kategori "${cat.name}" kini muncul sebagai tab di kasir.`
          : `Kategori "${cat.name}" tidak lagi muncul sebagai tab di kasir.`
      );
    } catch (err: any) {
      // Batalkan perubahan optimistis bila server menolak.
      setCategories((prev) =>
        prev.map((item) => (item.id === cat.id ? { ...item, show_in_pos: !next } : item))
      );
      toast.error('Gagal Mengubah Tab Kasir', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setPosTabPendingId('');
    }
  };

  const loadAllItems = async () => {
    try {
      const [srvData, prodData] = await Promise.all([
        serviceService.getServices(),
        inventoryService.getProducts(),
      ]);
      setAllServices(srvData || []);
      setAllProducts(prodData || []);
    } catch (err: any) {
      console.error('Failed to load services or products', err);
    }
  };

  useEffect(() => {
    fetchCategories();
    loadAllItems();
  }, []);

  const handleOpenCreateModal = () => {
    setEditingCategory(null);
    setFormData({
      name: '',
      type: 'SERVICE',
      description: '',
      is_active: true,
    });
    setSelectedItemsToAdd([]);
    setSelectedItemsToRemove([]);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = async (cat: Category) => {
    setEditingCategory(cat);
    setFormData({
      name: cat.name,
      type: cat.type,
      description: cat.description || '',
      is_active: cat.is_active,
    });
    setSelectedItemsToAdd([]);
    setSelectedItemsToRemove([]);
    setIsModalOpen(true);

    try {
      const freshCat = await categoryService.getCategoryById(cat.id);
      if (freshCat) {
        setEditingCategory(freshCat);
      }
      loadAllItems();
    } catch (err: any) {
      console.error('Failed to load category detail', err);
    }
  };

  const handleOpenViewItemsModal = async (cat: Category) => {
    setViewingCategory(cat);
    setIsViewItemsModalOpen(true);
    try {
      const freshCat = await categoryService.getCategoryById(cat.id);
      if (freshCat) {
        setViewingCategory(freshCat);
      }
    } catch (err: any) {
      console.error('Failed to load category detail', err);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('Validasi Gagal', 'Nama kategori wajib diisi.');
      return;
    }
    setIsSaveConfirmOpen(true);
  };

  const executeSaveCategory = async () => {
    setIsSubmitting(true);
    try {
      if (editingCategory) {
        await categoryService.updateCategory(editingCategory.id, formData);
        toast.success('Kategori Diperbarui', `Kategori "${formData.name}" berhasil diperbarui.`);
        setEditingCategory((prev) => (prev ? { ...prev, ...formData } : null));
      } else {
        await categoryService.createCategory(formData);
        toast.success('Kategori Dibuat', `Kategori "${formData.name}" berhasil ditambahkan.`);
        setIsModalOpen(false);
      }
      setIsSaveConfirmOpen(false);
      fetchCategories();
    } catch (err: any) {
      toast.error('Gagal Menyimpan', err.message || 'Terjadi kesalahan saat menyimpan kategori.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptDelete = (cat: Category) => {
    if ((cat.item_count || 0) > 0) {
      toast.error('Tidak Dapat Dihapus', `Masih ada ${cat.item_count} item yang terhubung pada kategori "${cat.name}".`);
      return;
    }
    setDeletingCat(cat);
    setIsDeleteConfirmOpen(true);
  };

  const executeDeleteCategory = async () => {
    if (!deletingCat) return;
    try {
      await categoryService.deleteCategory(deletingCat.id);
      toast.success('Kategori Dihapus', `Kategori "${deletingCat.name}" dihapus permanen.`);
      setIsDeleteConfirmOpen(false);
      setDeletingCat(null);
      fetchCategories();
    } catch (err: any) {
      toast.error('Gagal Menghapus', err.message || 'Kategori tidak dapat dihapus.');
    }
  };

  const selection = useBulkSelection(categories);
  const canBulkDelete = hasAnyPermission(['category:delete', 'service:delete', 'service:manage']);
  const showSelection = canBulkDelete && selection.selecting;
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const executeBulkDelete = async () => {
    if (!canBulkDelete || isBulkDeleting || selection.ids.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const { deleted, detachedServices, detachedProducts } = await categoryService.deleteSelectedCategories(selection.ids);
      toast.success(
        'Kategori Dihapus',
        `${deleted} kategori dihapus. ${detachedServices} layanan dan ${detachedProducts} produk dilepas dari kategori.`
      );
      setIsBulkDeleteOpen(false);
      selection.reset();
      await fetchCategories();
    } catch (err) {
      toast.error('Gagal Menghapus', err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus kategori.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Available options for SearchableInfiniteSelect dropdown in Edit Modal
  const availableItemOptions: InfiniteSelectItem[] = useMemo(() => {
    if (!editingCategory) return [];

    const options: InfiniteSelectItem[] = [];
    const currentServiceIds = new Set((editingCategory.services || []).map((s) => s.id));
    const currentProductIds = new Set((editingCategory.products || []).map((p) => p.id));

    if (editingCategory.type === 'SERVICE' || editingCategory.type === 'BOTH') {
      allServices
        .filter((s) => !currentServiceIds.has(s.id) && s.category_id !== editingCategory.id)
        .forEach((s) => {
          const currentCat = categories.find((c) => c.id === s.category_id || c.name === s.category);
          const hasOtherCategory = Boolean(currentCat && currentCat.id !== editingCategory.id);
          options.push({
            id: `SERVICE::${s.id}`,
            label: s.name,
            subLabel: `Rp ${Number(s.price || 0).toLocaleString('id-ID')}${
              hasOtherCategory ? ` • (Kategori: ${currentCat?.name})` : ' • Belum Ada Kategori'
            }`,
            badge: hasOtherCategory ? 'Sudah Ada Kategori' : 'Layanan',
            avatarText: 'LY',
            disabled: hasOtherCategory,
            rawData: { type: 'SERVICE', item: s, currentCatName: currentCat?.name, hasOtherCategory },
          });
        });
    }

    if (editingCategory.type === 'PRODUCT' || editingCategory.type === 'BOTH') {
      allProducts
        .filter((p) => !currentProductIds.has(p.id) && p.category_id !== editingCategory.id)
        .forEach((p) => {
          const currentCat = categories.find((c) => c.id === p.category_id || c.name === p.category);
          const hasOtherCategory = Boolean(currentCat && currentCat.id !== editingCategory.id);
          options.push({
            id: `PRODUCT::${p.id}`,
            label: p.name,
            subLabel: `Rp ${Number(p.sell_price || 0).toLocaleString('id-ID')}${
              hasOtherCategory ? ` • (Kategori: ${currentCat?.name})` : ' • Belum Ada Kategori'
            }`,
            badge: hasOtherCategory ? 'Sudah Ada Kategori' : 'Produk',
            avatarText: 'PR',
            disabled: hasOtherCategory,
            rawData: { type: 'PRODUCT', item: p, currentCatName: currentCat?.name, hasOtherCategory },
          });
        });
    }

    return options;
  }, [editingCategory, allServices, allProducts, categories]);

  const handlePromptAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItemsToAdd.length === 0) {
      toast.error('Pilih Item', 'Silakan cari dan pilih satu atau beberapa layanan/produk yang ingin dihubungkan.');
      return;
    }

    const invalidItems = selectedItemsToAdd
      .map((id) => availableItemOptions.find((o) => o.id === id))
      .filter((opt) => opt?.rawData?.hasOtherCategory);

    if (invalidItems.length > 0) {
      toast.error(
        'Tidak Dapat Ditambahkan',
        `Item "${invalidItems[0]?.label}" sudah terhubung dengan kategori "${invalidItems[0]?.rawData?.currentCatName}". Satu item hanya dapat terhubung ke 1 kategori.`
      );
      return;
    }

    setIsAddItemConfirmOpen(true);
  };

  const executeAddItem = async () => {
    if (!editingCategory || selectedItemsToAdd.length === 0) return;

    setIsProcessingItem(true);
    let successCount = 0;
    const errors: string[] = [];

    for (const compound of selectedItemsToAdd) {
      const [itemType, itemId] = compound.split('::') as ['SERVICE' | 'PRODUCT', string];
      const opt = availableItemOptions.find((o) => o.id === compound);
      try {
        await categoryService.addItem(editingCategory.id, itemType, itemId);
        successCount++;
      } catch (err: any) {
        errors.push(`${opt?.label || itemId}: ${err.response?.data?.error || err.message}`);
      }
    }

    if (successCount > 0) {
      toast.success(
        'Item Terhubung',
        `${successCount} item berhasil dihubungkan ke kategori "${editingCategory.name}".`
      );
    }
    if (errors.length > 0) {
      toast.error('Sebagian Item Gagal Dihubungkan', errors.join(', '));
    }

    setIsAddItemConfirmOpen(false);
    setSelectedItemsToAdd([]);

    // Refresh category data & all items
    const freshCat = await categoryService.getCategoryById(editingCategory.id);
    if (freshCat) {
      setEditingCategory(freshCat);
    }
    fetchCategories();
    loadAllItems();
    setIsProcessingItem(false);
  };

  const handlePromptRemoveItem = (item: { id: string; name: string; type: 'SERVICE' | 'PRODUCT' }) => {
    setRemovingItem(item);
    setIsRemoveItemConfirmOpen(true);
  };

  const executeRemoveItem = async () => {
    if (!editingCategory || !removingItem) return;
    setIsProcessingItem(true);
    try {
      await categoryService.removeItem(editingCategory.id, removingItem.type, removingItem.id);
      toast.success(
        'Item Dilepaskan',
        `${removingItem.name} telah dilepaskan dari kategori "${editingCategory.name}".`
      );
      setIsRemoveItemConfirmOpen(false);
      setRemovingItem(null);
      setSelectedItemsToRemove((prev) => prev.filter((id) => id !== `${removingItem.type}::${removingItem.id}`));

      // Refresh category data & all items
      const freshCat = await categoryService.getCategoryById(editingCategory.id);
      if (freshCat) {
        setEditingCategory(freshCat);
      }
      fetchCategories();
      loadAllItems();
    } catch (err: any) {
      toast.error('Gagal Melepaskan Item', err.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsProcessingItem(false);
    }
  };

  const getAllConnectedItemCompoundIds = () => {
    if (!editingCategory) return [];
    const srvIds = (editingCategory.services || []).map((s) => `SERVICE::${s.id}`);
    const prodIds = (editingCategory.products || []).map((p) => `PRODUCT::${p.id}`);
    return [...srvIds, ...prodIds];
  };

  const handleSelectAllItemsToRemove = () => {
    const allIds = getAllConnectedItemCompoundIds();
    if (selectedItemsToRemove.length === allIds.length) {
      setSelectedItemsToRemove([]);
    } else {
      setSelectedItemsToRemove(allIds);
    }
  };

  const handleToggleItemToRemove = (compoundId: string) => {
    setSelectedItemsToRemove((prev) =>
      prev.includes(compoundId) ? prev.filter((id) => id !== compoundId) : [...prev, compoundId]
    );
  };

  const executeBatchRemoveItems = async () => {
    if (!editingCategory || selectedItemsToRemove.length === 0) return;
    setIsProcessingItem(true);
    let successCount = 0;
    const errors: string[] = [];

    for (const compound of selectedItemsToRemove) {
      const [itemType, itemId] = compound.split('::') as ['SERVICE' | 'PRODUCT', string];
      try {
        await categoryService.removeItem(editingCategory.id, itemType, itemId);
        successCount++;
      } catch (err: any) {
        errors.push(`${itemType} (${itemId}): ${err.response?.data?.error || err.message}`);
      }
    }

    if (successCount > 0) {
      toast.success(
        'Item Dilepaskan',
        `${successCount} item berhasil dilepaskan dari kategori "${editingCategory.name}".`
      );
    }
    if (errors.length > 0) {
      toast.error('Sebagian Item Gagal Dilepaskan', errors.join(', '));
    }

    setIsBatchRemoveItemConfirmOpen(false);
    setSelectedItemsToRemove([]);

    // Refresh category data & all items
    const freshCat = await categoryService.getCategoryById(editingCategory.id);
    if (freshCat) {
      setEditingCategory(freshCat);
    }
    fetchCategories();
    loadAllItems();
    setIsProcessingItem(false);
  };

  const filteredCategories = categories.filter((cat) => {
    const matchesSearch =
      cat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (cat.description && cat.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesType =
      selectedTypeFilter === 'ALL' ||
      cat.type === selectedTypeFilter ||
      cat.type === 'BOTH';
    return matchesSearch && matchesType;
  });

  const serviceCount = categories.filter((c) => c.type === 'SERVICE' || c.type === 'BOTH').length;
  const productCount = categories.filter((c) => c.type === 'PRODUCT' || c.type === 'BOTH').length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:rounded-3xl sm:p-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-brand-50 text-brand-600 border border-brand-100">
              <Tag className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight sm:text-2xl">Kategori Layanan & Produk</h1>
          </div>
          <p className="text-xs text-slate-500">
            Kelola pengelompokan master layanan treatment salon dan produk ritel / inventori.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ImportExportButtons
            entity="categories"
            canImport={hasAnyPermission(['service:create', 'service:update', 'service:delete', 'service:manage'])}
            onImported={fetchCategories}
          />
          {hasAnyPermission(['service:create', 'service:update', 'service:delete']) && (
            <Button
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={handleOpenCreateModal}
              className="font-bold shadow-md shadow-brand-500/20 text-xs"
            >
              Tambah Kategori Baru
            </Button>
          )}
        </div>
      </div>

      {/* Overview Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-slate-200/80">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Kategori</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{categories.length}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Layers className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Kategori Treatment</p>
              <h3 className="text-2xl font-black text-brand-600 mt-1">{serviceCount}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <Scissors className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Kategori Produk</p>
              <h3 className="text-2xl font-black text-purple-600 mt-1">{productCount}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Package className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
        {/* Search Input */}
        <div className="relative flex-1 sm:min-w-40 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama atau deskripsi kategori..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all font-medium"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canBulkDelete && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <BulkSelectActions
                controlClassName="h-7 px-3 font-bold"
                selection={selection}
                total={categories.length}
                onDelete={() => setIsBulkDeleteOpen(true)}
                disabled={isLoading || isBulkDeleting}
              />
            </div>
          )}
          {/* Type Segmented Filter */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setSelectedTypeFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                selectedTypeFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Semua ({categories.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedTypeFilter('SERVICE')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                selectedTypeFilter === 'SERVICE'
                  ? 'bg-white text-brand-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              Layanan ({serviceCount})
            </button>
            <button
              type="button"
              onClick={() => setSelectedTypeFilter('PRODUCT')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                selectedTypeFilter === 'PRODUCT'
                  ? 'bg-white text-purple-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Produk ({productCount})
            </button>
          </div>
        </div>
      </div>

      {/* Categories Table Card */}
      <Card className="border-slate-200/80 shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80 text-xs">
                {showSelection && <TableHead className="w-10"><span className="sr-only">Pilih kategori</span></TableHead>}
                <TableHead className="font-bold">Nama Kategori</TableHead>
                <TableHead className="font-bold">Tipe</TableHead>
                <TableHead className="font-bold">Jumlah Item Terhubung</TableHead>
                <TableHead className="font-bold">Deskripsi</TableHead>
                <TableHead className="font-bold">Tab Kasir</TableHead>
                <TableHead className="font-bold">Status</TableHead>
                <TableHead className="text-right font-bold">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={showSelection ? 8 : 7} className="text-center py-12 text-slate-400">
                    <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-xs">Memuat data kategori...</p>
                  </TableCell>
                </TableRow>
              ) : filteredCategories.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showSelection ? 8 : 7} className="text-center py-12 text-slate-400">
                    <Tag className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-semibold text-slate-600">Tidak ada kategori ditemukan</p>
                    <p className="text-xs text-slate-400 mt-0.5">Coba ubah kata kunci pencarian atau filter tipe.</p>
                  </TableCell>
                </TableRow>
              ) : (
                filteredCategories.map((cat) => {
                  const itemCount = cat.item_count || 0;
                  return (
                    <TableRow key={cat.id} className="hover:bg-slate-50/60 transition-colors text-xs">
                      {showSelection && (
                        <TableCell>
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${cat.name}`}
                            checked={selection.ids.includes(cat.id)}
                            onChange={() => selection.toggle(cat.id)}
                            disabled={isBulkDeleting}
                            className="h-4 w-4 accent-brand-600"
                          />
                        </TableCell>
                      )}
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs border border-slate-200 shrink-0">
                            {cat.type === 'SERVICE' ? (
                              <Scissors className="w-4 h-4 text-brand-600" />
                            ) : (
                              <Package className="w-4 h-4 text-purple-600" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-xs">{cat.name}</p>
                            {cat.description && (
                              <p className="text-[10px] text-slate-400 truncate max-w-xs">{cat.description}</p>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        {cat.type === 'SERVICE' && (
                          <Badge variant="brand" className="flex items-center gap-1 w-fit">
                            <Scissors className="w-3 h-3" />
                            Layanan Treatment
                          </Badge>
                        )}
                        {cat.type === 'PRODUCT' && (
                          <Badge variant="purple" className="flex items-center gap-1 w-fit">
                            <Package className="w-3 h-3" />
                            Produk
                          </Badge>
                        )}
                        {cat.type === 'BOTH' && (
                          <Badge variant="default" className="flex items-center gap-1 w-fit">
                            <Layers className="w-3 h-3" />
                            Layanan & Produk
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell>
                        <button
                          type="button"
                          onClick={() => handleOpenViewItemsModal(cat)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-50 text-slate-800 border border-slate-200 hover:bg-brand-50 hover:border-brand-300 hover:text-brand-700 transition-all cursor-pointer shadow-xs group"
                          title="Klik untuk melihat daftar item terhubung (Hanya Lihat)"
                        >
                          <Layers className="w-3.5 h-3.5 text-slate-400 group-hover:text-brand-600" />
                          <span>{itemCount}</span>
                          <Eye className="w-3 h-3 text-slate-400 group-hover:text-brand-600 opacity-0 group-hover:opacity-100 transition-opacity ml-0.5" />
                        </button>
                      </TableCell>

                      <TableCell className="text-xs text-slate-600 max-w-xs truncate">
                        {cat.description || <span className="text-slate-400 italic">- Tidak ada deskripsi -</span>}
                      </TableCell>

                      <TableCell>
                        <button
                          type="button"
                          onClick={() => handleTogglePosTab(cat)}
                          disabled={posTabPendingId === cat.id}
                          title={
                            cat.show_in_pos === false
                              ? 'Kategori ini TIDAK muncul sebagai tab di kasir — klik untuk menampilkan'
                              : 'Kategori ini muncul sebagai tab di kasir — klik untuk menyembunyikan'
                          }
                          className={
                            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ' +
                            (posTabPendingId === cat.id
                              ? 'opacity-50 cursor-wait '
                              : '') +
                            (cat.show_in_pos === false
                              ? 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                              : 'bg-brand-50 text-brand-700 border-brand-200 hover:bg-brand-100')
                          }
                        >
                          {cat.show_in_pos === false ? (
                            <>
                              <PanelTopClose className="w-3.5 h-3.5" />
                              Disembunyikan
                            </>
                          ) : (
                            <>
                              <PanelTop className="w-3.5 h-3.5" />
                              Tampil di Tab
                            </>
                          )}
                        </button>
                      </TableCell>

                      <TableCell>
                        {cat.is_active ? (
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

                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {hasAnyPermission(['service:create', 'service:update', 'service:delete']) && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEditModal(cat)}
                                className="p-1.5 text-slate-600 hover:text-brand-600 hover:border-brand-300"
                                title="Edit Kategori & Kelola Item Terhubung"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handlePromptDelete(cat)}
                                className="p-1.5 text-slate-600 hover:text-rose-600 hover:border-rose-300"
                                title="Hapus Kategori"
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

      {/* Modal Unified: Tambah / Edit Kategori & Kelola Item Terhubung */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingCategory(null);
        }}
        title={editingCategory ? `Edit Kategori: ${editingCategory.name}` : 'Tambah Kategori Baru'}
        description={
          editingCategory
            ? 'Perbarui data kategori serta kelola daftar layanan dan produk yang terhubung pada kategori ini.'
            : 'Buat master pengelompokan baru untuk layanan treatment salon atau produk ritel.'
        }
        size="lg"
        footer={
          <Button
            variant="outline"
            onClick={() => {
              setIsModalOpen(false);
              setEditingCategory(null);
            }}
          >
            Tutup
          </Button>
        }
      >
        <div className="space-y-6 text-xs">
          {/* Section 1: Form Data Utama Kategori */}
          <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-brand-600" />
                <h3 className="font-bold text-slate-900 text-xs">Informasi Master Kategori</h3>
              </div>
              {editingCategory && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Total Item Terhubung:</span>
                  <span className="font-bold font-mono text-brand-600 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-100">
                    {(editingCategory.services?.length || 0) + (editingCategory.products?.length || 0)} Item
                  </span>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <Input
                label="Nama Kategori *"
                placeholder="Contoh: Pewarnaan & Balayage, Perawatan Rambut, Shampoo Ritel..."
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                autoFocus
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Tipe Pengelompokan *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                      formData.type === 'SERVICE'
                        ? 'border-brand-500 bg-brand-50/50 text-brand-900 font-bold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="catType"
                      value="SERVICE"
                      checked={formData.type === 'SERVICE'}
                      onChange={() => setFormData({ ...formData, type: 'SERVICE' })}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    <Scissors className="w-4 h-4 text-brand-600" />
                    <span className="text-xs">Layanan Treatment</span>
                  </label>

                  <label
                    className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                      formData.type === 'PRODUCT'
                        ? 'border-purple-500 bg-purple-50/50 text-purple-900 font-bold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="catType"
                      value="PRODUCT"
                      checked={formData.type === 'PRODUCT'}
                      onChange={() => setFormData({ ...formData, type: 'PRODUCT' })}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <Package className="w-4 h-4 text-purple-600" />
                    <span className="text-xs">Produk</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Deskripsi Singkat
                </label>
                <textarea
                  placeholder="Jelaskan jenis layanan atau produk dalam kategori ini..."
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all resize-none"
                />
              </div>

              {editingCategory && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="cat_is_active"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                  />
                  <label htmlFor="cat_is_active" className="text-xs font-semibold text-slate-700 cursor-pointer">
                    Kategori Aktif (Dapat dipilih saat membuat layanan / produk baru)
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/60">
                <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
                  {editingCategory ? 'Simpan Perubahan Kategori' : 'Simpan Kategori Baru'}
                </Button>
              </div>
            </form>
          </div>

          {/* Section 2: Kelola Item Terhubung (Hanya muncul saat mode Edit) */}
          {editingCategory && (
            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand-600" />
                  <h3 className="font-bold text-slate-900 text-xs">
                    Kelola Item Terhubung ({(editingCategory.services?.length || 0) + (editingCategory.products?.length || 0)})
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  Hubungkan atau lepaskan layanan & produk dari kategori ini
                </span>
              </div>

              {/* Form Tambah Item dengan Searchable Infinite Select (Multiple Select) */}
              <div className="p-3.5 bg-brand-50/40 rounded-2xl border border-brand-100/80 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-brand-900">
                  <PlusCircle className="w-3.5 h-3.5 text-brand-600" />
                  <span>Hubungkan Item ke Kategori Ini</span>
                </div>
                <form onSubmit={handlePromptAddItem} className="flex flex-col sm:flex-row items-center gap-2">
                  <div className="flex-1 w-full">
                    <SearchableInfiniteSelect
                      multiple={true}
                      placeholder="-- Cari & Pilih Layanan / Produk (Bisa Pilih Banyak) --"
                      searchPlaceholder="Ketik nama layanan atau SKU produk..."
                      items={availableItemOptions}
                      values={selectedItemsToAdd}
                      onChangeValues={(vals) => setSelectedItemsToAdd(vals)}
                      pageSize={6}
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    leftIcon={<PlusCircle className="w-4 h-4" />}
                    disabled={selectedItemsToAdd.length === 0 || isProcessingItem}
                    className="w-full sm:w-auto text-xs whitespace-nowrap shadow-sm h-9"
                  >
                    Hubungkan Item {selectedItemsToAdd.length > 0 ? `(${selectedItemsToAdd.length})` : ''}
                  </Button>
                </form>
                <p className="text-[10px] text-slate-400">
                  Pilih satu atau beberapa layanan/produk yang belum memiliki kategori. Item yang sudah terhubung dengan kategori lain tidak dapat ditambahkan sebelum dilepaskan dari kategori sebelumnya.
                </p>
              </div>

              {/* Batch Action Toolbar saat ada item yang dicentang */}
              {selectedItemsToRemove.length > 0 && (
                <div className="flex items-center justify-between p-2.5 px-3.5 bg-rose-50 border border-rose-200 rounded-xl animate-in fade-in-50">
                  <span className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    {selectedItemsToRemove.length} dari {(editingCategory.services?.length || 0) + (editingCategory.products?.length || 0)} item dipilih
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsBatchRemoveItemConfirmOpen(true)}
                    className="text-xs text-rose-700 bg-white hover:bg-rose-100 hover:text-rose-800 border-rose-300 shadow-xs h-7 px-2.5 font-bold"
                    leftIcon={<MinusCircle className="w-3.5 h-3.5" />}
                  >
                    Keluarkan Terpilih ({selectedItemsToRemove.length})
                  </Button>
                </div>
              )}

              {/* Tabel Daftar Item yang Terhubung */}
              {(!editingCategory.services?.length && !editingCategory.products?.length) ? (
                <div className="p-6 text-center bg-white rounded-2xl border border-slate-200 border-dashed">
                  <Layers className="w-8 h-8 mx-auto text-slate-300 mb-1.5 stroke-1" />
                  <p className="text-xs font-bold text-slate-600">Belum ada item yang terhubung</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Gunakan dropdown di atas untuk menghubungkan layanan atau produk ke kategori ini.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50 text-[11px]">
                        <TableHead className="w-10 text-center">
                          <input
                            type="checkbox"
                            checked={
                              getAllConnectedItemCompoundIds().length > 0 &&
                              selectedItemsToRemove.length === getAllConnectedItemCompoundIds().length
                            }
                            onChange={handleSelectAllItemsToRemove}
                            className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                            title="Pilih / Batalkan Semua Item"
                          />
                        </TableHead>
                        <TableHead className="font-bold">Nama Item</TableHead>
                        <TableHead className="font-bold">Kode / SKU</TableHead>
                        <TableHead className="font-bold">Tipe</TableHead>
                        <TableHead className="font-bold">Harga</TableHead>
                        <TableHead className="font-bold">Status</TableHead>
                        <TableHead className="text-right font-bold">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {/* Services */}
                      {(editingCategory.services || []).map((srv) => {
                        const compoundId = `SERVICE::${srv.id}`;
                        const isChecked = selectedItemsToRemove.includes(compoundId);
                        return (
                          <TableRow
                            key={`srv-${srv.id}`}
                            className={`hover:bg-slate-50/70 text-xs transition-colors ${
                              isChecked ? 'bg-rose-50/40' : ''
                            }`}
                          >
                            <TableCell className="w-10 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleItemToRemove(compoundId)}
                                className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                              />
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                                  <Scissors className="w-3.5 h-3.5" />
                                </div>
                                <span className="font-bold text-slate-900">{srv.name}</span>
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-600">{srv.duration_minutes ? `${srv.duration_minutes} menit` : '-'}</TableCell>
                            <TableCell>
                              <Badge variant="brand" size="sm">Layanan</Badge>
                            </TableCell>
                            <TableCell className="font-mono font-bold text-slate-800 text-[11px]">
                              Rp {Number(srv.price || 0).toLocaleString('id-ID')}
                            </TableCell>
                            <TableCell>
                              {srv.is_active ? (
                                <Badge variant="success" size="sm">Aktif</Badge>
                              ) : (
                                <Badge variant="default" size="sm">Nonaktif</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handlePromptRemoveItem({ id: srv.id, name: srv.name, type: 'SERVICE' })}
                                className="text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-300 px-2 py-1"
                                title="Lepaskan Layanan dari Kategori Ini"
                              >
                                <MinusCircle className="w-3.5 h-3.5 mr-1" />
                                Keluarkan
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}

                      {/* Products */}
                      {(editingCategory.products || []).map((prod) => {
                        const compoundId = `PRODUCT::${prod.id}`;
                        const isChecked = selectedItemsToRemove.includes(compoundId);
                        return (
                          <TableRow
                            key={`prod-${prod.id}`}
                            className={`hover:bg-slate-50/70 text-xs transition-colors ${
                              isChecked ? 'bg-rose-50/40' : ''
                            }`}
                          >
                            <TableCell className="w-10 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleItemToRemove(compoundId)}
                                className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                              />
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                                  <Package className="w-3.5 h-3.5" />
                                </div>
                                <span className="font-bold text-slate-900">{prod.name}</span>
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-600">{prod.sku || '—'}</TableCell>
                            <TableCell>
                              <Badge variant="purple" size="sm">Produk</Badge>
                            </TableCell>
                            <TableCell className="font-mono font-bold text-slate-800 text-[11px]">
                              Rp {Number(prod.sell_price || 0).toLocaleString('id-ID')}
                            </TableCell>
                            <TableCell>
                              {prod.is_active ? (
                                <Badge variant="success" size="sm">Aktif</Badge>
                              ) : (
                                <Badge variant="default" size="sm">Nonaktif</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handlePromptRemoveItem({ id: prod.id, name: prod.name, type: 'PRODUCT' })}
                                className="text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-300 px-2 py-1"
                                title="Lepaskan Produk dari Kategori Ini"
                              >
                                <MinusCircle className="w-3.5 h-3.5 mr-1" />
                                Keluarkan
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Read-Only: List Item Terhubung (Muncul Saat Klik Angka Jumlah Terhubung) */}
      {viewingCategory && (
        <Modal
          isOpen={isViewItemsModalOpen}
          onClose={() => {
            setIsViewItemsModalOpen(false);
            setViewingCategory(null);
          }}
          title={`Daftar Item: ${viewingCategory.name}`}
          description={`Daftar seluruh layanan treatment dan produk yang terhubung dengan kategori "${viewingCategory.name}".`}
          size="lg"
          footer={
            <Button
              variant="outline"
              onClick={() => {
                setIsViewItemsModalOpen(false);
                setViewingCategory(null);
              }}
            >
              Tutup
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            {/* Header info badge */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center font-bold">
                  {viewingCategory.type === 'SERVICE' ? (
                    <Scissors className="w-4 h-4" />
                  ) : (
                    <Package className="w-4 h-4 text-purple-600" />
                  )}
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-xs">{viewingCategory.name}</h4>
                  <p className="text-[10px] text-slate-500">{viewingCategory.description || 'Tidak ada deskripsi'}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Total Item:</span>
                <span className="font-bold font-mono text-xs text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                  {(viewingCategory.services?.length || 0) + (viewingCategory.products?.length || 0)}
                </span>
              </div>
            </div>

            {/* Read-Only Items Table */}
            {(!viewingCategory.services?.length && !viewingCategory.products?.length) ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 border-dashed">
                <Layers className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-1" />
                <p className="text-xs font-bold text-slate-600">Belum ada item yang terhubung dengan kategori ini</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Untuk menambahkan item, gunakan tombol Edit pada tabel kategori.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50 text-[11px]">
                      <TableHead className="font-bold">Nama Item</TableHead>
                      <TableHead className="font-bold">Kode / SKU</TableHead>
                      <TableHead className="font-bold">Tipe Item</TableHead>
                      <TableHead className="font-bold">Harga</TableHead>
                      <TableHead className="font-bold">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {/* Services */}
                    {(viewingCategory.services || []).map((srv) => (
                      <TableRow key={`ro-srv-${srv.id}`} className="hover:bg-slate-50/70 text-xs">
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                              <Scissors className="w-3.5 h-3.5" />
                            </div>
                            <span className="font-bold text-slate-900">{srv.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-[11px] text-slate-600">{srv.duration_minutes ? `${srv.duration_minutes} menit` : '-'}</TableCell>
                        <TableCell>
                          <Badge variant="brand" size="sm">Layanan Treatment</Badge>
                        </TableCell>
                        <TableCell className="font-mono font-bold text-slate-800 text-[11px]">
                          Rp {Number(srv.price || 0).toLocaleString('id-ID')}
                        </TableCell>
                        <TableCell>
                          {srv.is_active ? (
                            <Badge variant="success" size="sm">Aktif</Badge>
                          ) : (
                            <Badge variant="default" size="sm">Nonaktif</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}

                    {/* Products */}
                    {(viewingCategory.products || []).map((prod) => (
                      <TableRow key={`ro-prod-${prod.id}`} className="hover:bg-slate-50/70 text-xs">
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                              <Package className="w-3.5 h-3.5" />
                            </div>
                            <span className="font-bold text-slate-900">{prod.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-[11px] text-slate-600">{prod.sku || '—'}</TableCell>
                        <TableCell>
                          <Badge variant="purple" size="sm">Produk</Badge>
                        </TableCell>
                        <TableCell className="font-mono font-bold text-slate-800 text-[11px]">
                          Rp {Number(prod.sell_price || 0).toLocaleString('id-ID')}
                        </TableCell>
                        <TableCell>
                          {prod.is_active ? (
                            <Badge variant="success" size="sm">Aktif</Badge>
                          ) : (
                            <Badge variant="default" size="sm">Nonaktif</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="p-3 bg-brand-50/60 rounded-xl border border-brand-100 flex items-center gap-2 text-[11px] text-brand-800">
              <Info className="w-4 h-4 shrink-0 text-brand-600" />
              <span>Modal ini hanya menampilkan daftar item (Read-Only). Untuk menambah atau melepaskan item, gunakan tombol <strong>Edit</strong> pada tabel.</span>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Afirmasi Simpan / Ubah Kategori */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={executeSaveCategory}
        title={editingCategory ? 'Konfirmasi Perubahan Kategori' : 'Konfirmasi Pembuatan Kategori'}
        message={`Apakah Anda yakin ingin ${editingCategory ? 'menyimpan perubahan' : 'menambahkan'} kategori "${formData.name}"?`}
        confirmText={editingCategory ? 'Ya, Simpan Perubahan' : 'Ya, Buat Kategori'}
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Hapus Kategori */}
      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => {
          setIsDeleteConfirmOpen(false);
          setDeletingCat(null);
        }}
        onConfirm={executeDeleteCategory}
        title="Konfirmasi Hapus Kategori"
        message={`Apakah Anda yakin ingin menghapus kategori "${deletingCat?.name}"? Data yang dihapus tidak dapat dikembalikan.`}
        confirmText="Ya, Hapus Kategori"
        variant="danger"
      />

      <ConfirmModal
        isOpen={isBulkDeleteOpen}
        onClose={() => {
          if (!isBulkDeleting) setIsBulkDeleteOpen(false);
        }}
        onConfirm={executeBulkDelete}
        isLoading={isBulkDeleting}
        title="Hapus Kategori Terpilih"
        message={`Hapus ${selection.ids.length} kategori terpilih? Layanan dan produk yang terhubung akan dilepas dari kategori dan tetap tersedia.`}
        confirmText="Ya, Hapus"
        variant="danger"
      />

      {/* Modal Afirmasi Hubungkan Item ke Kategori */}
      <ConfirmModal
        isOpen={isAddItemConfirmOpen}
        onClose={() => setIsAddItemConfirmOpen(false)}
        onConfirm={executeAddItem}
        title="Konfirmasi Hubungkan Item"
        message={
          selectedItemsToAdd.length === 1
            ? `Apakah Anda yakin ingin menghubungkan "${availableItemOptions.find((o) => o.id === selectedItemsToAdd[0])?.label}" ke kategori "${editingCategory?.name}"?`
            : `Apakah Anda yakin ingin menghubungkan ${selectedItemsToAdd.length} item terpilih ke kategori "${editingCategory?.name}"?`
        }
        confirmText={selectedItemsToAdd.length === 1 ? 'Ya, Hubungkan' : `Ya, Hubungkan ${selectedItemsToAdd.length} Item`}
        isLoading={isProcessingItem}
      />

      {/* Modal Afirmasi Hapus 1 Item dari Kategori */}
      <ConfirmModal
        isOpen={isRemoveItemConfirmOpen}
        onClose={() => {
          setIsRemoveItemConfirmOpen(false);
          setRemovingItem(null);
        }}
        onConfirm={executeRemoveItem}
        title="Konfirmasi Lepas Item"
        message={`Apakah Anda yakin ingin melepaskan "${removingItem?.name}" dari kategori "${editingCategory?.name}"? Item tidak dihapus dari sistem, hanya kategori yang dikosongkan.`}
        confirmText="Ya, Lepaskan"
        variant="danger"
        isLoading={isProcessingItem}
      />

      {/* Modal Afirmasi Hapus Banyak Item (Batch Remove) */}
      <ConfirmModal
        isOpen={isBatchRemoveItemConfirmOpen}
        onClose={() => setIsBatchRemoveItemConfirmOpen(false)}
        onConfirm={executeBatchRemoveItems}
        title="Konfirmasi Lepas Banyak Item"
        message={`Apakah Anda yakin ingin melepaskan ${selectedItemsToRemove.length} item terpilih dari kategori "${editingCategory?.name}"? Item tidak dihapus dari sistem, hanya kategorinya yang dikosongkan.`}
        confirmText={`Ya, Lepaskan ${selectedItemsToRemove.length} Item`}
        variant="danger"
        isLoading={isProcessingItem}
      />
    </div>
  );
};

export default CategoriesPage;

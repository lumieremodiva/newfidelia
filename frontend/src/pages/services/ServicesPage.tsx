import React, { useState, useEffect, useMemo } from 'react';
import { serviceService } from '../../services/serviceService';
import { inventoryService } from '../../services/inventoryService';
import { categoryService } from '../../services/categoryService';
import { unitService } from '../../services/unitService';
import { Service, CommissionType, Product, ServiceRecipe, Category, Unit } from '../../types';
import {
  Scissors,
  Plus,
  Edit2,
  Trash2,
  Layers,
  Search,
  Filter,
  Eye,
  CheckCircle2,
  PackageCheck,
  CheckSquare,
  Square,
  PanelTop,
  PanelTopClose
} from 'lucide-react';
import Button from '../../components/ui/Button';
import BulkSelectActions, { useBulkSelection } from '../../components/ui/BulkSelectActions';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';
import { useAuth } from '../../hooks/useAuth';
import ImportExportButtons from '../../components/ui/ImportExportButtons';
import { clsx } from 'clsx';
import SearchableInfiniteSelect, { InfiniteSelectItem } from '../../components/ui/SearchableInfiniteSelect';

export const ServicesPage: React.FC = () => {
  const toast = useToast();
  const { hasAnyPermission } = useAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [backbarProducts, setBackbarProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Service Create/Edit Modal
  const [isServiceModalOpen, setIsServiceModalOpen] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [name, setName] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [duration, setDuration] = useState<number>(45);
  const [price, setPrice] = useState<number>(150000);
  const [commissionType, setCommissionType] = useState<CommissionType>('PERCENT');
  const [commissionValue, setCommissionValue] = useState<number>(10);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Connected Ingredients State (in Edit Modal)
  const [currentRecipes, setCurrentRecipes] = useState<ServiceRecipe[]>([]);
  const [selectedProductToAdd, setSelectedProductToAdd] = useState<string>('');
  const [selectedProductQtyToAdd, setSelectedProductQtyToAdd] = useState<number>(50);
  const [selectedProductUnitToAdd, setSelectedProductUnitToAdd] = useState<string>('g');
  const [selectedIngredientIndexesToRemove, setSelectedIngredientIndexesToRemove] = useState<number[]>([]);

  // View Only Ingredients Modal State
  const [isViewIngredientsModalOpen, setIsViewIngredientsModalOpen] = useState<boolean>(false);
  const [viewingServiceForIngredients, setViewingServiceForIngredients] = useState<Service | null>(null);
  const [viewIngredientsSearch, setViewIngredientsSearch] = useState<string>('');

  // Confirmation Modals State
  const [isSaveServiceConfirmOpen, setIsSaveServiceConfirmOpen] = useState<boolean>(false);
  const [isDeleteServiceConfirmOpen, setIsDeleteServiceConfirmOpen] = useState<boolean>(false);
  const [deletingService, setDeletingService] = useState<Service | null>(null);
  const [isSaveRecipesConfirmOpen, setIsSaveRecipesConfirmOpen] = useState<boolean>(false);
  const [isBatchRemoveIngredientsConfirmOpen, setIsBatchRemoveIngredientsConfirmOpen] = useState<boolean>(false);
  const [singleRemoveIndex, setSingleRemoveIndex] = useState<number | null>(null);

  const normalizeService = (srv: any): Service => ({
    ...srv,
    recipes: (srv.recipes || []).map((r: any) => ({
      id: r.id,
      service_id: r.service_id,
      product_id: r.product_id,
      product_name: r.product_name || r.product?.name || 'Bahan Baku',
      product_unit: r.product_unit || r.product?.unit || 'unit',
      unit: r.unit || r.product_unit || r.product?.unit || 'g',
      quantity_used: r.quantity_used,
    })),
  });

  const loadServicesData = async () => {
    try {
      const [srvList, prodList, catList, unitList] = await Promise.all([
        serviceService.getServices(),
        inventoryService.getProducts('BACKBAR'),
        categoryService.getCategories('SERVICE'),
        unitService.getUnits(true),
      ]);
      setServices((srvList || []).map(normalizeService));
      setBackbarProducts(prodList || []);
      setCategories(catList || []);
      setUnits(unitList || []);
      if (unitList && unitList.length > 0) {
        setSelectedProductUnitToAdd(unitList[0].symbol || unitList[0].name);
      }
    } catch (err: any) {
      toast.error('Gagal Memuat Layanan', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadServicesData();
  }, []);

  /**
   * Menampilkan / menyembunyikan kategori layanan sebagai tab di katalog kasir.
   * Pengaturan disimpan pada kategori, karena satu tab berisi semua layanan kategori itu.
   */
  const [posTabPendingId, setPosTabPendingId] = useState<string>('');

  const categoryOfService = (srv: Service): Category | undefined =>
    categories.find((cat) => cat.id === srv.category_id || cat.name === srv.category);

  const handleTogglePosTab = async (srv: Service) => {
    const cat = categoryOfService(srv);
    if (!cat) {
      toast.error('Kategori Belum Terhubung', `Layanan "${srv.name}" belum memiliki kategori.`);
      return;
    }
    const next = cat.show_in_pos === false; // false -> true (tampilkan), selain itu sembunyikan
    setPosTabPendingId(cat.id);
    try {
      await categoryService.updateCategory(cat.id, { show_in_pos: next });
      setCategories((prev) =>
        prev.map((item) => (item.id === cat.id ? { ...item, show_in_pos: next } : item))
      );
      toast.success(
        next ? 'Tab Kasir Ditampilkan' : 'Tab Kasir Disembunyikan',
        next
          ? `Kategori "${cat.name}" kini muncul sebagai tab di kasir.`
          : `Kategori "${cat.name}" tidak lagi muncul sebagai tab di kasir.`
      );
    } catch (err: any) {
      toast.error('Gagal Mengubah Tab Kasir', err.message);
    } finally {
      setPosTabPendingId('');
    }
  };

  // Category items for SearchableInfiniteSelect (in Form Modal)
  const categorySelectItems: InfiniteSelectItem[] = useMemo(() => {
    return categories.map((cat) => ({
      id: cat.name,
      label: cat.name,
      subLabel: cat.description || `Tipe: ${cat.type}`,
      badge: cat.type === 'SERVICE' ? 'Layanan' : 'Produk & Layanan',
      avatarText: 'KT',
    }));
  }, [categories]);

  // Category filter items for SearchableInfiniteSelect (in Toolbar Filter)
  const categoryFilterItems: InfiniteSelectItem[] = useMemo(() => {
    const allOption: InfiniteSelectItem = {
      id: 'ALL',
      label: 'Semua Kategori Layanan',
      badge: `${services.length} Layanan`,
      avatarText: 'ALL',
    };
    const categoryOptions = categories.map((cat) => {
      const count = services.filter((s) => s.category === cat.name || s.category_id === cat.id).length;
      return {
        id: cat.name,
        label: cat.name,
        subLabel: cat.description || `Tipe: ${cat.type}`,
        badge: `${count} Layanan`,
        avatarText: 'KT',
      };
    });
    return [allOption, ...categoryOptions];
  }, [categories, services]);

  // Unit options for SearchableInfiniteSelect
  const unitSelectOptions = useMemo(() => {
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
      { value: 'g', label: 'Gram (g)', badge: 'GR' },
      { value: 'ml', label: 'Mililiter (ml)', badge: 'ML' },
      { value: 'pcs', label: 'Pieces (pcs)', badge: 'PCS' },
      { value: 'pump', label: 'Pump', badge: 'PMP' },
      { value: 'tetes', label: 'Tetes', badge: 'TTS' },
      { value: 'sachet', label: 'Sachet', badge: 'SCH' },
    ];
  }, [units]);

  // Backbar product items for SearchableInfiniteSelect
  const backbarSelectItems: InfiniteSelectItem[] = useMemo(() => {
    const connectedProductIds = new Set(currentRecipes.map((r) => r.product_id));
    return backbarProducts.map((prod) => {
      const isConnected = connectedProductIds.has(prod.id);
      return {
        id: prod.id,
        label: prod.name,
        subLabel: `Satuan: ${prod.unit} • Sisa Stok: ${prod.stock_qty} ${prod.unit}`,
        badge: isConnected ? 'Sudah Terhubung' : `${prod.stock_qty} ${prod.unit}`,
        avatarText: 'BB',
        disabled: isConnected,
      };
    });
  }, [backbarProducts, currentRecipes]);

  const handleOpenCreate = () => {
    setEditingService(null);
    setName('');
    const defaultCat = categories.length > 0 ? categories[0] : null;
    setCategory(defaultCat?.name || '');
    setCategoryId(defaultCat?.id || '');
    setDuration(45);
    setPrice(150000);
    setCommissionType('PERCENT');
    setCommissionValue(10); // Default komisi 10%
    setCurrentRecipes([]);
    setSelectedProductToAdd('');
    setSelectedProductQtyToAdd(50);
    setSelectedProductUnitToAdd(units[0]?.symbol || 'g');
    setSelectedIngredientIndexesToRemove([]);
    setIsServiceModalOpen(true);
  };

  const handleOpenEdit = (srv: Service) => {
    const normalized = normalizeService(srv);
    setEditingService(normalized);
    setName(normalized.name);
    const matchedCat = categories.find((c) => c.id === normalized.category_id || c.name === normalized.category);
    setCategory(matchedCat?.name || normalized.category);
    setCategoryId(matchedCat?.id || normalized.category_id || '');
    setDuration(normalized.duration_minutes);
    setPrice(normalized.price);
    setCommissionType(normalized.commission_type || 'PERCENT');
    setCommissionValue(normalized.commission_value || 10);
    setCurrentRecipes(normalized.recipes ? [...normalized.recipes] : []);
    setSelectedProductToAdd('');
    setSelectedProductQtyToAdd(50);
    setSelectedProductUnitToAdd(units[0]?.symbol || 'g');
    setSelectedIngredientIndexesToRemove([]);
    setIsServiceModalOpen(true);
  };

  const handleSelectProductToAdd = (prodId: string) => {
    setSelectedProductToAdd(prodId);
    const prod = backbarProducts.find((p) => p.id === prodId);
    if (prod && prod.unit) {
      // Find matching unit symbol if exists
      const match = units.find(
        (u) =>
          u.symbol.toLowerCase() === prod.unit.toLowerCase() ||
          u.name.toLowerCase() === prod.unit.toLowerCase() ||
          u.code.toLowerCase() === prod.unit.toLowerCase()
      );
      setSelectedProductUnitToAdd(match ? match.symbol : prod.unit);
    }
  };

  const handleCategoryChange = (catName: string) => {
    setCategory(catName);
    const selected = categories.find((c) => c.name === catName);
    if (selected) {
      setCategoryId(selected.id);
    }
  };

  const handleOpenViewIngredientsModal = (srv: Service) => {
    const normalized = normalizeService(srv);
    setViewingServiceForIngredients(normalized);
    setViewIngredientsSearch('');
    setIsViewIngredientsModalOpen(true);
  };

  const handleFormSubmitService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Data Belum Lengkap', 'Nama layanan wajib diisi.');
      return;
    }
    if (!category.trim()) {
      toast.error('Kategori Wajib Dipilih', 'Setiap layanan wajib memiliki 1 kategori.');
      return;
    }
    setIsSaveServiceConfirmOpen(true);
  };

  const executeSaveService = async () => {
    setIsSubmitting(true);
    try {
      if (editingService) {
        await serviceService.updateService(editingService.id, {
          name: name.trim(),
          category,
          category_id: categoryId || undefined,
          duration_minutes: duration,
          price,
          commission_type: commissionType,
          commission_value: commissionValue,
        });
        // Also save recipes if in edit mode
        if (currentRecipes.length > 0 || (editingService.recipes && editingService.recipes.length > 0)) {
          await serviceService.saveRecipes(editingService.id, currentRecipes);
        }
        toast.success('Layanan Diperbarui', `${name} dan bahan-bahan berhasil disimpan.`);
      } else {
        await serviceService.createService({
          name: name.trim(),
          category,
          category_id: categoryId || undefined,
          duration_minutes: duration,
          price,
          commission_type: commissionType,
          commission_value: commissionValue,
          is_active: true,
          recipes: currentRecipes,
        });
        toast.success('Layanan Dibuat', `${name} berhasil ditambahkan.`);
      }

      setIsSaveServiceConfirmOpen(false);
      setIsServiceModalOpen(false);
      loadServicesData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Layanan', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptDeleteService = (srv: Service) => {
    setDeletingService(srv);
    setIsDeleteServiceConfirmOpen(true);
  };

  const executeDeleteService = async () => {
    if (!deletingService) return;
    try {
      const permanent = await serviceService.deleteService(deletingService.id);
      toast.success(
        permanent ? 'Layanan Dihapus' : 'Layanan Dinonaktifkan',
        permanent
          ? `${deletingService.name} dihapus permanen.`
          : `${deletingService.name} sudah pernah dipakai transaksi, jadi hanya dinonaktifkan agar riwayat penjualan tetap utuh.`
      );
      setIsDeleteServiceConfirmOpen(false);
      setDeletingService(null);
      loadServicesData();
    } catch (err: any) {
      toast.error('Gagal Menghapus Layanan', err.message || 'Layanan tidak dapat dihapus.');
    }
  };

  const selection = useBulkSelection(services);
  const canBulkDelete = hasAnyPermission(['service:delete', 'service:manage']);
  const showSelection = canBulkDelete && selection.selecting;
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const executeBulkDelete = async () => {
    if (!canBulkDelete || isBulkDeleting || selection.ids.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const count = await serviceService.deleteSelectedServices(selection.ids);
      toast.success('Layanan Dinonaktifkan', `${count} layanan dinonaktifkan.`);
      setIsBulkDeleteOpen(false);
      selection.reset();
      await loadServicesData();
    } catch (err) {
      toast.error('Gagal Menghapus', err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus layanan.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Connected Ingredients Handlers (Inside Edit Modal)
  const handleAddIngredientToService = () => {
    if (!selectedProductToAdd) {
      toast.warning('Pilih Bahan Baku', 'Silakan pilih bahan baku yang ingin dihubungkan.');
      return;
    }
    const prod = backbarProducts.find((p) => p.id === selectedProductToAdd);
    if (!prod) return;

    if (currentRecipes.some((r) => r.product_id === selectedProductToAdd)) {
      toast.warning('Bahan Sudah Terhubung', 'Bahan baku ini sudah ada di dalam daftar.');
      return;
    }

    const qty = Number(selectedProductQtyToAdd) || 1;
    const chosenUnit = selectedProductUnitToAdd || prod.unit || 'g';
    setCurrentRecipes([
      ...currentRecipes,
      {
        product_id: prod.id,
        product_name: prod.name,
        product_unit: prod.unit,
        unit: chosenUnit,
        quantity_used: qty,
      },
    ]);
    setSelectedProductToAdd('');
    setSelectedProductQtyToAdd(50);
    toast.success('Bahan Ditambahkan', `${prod.name} (${qty} ${chosenUnit}) ditambahkan ke daftar.`);
  };

  const handleUpdateRecipeQty = (idx: number, qty: number) => {
    const updated = [...currentRecipes];
    updated[idx].quantity_used = qty;
    setCurrentRecipes(updated);
  };

  const handleUpdateRecipeUnit = (idx: number, newUnit: string) => {
    const updated = [...currentRecipes];
    updated[idx].unit = newUnit;
    setCurrentRecipes(updated);
  };

  const handleToggleSelectIngredient = (idx: number) => {
    if (selectedIngredientIndexesToRemove.includes(idx)) {
      setSelectedIngredientIndexesToRemove(selectedIngredientIndexesToRemove.filter((i) => i !== idx));
    } else {
      setSelectedIngredientIndexesToRemove([...selectedIngredientIndexesToRemove, idx]);
    }
  };

  const handleToggleSelectAllIngredients = () => {
    if (selectedIngredientIndexesToRemove.length === currentRecipes.length) {
      setSelectedIngredientIndexesToRemove([]);
    } else {
      setSelectedIngredientIndexesToRemove(currentRecipes.map((_, idx) => idx));
    }
  };

  const executeBatchRemoveIngredients = () => {
    const removeSet = new Set(selectedIngredientIndexesToRemove);
    const updated = currentRecipes.filter((_, idx) => !removeSet.has(idx));
    setCurrentRecipes(updated);
    setSelectedIngredientIndexesToRemove([]);
    setIsBatchRemoveIngredientsConfirmOpen(false);
    toast.success('Bahan Dikeluarkan', `${removeSet.size} bahan berhasil dikeluarkan.`);
  };

  const executeSingleRemoveIngredient = () => {
    if (singleRemoveIndex === null) return;
    const itemToRemove = currentRecipes[singleRemoveIndex];
    const updated = [...currentRecipes];
    updated.splice(singleRemoveIndex, 1);
    setCurrentRecipes(updated);
    setSingleRemoveIndex(null);
    toast.success('Bahan Dikeluarkan', `${itemToRemove?.product_name || 'Bahan'} berhasil dikeluarkan.`);
  };

  const executeSaveOnlyRecipes = async () => {
    if (!editingService) return;
    setIsSubmitting(true);
    try {
      await serviceService.saveRecipes(editingService.id, currentRecipes);
      toast.success('Bahan-bahan Disimpan!', `Daftar bahan untuk "${editingService.name}" berhasil diperbarui.`);
      setIsSaveRecipesConfirmOpen(false);
      loadServicesData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Bahan', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredServices = services.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat =
      selectedCategoryFilter === 'ALL' ||
      s.category === selectedCategoryFilter ||
      (s as any).category_id === selectedCategoryFilter;
    return matchesSearch && matchesCat;
  });

  // Filter ingredients inside View-Only Modal
  const filteredViewIngredients = useMemo(() => {
    if (!viewingServiceForIngredients?.recipes) return [];
    if (!viewIngredientsSearch.trim()) return viewingServiceForIngredients.recipes;
    const query = viewIngredientsSearch.toLowerCase().trim();
    return viewingServiceForIngredients.recipes.filter(
      (r) =>
        r.product_name?.toLowerCase().includes(query) ||
        r.product_unit?.toLowerCase().includes(query)
    );
  }, [viewingServiceForIngredients, viewIngredientsSearch]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Layanan
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manajemen Katalog Layanan Salon, Tarif, dan Skema Komisi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ImportExportButtons
            entity="services"
            canImport={hasAnyPermission(['service:create', 'service:update', 'service:delete', 'service:manage'])}
            onImported={loadServicesData}
          />
          <Button
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleOpenCreate}
            className="shadow-sm font-bold text-xs"
          >
            Tambah Layanan Baru
          </Button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
        <div className="relative flex-1 sm:min-w-40">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari layanan salon berdasarkan nama atau kategori..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canBulkDelete && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <BulkSelectActions
                controlClassName="h-9 px-3 rounded-xl"
                selection={selection}
                total={services.length}
                onDelete={() => setIsBulkDeleteOpen(true)}
                disabled={isLoading || isBulkDeleting}
              />
            </div>
          )}
          {/* Dynamic Searchable Category Filter Dropdown */}
          <div className="min-w-0 flex-1 sm:w-72 sm:flex-none">
            <SearchableInfiniteSelect
              placeholder="Semua Kategori Layanan"
              searchPlaceholder="Cari kategori layanan..."
              items={categoryFilterItems}
              value={selectedCategoryFilter}
              onChange={(val) => setSelectedCategoryFilter(val || 'ALL')}
              multiple={false}
            />
          </div>
        </div>
      </div>

      {/* Services Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              {showSelection && <TableHead className="w-10"><span className="sr-only">Pilih layanan</span></TableHead>}
              <TableHead>Nama Layanan</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead>Durasi</TableHead>
              <TableHead>Harga Jual</TableHead>
              <TableHead>Skema Komisi</TableHead>
              <TableHead>Bahan-bahan</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={showSelection ? 8 : 7} className="text-center py-10 text-xs text-slate-400">
                  Memuat data layanan...
                </TableCell>
              </TableRow>
            ) : filteredServices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={showSelection ? 8 : 7} className="text-center py-10 text-xs text-slate-400">
                  Tidak ada data layanan yang ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              filteredServices.map((srv) => {
                const ingredientCount = srv.recipes?.length || 0;
                return (
                  <TableRow key={srv.id} className="hover:bg-slate-50/60 transition-colors">
                    {showSelection && (
                      <TableCell>
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${srv.name}`}
                          checked={selection.ids.includes(srv.id)}
                          onChange={() => selection.toggle(srv.id)}
                          disabled={isBulkDeleting}
                          className="h-4 w-4 accent-brand-600"
                        />
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0 border border-brand-100">
                          <Scissors className="w-4 h-4" />
                        </div>
                        <p className="font-bold text-xs text-slate-900">{srv.name}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="brand" size="sm">
                        {srv.category}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">{srv.duration_minutes} menit</TableCell>
                    <TableCell className="font-mono font-bold text-xs text-slate-900">
                      Rp {srv.price.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-emerald-600">
                      {srv.commission_type === 'PERCENT'
                        ? `${srv.commission_value || 10}% (Rp ${Math.round(((srv.price || 0) * (srv.commission_value || 10)) / 100).toLocaleString('id-ID')})`
                        : `Rp ${(srv.commission_value || 0).toLocaleString('id-ID')} Fixed`}
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => handleOpenViewIngredientsModal(srv)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-50 text-slate-800 border border-slate-200 hover:bg-brand-50 hover:border-brand-300 hover:text-brand-700 transition-all cursor-pointer shadow-xs group"
                        title="Klik untuk melihat daftar bahan baku yang terhubung (Hanya Lihat)"
                      >
                        <Layers className="w-3.5 h-3.5 text-slate-400 group-hover:text-brand-600" />
                        <span>{ingredientCount}</span>
                        <Eye className="w-3 h-3 text-slate-400 group-hover:text-brand-600 opacity-0 group-hover:opacity-100 transition-opacity ml-0.5" />
                      </button>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {(() => {
                          const cat = categoryOfService(srv);
                          const shown = cat ? cat.show_in_pos !== false : true;
                          const disabled = !cat || posTabPendingId === cat?.id;
                          return (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={disabled}
                              onClick={() => handleTogglePosTab(srv)}
                              className={clsx(
                                'px-2 py-1 gap-1 text-[10px] font-bold border',
                                disabled && 'opacity-40 cursor-not-allowed',
                                shown
                                  ? 'bg-brand-50 border-brand-200 text-brand-700 hover:bg-brand-100'
                                  : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                              )}
                              title={
                                !cat
                                  ? 'Layanan ini belum punya kategori'
                                  : shown
                                  ? `Kategori "${cat.name}" TAMPIL sebagai tab di kasir — klik untuk menyembunyikan`
                                  : `Kategori "${cat.name}" disembunyikan dari tab kasir — klik untuk menampilkan`
                              }
                            >
                              {shown ? (
                                <PanelTop className="w-3.5 h-3.5" />
                              ) : (
                                <PanelTopClose className="w-3.5 h-3.5" />
                              )}
                              <span>Tab</span>
                            </Button>
                          );
                        })()}
                        <Button
                          size="sm"
                          variant="ghost"
                          leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                          onClick={() => handleOpenEdit(srv)}
                          className="text-xs text-slate-600 hover:text-brand-600"
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handlePromptDeleteService(srv)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Hapus Layanan"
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

      {/* Modal Unified: Tambah / Edit Layanan & Kelola Bahan-bahan */}
      <Modal
        isOpen={isServiceModalOpen}
        onClose={() => {
          setIsServiceModalOpen(false);
          setEditingService(null);
        }}
        title={editingService ? `Edit Layanan: ${editingService.name}` : 'Tambah Layanan Baru'}
        description={
          editingService
            ? 'Perbarui data tarif, durasi, skema komisi, serta kelola bahan-bahan baku yang terhubung.'
            : 'Buat data layanan salon baru dengan skema komisi default 10%.'
        }
        size="lg"
        footer={
          <Button
            variant="outline"
            onClick={() => {
              setIsServiceModalOpen(false);
              setEditingService(null);
            }}
          >
            Tutup
          </Button>
        }
      >
        <div className="space-y-6 text-xs">
          {/* Section 1: Informasi Data Layanan */}
          <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scissors className="w-4 h-4 text-brand-600" />
                <h3 className="font-bold text-slate-900 text-xs">Informasi Layanan</h3>
              </div>
              {editingService && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Total Bahan Terhubung:</span>
                  <span className="font-bold font-mono text-brand-600 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-100">
                    {currentRecipes.length} Bahan
                  </span>
                </div>
              )}
            </div>

            <form onSubmit={handleFormSubmitService} className="space-y-3.5">
              <Input
                label="Nama Layanan *"
                placeholder="Contoh: Potong Rambut Pria / Balayage Toning"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
              />

              {/* Kategori Layanan via SearchableInfiniteSelect */}
              <div>
                <SearchableInfiniteSelect
                  label="Kategori Layanan * (Wajib memilih 1 kategori)"
                  placeholder="-- Pilih Satu Kategori Layanan --"
                  searchPlaceholder="Cari kategori layanan..."
                  items={categorySelectItems}
                  value={category}
                  onChange={(val) => handleCategoryChange(val)}
                  multiple={false}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Durasi (Menit) *"
                  type="number"
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  required
                />
                <Input
                  label="Harga Jual (Rp) *"
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  required
                />
              </div>

              {/* Skema Komisi General (Default 10%) */}
              <div className="p-3.5 bg-white rounded-xl border border-brand-100/80 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-brand-900">Skema Komisi</h4>
                  <span className="text-[10px] text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full font-semibold border border-brand-100">
                    Default 10%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tipe Komisi</label>
                    <SearchableInfiniteSelect
                      options={[
                        { value: 'PERCENT', label: 'Persentase (%) dari Harga', badge: '%' },
                        { value: 'FIXED', label: 'Nominal Tetap (Rp)', badge: 'Rp' },
                      ]}
                      value={commissionType}
                      onChange={(val) => setCommissionType((val || 'PERCENT') as CommissionType)}
                      multiple={false}
                      clearable={false}
                      size="sm"
                    />
                  </div>

                  <Input
                    label={commissionType === 'PERCENT' ? 'Nilai Persen (%)' : 'Nominal Komisi (Rp)'}
                    type="number"
                    value={commissionValue}
                    onChange={(e) => setCommissionValue(Number(e.target.value))}
                    required
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <Button type="submit" variant="primary" isLoading={isSubmitting}>
                  {editingService ? 'Simpan Perubahan Informasi' : 'Tambah Layanan'}
                </Button>
              </div>
            </form>
          </div>

          {/* Section 2: Kelola Bahan-bahan Terhubung */}
          {editingService && (
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand-600" />
                  <div>
                    <h3 className="font-bold text-slate-900 text-xs">Kelola Bahan-bahan Terhubung</h3>
                    <p className="text-[11px] text-slate-500">
                      Bahan baku backbar yang otomatis berkurang saat layanan ini dibayar di kasir.
                    </p>
                  </div>
                </div>
              </div>

              {/* Selector Tambah Bahan Baku Baru */}
              <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-5">
                    <SearchableInfiniteSelect
                      label="Pilih Bahan Baku Backbar:"
                      placeholder="-- Pilih Produk Backbar (Bleach, dll) --"
                      searchPlaceholder="Cari nama produk backbar..."
                      items={backbarSelectItems}
                      value={selectedProductToAdd}
                      onChange={(val) => handleSelectProductToAdd(val)}
                      multiple={false}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Takaran Pemakaian:
                    </label>
                    <input
                      type="number"
                      value={selectedProductQtyToAdd}
                      onChange={(e) => setSelectedProductQtyToAdd(Number(e.target.value))}
                      className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 bg-white"
                      placeholder="50"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tolok Ukur / Satuan:
                    </label>
                    <SearchableInfiniteSelect
                      placeholder="Pilih Satuan"
                      searchPlaceholder="Cari satuan..."
                      options={unitSelectOptions}
                      value={selectedProductUnitToAdd}
                      onChange={(val) => setSelectedProductUnitToAdd(val || 'g')}
                      multiple={false}
                      clearable={false}
                      size="sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={handleAddIngredientToService}
                      disabled={!selectedProductToAdd}
                      className="w-full text-xs py-2"
                    >
                      Hubungkan
                    </Button>
                  </div>
                </div>
              </div>

              {/* Toolbar Batch Remove jika ada item yang dicentang */}
              {selectedIngredientIndexesToRemove.length > 0 && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between animate-in fade-in duration-150">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-rose-800 text-xs">
                      {selectedIngredientIndexesToRemove.length} bahan dipilih
                    </span>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setIsBatchRemoveIngredientsConfirmOpen(true)}
                    className="text-xs"
                  >
                    Keluarkan Terpilih ({selectedIngredientIndexesToRemove.length})
                  </Button>
                </div>
              )}

              {/* Tabel Bahan-bahan Terhubung */}
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs bg-white">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50 text-[11px]">
                      <TableHead className="w-10 text-center">
                        <button
                          type="button"
                          onClick={handleToggleSelectAllIngredients}
                          className="p-1 hover:bg-slate-200 rounded-md transition-colors"
                          title="Pilih Semua Bahan"
                        >
                          {currentRecipes.length > 0 &&
                          selectedIngredientIndexesToRemove.length === currentRecipes.length ? (
                            <CheckSquare className="w-4 h-4 text-brand-600 fill-brand-50" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                      </TableHead>
                      <TableHead className="font-bold">Nama Bahan Baku</TableHead>
                      <TableHead className="font-bold">Takaran Pemakaian</TableHead>
                      <TableHead className="font-bold">Tolok Ukur / Satuan</TableHead>
                      <TableHead className="text-right font-bold">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentRecipes.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-slate-400 py-8">
                          <Layers className="w-8 h-8 mx-auto text-slate-300 mb-1 stroke-1" />
                          <p className="font-semibold text-slate-600">Belum ada bahan baku yang terhubung</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Gunakan pilihan di atas untuk menghubungkan bahan baku ke layanan ini.
                          </p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      currentRecipes.map((rec, idx) => {
                        const isSelected = selectedIngredientIndexesToRemove.includes(idx);
                        return (
                          <TableRow key={`rec-${rec.product_id}-${idx}`} className="hover:bg-slate-50/70 text-xs">
                            <TableCell className="text-center">
                              <button
                                type="button"
                                onClick={() => handleToggleSelectIngredient(idx)}
                                className="p-1 hover:bg-slate-200 rounded-md transition-colors"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-brand-600 fill-brand-50" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-400" />
                                )}
                              </button>
                            </TableCell>
                            <TableCell className="font-bold text-xs text-slate-900">
                              {rec.product_name}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  value={rec.quantity_used}
                                  onChange={(e) => handleUpdateRecipeQty(idx, Number(e.target.value))}
                                  className="w-24 p-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                                />
                              </div>
                            </TableCell>
                            <TableCell className="w-44">
                              <SearchableInfiniteSelect
                                placeholder="Satuan"
                                searchPlaceholder="Cari satuan..."
                                options={unitSelectOptions}
                                value={rec.unit || rec.product_unit || 'g'}
                                onChange={(val) => handleUpdateRecipeUnit(idx, val || 'g')}
                                multiple={false}
                                clearable={false}
                                size="sm"
                              />
                            </TableCell>
                            <TableCell className="text-right">
                              <button
                                type="button"
                                onClick={() => setSingleRemoveIndex(idx)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Keluarkan Bahan"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {currentRecipes.length > 0 && (
                <div className="flex justify-end pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setIsSaveRecipesConfirmOpen(true)}
                    isLoading={isSubmitting}
                    leftIcon={<PackageCheck className="w-4 h-4" />}
                  >
                    Simpan Perubahan Bahan-bahan
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Pop-up: Hanya Melihat Bahan-bahan yang Terhubung (Read Only) */}
      {viewingServiceForIngredients && (
        <Modal
          isOpen={isViewIngredientsModalOpen}
          onClose={() => {
            setIsViewIngredientsModalOpen(false);
            setViewingServiceForIngredients(null);
          }}
          title={`Bahan-bahan Terhubung: ${viewingServiceForIngredients.name}`}
          description="Daftar bahan baku backbar yang terhubung dengan layanan ini (Tampilan Hanya Baca)."
          size="lg"
          footer={
            <Button
              variant="outline"
              onClick={() => {
                setIsViewIngredientsModalOpen(false);
                setViewingServiceForIngredients(null);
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
                <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center font-bold">
                  <Scissors className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-xs">{viewingServiceForIngredients.name}</h4>
                  <p className="text-[10px] text-slate-500">
                    Kategori: <span className="font-semibold text-brand-700">{viewingServiceForIngredients.category}</span> • Tarif: Rp {viewingServiceForIngredients.price.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Total Bahan:</span>
                <span className="font-bold font-mono text-xs text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                  {viewingServiceForIngredients.recipes?.length || 0}
                </span>
              </div>
            </div>

            {/* Search filter for ingredients */}
            {viewingServiceForIngredients.recipes && viewingServiceForIngredients.recipes.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama bahan baku dalam layanan ini..."
                  value={viewIngredientsSearch}
                  onChange={(e) => setViewIngredientsSearch(e.target.value)}
                  className="w-full pl-8 pr-4 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            )}

            {/* Read-Only Ingredients Table */}
            {(!viewingServiceForIngredients.recipes || viewingServiceForIngredients.recipes.length === 0) ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 border-dashed">
                <Layers className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-1" />
                <p className="text-xs font-bold text-slate-600">Belum ada bahan baku yang terhubung dengan layanan ini</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Untuk menambahkan atau mengelola bahan baku, gunakan tombol Edit pada tabel layanan.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50 text-[11px]">
                      <TableHead className="font-bold">Nama Bahan Baku</TableHead>
                      <TableHead className="font-bold">Takaran & Satuan Pemakaian per Layanan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredViewIngredients.map((r, idx) => (
                      <TableRow key={`ro-recipe-${idx}`} className="hover:bg-slate-50/70 text-xs">
                        <TableCell className="font-bold text-xs text-slate-900">
                          {r.product_name}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-xs text-brand-700">
                          {r.quantity_used} {r.unit || r.product_unit || 'unit'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Modal Afirmasi Simpan / Ubah Layanan */}
      <ConfirmModal
        isOpen={isSaveServiceConfirmOpen}
        onClose={() => setIsSaveServiceConfirmOpen(false)}
        onConfirm={executeSaveService}
        title={editingService ? 'Konfirmasi Perubahan Layanan' : 'Konfirmasi Pembuatan Layanan'}
        message={`Apakah Anda yakin ingin ${editingService ? 'menyimpan perubahan pada' : 'menambahkan'} layanan "${name}"?`}
        confirmText={editingService ? 'Ya, Simpan Perubahan' : 'Ya, Tambahkan Layanan'}
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Hapus Layanan */}
      <ConfirmModal
        isOpen={isDeleteServiceConfirmOpen}
        onClose={() => {
          setIsDeleteServiceConfirmOpen(false);
          setDeletingService(null);
        }}
        onConfirm={executeDeleteService}
        title="Konfirmasi Hapus Layanan"
        message={`Apakah Anda yakin ingin menghapus layanan "${deletingService?.name}"? Data yang dihapus akan dialihkan ke arsip soft delete.`}
        confirmText="Ya, Hapus Layanan"
        variant="danger"
      />

      <ConfirmModal
        isOpen={isBulkDeleteOpen}
        onClose={() => {
          if (!isBulkDeleting) setIsBulkDeleteOpen(false);
        }}
        onConfirm={executeBulkDelete}
        isLoading={isBulkDeleting}
        title="Hapus Layanan Terpilih"
        message={`Hapus ${selection.ids.length} layanan terpilih? Layanan akan dinonaktifkan agar riwayat transaksi tetap tersimpan.`}
        confirmText="Ya, Hapus"
        variant="danger"
      />

      {/* Modal Afirmasi Simpan Bahan-Bahan */}
      <ConfirmModal
        isOpen={isSaveRecipesConfirmOpen}
        onClose={() => setIsSaveRecipesConfirmOpen(false)}
        onConfirm={executeSaveOnlyRecipes}
        title="Konfirmasi Simpan Bahan-bahan"
        message={`Apakah Anda yakin ingin menyimpan ${currentRecipes.length} bahan-bahan untuk layanan "${editingService?.name}"?`}
        confirmText="Ya, Simpan Bahan-bahan"
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Batch Remove Bahan */}
      <ConfirmModal
        isOpen={isBatchRemoveIngredientsConfirmOpen}
        onClose={() => setIsBatchRemoveIngredientsConfirmOpen(false)}
        onConfirm={executeBatchRemoveIngredients}
        title="Keluarkan Bahan-bahan Terpilih"
        message={`Apakah Anda yakin ingin mengeluarkan ${selectedIngredientIndexesToRemove.length} bahan baku terpilih dari layanan "${editingService?.name}"?`}
        confirmText="Ya, Keluarkan Bahan Terpilih"
        variant="danger"
      />

      {/* Modal Afirmasi Single Remove Bahan */}
      <ConfirmModal
        isOpen={singleRemoveIndex !== null}
        onClose={() => setSingleRemoveIndex(null)}
        onConfirm={executeSingleRemoveIngredient}
        title="Keluarkan Bahan Baku"
        message={`Apakah Anda yakin ingin mengeluarkan bahan "${singleRemoveIndex !== null ? currentRecipes[singleRemoveIndex]?.product_name : ''}" dari layanan ini?`}
        confirmText="Ya, Keluarkan Bahan"
        variant="danger"
      />
    </div>
  );
};

export default ServicesPage;

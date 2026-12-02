import React, { useState, useEffect } from 'react';
import { inventoryService } from '../../services/inventoryService';
import { Product, ProductCategory, StockMovement } from '../../types';
import {
  Package,
  Plus,
  Edit2,
  Trash2,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  History,
  CheckCircle,
  Search,
  Layers,
  ArrowRightLeft
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import ImportExportButtons from '../../components/ui/ImportExportButtons';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import Tabs from '../../components/ui/Tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';
import { useAuth } from '../../hooks/useAuth';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';

const MAX_PRICE = 9_999_999_999_999;

export const InventoryPage: React.FC = () => {
  const toast = useToast();
  const { hasAnyPermission, isCashier } = useAuth();
  const canImportProducts = hasAnyPermission(['product:create', 'product:update', 'product:manage', 'inventory:manage']);
  const canCreateProduct = hasAnyPermission(['product:create', 'product:manage']);
  const canEditProduct = hasAnyPermission(['product:update', 'product:manage']);
  const showCost = !isCashier || canEditProduct;
  const canDeleteProduct = hasAnyPermission(['product:delete', 'product:manage']);
  const canAdjustStock = hasAnyPermission(['inventory:update', 'inventory:manage']);
  const [activeTab, setActiveTab] = useState<string>('RETAIL');
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Create Product Modal
  const [isProductModalOpen, setIsProductModalOpen] = useState<boolean>(false);
  const [sku, setSku] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [category, setCategory] = useState<ProductCategory>('RETAIL');
  const [unit, setUnit] = useState<string>('bottle');
  const [costPrice, setCostPrice] = useState<number>(0);
  const [sellPrice, setSellPrice] = useState<number>(0);
  const [stockQty, setStockQty] = useState<number>(10);
  const [minAlert, setMinAlert] = useState<number>(5);

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productEdit, setProductEdit] = useState({ costPrice: '', sellPrice: '', unit: '' });
  const [savingProductEdit, setSavingProductEdit] = useState(false);
  const [deleteProduct, setDeleteProduct] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Stock Opname Modal
  const [isOpnameModalOpen, setIsOpnameModalOpen] = useState<boolean>(false);
  const [opnameProduct, setOpnameProduct] = useState<Product | null>(null);
  const [actualStock, setActualStock] = useState<number>(0);
  const [opnameNotes, setOpnameNotes] = useState<string>('');

  const loadInventoryData = async () => {
    try {
      const [prodList, moveList] = await Promise.all([
        inventoryService.getProducts(),
        inventoryService.getStockMovements(),
      ]);
      setProducts(prodList);
      setMovements(moveList);
    } catch (err: any) {
      toast.error('Gagal Memuat Inventori', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadInventoryData();
  }, []);

  const handleOpenCreate = () => {
    setSku((activeTab === 'RETAIL' ? 'RET-' : 'BB-') + Math.floor(1000 + Math.random() * 9000));
    setName('');
    setCategory(activeTab === 'BACKBAR' ? 'BACKBAR' : 'RETAIL');
    setUnit(activeTab === 'BACKBAR' ? 'gram' : 'bottle');
    setCostPrice(50000);
    setSellPrice(activeTab === 'RETAIL' ? 100000 : 0);
    setStockQty(20);
    setMinAlert(5);
    setIsProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku || !name) {
      toast.error('Data Belum Lengkap', 'SKU dan Nama produk wajib diisi.');
      return;
    }

    try {
      await inventoryService.createProduct({
        sku,
        name,
        category,
        unit,
        cost_price: showCost ? costPrice : 0,
        sell_price: sellPrice,
        stock_qty: stockQty,
        min_stock_alert: minAlert,
        is_active: true,
      });
      toast.success('Produk Ditambahkan', `${name} berhasil masuk inventori.`);

      setIsProductModalOpen(false);
      loadInventoryData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan Produk', err.message);
    }
  };

  const handleSaveProductEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingProduct || !canEditProduct || savingProductEdit) return;

    const pricesValid = [productEdit.costPrice, productEdit.sellPrice].every(value => {
      const price = Number(value);
      return value.trim() !== '' && Number.isSafeInteger(price) && price >= 0 && price <= MAX_PRICE;
    });
    if (!pricesValid) {
      toast.error('Harga Tidak Valid', 'Masukkan HPP dan harga jual dalam rupiah bulat dari Rp 0 hingga Rp 9.999.999.999.999.');
      return;
    }

    const editedUnit = productEdit.unit.trim();
    if (!editedUnit || editedUnit.length > 30) {
      toast.error('Satuan Tidak Valid', 'Isi satuan dengan maksimal 30 karakter.');
      return;
    }

    const cost = Number(productEdit.costPrice);
    const sell = Number(productEdit.sellPrice);
    const changes: Partial<Product> = {
      ...(cost !== editingProduct.cost_price && { cost_price: cost }),
      ...(sell !== editingProduct.sell_price && { sell_price: sell }),
      ...(editedUnit !== editingProduct.unit && { unit: editedUnit }),
    };

    setSavingProductEdit(true);
    try {
      const updated = await inventoryService.updateProduct(editingProduct.id, changes);
      setProducts(current => current.map(product => product.id === updated.id ? updated : product));
      setEditingProduct(null);
      toast.success('Produk Diperbarui', editingProduct.name);
    } catch (error) {
      toast.error('Gagal Memperbarui Produk', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setSavingProductEdit(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!deleteProduct || !canDeleteProduct || deleting) return;

    setDeleting(true);
    try {
      const permanent = await inventoryService.deleteProduct(deleteProduct.id);
      setProducts(current => current.filter(product => product.id !== deleteProduct.id));
      toast.success(permanent ? 'Produk Dihapus' : 'Produk Dinonaktifkan', deleteProduct.name);
      setDeleteProduct(null);
    } catch (error) {
      toast.error('Gagal Menghapus Produk', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenOpname = (prod: Product) => {
    setOpnameProduct(prod);
    setActualStock(prod.stock_qty);
    setOpnameNotes('Pemeriksaan fisik stok opname akhir bulan');
    setIsOpnameModalOpen(true);
  };

  const handleSaveOpname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opnameProduct) return;

    try {
      await inventoryService.adjustStock({
        product_id: opnameProduct.id,
        actual_stock: actualStock,
        notes: opnameNotes,
      });

      toast.success('Stock Opname Tersimpan!', `Stok ${opnameProduct.name} disesuaikan menjadi ${actualStock} ${opnameProduct.unit}.`);
      setIsOpnameModalOpen(false);
      loadInventoryData();
    } catch (err: any) {
      toast.error('Gagal Menyesuaikan Stok', err.message);
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesCategory = activeTab === 'MOVEMENTS' ? true : p.category === activeTab;
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.sku || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const tabs = [
    { id: 'RETAIL', label: 'Produk Ritel (Dijual Kasir)', icon: <Package className="w-4 h-4" /> },
    { id: 'BACKBAR', label: 'Bahan Baku Backbar (BOM Layanan)', icon: <Layers className="w-4 h-4" /> },
    { id: 'MOVEMENTS', label: 'Riwayat Mutasi Stok', icon: <ArrowRightLeft className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Stok Barang
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Produk Ritel Pelanggan • Bahan Baku Backbar • Stock Opname • Audit Trail Mutasi Stok
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ImportExportButtons entity="products" canImport={canImportProducts} onImported={loadInventoryData} />
          {canCreateProduct && activeTab !== 'MOVEMENTS' && (
            <Button
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={handleOpenCreate}
              className="shadow-sm font-bold text-xs"
            >
              Tambah Produk Baru
            </Button>
          )}
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari SKU atau nama produk..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* Product List Table (Retail or Backbar) */}
      {activeTab !== 'MOVEMENTS' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Nama Produk</TableHead>
                <TableHead>Satuan</TableHead>
                {showCost && <TableHead>Harga Beli (HPP)</TableHead>}
                {activeTab === 'RETAIL' && <TableHead>Harga Jual</TableHead>}
                <TableHead>Sisa Stok</TableHead>
                <TableHead>Status Stok</TableHead>
                {(canEditProduct || canDeleteProduct || canAdjustStock) && <TableHead>Aksi</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProducts.map((prod) => (
                <TableRow key={prod.id}>
                  <TableCell className="font-mono text-xs font-bold text-slate-700">{prod.sku || '—'}</TableCell>
                  <TableCell className="font-bold text-xs text-slate-900">{prod.name}</TableCell>
                  <TableCell className="font-mono text-xs">{prod.unit}</TableCell>
                  {showCost && (
                    <TableCell className="font-mono text-xs">
                      Rp {prod.cost_price.toLocaleString('id-ID')}
                    </TableCell>
                  )}
                  {activeTab === 'RETAIL' && (
                    <TableCell className="font-mono font-bold text-xs text-slate-900">
                      Rp {prod.sell_price.toLocaleString('id-ID')}
                    </TableCell>
                  )}
                  <TableCell className="font-mono font-black text-xs text-slate-900">
                    {prod.stock_qty} {prod.unit}
                  </TableCell>
                  <TableCell>
                    {prod.stock_qty <= prod.min_stock_alert ? (
                      <Badge variant="danger" size="sm">
                        <AlertTriangle className="w-3 h-3" /> Stok Menipis
                      </Badge>
                    ) : (
                      <Badge variant="success" size="sm">
                        Aman
                      </Badge>
                    )}
                  </TableCell>
                  {(canEditProduct || canDeleteProduct || canAdjustStock) && (
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        {canEditProduct && (
                          <Button type="button" variant="ghost" size="icon" title="Edit harga dan satuan"
                            aria-label={`Edit harga dan satuan ${prod.name}`} onClick={() => {
                              setProductEdit({ costPrice: String(prod.cost_price), sellPrice: String(prod.sell_price), unit: prod.unit });
                              setEditingProduct(prod);
                            }}>
                            <Edit2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        )}
                        {canDeleteProduct && (
                          <Button type="button" variant="ghost" size="icon" title="Hapus produk"
                            aria-label={`Hapus ${prod.name}`} className="text-rose-600" onClick={() => setDeleteProduct(prod)}>
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        )}
                        {canAdjustStock && (
                          <Button size="sm" variant="outline" onClick={() => handleOpenOpname(prod)} className="text-xs">
                            Stock Opname
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        /* Movements Audit Table */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Waktu</TableHead>
                <TableHead>Produk</TableHead>
                <TableHead>Tipe Mutasi</TableHead>
                <TableHead>Kuantitas</TableHead>
                <TableHead>Sisa Stok Akhir</TableHead>
                <TableHead>Keterangan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-mono text-xs">
                    {new Date(m.created_at).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </TableCell>
                  <TableCell className="font-bold text-xs text-slate-900">{m.product_name}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        m.movement_type === 'PURCHASE_IN'
                          ? 'success'
                          : (m.movement_type === 'SERVICE_USAGE_OUT' || m.movement_type === 'MANUAL_SERVICE_USAGE_OUT')
                          ? 'brand'
                          : m.movement_type === 'RETAIL_SALE_OUT'
                          ? 'purple'
                          : 'default'
                      }
                      size="sm"
                    >
                      {m.movement_type === 'MANUAL_SERVICE_USAGE_OUT' ? 'Pemakaian Layanan (POS)' : m.movement_type}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className={`font-mono font-bold text-xs ${
                      m.quantity > 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{m.remaining_stock}</TableCell>
                  <TableCell className="text-xs text-slate-500">{m.notes || '-'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Modal
        isOpen={!!editingProduct}
        onClose={() => { if (!savingProductEdit) setEditingProduct(null); }}
        title="Edit Harga dan Satuan"
        description={editingProduct?.name}
        size="sm"
      >
        <form onSubmit={handleSaveProductEdit} className="space-y-4">
          <Input label="Harga Beli (HPP) dalam Rp" type="number" min={0} max={MAX_PRICE} step={1}
            value={productEdit.costPrice} onChange={event => setProductEdit({ ...productEdit, costPrice: event.target.value })}
            disabled={savingProductEdit} required />
          <Input label="Harga Jual (Rp)" type="number" min={0} max={MAX_PRICE} step={1}
            value={productEdit.sellPrice} onChange={event => setProductEdit({ ...productEdit, sellPrice: event.target.value })}
            disabled={savingProductEdit} required />
          <Input label="Satuan" placeholder="pcs / botol / ml" maxLength={30}
            value={productEdit.unit} onChange={event => setProductEdit({ ...productEdit, unit: event.target.value })}
            disabled={savingProductEdit} required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditingProduct(null)} disabled={savingProductEdit}>Batal</Button>
            <Button type="submit" isLoading={savingProductEdit}>Simpan</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={!!deleteProduct}
        onClose={() => { if (!deleting) setDeleteProduct(null); }}
        onConfirm={handleDeleteProduct}
        title="Hapus produk?"
        message={`“${deleteProduct?.name ?? ''}” akan dihapus dari daftar stok. Produk yang sudah dipakai akan dinonaktifkan agar riwayatnya tetap tersedia.`}
        variant="danger"
        isLoading={deleting}
      />

      {/* Product Create Modal */}
      <Modal
        isOpen={isProductModalOpen}
        onClose={() => setIsProductModalOpen(false)}
        title="Tambah Produk Inventori Baru"
        size="md"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="SKU Produk *"
              placeholder="RET-SHAMP-001"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              required
            />
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Kategori Produk</label>
              <SearchableInfiniteSelect
                options={[
                  { value: 'RETAIL', label: 'RETAIL (Dijual Langsung ke Customer)', badge: 'RETAIL' },
                  { value: 'BACKBAR', label: 'BACKBAR (Bahan Baku Resep BOM)', badge: 'BACKBAR' },
                ]}
                value={category}
                onChange={(val) => setCategory((val || 'RETAIL') as ProductCategory)}
                multiple={false}
                clearable={false}
              />
            </div>
          </div>

          <Input
            label="Nama Produk Lengkap *"
            placeholder="Contoh: Kérastase Bain Chroma Respect Shampoo 250ml"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Satuan *"
              placeholder="bottle / gram / ml / tube"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              required
            />
            {showCost && (
              <Input
                label="Harga Beli (HPP) *"
                type="number"
                value={costPrice}
                onChange={(e) => setCostPrice(Number(e.target.value))}
                required
              />
            )}
            {category === 'RETAIL' && (
              <Input
                label="Harga Jual Kasir *"
                type="number"
                value={sellPrice}
                onChange={(e) => setSellPrice(Number(e.target.value))}
                required
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Kuantitas Stok Awal"
              type="number"
              value={stockQty}
              onChange={(e) => setStockQty(Number(e.target.value))}
              required
            />
            <Input
              label="Batas Alert Stok Rendah"
              type="number"
              value={minAlert}
              onChange={(e) => setMinAlert(Number(e.target.value))}
              required
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsProductModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Produk
            </Button>
          </div>
        </form>
      </Modal>

      {/* Stock Opname Adjustment Modal */}
      {opnameProduct && (
        <Modal
          isOpen={isOpnameModalOpen}
          onClose={() => setIsOpnameModalOpen(false)}
          title={`Stock Opname Fisik: ${opnameProduct.name}`}
          size="md"
        >
          <form onSubmit={handleSaveOpname} className="space-y-4 text-xs">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-2 gap-3">
              <div>
                <span className="text-slate-500">Stok Sistem Saat Ini:</span>
                <p className="font-bold text-sm text-slate-900 font-mono">
                  {opnameProduct.stock_qty} {opnameProduct.unit}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Selisih Fisik vs Sistem:</span>
                <p
                  className={`font-bold text-sm font-mono ${
                    actualStock - opnameProduct.stock_qty === 0
                      ? 'text-slate-700'
                      : actualStock - opnameProduct.stock_qty > 0
                      ? 'text-emerald-600'
                      : 'text-rose-600'
                  }`}
                >
                  {actualStock - opnameProduct.stock_qty > 0 ? '+' : ''}
                  {actualStock - opnameProduct.stock_qty} {opnameProduct.unit}
                </p>
              </div>
            </div>

            <Input
              label={`Jumlah Fisik Hasil Hitungan (${opnameProduct.unit}) *`}
              type="number"
              value={actualStock}
              onChange={(e) => setActualStock(Number(e.target.value))}
              className="text-base font-bold font-mono"
              required
            />

            <Input
              label="Alasan Penyesuaian / Catatan Stock Opname *"
              placeholder="Contoh: Selisih tumpah 1 botol saat perawatan, barang retur..."
              value={opnameNotes}
              onChange={(e) => setOpnameNotes(e.target.value)}
              required
            />

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsOpnameModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="primary">
                Simpan Penyesuaian Stok
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default InventoryPage;

import { Service, Category } from '../../types';

/** Tab "Semua Kategori". */
export const ALL_CATEGORY = '__ALL__';

export interface CategoryTab {
  key: string;
  label: string;
  count: number;
}

/**
 * Kunci kategori sebuah layanan. category_id adalah sumber utama; layanan lama tanpa
 * category_id memakai nama kategorinya (huruf kecil) sebagai cadangan.
 */
export const categoryKeyOf = (service: Service): string => {
  if (service.category_id) return `id:${service.category_id}`;
  const name = (service.category || '').trim().toLowerCase();
  return name ? `name:${name}` : 'name:__none__';
};

/** Kategori yang dicentang admin (show_in_pos) saja yang menjadi tab kasir. */
export const isShownInPOS = (category?: Category | null): boolean =>
  category ? category.show_in_pos !== false : true;

/**
 * Menyusun tab kategori dari layanan yang benar-benar ada, diurutkan mengikuti urutan menu
 * Kategori supaya tampilan kasir sama dengan yang diatur admin.
 *
 * Kategori yang tidak dicentang (show_in_pos = false) tidak dibuatkan tab; layanannya tetap
 * bisa dijual lewat tab "Semua Kategori" atau pencarian.
 */
export const buildCategoryTabs = (
  services: Service[],
  categories: Category[] = []
): CategoryTab[] => {
  const byId = new Map<string, Category>();
  const byName = new Map<string, Category>();
  categories.forEach((category) => {
    byId.set(`id:${category.id}`, category);
    byName.set(`name:${(category.name || '').trim().toLowerCase()}`, category);
  });

  const categoryOf = (service: Service): Category | undefined =>
    byId.get(`id:${service.category_id}`) ?? byName.get(categoryKeyOf(service));

  const byKey = new Map<string, CategoryTab & { order: number }>();

  services.forEach((service) => {
    const category = categoryOf(service);
    if (!isShownInPOS(category)) return;

    const key = categoryKeyOf(service);
    const existing = byKey.get(key);
    if (existing) {
      existing.count += 1;
      return;
    }
    const fallbackLabel = (service.category || '').trim() || 'Tanpa Kategori';
    byKey.set(key, {
      key,
      label: fallbackLabel,
      count: 1,
      order: Number.MAX_SAFE_INTEGER,
    });
  });

  categories.forEach((category, index) => {
    const tab = byKey.get(`id:${category.id}`);
    if (tab) {
      tab.label = category.name;
      // Urutan dari hasil drag & drop (pos_tab_order) menang atas urutan menu Kategori.
      // Nilai 0 / tidak diisi berarti belum diatur.
      tab.order = category.pos_tab_order && category.pos_tab_order > 0
        ? category.pos_tab_order
        : index + 1000;
    }
  });

  return Array.from(byKey.values())
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'id'))
    .map(({ key, label, count }) => ({ key, label, count }));
};

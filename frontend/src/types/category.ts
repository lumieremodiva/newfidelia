import { Service } from './service';
import { Product } from './product';

export interface Category {
  id: string;
  name: string;
  type: 'SERVICE' | 'PRODUCT' | 'BOTH';
  description?: string;
  is_active: boolean;
  /** true = kategori ini tampil sebagai tab di katalog kasir. */
  show_in_pos?: boolean;
  /** Urutan tab kasir (1 = paling kiri); 0 = belum diatur. */
  pos_tab_order?: number;
  item_count?: number;
  services?: Service[];
  products?: Product[];
  created_at?: string;
  updated_at?: string;
}

export interface CreateCategoryPayload {
  name: string;
  type: 'SERVICE' | 'PRODUCT' | 'BOTH';
  description?: string;
  is_active?: boolean;
}

export interface UpdateCategoryPayload {
  name?: string;
  type?: 'SERVICE' | 'PRODUCT' | 'BOTH';
  description?: string;
  is_active?: boolean;
  show_in_pos?: boolean;
}

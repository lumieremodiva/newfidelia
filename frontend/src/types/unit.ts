export interface Unit {
  id: string;
  code: string;
  name: string;
  symbol: string;
  description?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

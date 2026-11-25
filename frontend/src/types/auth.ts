export interface Permission {
  id: string;
  code: string;
  name: string;
  module: string;
  action?: 'CREATE' | 'VIEW' | 'UPDATE' | 'DELETE' | string;
  description?: string;
  created_at?: string;
}

export interface Position {
  id: string;
  name: string;
  slug: string;
  description?: string;
  is_active: boolean;
  users?: User[];
  users_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Role {
  id: string;
  name: string;
  slug: string;
  description?: string;
  hierarchy_level?: number; // 1: Super Admin, 2: Manager, 3: Cashier, 4: Employee
  is_system?: boolean;
  permissions?: Permission[];
  permission_ids?: string[];
  users?: User[];
  users_count?: number;
  created_at?: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  is_active: boolean;

  // Personal Profile & Employment Fields
  full_name?: string;
  nik?: string;
  phone?: string;
  address?: string;
  birth_date?: string;
  joined_date?: string;
  position_id?: string | null;
  position?: Position | null;
  job_title?: string;
  bank_name?: string;
  bank_account_number?: string;
  bank_account_holder?: string;
  base_salary?: number;

  roles: Role[];
  permissions: string[]; // List of permission codes e.g. ['pos:access', 'pos:checkout']
  employee_id?: string | null;
  employee?: {
    id: string;
    nik: string;
    name: string;
    job_title: string;
    phone?: string;
    email?: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  expires_at: string;
}

export interface LoginCredentials {
  username_or_email: string;
  password: string;
}

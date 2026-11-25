# 📘 DOKUMEN SPESIFIKASI TEKNIS & CHECKLIST VERIFIKASI
## SISTEM POS SALON - FIDELIA POS

---

## 1. Arsitektur Sistem & Tech Stack

### 1.1 Diagram Arsitektur Tingkat Tinggi
```mermaid
graph TD
    Client["Client Devices (Tablet / iPad Kasir / Laptop / Mobile Stylist)"] -->|"HTTP / JSON REST API&#10;TLS diterminasi oleh reverse proxy (belum termasuk di stack default)"| Gateway["Go Web Server (Gin)"]
    
    subgraph Backend ["Golang Backend Application"]
        Gateway --> Auth["Auth & RBAC Middleware"]
        Auth --> DataIso["Data Isolation Scope (Row-Level Security)"]
        
        DataIso --> ModPOS["POS & Single Payment Module"]
        DataIso --> ModDisc["Dynamic Discount Engine"]
        DataIso --> ModStock["BOM & Auto-Deduct Inventory"]
        DataIso --> ModAtt["Attendance & Day-Off Engine"]
        DataIso --> ModPay["Dynamic Payroll & Commission Engine"]
        DataIso --> ModBook["Appointment & Scheduling"]
        DataIso --> ModCRM["Membership & CRM"]
    end
    
    Backend -->|SQL Queries & Transactions| DB[(PostgreSQL Database)]
    Backend -->|Static File Storage| Storage["penyimpanan lokal (volume Docker) untuk foto absensi"]
```

### 1.2 Detail Komponen Teknologi
- **Frontend**: React 18+ (TypeScript, Vite, komponen UI kustom + Tailwind CSS, Lucide Icons).
- **Client State & Data Fetching**: zustand + axios (Data fetching manual) — zustand menampung state Keranjang Kasir & POS.
- **Kamera & Canvas**: HTML5 MediaDevices API (`getUserMedia`) + Canvas API untuk direct watermarking.
- **Backend API**: Golang 1.25+ (Gin Web Framework + GORM, Golang JWT v5).
- **Database**: PostgreSQL 16 (Relational Constraints, UUID v4, ACID Transactional Isolation untuk POS & Inventory, JSONB untuk parameter dinamis).
- **File Storage**: penyimpanan lokal (volume Docker) untuk foto absensi ber-watermark.

---

## 2. Skema Database Relasional (Data Schema Design)

### 2.1 Entity Relationship Overview
```mermaid
erDiagram
    USERS ||--|| EMPLOYEES : "links to"
    ROLES ||--o{ USER_ROLES : "assigned"
    USERS ||--o{ USER_ROLES : "has"
    ROLES ||--o{ ROLE_PERMISSIONS : "defines"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "contains"

    EMPLOYEES ||--o{ ATTENDANCES : "records"
    EMPLOYEES ||--o{ EMPLOYEE_DAY_OFFS : "schedules"
    EMPLOYEES ||--o{ COMMISSIONS : "earns"
    EMPLOYEES ||--o{ PAYROLL_RECORDS : "receives"

    SERVICES ||--o{ SERVICE_RECIPES : "requires"
    PRODUCTS ||--o{ SERVICE_RECIPES : "used_as_ingredient"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "tracks"

    DISCOUNT_RULES ||--o{ DISCOUNT_RULE_ITEMS : "targets"
    DISCOUNT_RULES ||--o{ DISCOUNT_RULE_TIERS : "applies_to"

    MEMBERSHIP_TIERS ||--o{ CUSTOMERS : "classifies"
    CUSTOMERS ||--o{ TRANSACTIONS : "purchases"
    
    TRANSACTIONS ||--|{ TRANSACTION_ITEMS : "contains"
    TRANSACTION_ITEMS ||--o{ TRANSACTION_ITEM_STAFF : "assigns"
    TRANSACTION_ITEMS ||--o{ COMMISSIONS : "generates"
    
    PAYROLL_RECORDS ||--o{ PAYROLL_RECORD_ITEMS : "comprises"
    PAYROLL_COMPONENTS ||--o{ PAYROLL_RECORD_ITEMS : "defines"
```

---

### 2.2 DDL Tabel Lengkap (PostgreSQL)

```sql
-- EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. RBAC & USER MANAGEMENT
-- ============================================================================
CREATE TABLE permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    module VARCHAR(50) NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(50) UNIQUE NOT NULL,
    slug VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    is_system BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE role_permissions (
    role_id UUID REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE employees (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nik VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    email VARCHAR(100),
    job_title VARCHAR(50) NOT NULL, -- e.g., 'Senior Stylist', 'Capster', 'Cashier'
    base_salary NUMERIC(15, 2) DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    joined_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID UNIQUE REFERENCES employees(id) ON DELETE SET NULL,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_roles (
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

-- ============================================================================
-- 2. ATTENDANCE & DAY OFF MANAGEMENT
-- ============================================================================
CREATE TABLE employee_day_offs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    off_date DATE NOT NULL,
    reason VARCHAR(100) DEFAULT 'SCHEDULED_DAY_OFF', -- 'SCHEDULED_DAY_OFF', 'ANNUAL_LEAVE', 'SICK_LEAVE'
    approved_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_emp_off_date UNIQUE (employee_id, off_date)
);

CREATE TABLE attendances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    clock_in_at TIMESTAMP WITH TIME ZONE,
    clock_in_photo_url TEXT,
    clock_in_notes TEXT,
    clock_out_at TIMESTAMP WITH TIME ZONE,
    clock_out_photo_url TEXT,
    clock_out_notes TEXT,
    work_duration_minutes INTEGER DEFAULT 0,
    status VARCHAR(30) DEFAULT 'PRESENT', -- 'PRESENT', 'LATE', 'EARLY_LEAVE', 'OFF', 'ALPHA'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_emp_attendance_date UNIQUE (employee_id, attendance_date)
);

-- ============================================================================
-- 3. MEMBERSHIP & CUSTOMERS
-- ============================================================================
CREATE TABLE membership_tiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(50) UNIQUE NOT NULL, -- Bronze, Silver, Gold, Platinum
    min_spend NUMERIC(15, 2) DEFAULT 0,
    discount_percentage NUMERIC(5, 2) DEFAULT 0,
    point_multiplier NUMERIC(5, 2) DEFAULT 1.0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(30) UNIQUE NOT NULL,
    email VARCHAR(100),
    membership_tier_id UUID REFERENCES membership_tiers(id),
    deposit_balance NUMERIC(15, 2) DEFAULT 0,
    total_points INTEGER DEFAULT 0,
    total_spend NUMERIC(15, 2) DEFAULT 0,
    notes TEXT, -- Formula cat rambut, preferensi, alergi
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 4. PRODUCTS, SERVICES, & RECIPES (BOM)
-- ============================================================================
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sku VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL, -- 'RETAIL' (dijual langsung), 'BACKBAR' (bahan baku)
    unit VARCHAR(30) NOT NULL,     -- 'pcs', 'bottle', 'gram', 'ml'
    cost_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    sell_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    stock_qty NUMERIC(15, 2) NOT NULL DEFAULT 0,
    min_stock_alert NUMERIC(15, 2) DEFAULT 5,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE services (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL, -- 'HAIRCUT', 'COLORING', 'SPA', 'TREATMENT'
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    commission_type VARCHAR(20) DEFAULT 'PERCENT', -- 'PERCENT', 'FIXED'
    commission_value NUMERIC(15, 2) DEFAULT 0,    -- e.g., 20.00 (%) or 25000 (Rp)
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE service_recipes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity_used NUMERIC(10, 2) NOT NULL, -- e.g., 50.00 (gram/ml/pcs)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_service_ingredient UNIQUE (service_id, product_id)
);

CREATE TABLE stock_movements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    movement_type VARCHAR(30) NOT NULL, -- 'PURCHASE_IN', 'SERVICE_USAGE_OUT', 'RETAIL_SALE_OUT', 'ADJUSTMENT', 'RETURN'
    reference_id UUID,                 -- ID transaksi / ID service
    quantity NUMERIC(15, 2) NOT NULL,  -- Positif (masuk) / Negatif (keluar)
    cost_at_time NUMERIC(15, 2) NOT NULL,
    remaining_stock NUMERIC(15, 2) NOT NULL,
    notes TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 5. DYNAMIC DISCOUNT ENGINE
-- ============================================================================
CREATE TABLE discount_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    scope VARCHAR(30) NOT NULL, -- 'ALL_ITEMS', 'SPECIFIC_ITEMS', 'TOTAL_BILL'
    discount_type VARCHAR(20) NOT NULL, -- 'PERCENT', 'FIXED_AMOUNT'
    discount_value NUMERIC(15, 2) NOT NULL,
    min_order_amount NUMERIC(15, 2) DEFAULT 0,
    max_discount_amount NUMERIC(15, 2), -- Cap maksimal diskon jika persentase
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    applicable_days VARCHAR(50), -- Comma-separated: '1,2,3,4,5' (Senin-Jumat)
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE discount_rule_items (
    discount_rule_id UUID REFERENCES discount_rules(id) ON DELETE CASCADE,
    item_type VARCHAR(20) NOT NULL, -- 'SERVICE', 'PRODUCT'
    item_id UUID NOT NULL,
    PRIMARY KEY (discount_rule_id, item_type, item_id)
);

CREATE TABLE discount_rule_tiers (
    discount_rule_id UUID REFERENCES discount_rules(id) ON DELETE CASCADE,
    membership_tier_id UUID REFERENCES membership_tiers(id) ON DELETE CASCADE,
    PRIMARY KEY (discount_rule_id, membership_tier_id)
);

-- ============================================================================
-- 6. APPOINTMENTS & BOOKING
-- ============================================================================
CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    stylist_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(30) DEFAULT 'PENDING', -- 'PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 7. POS TRANSACTIONS & COMMISSIONS (SINGLE PAYMENT)
-- ============================================================================
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_no VARCHAR(50) UNIQUE NOT NULL,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    cashier_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0,
    discount_total NUMERIC(15, 2) NOT NULL DEFAULT 0,
    discount_rule_id UUID REFERENCES discount_rules(id),
    tax_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    payment_method VARCHAR(30) NOT NULL, -- 'CASH', 'QRIS', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'DEPOSIT'
    payment_status VARCHAR(30) DEFAULT 'PAID', -- 'PAID', 'VOID', 'REFUNDED'
    cash_received NUMERIC(15, 2) DEFAULT 0,
    change_given NUMERIC(15, 2) DEFAULT 0,
    payment_reference VARCHAR(100), -- No approval EDC / Ref ID QRIS
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE transaction_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    item_type VARCHAR(20) NOT NULL, -- 'SERVICE', 'PRODUCT'
    service_id UUID REFERENCES services(id),
    product_id UUID REFERENCES products(id),
    name VARCHAR(150) NOT NULL,
    base_price NUMERIC(15, 2) NOT NULL,
    discount_amount NUMERIC(15, 2) DEFAULT 0,
    final_price NUMERIC(15, 2) NOT NULL,
    qty INTEGER NOT NULL DEFAULT 1,
    subtotal NUMERIC(15, 2) NOT NULL
);

CREATE TABLE transaction_item_staff (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transaction_item_id UUID NOT NULL REFERENCES transaction_items(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    role_type VARCHAR(30) NOT NULL, -- 'PRIMARY_STYLIST', 'ASSISTANT'
    commission_split_percent NUMERIC(5, 2) NOT NULL DEFAULT 100.0, -- e.g., 70% stylist, 30% asisten
    commission_earned NUMERIC(15, 2) NOT NULL DEFAULT 0
);

CREATE TABLE commissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    transaction_item_id UUID NOT NULL REFERENCES transaction_items(id) ON DELETE CASCADE,
    amount NUMERIC(15, 2) NOT NULL,
    earned_date DATE NOT NULL,
    is_paid BOOLEAN DEFAULT FALSE,
    payroll_record_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 8. DYNAMIC PAYROLL & SALARY COMPONENTS
-- ============================================================================
CREATE TABLE payroll_components (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL, -- e.g., 'Tunjangan Makan', 'Kasbon / Hutang', 'Bonus Kerajinan'
    type VARCHAR(20) NOT NULL,  -- 'EARNING', 'DEDUCTION'
    is_recurring BOOLEAN DEFAULT FALSE,
    default_amount NUMERIC(15, 2) DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE payroll_periods (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    period_name VARCHAR(100) NOT NULL, -- e.g., 'Gaji Periode Agustus 2026'
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_closed BOOLEAN DEFAULT FALSE,
    processed_at TIMESTAMP WITH TIME ZONE,
    processed_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE payroll_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payroll_period_id UUID NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    base_salary NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_commission NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_earnings NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_deductions NUMERIC(15, 2) NOT NULL DEFAULT 0,
    net_salary NUMERIC(15, 2) NOT NULL DEFAULT 0, -- (Base + Commission + Earnings) - Deductions
    status VARCHAR(30) DEFAULT 'DRAFT',           -- 'DRAFT', 'APPROVED', 'PAID'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_emp_payroll_period UNIQUE (payroll_period_id, employee_id)
);

CREATE TABLE payroll_record_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payroll_record_id UUID NOT NULL REFERENCES payroll_records(id) ON DELETE CASCADE,
    component_id UUID REFERENCES payroll_components(id),
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL, -- 'EARNING', 'DEDUCTION'
    amount NUMERIC(15, 2) NOT NULL,
    notes TEXT
);
```

---

## 3. Spesifikasi Logika Bisnis & Algoritma Inti

### 3.1 Dynamic Discount Engine Pipeline
```
[Keranjang Kasir (Cart)] 
      │
      ▼
1. Cek Membership Pelanggan (Jika ada, dapatkan Tier & diskon default tier)
      │
      ▼
2. Fetch Promo Rules yang Aktif (Periode tanggal, jam, hari, dan membership tier)
      │
      ▼
3. Evaluasi Target / Scope Diskon:
   ├── Scope A: 'TOTAL_BILL' -> Hitung diskon langsung pada Subtotal Cart (jika >= min_order_amount).
   ├── Scope B: 'ALL_ITEMS'  -> Hitung diskon pada setiap item di keranjang.
   └── Scope C: 'SPECIFIC_ITEMS' -> Filter hanya item yang terdaftar di discount_rule_items.
      │
      ▼
4. Terapkan Batas Maksimal (Max Discount Cap) jika tipe diskon adalah PERCENT.
      │
      ▼
[Output: Subtotal, Total Diskon, Pajak, dan Total Akhir Tagihan]
```

---

### 3.2 Eksekusi Auto-Deduct Stok (BOM) Saat Transaksi
```go
// PSEUDOCODE: POS Transaction Completion
func ProcessCheckout(tx *sql.Tx, cart Cart) error {
    // 1. Simpan Transaksi Utama (Single Payment)
    // 2. Loop setiap item di cart:
    for _, item := range cart.Items {
        if item.Type == "SERVICE" {
            // Tarik resep bahan baku layanan
            recipes := GetServiceRecipes(item.ServiceID)
            for _, r := range recipes {
                deductQty := r.QuantityUsed * float64(item.Qty)
                // Kurangi stok bahan baku
                err := DeductProductStock(tx, r.ProductID, deductQty, "SERVICE_USAGE_OUT", txID)
                if err != nil {
                    return err // Rollback jika stok minus dan dilarang minus
                }
            }
        } else if item.Type == "PRODUCT" {
            // Produk ritel langsung dipotong
            err := DeductProductStock(tx, item.ProductID, float64(item.Qty), "RETAIL_SALE_OUT", txID)
            if err != nil {
                return err
            }
        }
        
        // 3. Catat Komisi Stylist & Asisten
        CalculateAndRecordCommissions(tx, item)
    }
    return tx.Commit()
}
```

---

### 3.3 Logika Absensi & Deteksi Hari Libur (Day Off)
1. **Pengecekan Status Harian**:
   - Jika `current_date` tercatat di tabel `employee_day_offs` untuk `employee_id`:
     - Status otomatis: `OFF` (Libur Terjadwal).
     - Karyawan tidak diwajibkan clock-in dan tidak tercatat sebagai `ALPHA`.
2. **Clock-In / Clock-Out**:
   - Wajib menyertakan payload multipart foto dari Live Stream kamera.
   - Waktu absensi diambil dari server UTC/WIB saat request diterima.
   - Durasi kerja dihitung otomatis: `work_duration_minutes = clock_out_at - clock_in_at`.

---

### 3.4 Isolasi Data Karyawan (Data Privacy Scoping)
- Saat request masuk dengan token JWT Stylist/Karyawan:
  - Middleware mengekstrak `employee_id`.
  - Semua query DB untuk komisi, jadwal, slip gaji, dan riwayat absensi secara otomatis menambahkan klausa:
    `WHERE employee_id = $auth_employee_id`.
  - Endpoint manajemen kasir/omzet global ditolak dengan HTTP 403 Forbidden.

---

## 4. Rancangan Kontrak REST API

| Modul | Method | Endpoint | Access Rule | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| **Auth** | `POST` | `/api/v1/auth/login` | Public | Login (Username/Email + Password) $\rightarrow$ JWT Token |
| | `GET` | `/api/v1/auth/me` | Authenticated | Profil user, role, permission list & employee link |
| **RBAC** | `GET/POST`| `/api/v1/roles` | `rbac:manage` | CRUD Role & Permission Matrix |
| | `GET/POST`| `/api/v1/users` | `rbac:manage` | CRUD User & penautan Employee |
| **Attendance** | `POST` | `/api/v1/attendance/clock-in` | `attendance:clock` | Clock In (Multipart Foto Kamera + Watermark) |
| | `POST` | `/api/v1/attendance/clock-out` | `attendance:clock` | Clock Out (Multipart Foto Kamera + Watermark) |
| | `GET` | `/api/v1/attendance/my-history` | `attendance:view_own`| Riwayat absensi karyawan yang sedang login |
| | `GET/POST`| `/api/v1/day-offs` | `day_off:manage` | Set jadwal tanggal libur karyawan |
| **POS Kasir** | `POST` | `/api/v1/pos/calculate` | `pos:access` | Kalkulasi subtotal, dynamic discount & pajak |
| | `POST` | `/api/v1/pos/checkout` | `pos:checkout` | Selesaikan transaksi (Single Payment) & auto-deduct BOM |
| | `POST` | `/api/v1/pos/void/:id` | `pos:void` | Batalkan transaksi kasir & restore stok |
| **Diskon** | `GET/POST`| `/api/v1/discounts` | `discount:manage` | CRUD Aturan Diskon Dinamis (Scope, Periode, Member) |
| **BOM & Stok**| `GET/POST`| `/api/v1/services/:id/recipes` | `service:manage` | Atur bahan baku pemakaian tiap layanan |
| | `GET/POST`| `/api/v1/inventory/movements` | `inventory:manage` | Stok opname & pencatatan stok masuk |
| **Payroll** | `GET/POST`| `/api/v1/payroll/components` | `payroll:manage` | Atur komponen dinamis (Kasbon, Tunjangan, Denda) |
| | `POST` | `/api/v1/payroll/generate` | `payroll:manage` | Generate slip gaji periode tertentu |
| | `GET` | `/api/v1/payroll/my-slips` | `payroll:view_own` | Lihat slip gaji diri sendiri |
| **Stylist** | `GET` | `/api/v1/commissions/my-summary`| `commission:view_own`| Dashboard komisi pribadi stylist |

---

## 5. Checklist Verifikasi & Pengujian Fitur (Acceptance Criteria)

Gunakan tabel checklist berikut untuk menguji apakah setiap fitur telah berjalan sesuai kebutuhan:

### ✅ 1. Modul RBAC & User Management
- [ ] **RBAC-01**: Admin dapat membuat role baru dan mengatur centang permission sesuai matriks.
- [ ] **RBAC-02**: User akun kasir tidak dapat mengakses menu Pengaturan Role, Penggajian, dan Laporan Omzet.
- [ ] **RBAC-03**: Akun login user berhasil ditautkan ke satu profil karyawan (`employee_id`).
- [ ] **RBAC-04**: Token JWT membawa daftar permissions dan ID karyawan yang valid.

### ✅ 2. Modul Portal Karyawan & Isolasi Data (*Data Privacy*)
- [ ] **EMP-01**: Stylist dapat login menggunakan kredensial akun miliknya sendiri.
- [ ] **EMP-02**: Stylist hanya dapat melihat daftar jadwal booking yang ditugaskan kepada dirinya.
- [ ] **EMP-03**: Stylist hanya dapat melihat riwayat komisi dan total komisi miliknya sendiri.
- [ ] **EMP-04**: Stylist tidak dapat melihat komisi stylist lain atau omzet total salon.

### ✅ 3. Modul Absensi & Manajemen Hari Libur (*Day Off*)
- [ ] **ATT-01**: Kamera aktif secara otomatis melalui stream WebRTC saat membuka menu absensi.
- [ ] **ATT-02**: Sistem menolak input absensi tanpa foto atau usaha upload file dari galeri.
- [ ] **ATT-03**: Foto absensi yang tersimpan memiliki watermark permanen: Nama, Tanggal, Jam WIB, dan Status (Clock In / Out).
- [ ] **ATT-04**: Waktu absensi tercatat berdasarkan server timestamp, bukan jam lokal perangkat pengguna.
- [ ] **ATT-05**: Karyawan yang telah diset tanggal libur (*Day Off*) berstatus `OFF` dan tidak tercatat sebagai `ALPHA`.
- [ ] **ATT-06**: Durasi kerja harian dihitung otomatis setelah Clock Out dilakukan.

### ✅ 4. Modul Gaji Dinamis & Komisi (*Dynamic Payroll*)
- [ ] **PAY-01**: Admin dapat menambahkan komponen pemasukan dinamis (contoh: Tunjangan Makan, Bonus Omzet).
- [ ] **PAY-02**: Admin dapat menambahkan komponen potongan dinamis (contoh: Hutang/Kasbon Karyawan, Denda).
- [ ] **PAY-03**: Komisi layanan (persentase / nominal) terakumulasi otomatis ke profil stylist saat transaksi selesai.
- [ ] **PAY-04**: Perhitungan komisi multi-stylist (Stylist Utama & Asisten) membagi nominal sesuai persentase split yang diatur.
- [ ] **PAY-05**: Total gaji bersih dihitung tepat: $(\text{Gaji Pokok} + \text{Komisi} + \text{Pemasukan Dinamis}) - \text{Potongan/Kasbon}$.
- [ ] **PAY-06**: Karyawan dapat mengunduh / melihat rincian slip gaji pribadi mereka.

### ✅ 5. Modul Dynamic Discount Engine
- [ ] **DISC-01**: Admin dapat membuat aturan diskon dengan periode tanggal dan jam tertentu (*Happy Hour*).
- [ ] **DISC-02**: Diskon tipe **'TOTAL_BILL'** berhasil memotong total tagihan jika memenuhi minimal belanja.
- [ ] **DISC-03**: Diskon tipe **'ALL_ITEMS'** berhasil memotong setiap item di keranjang kasir.
- [ ] **DISC-04**: Diskon tipe **'SPECIFIC_ITEMS'** hanya memotong item layanan/produk tertentu yang dipilih admin.
- [ ] **DISC-05**: Diskon otomatis mendeteksi status tier member pelanggan (Bronze, Silver, Gold, Platinum).
- [ ] **DISC-06**: Diskon persentase tidak melebihi batas maksimal (*Max Discount Cap*) jika diatur.

### ✅ 6. Modul POS Kasir & Transaksi Single Payment
- [ ] **POS-01**: Kasir dapat memasukkan layanan dan produk ritel ke dalam keranjang.
- [ ] **POS-02**: Kasir dapat memilih Stylist Utama dan Asisten pada tiap item layanan di keranjang.
- [ ] **POS-03**: Transaksi **hanya menggunakan 1 metode pembayaran pasti** (*Cash, QRIS, Kartu Debit, Kartu Kredit, Transfer, atau Deposit*). Split payment tidak diizinkan.
- [ ] **POS-04**: Jika bayar dengan Tunai (*Cash*), sistem menghitung kembalian (*Change*) secara akurat.
- [ ] **POS-05**: Struk thermal berhasil dicetak dengan rincian item, nama stylist, diskon, dan nomor invoice unik.
- [ ] **POS-06**: Kasir dapat melakukan buka/tutup shift (*Closing Shift reconciliation*).

### ✅ 7. Modul Stok & Resep Layanan (*Bill of Materials - BOM*)
- [ ] **BOM-01**: Admin dapat mengatur resep bahan baku untuk setiap layanan (contoh: 1x Coloring = 50gr Bleaching + 75ml Oxydant).
- [ ] **BOM-02**: Saat kasir menyelesaikan transaksi layanan, kuantitas stok bahan baku berkurang otomatis sesuai resep.
- [ ] **BOM-03**: Saat produk ritel terjual di kasir, stok produk ritel berkurang otomatis.
- [ ] **BOM-04**: Riwayat mutasi stok tercatat lengkap di `stock_movements` (Tipe, Kuantitas, Sisa Stok, Ref ID).
- [ ] **BOM-05**: Fitur penyesuaian stok (*Stock Opname*) berfungsi untuk mencatat selisih fisik.

### ✅ 8. Modul CRM & Membership
- [ ] **CRM-01**: Kasir dapat mendaftarkan pelanggan baru dan memilih tier membership.
- [ ] **CRM-02**: Sistem mencatat riwayat formula pewarnaan rambut, alergi, dan catatan preferensi pelanggan.
- [ ] **CRM-03**: Poin loyalitas bertambah otomatis berdasarkan total belanja pelanggan.
- [ ] **CRM-04**: Pelanggan dapat menggunakan saldo deposit untuk membayar tagihan kasir.

### ✅ 9. Modul Booking / Penjadwalan
- [ ] **BOOK-01**: Tampilan visual kalender jadwal menampilkan slot waktu per stylist.
- [ ] **BOOK-02**: Sistem mencegah bentrok jadwal (*double booking*) pada stylist yang sama di jam yang sama.
- [ ] **BOOK-03**: Status booking dapat diubah (*Pending $\rightarrow$ Confirmed $\rightarrow$ In Progress $\rightarrow$ Completed*).
- [ ] **BOOK-04**: Booking yang telah selesai dapat langsung dikirim ke kasir untuk proses pembayaran.

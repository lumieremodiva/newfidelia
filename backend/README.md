# 💇 Fidelia POS - Backend API (Golang & PostgreSQL)

Backend REST API untuk **Fidelia POS** — Sistem Point of Sale, Manajemen Salon, Dynamic Discount Engine, Auto-Deduct Bill of Materials (BOM) Stok Bahan Baku, Dynamic Payroll, dan Portal Stylist dengan Row-Level Security.

---

## 🏗️ 1. Arsitektur & Tech Stack

- **Bahasa & Framework**: Go (Golang 1.25+) & Gin Web Framework
- **Database**: PostgreSQL 16 (GORM ORM, ACID Transactions Isolation, UUID v4)
- **Authentication & RBAC**: JWT Authentication (`golang-jwt/jwt/v5`), Granular Permission Matrix Guard, Row-Level Security (RLS) scoping untuk portal karyawan
- **Image Processing**: Direct Server Watermark generator (Server Timestamp WIB, Nama Karyawan, Status Clock-In/Out)
- **Arsitektur**: Clean Architecture (`cmd`, `config`, `database`, `middleware`, `models`, `repository`, `services`, `handlers`, `routes`, `migrations`)

---

## 📁 2. Struktur Direktori

```
backend/
├── cmd/
│   └── server/
│       └── main.go                     # Application entry point & graceful shutdown
├── internal/
│   ├── config/
│   │   └── config.go                   # Environment loader (.env & system env)
│   ├── database/
│   │   ├── database.go                 # PostgreSQL GORM connection pool & AutoMigrate
│   │   └── seeder.go                   # SuperAdmin, Roles, Permissions, Membership & Catalog Seeders
│   ├── middleware/
│   │   ├── auth.go                     # JWT verification & Context injection
│   │   ├── rbac.go                     # Granular permission check & Data Isolation helpers
│   │   ├── cors.go                     # Cross-Origin Resource Sharing
│   │   └── logger.go                   # HTTP Structured Logger
│   ├── models/                         # GORM Entity models with UUID & foreign keys
│   │   ├── rbac.go                     # Permission, Role, UserRole
│   │   ├── user.go                     # User account & employee links
│   │   ├── employee.go                 # Employee master
│   │   ├── attendance.go               # Attendance & DayOff schedules
│   │   ├── customer.go                 # Customer & MembershipTier
│   │   ├── product.go                  # Product (Retail/Backbar) & StockMovement
│   │   ├── service.go                  # Service & ServiceRecipe (BOM)
│   │   ├── discount.go                 # DiscountRule, RuleItems, RuleTiers
│   │   ├── appointment.go              # Appointment scheduling
│   │   ├── transaction.go              # Single Payment Transaction, Items, ItemStaff
│   │   ├── commission.go               # Stylist/Assistant commissions
│   │   └── payroll.go                  # PayrollComponent, Period, Record, RecordItem
│   ├── repository/                     # Database access interfaces & implementations
│   ├── services/                       # Business Logic (Checkout, BOM, Discount, Payroll, etc.)
│   ├── handlers/                       # REST Controllers & HTTP JSON response formatters
│   ├── utils/                          # JWT, Bcrypt Hash, Image Watermarking
│   ├── timeutil/                       # Helper zona waktu Asia/Jakarta (WIB)
│   └── routes/
│       └── routes.go                   # API v1 Route mapping & permission guards
├── migrations/
│   └── 000001_init_schema.sql          # Referensi DDL PostgreSQL (tidak dieksekusi; skema dibuat AutoMigrate)
├── uploads/
│   └── attendances/                    # (dibuat otomatis saat runtime / volume Docker)
├── .env.example
├── .env
├── go.mod
└── go.sum
```

---

## 🚀 3. Cara Menjalankan Backend

### Prasyarat:
1. Pastikan **Golang 1.25+** dan **PostgreSQL 16** sudah terinstal.
2. Buat database PostgreSQL:
   ```sql
   CREATE DATABASE "fidelia-pos";
   ```

### Konfigurasi `.env`:
Salin file `.env.example` ke `.env` dan sesuaikan kredensial PostgreSQL Anda:
```env
APP_NAME=fidelia-pos
APP_ENV=development
APP_PORT=8080
APP_URL=http://localhost:8080

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=fidelia-pos
DB_SSLMODE=disable

JWT_SECRET=GANTI_DENGAN_64_KARAKTER_ACAK
JWT_EXPIRED_HOURS=24

UPLOAD_DIR=./uploads
ATTENDANCE_UPLOAD_DIR=./uploads/attendances
```

### Jalankan Server:
```bash
go run cmd/server/main.go
```
*Saat pertama kali dijalankan, sistem secara otomatis melakukan **Auto-Migration** dan **Auto-Seeding** akun Super Admin, Role matrix, Master Permissions, Membership Tiers, dan Sample Catalog.*

---

## 🔑 4. Akun Default & Kredensial Seeder

- **Username / Email**: `admin` / `admin@fideliapos.com`
- **Password**: `admin123`
- **Role**: `Super Admin` (Akses penuh ke semua endpoint tanpa batas)

---

## 📖 5. Ringkasan Modul & API Endpoints

### 🔐 Modul 1: Auth & RBAC
- `POST /api/v1/auth/login` : Login kredensial -> Return JWT Token & profil
- `GET /api/v1/auth/me` : Profil user login, role, list permission, dan employee ID
- `GET/POST/PUT/DELETE /api/v1/roles` : CRUD Role & Permission matrix
- `GET /api/v1/permissions` : Daftar seluruh hak akses granular
- `GET/POST/PUT/DELETE /api/v1/users` : Manajemen akun user & penautan ke karyawan

### 📷 Modul 2: Absensi & Hari Libur (Day Off)
- `POST /api/v1/attendance/clock-in` : Clock In (Wajib multipart foto stream kamera + Watermark timestamp WIB)
- `POST /api/v1/attendance/clock-out` : Clock Out + Watermark + Otomatis hitung durasi kerja harian
- `GET /api/v1/attendance/my-history` : Riwayat absensi pribadi (Row-Level Security)
- `GET/POST/DELETE /api/v1/day-offs` : Jadwal libur karyawan (Status otomatis `OFF`, tidak tercatat `ALPHA`)

### 📦 Modul 3: Layanan & Resep BOM (Bill of Materials) Stok
- `GET/POST/PUT/DELETE /api/v1/services` : CRUD Layanan & persentase komisi
- `GET/POST /api/v1/services/:id/recipes` : Atur formula pemakaian bahan baku per layanan (contoh: 50gr Bleach + 75ml Oxydant)
- `GET/POST/PUT/DELETE /api/v1/products` : CRUD Produk Ritel (`RETAIL`) & Bahan Baku (`BACKBAR`)
- `POST /api/v1/inventory/restock` : Input stok barang masuk
- `POST /api/v1/inventory/opname` : Penyesuaian stok fisik (Stock Opname)
- `GET /api/v1/inventory/movements` : Log mutasi kartu stok real-time

### 🏷️ Modul 4: Dynamic Discount Engine
- `GET/POST/PUT/DELETE /api/v1/discounts` : CRUD Aturan Diskon Dinamis
- **Pipeline Evaluasi Diskon**:
  1. Deteksi Membership Tier (Bronze, Silver, Gold, Platinum)
  2. Filter Promo Aktif (Periode tanggal, jam *Happy Hour*, hari dalam seminggu)
  3. Evaluasi Scope: `TOTAL_BILL`, `ALL_ITEMS`, `SPECIFIC_ITEMS`
  4. Pembatasan Max Discount Cap jika persentase

### 💳 Modul 5: POS Kasir Single Payment Checkout
- `POST /api/v1/pos/calculate` : Kalkulasi preview keranjang kasir
- `POST /api/v1/pos/checkout` : **Transaksi Tunggal Atomik (ACID)**:
  - Validasi Single Payment Method (`CASH`, `QRIS`, `DEBIT_CARD`, `CREDIT_CARD`, `BANK_TRANSFER`, `DEPOSIT`).
  - **Auto-Deduct BOM**: Memotong stok bahan baku resep layanan (`SERVICE_USAGE_OUT`).
  - **Auto-Deduct Retail**: Memotong stok produk ritel (`RETAIL_SALE_OUT`).
  - **Split Komisi**: Membagi komisi Stylist Utama dan Asisten secara proporsional.
  - **Loyalty Point**: Akumulasi poin & total belanja member.
- `POST /api/v1/pos/void/:id` : Pembatalan transaksi kasir, rollback stok bahan baku & ritel, batalkan komisi.
- `GET /api/v1/pos/receipt/:id` : Format data struk thermal kasir
- `GET /api/v1/pos/closing-summary` : Rekonsiliasi tutup shift kasir

### 💵 Modul 6: Dynamic Payroll (Penggajian)
- `GET/POST/PUT/DELETE /api/v1/payroll/components` : Komponen dinamis (Tunjangan, Bonus, Kasbon/Pinjaman, Denda)
- `POST /api/v1/payroll/generate` : Generate penggajian periode:
  $$\text{Gaji Bersih} = (\text{Gaji Pokok} + \text{Total Komisi Transaksi} + \text{Pemasukan Dinamis}) - \text{Potongan Kasbon}$$
- `GET /api/v1/payroll/my-slips` : Slip gaji pribadi karyawan (Row-Level Security)

### 📅 Modul 7: Booking & Appointment
- `GET/POST/PUT/DELETE /api/v1/appointments` : CRUD Jadwal Janji Temu
- **Pencegahan Double-Booking**: Memvalidasi bentrok jadwal stylist pada rentang jam yang sama.
- `PATCH /api/v1/appointments/:id/status` : `PENDING` $\rightarrow$ `CONFIRMED` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `COMPLETED` $\rightarrow$ `CANCELLED`

### ✂️ Modul 8: Portal Stylist (Data Privacy Scoped APIs)
- `GET /api/v1/commissions/my-summary` : Dashboard total komisi pribadi stylist
- `GET /api/v1/commissions/my-history` : Rincian komisi per layanan
- `GET /api/v1/appointments/my-schedule` : Kalender booking yang ditugaskan khusus pada stylist login

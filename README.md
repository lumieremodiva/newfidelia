# 💇 Fidelia POS - Modern Salon Management & Point of Sale System

[![Go Version](https://img.shields.io/badge/Go-1.25%2B-00ADD8?style=flat&logo=go)](https://golang.org)
[![React Version](https://img.shields.io/badge/React-18.3-61DAFB?style=flat&logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat&logo=typescript)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?style=flat&logo=tailwind-css)](https://tailwindcss.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?style=flat&logo=postgresql)](https://www.postgresql.org)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**Fidelia POS** adalah platform Enterprise Point of Sale (POS) dan Salon Management modern yang dirancang khusus untuk operasional salon kecantikan, barbershop, dan spa. Sistem ini mengintegrasikan kasir multi-order concurrent tab, auto-deduct resep bahan baku (Bill of Materials), evaluasi diskon dinamis, kalkulasi komisi otomatis, absensi kamera dengan digital watermark, hingga penggajian dinamis dengan slip gaji PDF terenkripsi.

---

## 📑 Daftar Isi
1. [Arsitektur Sistem](#-1-arsitektur-sistem)
2. [Fitur-Fitur Utama](#-2-fitur-fitur-utama)
3. [Alur & Diagram Sekuens (Infografis)](#-3-alur--diagram-sekuens-infografis)
   - [A. Alur POS Kasir, Potong Stok BOM & Komisi](#a-alur-pos-kasir-potong-stok-bom--komisi)
   - [B. Alur Absensi Kamera & Digital Watermarking](#b-alur-absensi-kamera--digital-watermarking)
   - [C. Alur Penggajian & Unduh Slip Gaji PDF Terenkripsi](#c-alur-penggajian--unduh-slip-gaji-pdf-terenkripsi)
   - [D. Alur Ayat Alkitab Harian (1 Hari 1 Ayat)](#d-alur-ayat-alkitab-harian-1-hari-1-ayat)
4. [Tech Stack & Library](#-4-tech-stack--library)
5. [Struktur Direktori Proyek](#-5-struktur-direktori-proyek)
6. [Panduan Instalasi & Menjalankan](#-6-panduan-instalasi--menjalankan)
7. [Daftar Endpoint REST API](#-7-daftar-endpoint-rest-api)

---

## 🏗️ 1. Arsitektur Sistem

Fidelia POS dibangun dengan arsitektur **Clean Decoupled Architecture** yang memisahkan Backend REST API (Golang) dan Frontend Single Page Application (React + TypeScript).

```mermaid
flowchart TD
    subgraph ClientLayer ["Client & Frontend Layer (React + Vite)"]
        UI["Kasir POS / Tablet / Mobile Browser"]
        Store["Zustand State & Multi-Cart Tabs"]
        Query["Axios REST Client (fetch manual)"]
        PDF["PDF-Lib Engine (AES Password Encrypt)"]
    end

    subgraph GatewayLayer ["Security & Routing Layer"]
        Router["Gin Web Framework (CORS, Logger, Recovery)"]
        AuthMid["JWT Auth Middleware"]
        RBACMid["Granular RBAC & Row-Level Security"]
    end

    subgraph ServiceLayer ["Backend Core Services (Golang)"]
        POSSvc["POS & Checkout Service"]
        BOMSvc["Auto-Deduct BOM Recipe Engine"]
        DiscSvc["Dynamic Discount & Charge Engine"]
        PaySvc["Payroll & Commission Engine"]
        AttSvc["Attendance & Watermark Service"]
        VerseSvc["Daily Verse Scraper & Cache Engine"]
    end

    subgraph StorageLayer ["Data Persistence Layer"]
        DB[("PostgreSQL Database (ACID / UUIDv4)")]
        Uploads[("Permanent Watermarked Photos Storage")]
    end

    UI --> Store --> Query --> Router
    Router --> AuthMid --> RBACMid
    RBACMid --> POSSvc & BOMSvc & DiscSvc & PaySvc & AttSvc & VerseSvc
    POSSvc --> DB
    BOMSvc --> DB
    DiscSvc --> DB
    PaySvc --> DB
    AttSvc --> DB & Uploads
    VerseSvc --> DB
```

---

## 🌟 2. Fitur-Fitur Utama

### 🛒 1. POS Kasir & Multi-Order Concurrent Tab
- **Multi-Order Active Tabs Bar**: Membuka hingga 10 transaksi pelanggan secara simultan dalam 1 layar tanpa perlu membuka tab browser baru.
- **Katalog Cepat Layanan & Produk**: Pencarian instan dan filter berdasarkan kategori.
- **Stylist & Assistant Assignment**: Mengaitkan stylist utama dan asisten per item layanan dengan kalkulasi komisi otomatis.
- **Single Payment Checkout**: Pembayaran Tunai, QRIS, Kartu Debit/Kredit, dan Transfer Bank dengan kalkulasi kembalian akurat.
- **Thermal Receipt Struk**: Cetak struk printer thermal 58mm/80mm dengan breakdown Subtotal, Diskon Promo, Pajak/Service Charge, dan Total Bayar.
- **Closing Kasir & Rekap Shift**: Halaman rekonsiliasi per metode pembayaran (tunai, QRIS, kartu, transfer, deposit) dari transaksi berstatus PAID, dengan cetak laporan. Kasir hanya melihat lacinya sendiri; manager melihat seluruh kasir.

### 📸 2. Absensi Kamera dengan Watermarking
- **WebRTC Live Camera**: Tangkap foto wajah staf saat Clock In dan Clock Out.
- **Anti-Fraud Timestamp Stamping**: Penempelan watermark digital (Tanggal, Waktu Realtime WIB, Status Kehadiran, Nama Staf) pada canvas foto secara langsung.
- **Status Karyawan Realtime di Dashboard**: Menampilkan status ketersediaan stylist (Available / Sedang Melayani Order).

### 🧪 3. Katalog Layanan & Resep Racikan BOM (Bill of Materials)
- **Katalog Layanan Bertingkat**: Pengaturan durasi, harga, dan komisi stylist/asisten.
- **Formula Resep BOM**: Menghubungkan 1 layanan dengan bahan baku yang digunakan (misal: Pewarnaan Rambut membutuhkan 50ml Bleaching Powder + 75ml Developer).
- **Auto-Deduct Atomic Stock**: Stok bahan baku di gudang otomatis terpotong saat transaksi kasir diselesaikan.

### 📦 4. Inventori & Mutasi Stok
- **Klasifikasi Produk**: Produk Retail (dijual ke customer) vs Bahan Baku Backbar (dipakai internal untuk layanan).
- **Mutasi Stok Otomatis**: Pencatatan log masuk, keluar, penyesuaian opname, dan potong otomatis dari kasir.
- **Peringatan Minimum Stok (*Min Stock Alert*)**.
- **Import / Export Excel**: katalog **Kategori, Layanan, Produk**, dan data **Membership** dapat diunduh sebagai `.xlsx`, diedit di Excel, lalu diunggah kembali (upsert otomatis berdasarkan nama/SKU/kode/no. telepon). Setiap file menyertakan sheet **Petunjuk** dan dropdown untuk kolom pilihan; bila ada baris yang salah, import dibatalkan dan aplikasi menampilkan nomor baris + kolom yang bermasalah.

### 🏷️ 5. Dynamic Discount Engine & Biaya Tambahan (Charges)
- **Kondisi Diskon Fleksibel**: Diskon Total Bill, Seluruh Item, atau Item Layanan Spesifik.
- **Berdasarkan Membership Tier**: Harga spesial untuk Member Silver, Gold, dan Platinum.
- **Time Windows / Happy Hour**: Diskon otomatis aktif pada jam/hari tertentu.
- **Payment Method Deduction / Charge**: Biaya MDR QRIS/Mesin EDC otomatis terhitung pada struk dan omzet bersih.

### 💰 6. Penggajian Dinamis & Slip Gaji Terenkripsi
- **Perhitungan Otomatis**: Gaji Pokok + Total Komisi Layanan Unpaid + Tunjangan - Potongan Kasbon / Denda.
- **Layar Kunci Kata Sandi (*Password Lock Screen*)**: Halaman slip gaji karyawan terkunci otomatis dan memerlukan verifikasi kata sandi akun setiap kali diakses.
- **Download PDF Terenkripsi Tanggal Lahir (`YYYYMMDD`)**: File PDF slip gaji diproteksi dengan enkripsi kata sandi 8 digit tanggal lahir karyawan (contoh: lahir 15 Agustus 1995 -> password: `19950815`).
- **Pencetakan Slip Gaji Resmi**.

### 📅 7. Booking & Janji Temu (Appointment Calendar)
- **Kalender Visual Per Stylist**: Menghindari jadwal ganda (*double-booking*).
- **Status Booking**: Terjadwal, Sedang Dikerjakan, Selesai, Dibatalkan.

### 🛡️ 8. User Management & Matriks RBAC
- **Matriks Hak Akses Granular**: Pengaturan izin per modul (POS, Absensi, Diskon, Inventori, Gaji, RBAC).
- **Manajemen Jabatan (Positions)** & Struktur Karyawan.

### 📖 9. Ayat Alkitab Harian & Jam Dinamis Jakarta
- **Mekanisme 1 Hari 1 Ayat**: Pengambilan ayat harian dari sumber Alkitab terpercaya yang disimpan dan di-cache dalam database 1x per hari.
- **Salam Sambutan Dinamis**: Pagi, Siang, Petang, dan Malam otomatis menyesuaikan waktu lokal Asia/Jakarta (WIB).

---

## 📊 3. Alur & Diagram Sekuens (Infografis)

### A. Alur POS Kasir, Potong Stok BOM & Komisi

Diagram berikut menggambarkan proses kasir melakukan checkout multi-item dengan auto-deduct stok bahan baku (BOM) dan perhitungan komisi stylist:

```mermaid
sequenceDiagram
    autonumber
    actor Kasir as 👩‍💼 Kasir
    participant POS as 🖥️ Frontend (POS Kasir)
    participant API as ⚙️ Backend API (Go)
    participant Disc as 🏷️ Discount Engine
    participant DB as 🗄️ PostgreSQL DB
    actor Stylist as 💇 Stylist

    Kasir->>POS: Pilih Layanan & Produk (Assign Stylist/Asisten)
    Kasir->>POS: Terapkan Diskon / Pilih Metode Pembayaran
    POS->>API: POST /api/v1/pos/checkout (Payload Order)
    activate API
    API->>Disc: Evaluasi Diskon Dinamis & Charge MDR
    Disc-->>API: Total Subtotal, Diskon, Pajak & Net Amount
    API->>DB: BEGIN TRANSACTION (ACID)
    API->>DB: Simpan Header Transaksi & Detail Items
    API->>DB: Query Resep BOM Layanan (ServiceRecipe)
    API->>DB: Potong Stok Bahan Baku & Catat Log Mutasi
    API->>DB: Hitung & Catat Komisi Unpaid Stylist & Asisten
    API->>DB: COMMIT TRANSACTION
    API-->>POS: Status 200 OK + Invoice & Receipt Payload
    deactivate API
    POS->>Kasir: Tampilkan Modal Struk Thermal & Cetak
    POS-->>Stylist: Komisi Masuk ke Portal Stylist (Status: Unpaid)
```

---

### B. Alur Absensi Kamera & Digital Watermarking

Diagram alur penangkapan kehadiran staf dengan WebRTC kamera dan penempelan timestamp watermark anti-pemalsuan:

```mermaid
sequenceDiagram
    autonumber
    actor Staf as 💇 Staf / Karyawan
    participant UI as 📱 Halaman Absensi (React)
    participant Canvas as 🎨 HTML5 Canvas Engine
    participant API as ⚙️ Backend Attendance Service
    participant Disk as 💾 Storage Uploads
    participant DB as 🗄️ PostgreSQL DB

    Staf->>UI: Buka Menu Absensi Kamera
    UI->>UI: Request WebRTC Camera Stream
    Staf->>UI: Klik Tombol "Ambil Foto Clock-In / Clock-Out"
    UI->>Canvas: Gambar Frame Video Kamera ke Canvas
    Canvas->>Canvas: Tempelkan Watermark (Tanggal, Jam Realtime WIB, Status, Nama Staf)
    Canvas->>UI: Konversi Canvas ke Binary Image (Blob)
    UI->>API: POST /api/v1/attendance/clock-in (Multipart Form + Image)
    activate API
    API->>API: Verifikasi Server Timestamp & Identitas Karyawan
    API->>Disk: Simpan Foto Ber-watermark Permanen
    API->>DB: Simpan Rekam Kehadiran (Clock-In Time, Photo URI, Status: ON_DUTY)
    API-->>UI: Response Sukses + Ringkasan Jam Kerja
    deactivate API
    UI->>Staf: Tampilkan Notifikasi Kehadiran & Status Real-time
```

---

### C. Alur Penggajian & Unduh Slip Gaji PDF Terenkripsi

Diagram alur penarikan komisi otomatis oleh admin dan pengunduhan slip gaji terenkripsi password tanggal lahir oleh staf:

```mermaid
sequenceDiagram
    autonumber
    actor Admin as 👨‍💼 Administrator
    actor Staf as 👩‍💼 Karyawan / Staf
    participant PayrollUI as 🖥️ Portal Gaji & Slip
    participant API as ⚙️ Backend Payroll Service
    participant PDFEngine as 🔐 PDF-Lib Encryption Engine
    participant DB as 🗄️ PostgreSQL DB

    Note over Admin,API: 1. Fase Generate Periode Penggajian
    Admin->>API: POST /api/v1/payroll/generate (Periode: 01-31 Agustus)
    activate API
    API->>DB: Tarik Seluruh Komisi Stylist 'UNPAID' dalam Rentang Tanggal
    API->>DB: Tambahkan Gaji Pokok + Tunjangan Tetap
    API->>DB: Kurangkan Potongan Kasbon & Denda Aktif
    API->>DB: Hitung Gaji Bersih (Take-Home Pay) & Kunci Slip Gaji
    API->>DB: Update Status Komisi menjadi 'PAID'
    API-->>Admin: Periode Penggajian Selesai Dibuat
    deactivate API

    Note over Staf,PDFEngine: 2. Fase Akses & Download Slip Gaji oleh Karyawan
    Staf->>PayrollUI: Buka Menu "Gaji" di Sidebar
    PayrollUI->>Staf: Tampilkan Password Lock Screen (Minta Password Akun)
    Staf->>PayrollUI: Input Password Akun
    PayrollUI->>API: Verifikasi Kredensial Pengguna
    API-->>PayrollUI: Kredensial Valid
    PayrollUI->>API: GET /api/v1/payroll/my-slips
    API-->>PayrollUI: Return Daftar Slip Gaji Pribadi Karyawan
    PayrollUI->>Staf: Tampilkan Daftar Slip Gaji Bulanan
    Staf->>PayrollUI: Klik "Download PDF"
    PayrollUI->>PDFEngine: Format Data Slip & Enkripsi Kata Sandi (YYYYMMDD Tanggal Lahir)
    PDFEngine-->>Staf: Unduh File: Slip_Gaji_Agustus_Jessica.pdf (Terkunci Password)
    Note over PayrollUI: Jika Staf berpindah halaman, status otomatis terkunci kembali
```

---

### D. Alur Ayat Alkitab Harian (1 Hari 1 Ayat)

Diagram alur optimasi pengambilan ayat harian dari database cache:

```mermaid
sequenceDiagram
    autonumber
    actor User as 👤 Pengguna (Kasir/Admin)
    participant Dash as 📊 Dashboard Page
    participant API as ⚙️ Backend Verse Service
    participant DB as 🗄️ PostgreSQL DB
    participant BibleWeb as 🌐 Website Bible.com

    User->>Dash: Buka Dashboard Fidelia POS
    Dash->>API: GET /api/v1/verses/today
    activate API
    API->>DB: SELECT * FROM verses WHERE date_key = 'YYYY-MM-DD'
    
    alt Ayat Hari Ini Sudah Ada di Database
        DB-->>API: Return Record Ayat Hari Ini (~0.5ms)
    else Belum Ada di Database (Request Pertama di Hari Tersebut)
        API->>BibleWeb: HTTP GET /id/verse-of-the-day (Timeout 7s)
        alt Scraping Sukses
            BibleWeb-->>API: HTML Content (Meta Tags)
            API->>API: Ekstrak Teks Ayat & Decode Entitas HTML
        else Scraping Gagal / Challenge Bot
            API->>DB: Ambil Ayat Terakhir (Order by created_at DESC)
        end
        API->>DB: INSERT INTO verses (verse, date_key, created_at)
        DB-->>API: Record Tersimpan
    end
    
    API-->>Dash: Return Verse Payload
    deactivate API
    Dash->>User: Tampilkan Ayat Hari Ini di Bawah Salam Sambutan
```

---

## 💻 4. Tech Stack & Library

### Backend
| Teknologi / Library | Fungsi Utama |
| :--- | :--- |
| **Go 1.26+** | Runtime bahasa pemrograman performa tinggi & hemat memori |
| **Gin Gonic (`gin-gonic/gin`)** | Web framework HTTP router dan REST API controller |
| **GORM (`gorm.io/gorm`)** | ORM relational database dengan model mapping & migrasi |
| **PostgreSQL (`pgx/v5`)** | Database relasional dengan integritas transaksi ACID |
| **Golang JWT (`golang-jwt/jwt/v5`)** | Autentikasi stateless berbasis token JWT |
| **Bcrypt (`golang.org/x/crypto`)** | Hashing kata sandi aman |
| **Google UUID (`google/uuid`)** | Primary key berstandar UUID v4 |

### Frontend
| Teknologi / Library | Fungsi Utama |
| :--- | :--- |
| **React 18.3** | Library komponen UI reaktif |
| **TypeScript 5.6** | Static typing & type safety ujung-ke-ujung |
| **Vite 5.4** | Frontend build tool & development server super cepat |
| **Tailwind CSS 3.4** | Utility-first CSS framework dengan dark slate theme |
| **Zustand 5.0** | State management ringan untuk Multi-Cart Active Tabs |
| **Axios 1.7** | HTTP client manual ke REST API (tanpa layer cache / server-state) |
| **@cantoo/pdf-lib** | Generator PDF berbasis browser dengan enkripsi kata sandi AES |
| **Date-fns 4.1** | Manipulasi dan format tanggal ber-locale bahasa Indonesia (`id`) |
| **Lucide React** | Ikon visual SVG modern dan konsisten |

---

## 📁 5. Struktur Direktori Proyek

```
fidelia-pos/
├── backend/                            # REST API Golang Server
│   ├── cmd/server/main.go              # Entry point aplikasi backend
│   ├── internal/
│   │   ├── config/config.go            # Konfigurasi environment (.env)
│   │   ├── database/                   # PostgreSQL connection pool & seeder
│   │   ├── handlers/                   # REST Controllers (POS, User, Attendance, dll.)
│   │   ├── middleware/                 # Auth JWT, RBAC Guard, Logger, CORS
│   │   ├── models/                     # GORM Data Entities (20+ Model Relasional)
│   │   ├── repository/                 # Data access layer
│   │   ├── routes/routes.go            # Routing endpoints & permission mapping
│   │   └── services/                   # Business logic (Checkout, BOM, Diskon, Gaji, dll.)
│   ├── uploads/attendances/            # (dibuat otomatis saat runtime / volume Docker)
│   ├── migrations/                     # 000001_init_schema.sql = referensi DDL saja (tidak dieksekusi; AutoMigrate yang membuat skema)
│   ├── go.mod & go.sum
│   └── .env.example
├── frontend/                           # Single Page Application React Vite
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/                 # Sidebar, Header, ProtectedRoute
│   │   │   ├── pos/                    # POS Components & Receipt Modal
│   │   │   └── ui/                     # Button, Modal, SingleDatePicker, Table, dll.
│   │   ├── context/AuthContext.tsx     # Context autentikasi & permissions
│   │   ├── hooks/                      # useAuth, useCart, useToast
│   │   ├── pages/
│   │   │   ├── access/                 # UsersPage, RolesPage, PositionsPage
│   │   │   ├── appointments/           # AppointmentsPage (Kalender Booking)
│   │   │   ├── attendance/             # AttendancePage (Kamera Live & Watermark)
│   │   │   ├── dashboard/              # DashboardPage (KPI, Jam WIB & Ayat Hari Ini)
│   │   │   ├── discounts/              # DiscountsPage & ChargesPage
│   │   │   ├── inventory/              # InventoryPage (Stok & Mutasi)
│   │   │   ├── payroll/                # PayrollPeriodsPage, MyPayslipsPage, Formula
│   │   │   ├── pos/                    # POSCashierPage (Multi-Tab Kasir)
│   │   │   ├── services/               # ServicesPage, CategoriesPage, ProductsPage
│   │   │   └── stylist/                # StylistPortalPage (Komisi, Jadwal, Absen)
│   │   ├── services/                   # Axios API Clients
│   │   ├── store/useCartStore.ts       # Zustand Multi-Order Cart Store
│   │   ├── types/                      # TypeScript Interfaces
│   │   └── utils/payslipPdfGenerator.ts# PDF Engine dengan enkripsi YYYYMMDD
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.ts
└── README.md
```

> **Catatan skema database:** skema dibuat otomatis oleh GORM `AutoMigrate` saat backend start.
> File `backend/migrations/000001_init_schema.sql` hanya **referensi DDL** dan tidak dieksekusi
> oleh aplikasi maupun `docker compose`.

---

---

## 🚀 6. Panduan Instalasi & Menjalankan

Ada 2 cara untuk menjalankan Fidelia POS:
1. **Cara 1: Menggunakan Docker (Sangat Direkomendasikan & Siap Pakai untuk Semua Pengguna / Non-IT)**
2. **Cara 2: Menjalankan Secara Manual (Development Lokal)**

---

### 🐳 Cara 1: Menggunakan Docker (1-Click Run - Ramah Non-IT)

Metode ini sudah membungkus Database PostgreSQL, Backend Golang, dan Frontend React + Nginx menjadi satu kesatuan otomatis. Anda tidak perlu menginstall Go, Node.js, atau PostgreSQL secara terpisah.

#### Prasyarat:
- Pastikan aplikasi **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** sudah terpasang di komputer dan dalam keadaan terbuka/menyala (*Running*).

#### Cara Menjalankan:
1. **Buka Terminal / Command Prompt** di folder project ini.
2. Jalankan script start otomatis:
   ```bash
   ./start.sh      # Linux / macOS
   start.bat       # Windows (klik dua kali juga bisa)
   ```
   *(Alternatif: `docker compose up -d --build`, tetapi `.env` harus sudah ada — lihat catatan di bawah.)*
3. Script akan **membuat file `.env` otomatis** berisi `JWT_SECRET` dan password Super Admin yang acak, membangun image, lalu menunggu sampai backend benar-benar sehat. Proses pertama bisa memakan 1-3 menit.
4. Buka browser dan akses aplikasi:
   - 🌐 **Aplikasi Web Kasir & Admin**: [**http://localhost:5173**](http://localhost:5173)
   - 🔌 **Backend REST API**: hanya `http://127.0.0.1:8080` (tidak terbuka ke jaringan)
5. **Kredensial Login**: ditampilkan di akhir output script dan tersimpan di file `.env`
   (`SEED_SUPERADMIN_USERNAME` / `SEED_SUPERADMIN_PASSWORD`).
   > Password di `.env` hanya dipakai saat akun Super Admin **pertama kali dibuat**. Jika database
   > sudah pernah dipakai, gunakan password lama lalu ganti melalui menu **Akses → Pengguna**.

#### Catatan Keamanan
- Jangan membagikan atau meng-commit file `.env` (sudah masuk `.gitignore`). Untuk membuat ulang
  secret: `openssl rand -hex 32`.
- Semua service di-bind ke `127.0.0.1` (hanya bisa diakses dari komputer ini): web `5173`,
  PostgreSQL `5432`, API `8080`.
- Container berjalan sebagai **user non-root** (`fidelia` untuk backend, `nginx` untuk frontend).
  Backend memakai entrypoint yang membetulkan kepemilikan volume uploads lalu menurunkan hak akses.
- Foto absensi **tidak lagi disajikan sebagai file statis**. API mengembalikan URL bertanda tangan
  (HMAC + masa berlaku 30 menit) melalui `/api/v1/attendance/photo`, sehingga foto tidak bisa
  ditebak, di-enumerasi, atau di-hotlink.
- Nginx mengirim header keamanan (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`) dan menyembunyikan versi server.

#### Mengakses dari Perangkat Lain (HTTPS)
Stack default hanya untuk localhost. Bila tablet kasir / HP stylist perlu terhubung lewat jaringan,
aktifkan reverse proxy TLS (Caddy, sertifikat otomatis):

```bash
docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build
```

- Default memakai **CA internal Caddy** (cocok untuk LAN tanpa domain). Sekali saja, impor root CA
  ke perangkat klien:
  ```bash
  docker compose cp tls:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
  ```
- Untuk domain publik: set `SITE_ADDRESS=pos.example.com` di `.env`, hapus baris `local_certs` di
  `Caddyfile`, dan pastikan port 80/443 terbuka. Caddy akan memakai Let's Encrypt.
- HSTS dikirim oleh Caddy (bukan nginx) karena hanya berlaku pada HTTPS.

#### Menjalankan Test & Lint
```bash
# Backend
cd backend && go test ./... && go vet ./...

# Frontend
cd frontend && npm run test && npm run lint && npm run typecheck
```

#### Update dari GitHub & Push Perubahan (Script Git + Docker)

Dua script ini menyatukan alur `git` dan `docker compose`, jadi tidak perlu mengetik
perintah git/docker satu per satu:

| Script | Kegunaan |
| --- | --- |
| `pull-stack.sh` / `pull-stack.bat` | Ambil commit terbaru dari `origin/main`, lalu build ulang & restart stack. |
| `push-main.sh` / `push-main.bat` | `git add -A` + commit + rebase bila perlu + push ke `main`. |

```bash
# Ambil update lalu deploy ulang (build + restart + tunggu backend sehat)
./pull-stack.sh                  # Linux / macOS / Git Bash
pull-stack.bat                   # Windows (klik dua kali juga bisa)

# Paksa sama dengan GitHub; perubahan lokal disimpan dulu ke git stash
./pull-stack.sh --reset

# Hanya pull kode, container tidak disentuh
./pull-stack.sh --no-start

# Commit & push perubahan lokal ke main
./push-main.sh "feat: tambah laporan shift"
./push-main.sh --dry-run          # lihat dulu apa yang akan di-commit
```

- `pull-stack` menolak berjalan bila ada perubahan lokal yang belum di-commit. Simpan dulu
  lewat `push-main`, atau pakai `--reset` (perubahan lokal masuk `git stash`, pulihkan dengan
  `git stash pop`). Setelah pull, script menunggu backend benar-benar sehat dan menampilkan
  commit yang sedang berjalan.
- `push-main` memakai `git push <remote> HEAD:main`, jadi aman dijalankan dari branch lokal
  mana pun. Bila remote sudah lebih maju, rebase otomatis dilakukan lebih dulu. Script
  menolak jalan bila `.env` sampai terlacak git, dan `--dry-run` tidak mengubah apa pun.
- Tanpa argumen, `push-main` memakai pesan commit otomatis `Update Fidelia POS <tanggal jam>`.
  Pesan kustom: `./push-main.sh "pesan"` atau `./push-main.sh -m "pesan"`.
- Push memakai credential helper `gh auth git-credential`; bila kredensial belum ada,
  jalankan `gh auth login` sekali.

#### Cara Mematikan Aplikasi:
Cukup jalankan perintah:
```bash
./stop.sh      # Linux / macOS
stop.bat       # Windows
```
*(Atau `docker compose down`. Data database dan foto absensi tetap tersimpan di volume Docker.)*

#### Reset Database (Kosongkan Data)

Untuk memulai data dari nol (mis. setelah uji coba atau ingin mengganti katalog awal) tanpa
menghapus kode dan tanpa membangun ulang image:

```bash
./reset-db.sh --dry-run          # lihat rencana dulu, tidak mengubah apa pun
./reset-db.sh                    # kosongkan skema + backup otomatis
./reset-db.sh --volume           # reset total: hapus volume database
./reset-db.sh --with-uploads     # ikut hapus foto absensi lama
./reset-db.sh --yes              # tanpa konfirmasi (untuk otomasi)
```

*(Windows: `reset-db.bat` dengan opsi yang sama.)*

| Opsi | Arti |
| --- | --- |
| *(tanpa opsi)* | `DROP SCHEMA public CASCADE` di volume yang ada. Cepat; tabel dibuat ulang otomatis oleh GORM `AutoMigrate` saat backend start. |
| `--volume` | Hapus volume `*_postgres_data` (reset total seperti instalasi baru). |
| `--with-uploads` | Hapus juga foto absensi di volume `*_backend_uploads`. |
| `--no-backup` | Lewati `pg_dump` — **tidak disarankan**. |
| `--backup-dir=<dir>` | Folder backup (default `backups/`, sudah di-`.gitignore`). |
| `--dry-run` | Tampilkan database, nama volume, dan urutan langkah tanpa eksekusi. |
| `-y`, `--yes` | Lewati konfirmasi ketik `RESET`. |

Perilaku penting:

- **Backup dibuat lebih dulu** ke `backups/fidelia-<tanggal>.sql` (format `pg_dump --clean`).
  Bila backup gagal atau kosong, reset dibatalkan sebelum ada data yang disentuh.
- Backend dihentikan sebelum skema/volume dihapus, lalu dinyalakan lagi dan ditunggu sampai
  `healthy`. Kalau proses reset gagal di tengah jalan, stack tetap dinyalakan kembali agar
  aplikasi tidak tertinggal mati.
- Setelah reset, akun **Super Admin dibuat ulang** dari `SEED_SUPERADMIN_USERNAME` /
  `SEED_SUPERADMIN_PASSWORD` di `.env`; kredensial ditampilkan di akhir output. Kalau
  `SEED_DEMO_DATA=true`, akun demo dan katalog contoh juga ikut dibuat ulang.
- Memulihkan backup:
  ```bash
  docker compose exec -T postgres psql -U <DB_USER> -d <DB_NAME> < backups/fidelia-<tanggal>.sql
  ```
- Foto absensi lama tidak terhapus secara default (hanya baris database-nya). Pakai
  `--with-uploads` bila ingin benar-benar bersih.
- Bila stack dijalankan dengan overlay TLS, set `COMPOSE_FILE=docker-compose.yml;docker-compose.tls.yml`
  (atau jalankan script dengan env yang sama) supaya reset mengenai stack yang benar.

---

### 💻 Cara 2: Menjalankan Secara Manual (Development Lokal)

#### Prasyarat Sistem:
- **Golang** versi 1.26 atau lebih baru
- **Node.js** versi 18+ & **npm**
- **PostgreSQL** versi 16

#### Langkah 1: Setup Database PostgreSQL
Buat database baru di PostgreSQL:
```sql
CREATE DATABASE "fidelia-pos";
```

#### Langkah 2: Setup & Jalankan Backend (Golang)
1. Masuk ke direktori `backend`:
   ```bash
   cd backend
   ```
2. Buat file `.env` dari contoh `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Sesuaikan kredensial database PostgreSQL Anda (Port, Username, Password).
3. Jalankan server backend (Auto-migrate & Seeder akan berjalan otomatis):
   ```bash
   go run cmd/server/main.go
   ```
   *Server backend akan aktif di `http://localhost:8080`.*

#### Langkah 3: Setup & Jalankan Frontend (React Vite)
1. Buka terminal baru dan masuk ke direktori `frontend`:
   ```bash
   cd frontend
   ```
2. Install seluruh dependensi:
   ```bash
   npm install
   ```
3. Jalankan development server:
   ```bash
   npm run dev
   ```
   *Aplikasi frontend dapat diakses di `http://localhost:5173`.*

### Kredensial Login (development lokal):
- **Username**: nilai `SEED_SUPERADMIN_USERNAME` di [`backend/.env`](backend/.env) (default `admin`)
- **Password**: nilai `SEED_SUPERADMIN_PASSWORD` di [`backend/.env`](backend/.env)
- Data contoh (akun staf demo + katalog demo) hanya dibuat bila `SEED_DEMO_DATA=true`.

---

### Arsip Laporan 2014-2022

Setelah PostgreSQL Docker berjalan, impor dump arsip dari direktori proyek:

```bash
bash scripts/import-transaction-archive.sh "fidelia 2014-2022.dump"
```

Admin dan Manager dapat membuka **Master Data → Laporan Tahunan → Tahun 2014-2022** di sidebar dan memfilter transaksi berdasarkan tahun, status, kode, atau nama pelanggan. Impor ulang memperbarui transaksi berdasarkan kode pada skema arsip. Simpan dump di luar Git karena berisi data pelanggan dan akun aplikasi lama.

## 📡 7. Daftar Endpoint REST API

| Modul | Method | Endpoint | Deskripsi |
| :--- | :---: | :--- | :--- |
| **Auth** | `POST` | `/api/v1/auth/login` | Login & mendapatkan JWT token |
| | `GET` | `/api/v1/auth/me` | Profil pengguna saat ini |
| **Verse** | `GET` | `/api/v1/verses/today` | Mengambil Ayat Hari Ini (Database Cached) |
| **POS** | `POST` | `/api/v1/pos/checkout` | Transaksi atomik (Stok BOM, Komisi, Pembayaran) |
| | `GET` | `/api/v1/pos/transactions` | Riwayat seluruh transaksi |
| | `GET` | `/api/v1/pos/closing-summary` | Rekap shift/closing kasir (agregasi SQL per metode bayar) |
| **Absensi** | `POST` | `/api/v1/attendance/clock-in` | Clock In dengan foto ber-watermark |
| | `POST` | `/api/v1/attendance/clock-out` | Clock Out kehadiran |
| | `GET` | `/api/v1/attendance/my-history` | Riwayat absensi staf login |
| | `GET` | `/api/v1/attendance/photo` | Foto absensi via URL bertanda tangan (HMAC, 30 menit) |
| **Layanan** | `GET` | `/api/v1/services` | Daftar layanan & racikan resep BOM |
| | `POST` | `/api/v1/services` | Tambah layanan baru |
| **Inventori**| `GET` | `/api/v1/products` | Katalog produk retail & bahan baku |
| | `POST` | `/api/v1/inventory/movements`| Mutasi stok manual / penyesuaian |
| **Diskon** | `GET` | `/api/v1/discounts` | Daftar aturan diskon dinamis |
| | `GET` | `/api/v1/charges` | Daftar biaya tambahan & pajak |
| **Gaji** | `POST` | `/api/v1/payroll/generate` | Generate periode gaji & kalkulasi komisi |
| | `GET` | `/api/v1/payroll/my-slips` | Daftar slip gaji pribadi karyawan (RLS) |
| **Excel** | `GET` | `/api/v1/excel/{categories\|services\|products\|members}/export` | Unduh master data sebagai file `.xlsx` |
| | `POST` | `/api/v1/excel/{categories\|services\|products\|members}/import` | Unggah `.xlsx` (upsert + validasi per baris) |
| **RBAC** | `GET` | `/api/v1/roles` | Daftar peranan akses (Roles) |
| | `PUT` | `/api/v1/roles/:id/permissions` | Update matriks permission role |

---

## 📄 Lisensi
Proyek ini dilisensikan di bawah lisensi [MIT](LICENSE).

package database

import (
	"log"
	"time"

	"github.com/fidelia/pos-backend/internal/config"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/utils"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func SeedDatabase(db *gorm.DB, cfg *config.Config) error {
	log.Println("Seeding initial database data...")

	// 1. Seed Granular CRUD Permissions
	permissions := []models.Permission{
		// 1. Data Pengguna (Users)
		{Code: "user:view", Name: "Lihat Data Pengguna", Module: "Users", Action: "VIEW", Description: "Melihat daftar dan profil akun pengguna"},
		{Code: "user:create", Name: "Tambah Pengguna Baru", Module: "Users", Action: "CREATE", Description: "Membuat akun pengguna baru dan menetapkan kredensial"},
		{Code: "user:update", Name: "Edit Data Pengguna", Module: "Users", Action: "UPDATE", Description: "Mengubah data profil, jabatan, dan role pengguna"},
		{Code: "user:delete", Name: "Hapus Pengguna", Module: "Users", Action: "DELETE", Description: "Menghapus akun pengguna dari sistem"},

		// 2. Role & Hak Akses (RBAC)
		{Code: "role:view", Name: "Lihat Data Roles", Module: "Roles & RBAC", Action: "VIEW", Description: "Melihat daftar tingkatan role dan hierarki"},
		{Code: "role:create", Name: "Tambah Role Baru", Module: "Roles & RBAC", Action: "CREATE", Description: "Membuat role kustom baru"},
		{Code: "role:update", Name: "Edit Data Role", Module: "Roles & RBAC", Action: "UPDATE", Description: "Mengubah nama, tingkatan, dan deskripsi role"},
		{Code: "role:delete", Name: "Hapus Role", Module: "Roles & RBAC", Action: "DELETE", Description: "Menghapus role kustom yang tidak diproteksi"},
		{Code: "matrix:view", Name: "Lihat Matriks Hak Akses", Module: "Roles & RBAC", Action: "VIEW", Description: "Melihat matriks pemetaan hak akses per role"},
		{Code: "matrix:update", Name: "Ubah Matriks Hak Akses", Module: "Roles & RBAC", Action: "UPDATE", Description: "Mengubah centang hak akses perizinan untuk setiap role"},

		// 3. Master Data Jabatan (Positions)
		{Code: "position:view", Name: "Lihat Master Jabatan", Module: "Jabatan", Action: "VIEW", Description: "Melihat daftar master jabatan staf salon"},
		{Code: "position:create", Name: "Tambah Jabatan Baru", Module: "Jabatan", Action: "CREATE", Description: "Menambahkan nama jabatan baru"},
		{Code: "position:update", Name: "Edit Data Jabatan", Module: "Jabatan", Action: "UPDATE", Description: "Mengubah nama atau status keaktifan jabatan"},
		{Code: "position:delete", Name: "Hapus Jabatan", Module: "Jabatan", Action: "DELETE", Description: "Menghapus master jabatan yang tidak digunakan"},

		// 4. Data Karyawan (Employee)
		{Code: "employee:view", Name: "Lihat Data Karyawan", Module: "Employee", Action: "VIEW", Description: "Melihat data master karyawan salon"},
		{Code: "employee:create", Name: "Tambah Data Karyawan", Module: "Employee", Action: "CREATE", Description: "Mendaftarkan profil staf karyawan baru"},
		{Code: "employee:update", Name: "Edit Data Karyawan", Module: "Employee", Action: "UPDATE", Description: "Mengubah profil dan info kerja karyawan"},
		{Code: "employee:delete", Name: "Hapus Data Karyawan", Module: "Employee", Action: "DELETE", Description: "Menghapus data karyawan"},

		// 5. Absensi Kamera & Jadwal Libur (Attendance)
		{Code: "attendance:view", Name: "Lihat Seluruh Absensi", Module: "Attendance", Action: "VIEW", Description: "Melihat rekap absensi global semua staf"},
		{Code: "attendance:view_own", Name: "Lihat Absensi Pribadi", Module: "Attendance", Action: "VIEW", Description: "Melihat riwayat absensi diri sendiri"},
		{Code: "attendance:clock", Name: "Lakukan Absensi Kamera", Module: "Attendance", Action: "CREATE", Description: "Melakukan Clock In / Clock Out dengan foto watermark"},
		{Code: "attendance:update", Name: "Koreksi / Edit Absensi", Module: "Attendance", Action: "UPDATE", Description: "Mengubah jam atau status kehadiran staf"},
		{Code: "attendance:delete", Name: "Hapus Rekaman Absensi", Module: "Attendance", Action: "DELETE", Description: "Menghapus log absensi"},
		{Code: "day_off:view", Name: "Lihat Jadwal Hari Libur", Module: "Attendance", Action: "VIEW", Description: "Melihat jadwal roster libur staf"},
		{Code: "day_off:create", Name: "Atur Jadwal Libur", Module: "Attendance", Action: "CREATE", Description: "Menetapkan tanggal libur staf"},
		{Code: "day_off:delete", Name: "Hapus Jadwal Libur", Module: "Attendance", Action: "DELETE", Description: "Membatalkan jadwal libur staf"},

		// 6. POS Kasir & Transaksi (POS)
		{Code: "pos:view", Name: "Akses Halaman Kasir", Module: "POS Kasir", Action: "VIEW", Description: "Melihat katalog kasir dan keranjang transaksi"},
		{Code: "pos:checkout", Name: "Proses Transaksi Kasir", Module: "POS Kasir", Action: "CREATE", Description: "Menyelesaikan pembayaran single payment checkout"},
		{Code: "pos:void", Name: "Batalkan Transaksi (Void)", Module: "POS Kasir", Action: "DELETE", Description: "Membatalkan invoice transaksi penjualan"},
		{Code: "pos:history", Name: "Lihat Riwayat Transaksi", Module: "POS Kasir", Action: "VIEW", Description: "Melihat riwayat penjualan dan invoice"},

		// 7. Layanan Salon & Resep BOM (Services)
		{Code: "service:view", Name: "Lihat Katalog Layanan", Module: "Services", Action: "VIEW", Description: "Melihat daftar layanan salon"},
		{Code: "service:create", Name: "Tambah Layanan Baru", Module: "Services", Action: "CREATE", Description: "Membuat layanan salon baru"},
		{Code: "service:update", Name: "Edit Layanan Salon", Module: "Services", Action: "UPDATE", Description: "Mengubah harga, durasi, dan komisi layanan"},
		{Code: "service:delete", Name: "Hapus Layanan Salon", Module: "Services", Action: "DELETE", Description: "Menghapus layanan salon"},
		{Code: "recipe:view", Name: "Lihat Resep BOM Layanan", Module: "Services", Action: "VIEW", Description: "Melihat racikan bahan baku resep"},
		{Code: "recipe:update", Name: "Ubah Resep Racikan BOM", Module: "Services", Action: "UPDATE", Description: "Mengatur takaran bahan baku resep layanan"},

		// 8. Kategori Layanan & Produk (Categories)
		{Code: "category:view", Name: "Lihat Kategori", Module: "Categories", Action: "VIEW", Description: "Melihat master kategori layanan dan produk"},
		{Code: "category:create", Name: "Tambah Kategori", Module: "Categories", Action: "CREATE", Description: "Membuat kategori baru"},
		{Code: "category:update", Name: "Edit Kategori", Module: "Categories", Action: "UPDATE", Description: "Mengubah nama dan warna kategori"},
		{Code: "category:delete", Name: "Hapus Kategori", Module: "Categories", Action: "DELETE", Description: "Menghapus kategori"},

		// 9. Master Tolok Ukur / Satuan (Units)
		{Code: "unit:view", Name: "Lihat Master Satuan", Module: "Units", Action: "VIEW", Description: "Melihat daftar tolok ukur dan satuan bahan baku"},
		{Code: "unit:create", Name: "Tambah Satuan Baru", Module: "Units", Action: "CREATE", Description: "Membuat master satuan atau tolok ukur baru"},
		{Code: "unit:update", Name: "Edit Data Satuan", Module: "Units", Action: "UPDATE", Description: "Mengubah nama dan simbol satuan"},
		{Code: "unit:delete", Name: "Hapus Satuan", Module: "Units", Action: "DELETE", Description: "Menghapus master satuan yang tidak digunakan"},

		// 10. Produk Ritel & Obat Salon (Products)
		{Code: "product:view", Name: "Lihat Katalog Produk", Module: "Products", Action: "VIEW", Description: "Melihat daftar produk ritel dan bahan baku"},
		{Code: "product:create", Name: "Tambah Produk Baru", Module: "Products", Action: "CREATE", Description: "Menambahkan produk atau obat baru"},
		{Code: "product:update", Name: "Edit Data Produk", Module: "Products", Action: "UPDATE", Description: "Mengubah data harga dan informasi produk"},
		{Code: "product:delete", Name: "Hapus Produk", Module: "Products", Action: "DELETE", Description: "Menghapus produk dari katalog"},

		// 11. Inventori & Mutasi Stok (Inventory)
		{Code: "inventory:view", Name: "Lihat Stok & Kartu Mutasi", Module: "Inventory", Action: "VIEW", Description: "Melihat kuantitas stok dan riwayat mutasi"},
		{Code: "inventory:create", Name: "Tambah Mutasi Stok Masuk", Module: "Inventory", Action: "CREATE", Description: "Mencatat pembelian / barang masuk baru"},
		{Code: "inventory:update", Name: "Stok Opname / Penyesuaian", Module: "Inventory", Action: "UPDATE", Description: "Melakukan penyesuaian fisik stok gudang"},

		// 11. Diskon & Promosi Dinamis (Discounts)
		{Code: "discount:view", Name: "Lihat Aturan Diskon", Module: "Discounts", Action: "VIEW", Description: "Melihat daftar aturan diskon dan promo"},
		{Code: "discount:create", Name: "Tambah Diskon / Promo", Module: "Discounts", Action: "CREATE", Description: "Membuat aturan diskon baru"},
		{Code: "discount:update", Name: "Edit Aturan Diskon", Module: "Discounts", Action: "UPDATE", Description: "Mengubah persentase, periode, dan batas promo"},
		{Code: "discount:delete", Name: "Hapus Aturan Diskon", Module: "Discounts", Action: "DELETE", Description: "Menghapus aturan promo diskon"},

		// 12. Booking & Janji Temu (Appointments)
		{Code: "appointment:view", Name: "Lihat Seluruh Booking", Module: "Appointments", Action: "VIEW", Description: "Melihat seluruh janji temu pelanggan salon"},
		{Code: "appointment:view_own", Name: "Lihat Booking Pribadi", Module: "Appointments", Action: "VIEW", Description: "Stylist melihat janji temu diri sendiri"},
		{Code: "appointment:create", Name: "Buat Janji Temu Baru", Module: "Appointments", Action: "CREATE", Description: "Mendaftarkan jadwal booking pelanggan baru"},
		{Code: "appointment:update", Name: "Ubah Jadwal / Status Booking", Module: "Appointments", Action: "UPDATE", Description: "Menjadwalkan ulang atau menyelesaikan booking"},
		{Code: "appointment:delete", Name: "Batalkan / Hapus Booking", Module: "Appointments", Action: "DELETE", Description: "Membatalkan jadwal janji temu"},

		// 13. Pelanggan & CRM (Customers)
		{Code: "customer:view", Name: "Lihat Data Pelanggan", Module: "Customers & CRM", Action: "VIEW", Description: "Melihat data pelanggan dan catatan formula"},
		{Code: "customer:create", Name: "Tambah Pelanggan Baru", Module: "Customers & CRM", Action: "CREATE", Description: "Mendaftarkan data pelanggan baru"},
		{Code: "customer:update", Name: "Edit Data Pelanggan / Deposit", Module: "Customers & CRM", Action: "UPDATE", Description: "Mengubah data member atau top-up deposit"},
		{Code: "customer:delete", Name: "Hapus Data Pelanggan", Module: "Customers & CRM", Action: "DELETE", Description: "Menghapus data pelanggan"},
		{Code: "membership:view", Name: "Lihat Tier Membership", Module: "Customers & CRM", Action: "VIEW", Description: "Melihat tingkatan tier loyalty pelanggan"},
		{Code: "membership:update", Name: "Kelola Tier Membership", Module: "Customers & CRM", Action: "UPDATE", Description: "Mengubah syarat minimal belanja tier"},

		// 14. Komisi Stylist (Commissions)
		{Code: "commission:view_own", Name: "Lihat Komisi Pribadi", Module: "Commissions", Action: "VIEW", Description: "Stylist melihat perolehan komisi diri sendiri"},
		{Code: "commission:view", Name: "Lihat Laporan Komisi Global", Module: "Commissions", Action: "VIEW", Description: "Melihat rekap komisi seluruh staf salon"},
		{Code: "commission:update", Name: "Penyesuaian Komisi", Module: "Commissions", Action: "UPDATE", Description: "Mengubah atau menyesuaikan komisi staf"},

		// 15. Penggajian & Slip Gaji (Payroll)
		{Code: "payroll:view", Name: "Lihat Penggajian Semua Staf", Module: "Payroll", Action: "VIEW", Description: "Melihat daftar rekap gaji seluruh staf"},
		{Code: "payroll:view_own", Name: "Lihat Slip Gaji Pribadi", Module: "Payroll", Action: "VIEW", Description: "Karyawan melihat slip gaji sendiri"},
		{Code: "payroll:create", Name: "Generate Penggajian Periode", Module: "Payroll", Action: "CREATE", Description: "Menghitung dan membuat penggajian periode baru"},
		{Code: "payroll:update", Name: "Kelola Komponen Gaji / Kasbon", Module: "Payroll", Action: "UPDATE", Description: "Mengubah komponen tunjangan, kasbon, dan denda"},
		{Code: "payroll:delete", Name: "Hapus Record Penggajian", Module: "Payroll", Action: "DELETE", Description: "Menghapus draft/arsip penggajian"},

		// 16. Laporan & Analytics (Reports)
		{Code: "report:view", Name: "Lihat Laporan Keuangan & Omzet", Module: "Reports", Action: "VIEW", Description: "Melihat laporan penjualan, laba, dan inventori"},
		{Code: "cash:manage", Name: "Kelola Kas Operasional", Module: "Pengeluaran", Action: "MANAGE", Description: "Melihat saldo kas dan mencatat setoran atau pengeluaran"},

		// 17. Metode Pembayaran & MDR Charge (Payment Methods)
		{Code: "payment_method:view", Name: "Lihat Metode Pembayaran", Module: "Metode Pembayaran", Action: "VIEW", Description: "Melihat daftar metode pembayaran dan tarif charge MDR"},
		{Code: "payment_method:manage", Name: "Kelola Metode Pembayaran", Module: "Metode Pembayaran", Action: "UPDATE", Description: "Membuat, mengubah potongan/charge, dan mengaktifkan metode pembayaran kasir"},

		// 18. Biaya Tambahan & Pajak PPN (Additional Charges)
		{Code: "charge:view", Name: "Lihat Biaya Tambahan & Pajak", Module: "Biaya & Pajak", Action: "VIEW", Description: "Melihat daftar biaya tambahan dinamis dan pajak kasir"},
		{Code: "charge:manage", Name: "Kelola Biaya Tambahan & Pajak", Module: "Biaya & Pajak", Action: "UPDATE", Description: "Membuat, mengedit tarif PPN / biaya layanan, dan mengaktifkan charge kasir"},
	}

	for _, p := range permissions {
		var existing models.Permission
		err := db.Where("code = ?", p.Code).First(&existing).Error
		if err == gorm.ErrRecordNotFound {
			db.Create(&p)
		} else {
			db.Model(&existing).Updates(map[string]interface{}{
				"name":        p.Name,
				"module":      p.Module,
				"action":      p.Action,
				"description": p.Description,
			})
		}
	}

	// Fetch all created permissions
	var allPerms []models.Permission
	db.Find(&allPerms)
	permMap := make(map[string]models.Permission)
	for _, p := range allPerms {
		permMap[p.Code] = p
	}

	// 2. Seed Default Roles (Super Admin, Manager, Cashier, Employee)
	// Custom roles created by an administrator are NEVER deleted here: the seeder only makes
	// sure the built-in roles exist. Removing them silently destroyed admin configuration on
	// every restart (and wiped the assignments of any user holding such a role).
	rolesConfig := []struct {
		Name           string
		Slug           string
		Description    string
		HierarchyLevel int
		IsSystem       bool
		PermCodes      []string
	}{
		{
			Name:           "Super Admin",
			Slug:           "super_admin",
			Description:    "Akses penuh tanpa batas ke seluruh modul dan konfigurasi sistem (Level 1 - Tertinggi)",
			HierarchyLevel: 1,
			IsSystem:       true,
			PermCodes:      nil, // All permissions
		},
		{
			Name:           "Manager",
			Slug:           "manager",
			Description:    "Pengelolaan operasional salon harian, inventori, layanan, harga, booking, pelanggan, komisi, dan penggajian (Level 2)",
			HierarchyLevel: 2,
			IsSystem:       true,
			PermCodes: []string{
				// 1. Data Pengguna (READ Only)
				"user:view",
				// 2. Data Karyawan (CRUD)
				"employee:view", "employee:create", "employee:update", "employee:delete",
				// 3. Master Jabatan (CRUD)
				"position:view", "position:create", "position:update", "position:delete",
				// 4. Absensi & Jadwal Libur (CRUD)
				"attendance:view", "attendance:clock", "attendance:view_own", "attendance:update", "attendance:delete",
				"day_off:view", "day_off:create", "day_off:delete",
				// 5. POS Kasir & Transaksi (CRUD)
				"pos:view", "pos:checkout", "pos:history", "pos:void",
				// 6. Layanan Salon & BOM (CRUD)
				"service:view", "service:create", "service:update", "service:delete",
				"recipe:view", "recipe:update",
				// 7. Kategori Salon (CRUD)
				"category:view", "category:create", "category:update", "category:delete",
				// 8. Tolok Ukur / Satuan (CRUD)
				"unit:view", "unit:create", "unit:update", "unit:delete",
				// 9. Product & Obat Salon (CRUD)
				"product:view", "product:create", "product:update", "product:delete",
				// 9. Inventori & Mutasi (CRUD)
				"inventory:view", "inventory:create", "inventory:update",
				// 10. Diskon & Promosi (CRUD)
				"discount:view", "discount:create", "discount:update", "discount:delete",
				// 11. Booking & Janji Temu (CRUD)
				"appointment:view", "appointment:view_own", "appointment:create", "appointment:update", "appointment:delete",
				// 12. Pelanggan & CRM (CRUD)
				"customer:view", "customer:create", "customer:update", "customer:delete",
				"membership:view", "membership:update",
				// 13. Komisi (CRUD)
				"commission:view", "commission:view_own", "commission:update",
				// 14. Penggajian (CRUD)
				"payroll:view", "payroll:view_own", "payroll:create", "payroll:update", "payroll:delete",
				// 15. Laporan Keuangan (READ Only)
				"report:view",
				"cash:manage",
				// 16. Metode Pembayaran (CRUD)
				"payment_method:view", "payment_method:manage",
			},
		},
		{
			Name:           "Cashier",
			Slug:           "cashier",
			Description:    "Operasional kasir transaksi hari ini, read inventori, read pelanggan, dan read diskon (Level 3)",
			HierarchyLevel: 3,
			IsSystem:       true,
			PermCodes: []string{
				// POS Kasir (Transaksi terbatas hari ini di backend)
				"pos:view", "pos:checkout", "pos:history",
				"cash:manage",
				// Metode Pembayaran (READ Only untuk kasir)
				"payment_method:view",
				// Kasir melihat mutasi stok serta dapat menambah dan mengimpor produk.
				"inventory:view", "product:view", "product:create",
				// Pelanggan & CRM (READ Only)
				"customer:view", "membership:view",
				// Diskon & Promosi (READ Only)
				"discount:view",
				// Layanan Salon (READ Only)
				"service:view",
				// Absensi & Gaji Pribadi
				"attendance:clock", "attendance:view_own",
				"payroll:view_own",
			},
		},
		{
			Name:           "Employee",
			Slug:           "employee",
			Description:    "Staf salon: Absensi pribadi, komisi pribadi, jadwal booking pribadi, dan slip gaji pribadi (Level 4 - Terendah)",
			HierarchyLevel: 4,
			IsSystem:       true,
			PermCodes: []string{
				"attendance:clock", "attendance:view_own",
				"appointment:view_own",
				"commission:view_own",
				"payroll:view_own",
			},
		},
	}

	for _, rc := range rolesConfig {
		var role models.Role
		err := db.Where("slug = ?", rc.Slug).First(&role).Error
		if err == gorm.ErrRecordNotFound {
			role = models.Role{
				Name:           rc.Name,
				Slug:           rc.Slug,
				Description:    rc.Description,
				HierarchyLevel: rc.HierarchyLevel,
				IsSystem:       rc.IsSystem,
			}
			if err := db.Create(&role).Error; err != nil {
				log.Printf("Failed to create role %s: %v", rc.Slug, err)
				continue
			}

			// Assign permissions
			var permsToAssign []models.Permission
			if rc.PermCodes == nil {
				permsToAssign = allPerms
			} else {
				for _, code := range rc.PermCodes {
					if p, exists := permMap[code]; exists {
						permsToAssign = append(permsToAssign, p)
					}
				}
			}
			if err := db.Model(&role).Association("Permissions").Replace(permsToAssign); err != nil {
				log.Printf("Failed to assign permissions to role %s: %v", rc.Slug, err)
			}
		} else {
			// Built-in roles already exist: leave them alone. Their name, hierarchy and
			// permission matrix are editable by the administrator in the RBAC UI, so
			// re-applying the defaults above on every boot silently wiped every edit.
		}
	}

	// 3. Seed Default Positions (Master Data Jabatan Salon)
	positions := []models.Position{
		{Name: "Senior Hair Stylist"},
		{Name: "Junior Hair Stylist"},
		{Name: "Hair Colorist Specialist"},
		{Name: "Capster / Hair Washer"},
		{Name: "Beautician & Facial Therapist"},
		{Name: "Nail Artist & Manicurist"},
		{Name: "Front Office & Cashier"},
		{Name: "Floor Manager / Supervisor"},
	}
	// Unscoped: a deleted position is soft-deleted, not missing. With the default scope the
	// count saw 0 and every restart resurrected the defaults (14 zombie rows piled up in prod).
	for _, pos := range positions {
		var count int64
		db.Unscoped().Model(&models.Position{}).Where("name = ?", pos.Name).Count(&count)
		if count == 0 {
			db.Create(&pos)
		}
	}

	// 4. Seed Super Admin Employee & User
	var adminEmployee models.Employee
	err := db.Unscoped().Where("nik = ?", "EMP-SUPERADMIN").First(&adminEmployee).Error
	if err == gorm.ErrRecordNotFound {
		adminEmployee = models.Employee{
			NIK:        "EMP-SUPERADMIN",
			Name:       "Super Administrator",
			Phone:      "081234567890",
			Email:      cfg.SeedAdminEmail,
			JobTitle:   "System Administrator",
			BaseSalary: 10000000,
			IsActive:   true,
			JoinedDate: time.Now().Format("2006-01-02"),
		}
		if err := db.Create(&adminEmployee).Error; err != nil {
			log.Printf("Failed to create SuperAdmin employee: %v", err)
		}
	}

	var adminUser models.User
	err = db.Unscoped().Where("username = ?", cfg.SeedAdminUsername).First(&adminUser).Error
	adminCreated := false
	if err == gorm.ErrRecordNotFound {
		hashedPwd, _ := utils.HashPassword(cfg.SeedAdminPassword)
		adminUser = models.User{
			EmployeeID:   &adminEmployee.ID,
			Username:     cfg.SeedAdminUsername,
			Email:        cfg.SeedAdminEmail,
			PasswordHash: hashedPwd,
			FullName:     "Super Administrator",
			NIK:          "EMP-SUPERADMIN",
			Phone:        "081234567890",
			JobTitle:     "System Administrator",
			IsActive:     true,
		}
		if err := db.Create(&adminUser).Error; err != nil {
			log.Printf("Failed to create SuperAdmin user: %v", err)
		} else {
			adminCreated = true
			// Never log the credential itself: container logs are shipped to aggregators and
			// are readable by anyone with host access.
			log.Printf("Created SuperAdmin user [%s]. The password came from SEED_SUPERADMIN_PASSWORD; change it after the first login.", cfg.SeedAdminUsername)
		}
	}

	// Attach super_admin only when the account is first created. Re-attaching on every boot
	// undid the administrator's own RBAC decision (e.g. removing this role from the account).
	if adminCreated {
		var superAdminRole models.Role
		if err := db.Where("slug = ?", "super_admin").First(&superAdminRole).Error; err == nil {
			var roleCount int64
			db.Table("user_roles").Where("user_id = ? AND role_id = ?", adminUser.ID, superAdminRole.ID).Count(&roleCount)
			if roleCount == 0 {
				db.Model(&adminUser).Association("Roles").Append(&superAdminRole)
			}
		}
	}

	// 4b. Seed demo staff accounts (DEVELOPMENT / DEMO ONLY).
	// These accounts share well-known passwords, so they are never created unless
	// SEED_DEMO_DATA=true and APP_ENV is not production (enforced in config.validate).
	if cfg.SeedDemoData {
		var posManager, posCashier, posStylist, posColorist, posCapster models.Position
		db.Where("name = ?", "Floor Manager / Supervisor").First(&posManager)
		db.Where("name = ?", "Front Office & Cashier").First(&posCashier)
		db.Where("name = ?", "Senior Hair Stylist").First(&posStylist)
		db.Where("name = ?", "Hair Colorist Specialist").First(&posColorist)
		db.Where("name = ?", "Capster / Hair Washer").First(&posCapster)

		var roleManager, roleCashier, roleEmployee models.Role
		db.Where("slug = ?", "manager").First(&roleManager)
		db.Where("slug = ?", "cashier").First(&roleCashier)
		db.Where("slug = ?", "employee").First(&roleEmployee)

		sampleUsers := []struct {
			Username          string
			Password          string
			FullName          string
			Email             string
			Phone             string
			NIK               string
			BirthDate         string
			Address           string
			BankName          string
			BankAccountNumber string
			BankAccountHolder string
			JoinedDate        string
			JobTitle          string
			PositionID        *uuid.UUID
			Role              *models.Role
		}{
			{
				Username:          "maya_manager",
				Password:          "maya_manager123",
				FullName:          "Maya Kartika, S.E.",
				Email:             "maya.manager@fideliasalon.com",
				Phone:             "081288991122",
				NIK:               "3174052003920001",
				BirthDate:         "1992-03-20",
				Address:           "Jl. Senopati Raya No. 45, Kebayoran Baru, Jakarta Selatan",
				BankName:          "BCA",
				BankAccountNumber: "5420987612",
				BankAccountHolder: "Maya Kartika",
				JoinedDate:        "2024-01-15",
				JobTitle:          "Floor Manager / Supervisor",
				PositionID:        &posManager.ID,
				Role:              &roleManager,
			},
			{
				Username:          "clara_cashier",
				Password:          "clara_cashier123",
				FullName:          "Clara Angelica",
				Email:             "clara.cashier@fideliasalon.com",
				Phone:             "081377889900",
				NIK:               "3275014508980003",
				BirthDate:         "1998-08-15",
				Address:           "Jl. Tebet Barat Dalam No. 12, Tebet, Jakarta Selatan",
				BankName:          "Mandiri",
				BankAccountNumber: "1370019283746",
				BankAccountHolder: "Clara Angelica",
				JoinedDate:        "2024-06-01",
				JobTitle:          "Front Office & Cashier",
				PositionID:        &posCashier.ID,
				Role:              &roleCashier,
			},
			{
				Username:          "rudi_stylist",
				Password:          "rudi_stylist123",
				FullName:          "Rudi Kurniawan",
				Email:             "rudi.stylist@fideliasalon.com",
				Phone:             "081399887766",
				NIK:               "3175020101950005",
				BirthDate:         "1995-01-01",
				Address:           "Jl. Bangka Raya No. 8, Mampang Prapatan, Jakarta Selatan",
				BankName:          "BCA",
				BankAccountNumber: "7830192847",
				BankAccountHolder: "Rudi Kurniawan",
				JoinedDate:        "2023-03-01",
				JobTitle:          "Senior Hair Stylist",
				PositionID:        &posStylist.ID,
				Role:              &roleEmployee,
			},
			{
				Username:          "siti_colorist",
				Password:          "siti_colorist123",
				FullName:          "Siti Rahmawati",
				Email:             "siti.colorist@fideliasalon.com",
				Phone:             "081255443322",
				NIK:               "3276035205970004",
				BirthDate:         "1997-05-12",
				Address:           "Jl. Margonda Raya No. 102, Depok",
				BankName:          "BNI",
				BankAccountNumber: "0948372615",
				BankAccountHolder: "Siti Rahmawati",
				JoinedDate:        "2024-02-10",
				JobTitle:          "Hair Colorist Specialist",
				PositionID:        &posColorist.ID,
				Role:              &roleEmployee,
			},
			{
				Username:          "budi_capster",
				Password:          "budi_capster123",
				FullName:          "Budi Santoso",
				Email:             "budi.capster@fideliasalon.com",
				Phone:             "081311223344",
				NIK:               "3171041409990002",
				BirthDate:         "1999-09-14",
				Address:           "Jl. Kemang Timur No. 25, Pasar Minggu, Jakarta Selatan",
				BankName:          "BRI",
				BankAccountNumber: "034101002938501",
				BankAccountHolder: "Budi Santoso",
				JoinedDate:        "2024-07-01",
				JobTitle:          "Capster / Hair Washer",
				PositionID:        &posCapster.ID,
				Role:              &roleEmployee,
			},
		}

		for _, su := range sampleUsers {
			var u models.User
			err := db.Where("username = ?", su.Username).First(&u).Error
			if err == gorm.ErrRecordNotFound {
				hashedPwd, _ := utils.HashPassword(su.Password)
				emp := models.Employee{
					NIK:        su.NIK,
					Name:       su.FullName,
					Phone:      su.Phone,
					Email:      su.Email,
					JobTitle:   su.JobTitle,
					JoinedDate: su.JoinedDate,
					BaseSalary: 4500000,
					IsActive:   true,
				}
				db.Create(&emp)

				u = models.User{
					EmployeeID:        &emp.ID,
					Username:          su.Username,
					Email:             su.Email,
					PasswordHash:      hashedPwd,
					FullName:          su.FullName,
					NIK:               su.NIK,
					Phone:             su.Phone,
					BirthDate:         su.BirthDate,
					Address:           su.Address,
					BankName:          su.BankName,
					BankAccountNumber: su.BankAccountNumber,
					BankAccountHolder: su.BankAccountHolder,
					JoinedDate:        su.JoinedDate,
					JobTitle:          su.JobTitle,
					PositionID:        su.PositionID,
					IsActive:          true,
				}
				if err := db.Create(&u).Error; err == nil {
					if su.Role != nil && su.Role.ID != uuid.Nil {
						db.Model(&u).Association("Roles").Append(su.Role)
					}
					log.Printf("Created demo user [%s] with role [%s] (demo dataset, password from seeder)", su.Username, su.Role.Name)
				}
			} else {
				if su.PositionID != nil && u.PositionID == nil {
					db.Model(&u).Update("position_id", su.PositionID)
				}
				if su.Role != nil && su.Role.ID != uuid.Nil {
					var roleCount int64
					db.Table("user_roles").Where("user_id = ? AND role_id = ?", u.ID, su.Role.ID).Count(&roleCount)
					if roleCount == 0 {
						db.Model(&u).Association("Roles").Append(su.Role)
					}
				}
			}
		}
	}

	// 5. Seed Membership Tiers
	if err := seedMembershipTiers(db); err != nil {
		return err
	}

	// 6. Seed Payroll Components
	components := []models.PayrollComponent{
		{Name: "Tunjangan Transport & Makan", Type: "EARNING", IsRecurring: true, DefaultAmount: 500000, IsActive: true},
		{Name: "Bonus Kerajinan & Kehadiran", Type: "EARNING", IsRecurring: true, DefaultAmount: 300000, IsActive: true},
		{Name: "Kasbon / Pinjaman Karyawan", Type: "DEDUCTION", IsRecurring: false, DefaultAmount: 0, IsActive: true},
		{Name: "Potongan Keterlambatan / Denda", Type: "DEDUCTION", IsRecurring: false, DefaultAmount: 50000, IsActive: true},
	}
	// Unscoped: PayrollComponent is soft-deleted; without it a deleted default looked missing
	// and every restart inserted it again.
	for _, c := range components {
		var count int64
		db.Unscoped().Model(&models.PayrollComponent{}).Where("name = ?", c.Name).Count(&count)
		if count == 0 {
			db.Create(&c)
		}
	}

	// 7. Sample categories - DEMO ONLY.
	// These are business data (a real salon defines its own categories and normally imports them
	// from Excel), so they must not be re-created on every restart once the admin has cleaned or
	// replaced the catalogue.
	if cfg.SeedDemoData {
		categories := []models.Category{
			{Name: "Potong & Styling Rambut", Type: "SERVICE", Description: "Layanan potong rambut pria, wanita, blow dry, dan styling"},
			{Name: "Pewarnaan & Bleaching", Type: "SERVICE", Description: "Layanan cat rambut, balayage, highlight, dan bleaching"},
			{Name: "Perawatan & Spa Rambut", Type: "SERVICE", Description: "Creambath spa, hair mask, keratin treatment, scalp therapy"},
			{Name: "Perawatan Wajah & Tubuh", Type: "SERVICE", Description: "Facial treatment, manicure, pedicure, eyelash extension"},
			{Name: "Obat & Kimia Salon (Bahan Baku)", Type: "PRODUCT", Description: "Bleaching powder, developer oxydant, cat warna, keratin solution"},
			{Name: "Shampoo & Perawatan Ritel", Type: "PRODUCT", Description: "Shampoo botol, hair tonic, conditioner, serum ritel"},
		}
		for _, cat := range categories {
			var count int64
			db.Model(&models.Category{}).Where("name = ?", cat.Name).Count(&count)
			if count == 0 {
				db.Create(&cat)
			}
		}
	}

	// 8. Demo catalogue (sample products & services). Demo only: a real salon starts from an
	// empty catalogue so no fake SKU or price ends up on a live invoice.
	if cfg.SeedDemoData {
		seedDemoCatalog(db, adminUser.ID)
	}

	// 9. Master data that every installation needs (units, payroll components, payment
	// methods, taxes). Insert-only, so administrator edits are never overwritten.
	seedMasterData(db)

	log.Println("Database seed completed.")
	return nil
}

func seedDemoCatalog(db *gorm.DB, adminUserID uuid.UUID) {
	// Fetch category IDs
	var catHaircut, catColoring, catChem, catRetail models.Category
	db.Where("name = ?", "Potong & Styling Rambut").First(&catHaircut)
	db.Where("name = ?", "Pewarnaan & Bleaching").First(&catColoring)
	db.Where("name = ?", "Obat & Kimia Salon (Bahan Baku)").First(&catChem)
	db.Where("name = ?", "Shampoo & Perawatan Ritel").First(&catRetail)

	// Sample Backbar Ingredients (BOM)
	rawBleach := models.Product{
		SKU:           "RAW-BLC-001",
		Name:          "Bleaching Powder Premium (1000g)",
		CategoryID:    &catChem.ID,
		Category:      "BACKBAR",
		Unit:          "gram",
		CostPrice:     200, // Rp 200 / gram
		SellPrice:     0,
		StockQty:      5000, // 5000 grams
		MinStockAlert: 500,
		IsActive:      true,
	}
	var count int64
	db.Model(&models.Product{}).Where("sku = ?", rawBleach.SKU).Count(&count)
	if count == 0 {
		db.Create(&rawBleach)
	} else {
		db.Where("sku = ?", rawBleach.SKU).First(&rawBleach)
		if rawBleach.CategoryID == nil && catChem.ID != uuid.Nil {
			db.Model(&rawBleach).Update("category_id", catChem.ID)
		}
	}

	rawOxydant := models.Product{
		SKU:           "RAW-OXY-001",
		Name:          "Oxydant Cream 20 Vol (1000ml)",
		CategoryID:    &catChem.ID,
		Category:      "BACKBAR",
		Unit:          "ml",
		CostPrice:     150, // Rp 150 / ml
		SellPrice:     0,
		StockQty:      5000, // 5000 ml
		MinStockAlert: 500,
		IsActive:      true,
	}
	db.Model(&models.Product{}).Where("sku = ?", rawOxydant.SKU).Count(&count)
	if count == 0 {
		db.Create(&rawOxydant)
	} else {
		db.Where("sku = ?", rawOxydant.SKU).First(&rawOxydant)
		if rawOxydant.CategoryID == nil && catChem.ID != uuid.Nil {
			db.Model(&rawOxydant).Update("category_id", catChem.ID)
		}
	}

	// Sample Retail Product
	retailShampoo := models.Product{
		SKU:           "RET-SHP-001",
		Name:          "Keratin Care Daily Shampoo 250ml",
		CategoryID:    &catRetail.ID,
		Category:      "RETAIL",
		Unit:          "bottle",
		CostPrice:     90000,
		SellPrice:     175000,
		StockQty:      24,
		MinStockAlert: 5,
		IsActive:      true,
	}
	db.Model(&models.Product{}).Where("sku = ?", retailShampoo.SKU).Count(&count)
	if count == 0 {
		db.Create(&retailShampoo)
	} else {
		db.Where("sku = ?", retailShampoo.SKU).First(&retailShampoo)
		if retailShampoo.CategoryID == nil && catRetail.ID != uuid.Nil {
			db.Model(&retailShampoo).Update("category_id", catRetail.ID)
		}
	}

	// Sample Services
	svcHaircut := models.Service{
		Code:            "SVC-CUT-001",
		Name:            "Signature Women Haircut & Blow",
		CategoryID:      &catHaircut.ID,
		Category:        "HAIRCUT",
		DurationMinutes: 45,
		Price:           150000,
		CommissionType:  "PERCENT",
		CommissionValue: 20, // 20%
		IsActive:        true,
	}
	db.Model(&models.Service{}).Where("code = ?", svcHaircut.Code).Count(&count)
	if count == 0 {
		db.Create(&svcHaircut)
	} else {
		db.Where("code = ?", svcHaircut.Code).First(&svcHaircut)
		if svcHaircut.CategoryID == nil && catHaircut.ID != uuid.Nil {
			db.Model(&svcHaircut).Update("category_id", catHaircut.ID)
		}
	}

	svcBalayage := models.Service{
		Code:            "SVC-COL-001",
		Name:            "Premium Balayage & Glaze",
		CategoryID:      &catColoring.ID,
		Category:        "COLORING",
		DurationMinutes: 120,
		Price:           750000,
		CommissionType:  "PERCENT",
		CommissionValue: 25, // 25%
		IsActive:        true,
	}
	db.Model(&models.Service{}).Where("code = ?", svcBalayage.Code).Count(&count)
	if count == 0 {
		db.Create(&svcBalayage)
		// Attach BOM recipe
		db.Create(&models.ServiceRecipe{
			ServiceID:    svcBalayage.ID,
			ProductID:    rawBleach.ID,
			Unit:         "gram",
			QuantityUsed: 50, // 50 grams
		})
		db.Create(&models.ServiceRecipe{
			ServiceID:    svcBalayage.ID,
			ProductID:    rawOxydant.ID,
			Unit:         "ml",
			QuantityUsed: 75, // 75 ml
		})
	} else {
		db.Where("code = ?", svcBalayage.Code).First(&svcBalayage)
		if svcBalayage.CategoryID == nil && catColoring.ID != uuid.Nil {
			db.Model(&svcBalayage).Update("category_id", catColoring.ID)
		}
	}

}

// seedMasterData seeds the reference data required by every installation. Everything here is
// insert-only so that administrator configuration survives a restart.
func seedMasterData(db *gorm.DB) {
	// 12. Master Tolok Ukur / Satuan (Units of Measurement)
	standardUnits := []models.Unit{
		{Code: "GR", Name: "Gram", Symbol: "g", Description: "Satuan berat massa untuk bahan bubuk atau cream padat", IsActive: true},
		{Code: "ML", Name: "Mililiter", Symbol: "ml", Description: "Satuan volume cairan untuk oxydant, tonik, dan lotion", IsActive: true},
		{Code: "PCS", Name: "Pieces", Symbol: "pcs", Description: "Satuan per buah atau per biji untuk item retail/aksesori", IsActive: true},
		{Code: "BTL", Name: "Botol", Symbol: "btl", Description: "Satuan kemasan botol penuh", IsActive: true},
		{Code: "PMP", Name: "Pump", Symbol: "pump", Description: "Takaran pompa botol dispenser (sekitar 2-3ml)", IsActive: true},
		{Code: "TTS", Name: "Tetes", Symbol: "tetes", Description: "Takaran tetes pipet untuk serum konsentrat", IsActive: true},
		{Code: "SCH", Name: "Sachet", Symbol: "sachet", Description: "Satuan kemasan sachet sekali pakai", IsActive: true},
		{Code: "TB", Name: "Tube", Symbol: "tube", Description: "Satuan kemasan pasta tube pewarna rambut", IsActive: true},
		{Code: "SCP", Name: "Scoop", Symbol: "scoop", Description: "Sendok takar bawaan produk", IsActive: true},
		{Code: "CM", Name: "Centimeter", Symbol: "cm", Description: "Satuan panjang untuk foil, hair extension, dan pita", IsActive: true},
		{Code: "M", Name: "Meter", Symbol: "m", Description: "Satuan panjang meter", IsActive: true},
		{Code: "LBR", Name: "Lembar", Symbol: "lbr", Description: "Satuan lembaran kertas leher / alumunium foil", IsActive: true},
	}

	for _, u := range standardUnits {
		var existingUnit models.Unit
		if err := db.Unscoped().Where("code = ?", u.Code).First(&existingUnit).Error; err != nil {
			db.Create(&u)
		}
	}

	// 13. Dynamic Payroll Components (Aturan Rumus Gaji Dinamis Fidelia POS)
	defaultPayrollComponents := []models.PayrollComponent{
		{
			Name:            "Denda Keterlambatan (>09:30)",
			Type:            "DEDUCTION",
			CalculationType: "FORMULA",
			Formula:         "{total_late_days} * 10000",
			Description:     "Denda pemotongan Rp 10.000 setiap kali hadir terlambat masuk melewati jam 09:30",
			DefaultAmount:   10000,
			IsActive:        true,
		},
		{
			Name:            "Upah Lembur (>08:10 & >1 Jam)",
			Type:            "EARNING",
			CalculationType: "FORMULA",
			Formula:         "{total_overtime_hours} * 10000",
			Description:     "Tambahan upah lembur Rp 10.000 per jam jika pulang setelah jam 20:10 (minimal 1 jam)",
			DefaultAmount:   10000,
			IsActive:        true,
		},
		{
			Name:            "Tunjangan Uang Makan Harian & Hari Libur",
			Type:            "EARNING",
			CalculationType: "FORMULA",
			Formula:         "({total_present_days} + {total_paid_leave_days}) * 20000 + ({total_holiday_attend_days} * 20000)",
			Description:     "Uang makan Rp 20.000/hari kerja/cuti, dan double (tambahan 20.000) jika masuk di hari raya/libur nasional",
			DefaultAmount:   20000,
			IsActive:        true,
		},
		{
			Name:            "Denda Alpha Weekend (Sabtu/Minggu)",
			Type:            "DEDUCTION",
			CalculationType: "FORMULA",
			Formula:         "{total_weekend_alpha_days} * ({base_salary} / {days_in_month}) * 2",
			Description:     "Potongan absen tanpa izin di akhir pekan: 2x tarif gaji harian per hari tidak masuk",
			DefaultAmount:   0,
			IsActive:        true,
		},
	}

	// Insert-only with Unscoped: a soft-deleted formula component was deleted on purpose and
	// stays deleted; an existing one belongs to the admin, so formula/nominal/is_active are
	// never overwritten on boot (this used to revert every payroll edit after a restart).
	for _, pc := range defaultPayrollComponents {
		var existingPC models.PayrollComponent
		if err := db.Unscoped().Where("name = ?", pc.Name).First(&existingPC).Error; err != nil {
			db.Create(&pc)
		}
	}

	// 14. Seed Default Payment Methods
	seedPaymentMethods(db)
}

func seedPaymentMethods(db *gorm.DB) {
	defaultMethods := []models.PaymentMethod{
		{
			Name:       "Tunai (Cash)",
			Code:       "CASH",
			Category:   "CASH",
			ChargeType: "PERCENTAGE",
			ChargeRate: 0,
			IsActive:   true,
			SortOrder:  1,
			Notes:      "Pembayaran tunai di kasir tanpa potongan MDR (Netto 100%).",
		},
		{
			Name:          "QRIS Statis & Dinamis BCA",
			Code:          "QRIS_BCA",
			Category:      "QRIS",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    0.7, // 0.7% MDR standard BI
			AccountNumber: "NMID: ID10200389102",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     2,
			Notes:         "Potongan biaya MDR Bank Indonesia 0.70% per transaksi.",
		},
		{
			Name:          "EDC BCA Debit",
			Code:          "EDC_DEBIT_BCA",
			Category:      "CARD",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    0.15, // 0.15% MDR Debit
			AccountNumber: "EDC-BCA-01",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     3,
			Notes:         "Gesek / Dip Kartu Debit BCA di mesin EDC kasir.",
		},
		{
			Name:          "EDC Mandiri Debit",
			Code:          "EDC_DEBIT_MANDIRI",
			Category:      "CARD",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    0.15,
			AccountNumber: "EDC-MANDIRI-01",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     4,
			Notes:         "Gesek / Dip Kartu Debit Bank Mandiri di EDC.",
		},
		{
			Name:          "Kartu Kredit (Visa / Mastercard)",
			Code:          "CREDIT_CARD_BCA",
			Category:      "CARD",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    1.8, // 1.8% MDR Kartu Kredit
			AccountNumber: "EDC-BCA-CC",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     5,
			Notes:         "MDR Kartu Kredit Merchant Absorbed 1.80%.",
		},
		{
			Name:          "Transfer Bank BCA",
			Code:          "TRANSFER_BCA",
			Category:      "TRANSFER",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    0,
			AccountNumber: "7120-8899-00",
			AccountName:   "PT FIDELIA BEAUTY SALON",
			IsActive:      true,
			SortOrder:     6,
			Notes:         "Transfer langsung rekening BCA salon (Wajib lampirkan bukti transfer).",
		},
		{
			Name:          "GoPay / ShopeePay / OVO",
			Code:          "EWALLET",
			Category:      "EWALLET",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    1.5,
			AccountNumber: "0812-3456-7890",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     7,
			Notes:         "Pembayaran dompet digital / e-wallet.",
		},
	}

	// Insert-only: an existing payment method is owned by the administrator (MDR rate, active
	// flag, account number...). Overwriting it on every restart silently reverted their edits.
	// Unscoped: a soft-deleted default was deleted on purpose by the admin — never resurrect it.
	for _, pm := range defaultMethods {
		var existing models.PaymentMethod
		if err := db.Unscoped().Where("code = ?", pm.Code).First(&existing).Error; err != nil {
			pm.ID = uuid.New()
			db.Create(&pm)
		}
	}

	seedDefaultCharges(db)
}

func seedDefaultCharges(db *gorm.DB) {
	defaultCharges := []models.AdditionalCharge{
		{
			Name:        "PPN (Pajak Pertambahan Nilai)",
			Code:        "PPN_11",
			ChargeType:  "PERCENT",
			Rate:        11.0,
			IsActive:    true,
			SortOrder:   1,
			Description: "Pajak Pertambahan Nilai standar pemerintah 11%",
		},
	}

	// Insert-only, same reasoning as the payment methods: the PPN rate belongs to the admin.
	// Unscoped: once the admin deletes PPN_11, it must stay deleted across restarts.
	for _, ch := range defaultCharges {
		var existing models.AdditionalCharge
		if err := db.Unscoped().Where("code = ?", ch.Code).First(&existing).Error; err != nil {
			ch.ID = uuid.New()
			db.Create(&ch)
		}
	}
}

func seedMembershipTiers(db *gorm.DB) error {
	tiers := []models.MembershipTier{
		{Name: "Member", DiscountPercentage: 10, PointMultiplier: 1},
		{Name: "MDF", DiscountPercentage: 10, PointMultiplier: 1},
		{Name: "Karyawan", DiscountPercentage: 30, PointMultiplier: 1},
		{Name: "Family", DiscountPercentage: 30, PointMultiplier: 1},
	}
	legacyNames := []string{"Bronze", "Silver", "Gold", "Platinum"}

	return db.Transaction(func(tx *gorm.DB) error {
		var legacyIDs []uuid.UUID
		if err := tx.Model(&models.MembershipTier{}).Where("name IN ?", legacyNames).Pluck("id", &legacyIDs).Error; err != nil {
			return err
		}

		conflict := clause.OnConflict{Columns: []clause.Column{{Name: "name"}}, DoNothing: true}
		if len(legacyIDs) > 0 {
			conflict.DoNothing = false
			conflict.DoUpdates = clause.Assignments(map[string]interface{}{
				"discount_percentage": gorm.Expr("EXCLUDED.discount_percentage"),
				"deleted_at":          nil,
			})
		}
		if err := tx.Clauses(conflict).Create(&tiers).Error; err != nil {
			return err
		}
		if len(legacyIDs) == 0 {
			return nil
		}

		var member models.MembershipTier
		if err := tx.Where("name = ?", "Member").First(&member).Error; err != nil {
			return err
		}
		if err := tx.Unscoped().Model(&models.Customer{}).Where("membership_tier_id IN ?", legacyIDs).
			UpdateColumn("membership_tier_id", member.ID).Error; err != nil {
			return err
		}
		return tx.Where("id IN ?", legacyIDs).Delete(&models.MembershipTier{}).Error
	})
}

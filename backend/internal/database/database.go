package database

import (
	"fmt"
	"log"
	"time"

	"github.com/fidelia/pos-backend/internal/config"
	"github.com/fidelia/pos-backend/internal/models"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

// partialUniqueIndexes lists the "unique among live rows" constraints. The legacy full
// UNIQUE index is dropped first, otherwise a soft-deleted row would keep blocking reuse of
// its phone number / SKU / username / NIK forever.
var partialUniqueIndexes = []struct {
	legacyIndex string
	newIndex    string
	table       string
	column      string
}{
	{"idx_customers_phone", "ux_customers_phone_active", "customers", "phone"},
	{"idx_products_sku", "ux_products_sku_active", "products", "sku"},
	{"idx_users_username", "ux_users_username_active", "users", "username"},
	{"idx_users_email", "ux_users_email_active", "users", "email"},
	{"idx_employees_nik", "ux_employees_nik_active", "employees", "nik"},
	{"idx_services_code", "ux_services_code_active", "services", "code"},
	{"idx_units_code", "ux_units_code_active", "units", "code"},
	{"idx_payment_methods_code", "ux_payment_methods_code_active", "payment_methods", "code"},
	{"idx_additional_charges_code", "ux_additional_charges_code_active", "additional_charges", "code"},
	{"idx_positions_name", "ux_positions_name_active", "positions", "name"},
}

func ensurePartialUniqueIndexes(db *gorm.DB) error {
	for _, def := range partialUniqueIndexes {
		if err := db.Exec(fmt.Sprintf("DROP INDEX IF EXISTS %s", def.legacyIndex)).Error; err != nil {
			return fmt.Errorf("drop %s: %w", def.legacyIndex, err)
		}
		stmt := fmt.Sprintf(
			"CREATE UNIQUE INDEX IF NOT EXISTS %s ON %s (%s) WHERE deleted_at IS NULL",
			def.newIndex, def.table, def.column,
		)
		if err := db.Exec(stmt).Error; err != nil {
			return fmt.Errorf("create %s: %w", def.newIndex, err)
		}
	}
	log.Println("Partial unique indexes ensured (soft-deleted rows no longer block reuse).")
	return nil
}

func ConnectDB(cfg *config.Config) (*gorm.DB, error) {
	dsn := fmt.Sprintf(
		"host=%s user=%s password=%s dbname=%s port=%s sslmode=%s TimeZone=Asia/Jakarta",
		cfg.DBHost, cfg.DBUser, cfg.DBPassword, cfg.DBName, cfg.DBPort, cfg.DBSSLMode,
	)

	var gormLogLevel logger.LogLevel
	if cfg.AppEnv == "development" {
		gormLogLevel = logger.Info
	} else {
		gormLogLevel = logger.Warn
	}

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: logger.Default.LogMode(gormLogLevel),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to connect to database: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("failed to get generic database object: %w", err)
	}

	// Connection Pool Settings
	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(100)
	sqlDB.SetConnMaxLifetime(time.Hour)

	// Ensure uuid-ossp extension is enabled
	if err := db.Exec(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`).Error; err != nil {
		log.Printf("Warning: could not create uuid-ossp extension automatically: %v", err)
	}

	// AutoMigrate all models
	err = db.AutoMigrate(
		&models.Permission{},
		&models.Role{},
		&models.RolePermission{},
		&models.Position{},
		&models.Category{},
		&models.Unit{},
		&models.Employee{},
		&models.User{},
		&models.UserRole{},
		&models.EmployeeDayOff{},
		&models.Holiday{},
		&models.Attendance{},
		&models.MembershipTier{},
		&models.Customer{},
		&models.Product{},
		&models.Service{},
		&models.ServiceRecipe{},
		&models.StockMovement{},
		&models.DiscountRule{},
		&models.DiscountRuleItem{},
		&models.DiscountRuleTier{},
		&models.Appointment{},
		&models.Transaction{},
		&models.TransactionItem{},
		&models.TransactionItemStaff{},
		&models.Commission{},
		&models.PayrollComponent{},
		&models.PayrollPeriod{},
		&models.PayrollRecord{},
		&models.PayrollRecordItem{},
		&models.PaymentMethod{},
		&models.AdditionalCharge{},
		&models.Verse{},
	)
	if err != nil {
		return nil, fmt.Errorf("database auto-migration failed: %w", err)
	}

	// Schema updates & column additions
	_ = db.Exec("ALTER TABLE service_recipes ADD COLUMN IF NOT EXISTS unit VARCHAR(50)").Error
	_ = db.Exec("ALTER TABLE transactions ADD COLUMN IF NOT EXISTS customer_name VARCHAR(150), ADD COLUMN IF NOT EXISTS customer_phone VARCHAR(50), ADD COLUMN IF NOT EXISTS unique_code VARCHAR(50), ADD COLUMN IF NOT EXISTS payment_method_id UUID, ADD COLUMN IF NOT EXISTS charge_rate NUMERIC(10,4) DEFAULT 0, ADD COLUMN IF NOT EXISTS charge_amount NUMERIC(15,2) DEFAULT 0, ADD COLUMN IF NOT EXISTS net_amount NUMERIC(15,2) DEFAULT 0").Error
	_ = db.Exec("ALTER TABLE positions DROP COLUMN IF EXISTS slug, DROP COLUMN IF EXISTS department, DROP COLUMN IF EXISTS description").Error
	_ = db.Exec("DROP INDEX IF EXISTS idx_categories_slug").Error
	_ = db.Exec("ALTER TABLE categories DROP COLUMN IF EXISTS slug").Error
	// Dropped: the category colour was never rendered anywhere (dead field inherited from the
	// original design). The Excel template no longer carries it either.
	_ = db.Exec("ALTER TABLE categories DROP COLUMN IF EXISTS color").Error

	// Uniqueness that ignores soft-deleted rows.
	//
	// A plain UNIQUE index also covers rows where deleted_at is set, so deleting a customer
	// (or product, user, employee) made it impossible to ever reuse that phone / SKU /
	// username / NIK again. The partial indexes below only constrain live rows.
	if err := ensurePartialUniqueIndexes(db); err != nil {
		log.Printf("Warning: partial unique indexes could not be fully applied: %v", err)
	}

	DB = db
	log.Println("Database connection established and migrations applied successfully.")
	// Run Seeders
	if err := SeedDatabase(db, cfg); err != nil {
		log.Printf("Database seeder warning: %v", err)
	}

	return db, nil
}

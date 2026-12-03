package repository

import (
	"errors"
	"math/rand/v2"
	"slices"
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/money"
	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ClosingSummary struct {
	TotalSalesCount  int64              `json:"total_sales_count"`
	TotalRevenue     float64            `json:"total_revenue"`
	TotalCash        float64            `json:"total_cash"`
	TotalNonCash     float64            `json:"total_non_cash"`
	TotalDiscount    float64            `json:"total_discount"`
	PaymentBreakdown map[string]float64 `json:"payment_breakdown"`
}

type TransactionRepository interface {
	GetDB() *gorm.DB
	CreateTransaction(tx *gorm.DB, transaction *models.Transaction) error
	FindByID(id uuid.UUID) (*models.Transaction, error)
	// UpdateFields updates a whitelist of columns on one transaction.
	UpdateFields(id uuid.UUID, fields map[string]interface{}) error
	FindByInvoiceNo(invoiceNo string) (*models.Transaction, error)
	FindAll(startDate, endDate, paymentMethod, status, search string, cashierID, customerID *uuid.UUID, page, limit int) ([]models.Transaction, int64, error)
	UpdateStatus(tx *gorm.DB, id uuid.UUID, status string) error
	// MarkVoid flips a PAID sale to VOID and records who/why/when. The WHERE clause makes a
	// concurrent double-void a no-op instead of a second stock restoration.
	MarkVoid(tx *gorm.DB, id uuid.UUID, voidedBy uuid.UUID, reason string) error
	GetShiftClosingSummary(cashierID *uuid.UUID, startDate, endDate string) (*ClosingSummary, error)
}

type transactionRepository struct {
	db *gorm.DB
}

func NewTransactionRepository(db *gorm.DB) TransactionRepository {
	return &transactionRepository{db: db}
}

func (r *transactionRepository) GetDB() *gorm.DB {
	return r.db
}

func (r *transactionRepository) CreateTransaction(tx *gorm.DB, transaction *models.Transaction) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	if transaction.InvoiceNo != "" {
		return db.Create(transaction).Error
	}

	prefix := "FIDELIA-" + timeutil.Now().Format("060102")
	var occupied []string
	if err := db.Unscoped().Model(&models.Transaction{}).
		Where("invoice_no LIKE ?", prefix+"__").Pluck("invoice_no", &occupied).Error; err != nil {
		return err
	}

	const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
	for _, number := range rand.Perm(len(letters) * len(letters)) {
		suffix := string([]byte{letters[number/len(letters)], letters[number%len(letters)]})
		invoiceNo := prefix + suffix
		if slices.Contains(occupied, invoiceNo) {
			continue
		}

		candidate := *transaction
		candidate.InvoiceNo = invoiceNo
		// If another checkout wins this invoice number, PostgreSQL leaves the transaction usable.
		result := db.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "invoice_no"}}, DoNothing: true}).Create(&candidate)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected > 0 {
			*transaction = candidate
			return nil
		}
	}
	return errors.New("semua 676 nomor invoice untuk tanggal ini sudah terpakai")
}

func (r *transactionRepository) FindByID(id uuid.UUID) (*models.Transaction, error) {
	var t models.Transaction
	err := r.db.Preload("Customer.MembershipTier").
		Preload("Cashier.Employee").
		Preload("DiscountRule").
		Preload("Items.Service").
		Preload("Items.Product").
		Preload("Items.Staff.Employee").
		Where("id = ?", id).First(&t).Error
	if err != nil {
		return nil, err
	}
	return &t, nil
}

func (r *transactionRepository) FindByInvoiceNo(invoiceNo string) (*models.Transaction, error) {
	var t models.Transaction
	err := r.db.Preload("Customer.MembershipTier").
		Preload("Cashier.Employee").
		Preload("DiscountRule").
		Preload("Items.Service").
		Preload("Items.Product").
		Preload("Items.Staff.Employee").
		Where("invoice_no = ?", invoiceNo).First(&t).Error
	if err != nil {
		return nil, err
	}
	return &t, nil
}

func (r *transactionRepository) FindAll(startDate, endDate, paymentMethod, status, search string, cashierID, customerID *uuid.UUID, page, limit int) ([]models.Transaction, int64, error) {
	var list []models.Transaction
	var total int64

	query := r.db.Model(&models.Transaction{}).
		Preload("Customer").
		Preload("Customer.MembershipTier").
		Preload("Cashier.Employee").
		Preload("Items.Staff.Employee")

	if startDate != "" && endDate != "" {
		if start, end, ok := timeutil.DayRange(startDate, endDate); ok {
			query = query.Where("created_at >= ? AND created_at < ?", start, end)
		}
	}
	if paymentMethod != "" {
		query = query.Where("payment_method = ?", paymentMethod)
	}
	if status != "" {
		query = query.Where("payment_status = ?", status)
	}
	if search != "" {
		like := "%" + search + "%"
		query = query.Where("invoice_no ILIKE ? OR customer_name ILIKE ?", like, like)
	}
	if cashierID != nil && *cashierID != uuid.Nil {
		query = query.Where("cashier_id = ?", *cashierID)
	}
	if customerID != nil && *customerID != uuid.Nil {
		query = query.Where("customer_id = ?", *customerID)
	}

	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	if limit <= 0 {
		limit = 20
	}
	if page <= 0 {
		page = 1
	}
	offset := (page - 1) * limit

	err := query.Order("created_at DESC").Offset(offset).Limit(limit).Find(&list).Error
	return list, total, err
}

func (r *transactionRepository) UpdateFields(id uuid.UUID, fields map[string]interface{}) error {
	if len(fields) == 0 {
		return nil
	}
	return r.db.Model(&models.Transaction{}).Where("id = ?", id).Updates(fields).Error
}

func (r *transactionRepository) UpdateStatus(tx *gorm.DB, id uuid.UUID, status string) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.Model(&models.Transaction{}).Where("id = ?", id).Update("payment_status", status).Error
}

func (r *transactionRepository) MarkVoid(tx *gorm.DB, id uuid.UUID, voidedBy uuid.UUID, reason string) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	result := db.Model(&models.Transaction{}).
		Where("id = ? AND payment_status = ?", id, "PAID").
		Updates(map[string]interface{}{
			"payment_status": "VOID",
			"voided_at":      time.Now(),
			"voided_by":      voidedBy,
			"void_reason":    reason,
		})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return errors.New("transaction is not in a voidable state (it may already be voided)")
	}
	return nil
}

func (r *transactionRepository) GetShiftClosingSummary(cashierID *uuid.UUID, startDate, endDate string) (*ClosingSummary, error) {
	// Aggregation happens in PostgreSQL. Summing float64 in Go accumulated representation error
	// across thousands of rows, while SUM() over numeric(15,2) is exact.
	type paymentRow struct {
		PaymentMethod string
		SalesCount    int64
		Revenue       float64
		Discount      float64
	}

	var rows []paymentRow
	query := r.db.Model(&models.Transaction{}).
		Select("payment_method, COUNT(*) AS sales_count, COALESCE(SUM(total_amount), 0) AS revenue, COALESCE(SUM(discount_total), 0) AS discount").
		Where("payment_status = 'PAID'")

	if cashierID != nil && *cashierID != uuid.Nil {
		query = query.Where("cashier_id = ?", *cashierID)
	}
	if start, end, ok := timeutil.DayRange(startDate, endDate); ok {
		query = query.Where("created_at >= ? AND created_at < ?", start, end)
	}

	if err := query.Group("payment_method").Scan(&rows).Error; err != nil {
		return nil, err
	}

	summary := &ClosingSummary{PaymentBreakdown: make(map[string]float64)}
	for _, row := range rows {
		summary.TotalSalesCount += row.SalesCount
		summary.TotalRevenue += row.Revenue
		summary.TotalDiscount += row.Discount
		summary.PaymentBreakdown[row.PaymentMethod] += row.Revenue
		if row.PaymentMethod == "CASH" {
			summary.TotalCash += row.Revenue
		} else {
			summary.TotalNonCash += row.Revenue
		}
	}

	// Round once at the boundary so the JSON never shows 1234.5600000000002.
	summary.TotalRevenue = roundMoney(summary.TotalRevenue)
	summary.TotalCash = roundMoney(summary.TotalCash)
	summary.TotalNonCash = roundMoney(summary.TotalNonCash)
	summary.TotalDiscount = roundMoney(summary.TotalDiscount)
	for method, amount := range summary.PaymentBreakdown {
		summary.PaymentBreakdown[method] = roundMoney(amount)
	}

	return summary, nil
}

// roundMoney applies the Fidelia monetary policy (whole rupiah) to an SQL aggregate.
// See internal/money: integers are exactly representable in float64.
func roundMoney(value float64) float64 {
	return money.Round(value)
}

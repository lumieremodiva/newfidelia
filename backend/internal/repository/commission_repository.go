package repository

import (
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CommissionSummary struct {
	TotalCommission float64 `json:"total_commission"`
	PaidCommission  float64 `json:"paid_commission"`
	UnpaidAmount    float64 `json:"unpaid_amount"`
	TotalServices   int64   `json:"total_services"`
	// RecentCommissions mengisi tabel "Rincian Komisi Transaksi Layanan" di portal karyawan.
	// Sebelumnya field ini tidak pernah dikirim sehingga tabelnya selalu kosong.
	RecentCommissions []CommissionLine `json:"recent_commissions"`
}

// CommissionLine adalah satu baris komisi yang sudah diratakan (flat) agar langsung bisa
// ditampilkan di tabel frontend tanpa perlu menelusuri relasi bersarang.
type CommissionLine struct {
	ID           uuid.UUID `json:"id"`
	InvoiceNo    string    `json:"invoice_no"`
	ServiceName  string    `json:"service_name"`
	CustomerName string    `json:"customer_name"`
	EarnedDate   string    `json:"earned_date"`
	Amount       float64   `json:"amount"`
	IsPaid       bool      `json:"is_paid"`
}

type CommissionRepository interface {
	Create(tx *gorm.DB, commission *models.Commission) error
	FindByEmployee(employeeID uuid.UUID, startDate, endDate string, isPaid *bool) ([]models.Commission, error)
	GetEmployeeSummary(employeeID uuid.UUID, startDate, endDate string) (*CommissionSummary, error)
	FindUnpaidForPeriod(employeeID uuid.UUID, startDate, endDate string) ([]models.Commission, error)
	MarkAsPaid(tx *gorm.DB, commissionIDs []uuid.UUID, payrollRecordID uuid.UUID) error
	// VoidByTransactionItemID marks the commission as voided instead of deleting it, so the
	// audit trail survives and a payslip can still be reconciled after a void.
	VoidByTransactionItemID(tx *gorm.DB, itemID uuid.UUID) error
}

type commissionRepository struct {
	db *gorm.DB
}

func NewCommissionRepository(db *gorm.DB) CommissionRepository {
	return &commissionRepository{db: db}
}

func (r *commissionRepository) Create(tx *gorm.DB, commission *models.Commission) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.Create(commission).Error
}

func (r *commissionRepository) FindByEmployee(employeeID uuid.UUID, startDate, endDate string, isPaid *bool) ([]models.Commission, error) {
	var list []models.Commission
	query := r.db.Preload("TransactionItem.Service").
		Preload("TransactionItem.Transaction").
		Where("employee_id = ? AND is_voided = false", employeeID)

	if startDate != "" && endDate != "" {
		query = query.Where("earned_date BETWEEN ? AND ?", startDate, endDate)
	}
	if isPaid != nil {
		query = query.Where("is_paid = ?", *isPaid)
	}

	err := query.Order("earned_date DESC, created_at DESC").Find(&list).Error
	return list, err
}

func (r *commissionRepository) GetEmployeeSummary(employeeID uuid.UUID, startDate, endDate string) (*CommissionSummary, error) {
	// SUM() in SQL keeps the totals exact; adding float64 row by row drifted.
	type summaryRow struct {
		TotalCommission float64
		PaidCommission  float64
		UnpaidAmount    float64
		TotalServices   int64
	}

	var row summaryRow
	query := r.db.Model(&models.Commission{}).
		Select(`COALESCE(SUM(amount), 0) AS total_commission,
			COALESCE(SUM(CASE WHEN is_paid THEN amount ELSE 0 END), 0) AS paid_commission,
			COALESCE(SUM(CASE WHEN is_paid THEN 0 ELSE amount END), 0) AS unpaid_amount,
			COUNT(*) AS total_services`).
		Where("employee_id = ? AND is_voided = false", employeeID)

	if startDate != "" && endDate != "" {
		query = query.Where("earned_date BETWEEN ? AND ?", startDate, endDate)
	}

	if err := query.Scan(&row).Error; err != nil {
		return nil, err
	}

	// Rincian per transaksi (maksimal 200 baris) untuk tabel di portal.
	details, err := r.FindByEmployee(employeeID, startDate, endDate, nil)
	if err != nil {
		return nil, err
	}
	lines := make([]CommissionLine, 0, len(details))
	for i, comm := range details {
		if i >= 200 {
			break
		}
		line := CommissionLine{
			ID:         comm.ID,
			EarnedDate: comm.EarnedDate,
			Amount:     comm.Amount,
			IsPaid:     comm.IsPaid,
		}
		if comm.TransactionItem != nil {
			line.ServiceName = comm.TransactionItem.Name
			if comm.TransactionItem.Service != nil && comm.TransactionItem.Service.Name != "" {
				line.ServiceName = comm.TransactionItem.Service.Name
			}
			if comm.TransactionItem.Transaction != nil {
				line.InvoiceNo = comm.TransactionItem.Transaction.InvoiceNo
				line.CustomerName = comm.TransactionItem.Transaction.CustomerName
			}
		}
		lines = append(lines, line)
	}

	return &CommissionSummary{
		RecentCommissions: lines,
		TotalCommission:   roundMoney(row.TotalCommission),
		PaidCommission:    roundMoney(row.PaidCommission),
		UnpaidAmount:      roundMoney(row.UnpaidAmount),
		TotalServices:     row.TotalServices,
	}, nil
}

func (r *commissionRepository) FindUnpaidForPeriod(employeeID uuid.UUID, startDate, endDate string) ([]models.Commission, error) {
	var list []models.Commission
	err := r.db.Where("employee_id = ? AND is_paid = false AND is_voided = false AND earned_date BETWEEN ? AND ?", employeeID, startDate, endDate).
		Find(&list).Error
	return list, err
}

func (r *commissionRepository) MarkAsPaid(tx *gorm.DB, commissionIDs []uuid.UUID, payrollRecordID uuid.UUID) error {
	if len(commissionIDs) == 0 {
		return nil
	}
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.Model(&models.Commission{}).
		Where("id IN ?", commissionIDs).
		Updates(map[string]interface{}{
			"is_paid":           true,
			"payroll_record_id": payrollRecordID,
		}).Error
}

func (r *commissionRepository) VoidByTransactionItemID(tx *gorm.DB, itemID uuid.UUID) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	now := time.Now()
	return db.Model(&models.Commission{}).
		Where("transaction_item_id = ? AND is_voided = false", itemID).
		Updates(map[string]interface{}{
			"is_voided": true,
			"voided_at": now,
		}).Error
}

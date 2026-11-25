package models

import (
	"time"

	"github.com/google/uuid"
)

type Commission struct {
	ID                uuid.UUID `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	EmployeeID        uuid.UUID `gorm:"type:uuid;not null;index" json:"employee_id"`
	TransactionItemID uuid.UUID `gorm:"type:uuid;not null;index" json:"transaction_item_id"`
	Amount            float64   `gorm:"type:numeric(15,2);not null" json:"amount"`
	EarnedDate        string    `gorm:"type:date;not null;index" json:"earned_date"` // YYYY-MM-DD
	IsPaid            bool      `gorm:"default:false;index" json:"is_paid"`
	// IsVoided keeps the row (and its audit trail) when the parent transaction is voided.
	// Hard-deleting it destroyed the link between a payslip and the sale that produced it.
	IsVoided        bool       `gorm:"default:false;index" json:"is_voided"`
	VoidedAt        *time.Time `json:"voided_at,omitempty"`
	PayrollRecordID *uuid.UUID `gorm:"type:uuid" json:"payroll_record_id,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`

	Employee        *Employee        `gorm:"foreignKey:EmployeeID" json:"employee,omitempty"`
	TransactionItem *TransactionItem `gorm:"foreignKey:TransactionItemID" json:"transaction_item,omitempty"`
}

package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type PaymentMethod struct {
	ID            uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Name          string         `gorm:"type:varchar(100);not null" json:"name"`
	Code          string         `gorm:"type:varchar(50);not null" json:"code"`
	Category      string         `gorm:"type:varchar(30);not null;default:'CASH'" json:"category"`          // 'CASH', 'QRIS', 'CARD', 'TRANSFER', 'EWALLET', 'DEPOSIT', 'OTHER'
	ChargeType    string         `gorm:"type:varchar(20);not null;default:'PERCENTAGE'" json:"charge_type"` // 'PERCENTAGE', 'FIXED'
	ChargeRate    float64        `gorm:"type:numeric(10,4);not null;default:0" json:"charge_rate"`          // e.g. 0.7 for 0.7% or 2000 for Rp 2000
	AccountNumber string         `gorm:"type:varchar(100)" json:"account_number,omitempty"`
	AccountName   string         `gorm:"type:varchar(100)" json:"account_name,omitempty"`
	IsActive      bool           `gorm:"default:true" json:"is_active"`
	SortOrder     int            `gorm:"default:0" json:"sort_order"`
	Notes         string         `gorm:"type:text" json:"notes,omitempty"`
	CreatedAt     time.Time      `json:"created_at"`
	UpdatedAt     time.Time      `json:"updated_at"`
	DeletedAt     gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
}

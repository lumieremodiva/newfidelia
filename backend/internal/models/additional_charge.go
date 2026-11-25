package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type AdditionalCharge struct {
	ID          uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Name        string         `gorm:"type:varchar(100);not null" json:"name"`                         // e.g. "PPN", "Service Charge"
	Code        string         `gorm:"type:varchar(50);not null" json:"code"`                          // e.g. "PPN", "SVC"
	ChargeType  string         `gorm:"type:varchar(20);not null;default:'PERCENT'" json:"charge_type"` // 'PERCENT', 'FIXED'
	Rate        float64        `gorm:"type:numeric(10,2);not null;default:0" json:"rate"`              // 11 for 11% or fixed Rp
	IsActive    bool           `gorm:"default:true" json:"is_active"`
	SortOrder   int            `gorm:"default:0" json:"sort_order"`
	Description string         `gorm:"type:text" json:"description,omitempty"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
}

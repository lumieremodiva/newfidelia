package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CashEntry struct {
	ID          uuid.UUID      `gorm:"type:uuid;primaryKey" json:"id"`
	Kind        string         `gorm:"type:varchar(10);not null;check:cash_entry_kind,kind IN ('deposit','expense')" json:"kind"`
	Description string         `gorm:"type:varchar(200);not null" json:"description"`
	Amount      int64          `gorm:"not null;check:cash_entry_positive,amount > 0" json:"amount"`
	CreatedAt   time.Time      `gorm:"not null;index" json:"created_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Verse struct {
	ID        uuid.UUID      `gorm:"type:uuid;primaryKey" json:"id"`
	Verse     string         `gorm:"type:text;not null" json:"verse"`
	Reference string         `gorm:"type:varchar(255)" json:"reference,omitempty"`
	DateKey   string         `gorm:"type:varchar(20);index" json:"date_key"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

func (v *Verse) BeforeCreate(tx *gorm.DB) error {
	if v.ID == uuid.Nil {
		v.ID = uuid.New()
	}
	return nil
}

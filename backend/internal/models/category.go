package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Category struct {
	ID          uuid.UUID `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Name        string    `gorm:"type:varchar(100);not null" json:"name"`
	Type        string    `gorm:"type:varchar(30);not null;default:'SERVICE'" json:"type"` // 'SERVICE', 'PRODUCT', 'BOTH'
	Description string    `gorm:"type:text" json:"description"`
	IsActive    bool      `gorm:"default:true" json:"is_active"`
	// ShowInPos menandai kategori ini tampil sebagai tab di katalog kasir.
	ShowInPos bool `gorm:"default:true" json:"show_in_pos"`
	// PosTabOrder mengatur urutan tab di kasir (1 = paling kiri). 0 berarti belum diatur.
	PosTabOrder int            `gorm:"default:0" json:"pos_tab_order"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Services  []Service `gorm:"foreignKey:CategoryID" json:"services,omitempty"`
	Products  []Product `gorm:"foreignKey:CategoryID" json:"products,omitempty"`
	ItemCount int64     `gorm:"-" json:"item_count"`
}

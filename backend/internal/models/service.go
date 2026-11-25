package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Service struct {
	ID              uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Code            string         `gorm:"type:varchar(50);not null" json:"code"`
	Name            string         `gorm:"type:varchar(150);not null" json:"name"`
	CategoryID      *uuid.UUID     `gorm:"type:uuid;index" json:"category_id"`
	CategoryRel     *Category      `gorm:"foreignKey:CategoryID" json:"category_rel,omitempty"`
	Category        string         `gorm:"type:varchar(50);not null" json:"category"` // 'HAIRCUT', 'COLORING', 'SPA', 'TREATMENT' or category slug
	DurationMinutes int            `gorm:"not null;default:30" json:"duration_minutes"`
	Price           float64        `gorm:"type:numeric(15,2);not null;default:0" json:"price"`
	CommissionType  string         `gorm:"type:varchar(20);default:'PERCENT'" json:"commission_type"` // 'PERCENT', 'FIXED'
	CommissionValue float64        `gorm:"type:numeric(15,2);default:0" json:"commission_value"`
	IsActive        bool           `gorm:"default:true" json:"is_active"`
	CreatedAt       time.Time      `json:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at"`
	DeletedAt       gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Recipes []ServiceRecipe `gorm:"foreignKey:ServiceID" json:"recipes,omitempty"`
}

type ServiceRecipe struct {
	ID           uuid.UUID `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	ServiceID    uuid.UUID `gorm:"type:uuid;not null;index;uniqueIndex:ux_recipe_service_product" json:"service_id"`
	ProductID    uuid.UUID `gorm:"type:uuid;not null;index;uniqueIndex:ux_recipe_service_product" json:"product_id"` // Backbar raw material product
	Unit         string    `gorm:"type:varchar(50)" json:"unit"`                                                     // Tolok ukur yang dipilih (e.g. gram, ml, pcs, pump, tetes)
	QuantityUsed float64   `gorm:"type:numeric(10,2);not null" json:"quantity_used"`                                 // e.g., 50.00
	CreatedAt    time.Time `json:"created_at"`

	Product *Product `gorm:"foreignKey:ProductID" json:"product,omitempty"`
}

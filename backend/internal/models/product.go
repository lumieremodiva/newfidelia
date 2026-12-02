package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Product struct {
	ID uuid.UUID `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	// SKU is unique among ACTIVE products only (see the partial index in database.go): a
	// soft-deleted product must not block re-creating the same SKU.
	SKU           string         `gorm:"type:varchar(50);not null" json:"sku"`
	Name          string         `gorm:"type:varchar(150);not null" json:"name"`
	CategoryID    *uuid.UUID     `gorm:"type:uuid;index" json:"category_id"`
	CategoryRel   *Category      `gorm:"foreignKey:CategoryID" json:"category_rel,omitempty"`
	Category      string         `gorm:"type:varchar(50);not null" json:"category"` // 'RETAIL', 'BACKBAR'
	Unit          string         `gorm:"type:varchar(30);not null" json:"unit"`     // 'pcs', 'bottle', 'gram', 'ml'
	CostPrice     float64        `gorm:"type:numeric(15,2);not null;default:0" json:"cost_price"`
	SellPrice     float64        `gorm:"type:numeric(15,2);not null;default:0" json:"sell_price"`
	StockQty      float64        `gorm:"type:numeric(15,2);not null;default:0" json:"stock_qty"`
	MinStockAlert float64        `gorm:"type:numeric(15,2);default:5" json:"min_stock_alert"`
	IsActive      bool           `gorm:"default:true" json:"is_active"`
	CreatedAt     time.Time      `json:"created_at"`
	UpdatedAt     time.Time      `json:"updated_at"`
	DeletedAt     gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
}

type StockMovement struct {
	ID                uuid.UUID  `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	ProductID         uuid.UUID  `gorm:"type:uuid;not null;index" json:"product_id"`
	MovementType      string     `gorm:"type:varchar(30);not null" json:"movement_type"` // 'PURCHASE_IN', 'SERVICE_USAGE_OUT', 'RETAIL_SALE_OUT', 'ADJUSTMENT', 'RETURN'
	ReferenceID       *uuid.UUID `gorm:"type:uuid;index" json:"reference_id,omitempty"`
	TransactionItemID *uuid.UUID `gorm:"type:uuid" json:"transaction_item_id,omitempty"`
	Quantity          float64    `gorm:"type:numeric(15,2);not null" json:"quantity"` // Positive (in) / Negative (out)
	CostAtTime        float64    `gorm:"type:numeric(15,2);not null" json:"cost_at_time"`
	RemainingStock    float64    `gorm:"type:numeric(15,2);not null" json:"remaining_stock"`
	Notes             string     `gorm:"type:text" json:"notes"`
	CreatedBy         *uuid.UUID `gorm:"type:uuid;index" json:"created_by,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`

	Product *Product `gorm:"foreignKey:ProductID" json:"product,omitempty"`
}

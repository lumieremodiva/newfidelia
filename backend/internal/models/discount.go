package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type DiscountRule struct {
	ID                uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Name              string         `gorm:"type:varchar(150);not null" json:"name"`
	Scope             string         `gorm:"type:varchar(30);not null" json:"scope"`         // 'ALL_ITEMS', 'SPECIFIC_ITEMS', 'TOTAL_BILL'
	DiscountType      string         `gorm:"type:varchar(20);not null" json:"discount_type"` // 'PERCENT', 'FIXED_AMOUNT'
	DiscountValue     float64        `gorm:"type:numeric(15,2);not null" json:"discount_value"`
	MinOrderAmount    float64        `gorm:"type:numeric(15,2);default:0" json:"min_order_amount"`
	MaxDiscountAmount *float64       `gorm:"type:numeric(15,2)" json:"max_discount_amount,omitempty"` // Cap for percentage discount
	StartDate         string         `gorm:"type:date;not null" json:"start_date"`                    // YYYY-MM-DD
	EndDate           string         `gorm:"type:date;not null" json:"end_date"`                      // YYYY-MM-DD
	StartTime         *string        `gorm:"type:time without time zone" json:"start_time,omitempty"`                   // HH:MM:SS
	EndTime           *string        `gorm:"type:time without time zone" json:"end_time,omitempty"`                     // HH:MM:SS
	ApplicableDays    string         `gorm:"type:varchar(50)" json:"applicable_days"`                 // '1,2,3,4,5' (1=Monday... 7=Sunday)
	IsActive          bool           `gorm:"default:true" json:"is_active"`
	CreatedAt         time.Time      `json:"created_at"`
	DeletedAt         gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Items []DiscountRuleItem `gorm:"foreignKey:DiscountRuleID" json:"items,omitempty"`
	Tiers []DiscountRuleTier `gorm:"foreignKey:DiscountRuleID" json:"tiers,omitempty"`
}

type DiscountRuleItem struct {
	DiscountRuleID uuid.UUID `gorm:"type:uuid;primaryKey" json:"discount_rule_id"`
	ItemType       string    `gorm:"type:varchar(20);primaryKey" json:"item_type"` // 'SERVICE', 'PRODUCT'
	ItemID         uuid.UUID `gorm:"type:uuid;primaryKey" json:"item_id"`
}

type DiscountRuleTier struct {
	DiscountRuleID   uuid.UUID       `gorm:"type:uuid;primaryKey" json:"discount_rule_id"`
	MembershipTierID uuid.UUID       `gorm:"type:uuid;primaryKey" json:"membership_tier_id"`
	MembershipTier   *MembershipTier `gorm:"foreignKey:MembershipTierID" json:"membership_tier,omitempty"`
}

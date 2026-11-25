package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type MembershipTier struct {
	ID                 uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Name               string         `gorm:"type:varchar(50);uniqueIndex;not null" json:"name"` // Bronze, Silver, Gold, Platinum
	MinSpend           float64        `gorm:"type:numeric(15,2);default:0" json:"min_spend"`
	DiscountPercentage float64        `gorm:"type:numeric(5,2);default:0" json:"discount_percentage"`
	PointMultiplier    float64        `gorm:"type:numeric(5,2);default:1.0" json:"point_multiplier"`
	CreatedAt          time.Time      `json:"created_at"`
	DeletedAt          gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
}

type Customer struct {
	ID               uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Name             string         `gorm:"type:varchar(150);not null" json:"name"`
	Phone            string         `gorm:"type:varchar(30);not null" json:"phone"`
	Email            string         `gorm:"type:varchar(100)" json:"email"`
	MembershipTierID *uuid.UUID     `gorm:"type:uuid" json:"membership_tier_id,omitempty"`
	DepositBalance   float64        `gorm:"type:numeric(15,2);default:0" json:"deposit_balance"`
	TotalPoints      int            `gorm:"default:0" json:"total_points"`
	TotalSpend       float64        `gorm:"type:numeric(15,2);default:0" json:"total_spend"`
	Notes            string         `gorm:"type:text" json:"notes"` // Hair formula, allergies, preferences
	CreatedAt        time.Time      `json:"created_at"`
	UpdatedAt        time.Time      `json:"updated_at"`
	DeletedAt        gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	MembershipTier *MembershipTier `gorm:"foreignKey:MembershipTierID" json:"membership_tier,omitempty"`
}

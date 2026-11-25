package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Appointment struct {
	ID         uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	CustomerID uuid.UUID      `gorm:"type:uuid;not null;index" json:"customer_id"`
	StylistID  uuid.UUID      `gorm:"type:uuid;not null;index" json:"stylist_id"`
	ServiceID  uuid.UUID      `gorm:"type:uuid;not null" json:"service_id"`
	StartTime  time.Time      `gorm:"not null" json:"start_time"`
	EndTime    time.Time      `gorm:"not null" json:"end_time"`
	Status     string         `gorm:"type:varchar(30);default:'PENDING'" json:"status"` // 'PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'
	Notes      string         `gorm:"type:text" json:"notes"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Customer *Customer `gorm:"foreignKey:CustomerID" json:"customer,omitempty"`
	Stylist  *Employee `gorm:"foreignKey:StylistID" json:"stylist,omitempty"`
	Service  *Service  `gorm:"foreignKey:ServiceID" json:"service,omitempty"`

	// Flattened views used by the booking cards and the calendar tooltip.
	CustomerName string `gorm:"-" json:"customer_name,omitempty"`
	StylistName  string `gorm:"-" json:"stylist_name,omitempty"`
	ServiceName  string `gorm:"-" json:"service_name,omitempty"`
}

func (a *Appointment) AfterFind(*gorm.DB) error {
	if a.Customer != nil {
		a.CustomerName = a.Customer.Name
	}
	if a.Stylist != nil {
		a.StylistName = a.Stylist.Name
	}
	if a.Service != nil {
		a.ServiceName = a.Service.Name
	}
	return nil
}

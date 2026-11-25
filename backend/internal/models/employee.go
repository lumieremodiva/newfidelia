package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Employee struct {
	ID         uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	NIK        string         `gorm:"type:varchar(50);not null" json:"nik"`
	Name       string         `gorm:"type:varchar(150);not null" json:"name"`
	Phone      string         `gorm:"type:varchar(30)" json:"phone"`
	Email      string         `gorm:"type:varchar(100)" json:"email"`
	JobTitle   string         `gorm:"type:varchar(50);not null" json:"job_title"` // 'Senior Stylist', 'Capster', 'Cashier', 'Manager'
	BaseSalary float64        `gorm:"type:numeric(15,2);default:0" json:"base_salary"`
	IsActive   bool           `gorm:"default:true" json:"is_active"`
	JoinedDate string         `gorm:"type:date;not null" json:"joined_date"` // YYYY-MM-DD
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
}

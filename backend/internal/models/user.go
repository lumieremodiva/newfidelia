package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type User struct {
	ID           uuid.UUID `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Username     string    `gorm:"type:varchar(50);not null" json:"username"`
	Email        string    `gorm:"type:varchar(100);not null" json:"email"`
	PasswordHash string    `gorm:"type:varchar(255);not null" json:"-"`

	// Profile & Personal Information
	FullName          string     `gorm:"type:varchar(150);not null;default:''" json:"full_name"`
	NIK               string     `gorm:"type:varchar(50);default:''" json:"nik"`
	Phone             string     `gorm:"type:varchar(30);default:''" json:"phone"`
	Address           string     `gorm:"type:text;default:''" json:"address"`
	BirthDate         string     `gorm:"type:varchar(20);default:''" json:"birth_date"`
	JoinedDate        string     `gorm:"type:varchar(20);default:''" json:"joined_date"`
	PositionID        *uuid.UUID `gorm:"type:uuid;index" json:"position_id,omitempty"`
	JobTitle          string     `gorm:"type:varchar(100);default:''" json:"job_title"`
	BankName          string     `gorm:"type:varchar(50);default:''" json:"bank_name"`
	BankAccountNumber string     `gorm:"type:varchar(50);default:''" json:"bank_account_number"`
	BankAccountHolder string     `gorm:"type:varchar(150);default:''" json:"bank_account_holder"`
	BaseSalary        float64    `gorm:"type:numeric(15,2);default:0" json:"base_salary"`

	IsActive   bool           `gorm:"default:true" json:"is_active"`
	EmployeeID *uuid.UUID     `gorm:"type:uuid;uniqueIndex" json:"employee_id,omitempty"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	// Associations
	Position *Position `gorm:"foreignKey:PositionID" json:"position,omitempty"`
	Employee *Employee `gorm:"foreignKey:EmployeeID" json:"employee,omitempty"`
	Roles    []Role    `gorm:"many2many:user_roles;" json:"roles,omitempty"`
}

type UserWithPermissions struct {
	User
	Permissions []string `json:"permissions"`
}

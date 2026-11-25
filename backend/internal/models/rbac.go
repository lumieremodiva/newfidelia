package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Permission struct {
	ID          uuid.UUID `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Code        string    `gorm:"type:varchar(100);uniqueIndex;not null" json:"code"`
	Name        string    `gorm:"type:varchar(150);not null" json:"name"`
	Module      string    `gorm:"type:varchar(50);not null" json:"module"`
	Action      string    `gorm:"type:varchar(20);default:'VIEW'" json:"action"` // 'CREATE', 'VIEW', 'UPDATE', 'DELETE'
	Description string    `gorm:"type:text" json:"description"`
	CreatedAt   time.Time `json:"created_at"`
}

type Role struct {
	ID             uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Name           string         `gorm:"type:varchar(50);uniqueIndex;not null" json:"name"`
	Slug           string         `gorm:"type:varchar(50);uniqueIndex;not null" json:"slug"`
	Description    string         `gorm:"type:text" json:"description"`
	HierarchyLevel int            `gorm:"default:4" json:"hierarchy_level"` // 1: Super Admin, 2: Manager, 3: Cashier, 4: Employee
	IsSystem       bool           `gorm:"default:false" json:"is_system"`
	CreatedAt      time.Time      `json:"created_at"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	Permissions    []Permission   `gorm:"many2many:role_permissions;" json:"permissions,omitempty"`
	Users          []User         `gorm:"many2many:user_roles;" json:"users,omitempty"`
}

type RolePermission struct {
	RoleID       uuid.UUID `gorm:"type:uuid;primaryKey" json:"role_id"`
	PermissionID uuid.UUID `gorm:"type:uuid;primaryKey" json:"permission_id"`
}

type UserRole struct {
	UserID uuid.UUID `gorm:"type:uuid;primaryKey" json:"user_id"`
	RoleID uuid.UUID `gorm:"type:uuid;primaryKey" json:"role_id"`
}

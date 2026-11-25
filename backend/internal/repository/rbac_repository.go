package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type RBACRepository interface {
	// Roles
	CreateRole(role *models.Role) error
	UpdateRole(role *models.Role) error
	DeleteRole(id uuid.UUID) error
	FindRoleByID(id uuid.UUID) (*models.Role, error)
	FindRoleBySlug(slug string) (*models.Role, error)
	FindAllRoles() ([]models.Role, error)
	AssignPermissionsToRole(roleID uuid.UUID, permissionIDs []uuid.UUID) error

	// Permissions
	CreatePermission(permission *models.Permission) error
	FindAllPermissions() ([]models.Permission, error)
	FindPermissionsByModule(module string) ([]models.Permission, error)
}

type rbacRepository struct {
	db *gorm.DB
}

func NewRBACRepository(db *gorm.DB) RBACRepository {
	return &rbacRepository{db: db}
}

func (r *rbacRepository) CreateRole(role *models.Role) error {
	return r.db.Create(role).Error
}

func (r *rbacRepository) UpdateRole(role *models.Role) error {
	return r.db.Save(role).Error
}

func (r *rbacRepository) DeleteRole(id uuid.UUID) error {
	return r.db.Delete(&models.Role{}, "id = ? AND is_system = false", id).Error
}

func (r *rbacRepository) FindRoleByID(id uuid.UUID) (*models.Role, error) {
	var role models.Role
	err := r.db.Preload("Permissions").Where("id = ?", id).First(&role).Error
	if err != nil {
		return nil, err
	}
	return &role, nil
}

func (r *rbacRepository) FindRoleBySlug(slug string) (*models.Role, error) {
	var role models.Role
	err := r.db.Preload("Permissions").Where("slug = ?", slug).First(&role).Error
	if err != nil {
		return nil, err
	}
	return &role, nil
}

func (r *rbacRepository) FindAllRoles() ([]models.Role, error) {
	var roles []models.Role
	err := r.db.Preload("Permissions").Order("hierarchy_level ASC, name ASC").Find(&roles).Error
	return roles, err
}

func (r *rbacRepository) AssignPermissionsToRole(roleID uuid.UUID, permissionIDs []uuid.UUID) error {
	var role models.Role
	if err := r.db.First(&role, "id = ?", roleID).Error; err != nil {
		return err
	}
	var perms []models.Permission
	if len(permissionIDs) > 0 {
		if err := r.db.Where("id IN ?", permissionIDs).Find(&perms).Error; err != nil {
			return err
		}
	}
	return r.db.Model(&role).Association("Permissions").Replace(perms)
}

func (r *rbacRepository) CreatePermission(permission *models.Permission) error {
	return r.db.Create(permission).Error
}

func (r *rbacRepository) FindAllPermissions() ([]models.Permission, error) {
	var perms []models.Permission
	err := r.db.Order("module ASC, code ASC").Find(&perms).Error
	return perms, err
}

func (r *rbacRepository) FindPermissionsByModule(module string) ([]models.Permission, error) {
	var perms []models.Permission
	err := r.db.Where("module = ?", module).Find(&perms).Error
	return perms, err
}

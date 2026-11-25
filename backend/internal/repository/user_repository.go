package repository

import (
	"sort"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// superRoleSlugs are the only role slugs that grant every permission. Nothing else - in
// particular not the username - may escalate an account.
var superRoleSlugs = map[string]bool{
	"super_admin": true,
	"sysadmin":    true,
	"owner":       true,
}

func isSuperRoleSlug(slug string) bool {
	return superRoleSlugs[slug]
}

type UserRepository interface {
	Create(user *models.User) error
	Update(user *models.User) error
	UpdatePosition(userID uuid.UUID, positionID *uuid.UUID, jobTitle string) error
	Delete(id uuid.UUID) error
	FindByID(id uuid.UUID) (*models.User, error)
	FindByUsernameOrEmail(identifier string) (*models.User, error)
	FindAll() ([]models.User, error)
	AssignRoles(userID uuid.UUID, roleIDs []uuid.UUID) error
	GetUserPermissions(userID uuid.UUID) ([]string, error)

	// FindSessionState revalidates a token holder against live data: the account row, its role
	// slugs and its effective permissions. The auth middleware calls it on every request.
	FindSessionState(userID uuid.UUID) (*models.User, []string, []string, error)

	// CountActiveSuperAdmins counts the other active accounts that still hold a super role, so
	// the last one can never be deleted.
	CountActiveSuperAdmins(excludeUserID uuid.UUID) (int64, error)
}

type userRepository struct {
	db *gorm.DB
}

func NewUserRepository(db *gorm.DB) UserRepository {
	return &userRepository{db: db}
}

func (r *userRepository) Create(user *models.User) error {
	return r.db.Create(user).Error
}

func (r *userRepository) Update(user *models.User) error {
	user.Position = nil
	user.Employee = nil
	return r.db.Model(user).Select("*").Omit("Position", "Employee", "Roles").Updates(user).Error
}

func (r *userRepository) UpdatePosition(userID uuid.UUID, positionID *uuid.UUID, jobTitle string) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.User{}).Where("id = ?", userID).Updates(map[string]interface{}{
			"position_id": positionID,
			"job_title":   jobTitle,
		}).Error; err != nil {
			return err
		}

		var user models.User
		if err := tx.Select("employee_id").Where("id = ?", userID).First(&user).Error; err == nil && user.EmployeeID != nil {
			_ = tx.Model(&models.Employee{}).Where("id = ?", *user.EmployeeID).Update("job_title", jobTitle).Error
		}

		return nil
	})
}

func (r *userRepository) Delete(id uuid.UUID) error {
	return r.db.Delete(&models.User{}, "id = ?", id).Error
}

func (r *userRepository) FindByID(id uuid.UUID) (*models.User, error) {
	var user models.User
	err := r.db.Preload("Position").Preload("Employee").Preload("Roles.Permissions").Where("id = ?", id).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *userRepository) FindByUsernameOrEmail(identifier string) (*models.User, error) {
	var user models.User
	err := r.db.Preload("Position").Preload("Employee").Preload("Roles.Permissions").
		Where("username = ? OR email = ?", identifier, identifier).
		First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *userRepository) FindAll() ([]models.User, error) {
	var users []models.User
	err := r.db.Preload("Position").Preload("Employee").Preload("Roles").Order("created_at DESC").Find(&users).Error
	return users, err
}

func (r *userRepository) AssignRoles(userID uuid.UUID, roleIDs []uuid.UUID) error {
	var user models.User
	if err := r.db.First(&user, "id = ?", userID).Error; err != nil {
		return err
	}
	var roles []models.Role
	if len(roleIDs) > 0 {
		if err := r.db.Where("id IN ?", roleIDs).Find(&roles).Error; err != nil {
			return err
		}
	}
	return r.db.Model(&user).Association("Roles").Replace(roles)
}

// GetUserPermissions expands the account's roles into a flat permission list. Super roles get
// the "*:*" wildcard plus every known permission code (used by the UI to show all menus).
func (r *userRepository) GetUserPermissions(userID uuid.UUID) ([]string, error) {
	var user models.User
	if err := r.db.Preload("Roles.Permissions").Where("id = ?", userID).First(&user).Error; err != nil {
		return nil, err
	}

	permSet := make(map[string]bool)
	super := false

	for _, role := range user.Roles {
		if isSuperRoleSlug(role.Slug) {
			super = true
		}
		for _, permission := range role.Permissions {
			permSet[permission.Code] = true
		}
	}

	if super {
		var allPermissions []models.Permission
		if err := r.db.Find(&allPermissions).Error; err != nil {
			return nil, err
		}
		permSet["*:*"] = true
		for _, permission := range allPermissions {
			permSet[permission.Code] = true
		}
	}

	permissions := make([]string, 0, len(permSet))
	for code := range permSet {
		permissions = append(permissions, code)
	}
	sort.Strings(permissions)

	return permissions, nil
}

// FindSessionState loads the account together with its role slugs and effective permissions.
// Super roles are represented by the "*:*" wildcard only, so no full permission scan is
// needed on the hot path of every authenticated request.
func (r *userRepository) FindSessionState(userID uuid.UUID) (*models.User, []string, []string, error) {
	var user models.User
	if err := r.db.Preload("Roles.Permissions").Where("id = ?", userID).First(&user).Error; err != nil {
		return nil, nil, nil, err
	}

	roleSlugs := make([]string, 0, len(user.Roles))
	permSet := make(map[string]bool)
	super := false

	for _, role := range user.Roles {
		roleSlugs = append(roleSlugs, role.Slug)
		if isSuperRoleSlug(role.Slug) {
			super = true
		}
		for _, permission := range role.Permissions {
			permSet[permission.Code] = true
		}
	}

	permissions := make([]string, 0, len(permSet)+1)
	if super {
		permissions = append(permissions, "*:*")
	}
	for code := range permSet {
		permissions = append(permissions, code)
	}
	sort.Strings(permissions)

	return &user, roleSlugs, permissions, nil
}

// CountActiveSuperAdmins counts active accounts (other than excludeUserID) that still hold a
// super role, honouring the soft deletes on both users and roles.
func (r *userRepository) CountActiveSuperAdmins(excludeUserID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.Table("users").
		Joins("JOIN user_roles ur ON ur.user_id = users.id").
		Joins("JOIN roles r ON r.id = ur.role_id").
		Where("users.deleted_at IS NULL").
		Where("users.is_active = true").
		Where("r.deleted_at IS NULL").
		Where("r.slug IN ?", []string{"super_admin", "sysadmin", "owner"}).
		Where("users.id <> ?", excludeUserID).
		Count(&count).Error
	return count, err
}

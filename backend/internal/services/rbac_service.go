package services

import (
	"errors"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/fidelia/pos-backend/internal/utils"
	"github.com/google/uuid"
)

type CreateUserInput struct {
	Username          string      `json:"username"`
	Email             string      `json:"email"`
	Password          string      `json:"password"`
	FullName          string      `json:"full_name"`
	NIK               string      `json:"nik"`
	Phone             string      `json:"phone"`
	Address           string      `json:"address"`
	BirthDate         string      `json:"birth_date"`
	JoinedDate        string      `json:"joined_date"`
	PositionID        *uuid.UUID  `json:"position_id"`
	JobTitle          string      `json:"job_title"`
	BankName          string      `json:"bank_name"`
	BankAccountNumber string      `json:"bank_account_number"`
	BankAccountHolder string      `json:"bank_account_holder"`
	BaseSalary        float64     `json:"base_salary"`
	RoleIDs           []uuid.UUID `json:"role_ids"`
}

type UpdateUserInput struct {
	Username          string      `json:"username"`
	Email             string      `json:"email"`
	Password          string      `json:"password"`
	FullName          string      `json:"full_name"`
	NIK               string      `json:"nik"`
	Phone             string      `json:"phone"`
	Address           string      `json:"address"`
	BirthDate         string      `json:"birth_date"`
	JoinedDate        string      `json:"joined_date"`
	PositionID        *uuid.UUID  `json:"position_id"`
	JobTitle          string      `json:"job_title"`
	BankName          string      `json:"bank_name"`
	BankAccountNumber string      `json:"bank_account_number"`
	BankAccountHolder string      `json:"bank_account_holder"`
	BaseSalary        float64     `json:"base_salary"`
	IsActive          bool        `json:"is_active"`
	RoleIDs           []uuid.UUID `json:"role_ids"`
}

type RBACService interface {
	// Roles
	GetAllRoles() ([]models.Role, error)
	GetRoleByID(id uuid.UUID) (*models.Role, error)
	CreateRole(name, slug, description string, hierarchyLevel int, permissionIDs []uuid.UUID) (*models.Role, error)
	UpdateRole(id uuid.UUID, name, description string, hierarchyLevel int, permissionIDs []uuid.UUID) (*models.Role, error)
	DeleteRole(id uuid.UUID) error

	// Permissions
	GetAllPermissions() ([]models.Permission, error)

	// Users Management
	GetAllUsers() ([]models.User, error)
	GetUserByID(id uuid.UUID) (*models.User, error)
	CreateUser(input CreateUserInput) (*models.User, error)
	UpdateUser(actorID, id uuid.UUID, input UpdateUserInput) (*models.User, error)
	DeleteUser(actorID, id uuid.UUID) error
}

type rbacService struct {
	rbacRepo repository.RBACRepository
	userRepo repository.UserRepository
	empRepo  repository.EmployeeRepository
}

func NewRBACService(rbacRepo repository.RBACRepository, userRepo repository.UserRepository, empRepo repository.EmployeeRepository) RBACService {
	return &rbacService{
		rbacRepo: rbacRepo,
		userRepo: userRepo,
		empRepo:  empRepo,
	}
}

// linkEmployeeProfile makes sure the account has an employee record.
//
// Attendance, commissions and payslips all key off employee_id: an account without one can
// never clock in, be assigned as a stylist in the POS, or receive a payslip. Accounts created
// from the Users screen used to have employee_id = NULL, which broke every one of those flows.
func (s *rbacService) linkEmployeeProfile(user *models.User, jobTitle string, salary float64, joinedDate string) error {
	if s.empRepo == nil {
		return nil
	}

	nik := strings.TrimSpace(user.NIK)
	if nik == "" {
		nik = "EMP-" + strings.ToUpper(utils.RandomFileToken()[:8])
		user.NIK = nik
	}
	if strings.TrimSpace(jobTitle) == "" {
		jobTitle = "Staff"
	}
	if strings.TrimSpace(joinedDate) == "" {
		joinedDate = timeutil.TodayKey()
	}

	// Reuse an employee with the same NIK instead of failing on the unique index.
	if existing, err := s.empRepo.FindByNIK(nik); err == nil && existing != nil {
		user.EmployeeID = &existing.ID
		return nil
	}

	employee := &models.Employee{
		NIK:        nik,
		Name:       user.FullName,
		Phone:      user.Phone,
		Email:      user.Email,
		JobTitle:   jobTitle,
		BaseSalary: roundMoney(salary),
		JoinedDate: joinedDate,
		IsActive:   true,
	}
	if err := s.empRepo.Create(employee); err != nil {
		return err
	}
	user.EmployeeID = &employee.ID
	return nil
}

func (s *rbacService) GetAllRoles() ([]models.Role, error) {
	return s.rbacRepo.FindAllRoles()
}

func (s *rbacService) GetRoleByID(id uuid.UUID) (*models.Role, error) {
	return s.rbacRepo.FindRoleByID(id)
}

func (s *rbacService) CreateRole(name, slug, description string, hierarchyLevel int, permissionIDs []uuid.UUID) (*models.Role, error) {
	if hierarchyLevel <= 0 {
		hierarchyLevel = 4
	}
	role := &models.Role{
		Name:           name,
		Slug:           slug,
		Description:    description,
		HierarchyLevel: hierarchyLevel,
		IsSystem:       false,
	}
	if err := s.rbacRepo.CreateRole(role); err != nil {
		return nil, err
	}
	if len(permissionIDs) > 0 {
		if err := s.rbacRepo.AssignPermissionsToRole(role.ID, permissionIDs); err != nil {
			return nil, err
		}
	}
	return s.rbacRepo.FindRoleByID(role.ID)
}

func (s *rbacService) UpdateRole(id uuid.UUID, name, description string, hierarchyLevel int, permissionIDs []uuid.UUID) (*models.Role, error) {
	role, err := s.rbacRepo.FindRoleByID(id)
	if err != nil {
		return nil, err
	}
	role.Name = name
	role.Description = description
	if hierarchyLevel > 0 {
		role.HierarchyLevel = hierarchyLevel
	}
	if err := s.rbacRepo.UpdateRole(role); err != nil {
		return nil, err
	}
	if err := s.rbacRepo.AssignPermissionsToRole(id, permissionIDs); err != nil {
		return nil, err
	}
	return s.rbacRepo.FindRoleByID(id)
}

func (s *rbacService) DeleteRole(id uuid.UUID) error {
	role, err := s.rbacRepo.FindRoleByID(id)
	if err != nil {
		return err
	}
	if role.IsSystem {
		return errors.New("tidak dapat menghapus role sistem bawaan")
	}
	return s.rbacRepo.DeleteRole(id)
}

func (s *rbacService) GetAllPermissions() ([]models.Permission, error) {
	return s.rbacRepo.FindAllPermissions()
}

func (s *rbacService) GetAllUsers() ([]models.User, error) {
	return s.userRepo.FindAll()
}

func (s *rbacService) GetUserByID(id uuid.UUID) (*models.User, error) {
	return s.userRepo.FindByID(id)
}

func (s *rbacService) CreateUser(input CreateUserInput) (*models.User, error) {
	cleanUsername := strings.ToLower(strings.TrimSpace(input.Username))
	if cleanUsername == "" {
		return nil, errors.New("username is required")
	}
	// No implicit default password any more: "<username>123" produced sleeping accounts with
	// credentials the administrator never saw. The caller must choose one.
	if strings.TrimSpace(input.Password) == "" {
		return nil, errors.New("password is required when creating a user")
	}
	if len(input.Password) < 8 {
		return nil, errors.New("password must be at least 8 characters")
	}
	if input.FullName == "" {
		input.FullName = input.Username
	}
	if input.JoinedDate == "" {
		input.JoinedDate = timeutil.TodayKey()
	}

	hashedPwd, err := utils.HashPassword(input.Password)
	if err != nil {
		return nil, err
	}

	user := &models.User{
		Username:          cleanUsername,
		Email:             strings.ToLower(strings.TrimSpace(input.Email)),
		PasswordHash:      hashedPwd,
		FullName:          input.FullName,
		NIK:               input.NIK,
		Phone:             input.Phone,
		Address:           input.Address,
		BirthDate:         input.BirthDate,
		JoinedDate:        input.JoinedDate,
		PositionID:        input.PositionID,
		JobTitle:          input.JobTitle,
		BankName:          input.BankName,
		BankAccountNumber: input.BankAccountNumber,
		BankAccountHolder: input.BankAccountHolder,
		BaseSalary:        roundMoney(input.BaseSalary),
		IsActive:          true,
	}

	// Every account is a staff member: give it an employee profile so attendance, commissions
	// and payroll work from day one.
	if err := s.linkEmployeeProfile(user, input.JobTitle, input.BaseSalary, input.JoinedDate); err != nil {
		return nil, err
	}

	if err := s.userRepo.Create(user); err != nil {
		return nil, err
	}

	if len(input.RoleIDs) > 0 {
		if err := s.userRepo.AssignRoles(user.ID, input.RoleIDs); err != nil {
			return nil, err
		}
	} else {
		// No role requested: default to the least privileged role. The username is never used
		// to decide authority - a user called "admin" gets nothing unless a role says so.
		roles, _ := s.rbacRepo.FindAllRoles()
		for _, r := range roles {
			if r.Slug == "employee" {
				_ = s.userRepo.AssignRoles(user.ID, []uuid.UUID{r.ID})
				break
			}
		}
	}

	return s.userRepo.FindByID(user.ID)
}

func (s *rbacService) UpdateUser(actorID, id uuid.UUID, input UpdateUserInput) (*models.User, error) {
	user, err := s.userRepo.FindByID(id)
	if err != nil {
		return nil, err
	}

	// Lockout protection: since authority is revalidated on every request, an admin that
	// deactivates themselves or drops their own super role would be locked out instantly.
	if actorID == id {
		if !input.IsActive {
			return nil, errors.New("tidak dapat menonaktifkan akun sendiri")
		}
		if input.RoleIDs != nil && !sameRoleSet(user.Roles, input.RoleIDs) {
			return nil, errors.New("tidak dapat mengubah role akun sendiri")
		}
	}

	user.Username = strings.ToLower(strings.TrimSpace(input.Username))
	// Email is optional: only overwrite it when a value was provided, so a PUT
	// body that omits the field does not silently wipe the stored email.
	if input.Email != "" {
		user.Email = strings.ToLower(strings.TrimSpace(input.Email))
	}
	user.FullName = input.FullName
	user.NIK = input.NIK
	user.Phone = input.Phone
	user.Address = input.Address
	user.BirthDate = input.BirthDate
	user.JoinedDate = input.JoinedDate
	user.PositionID = input.PositionID
	user.JobTitle = input.JobTitle
	user.BankName = input.BankName
	user.BankAccountNumber = input.BankAccountNumber
	user.BankAccountHolder = input.BankAccountHolder
	user.BaseSalary = input.BaseSalary
	user.IsActive = input.IsActive

	if input.Password != "" {
		hashed, err := utils.HashPassword(input.Password)
		if err != nil {
			return nil, err
		}
		user.PasswordHash = hashed
	}

	// Link a legacy account that has no employee record yet (e.g. created before this rule).
	if user.EmployeeID == nil {
		if err := s.linkEmployeeProfile(user, input.JobTitle, input.BaseSalary, input.JoinedDate); err != nil {
			return nil, err
		}
	}

	if err := s.userRepo.Update(user); err != nil {
		return nil, err
	}

	// Keep the employee record in sync: payroll reads base_salary from `employees`, and the
	// attendance/commission screens read the name and job title from there.
	if user.EmployeeID != nil {
		_ = s.empRepo.UpdateFields(*user.EmployeeID, map[string]interface{}{
			"name":        user.FullName,
			"phone":       user.Phone,
			"email":       user.Email,
			"job_title":   input.JobTitle,
			"base_salary": roundMoney(input.BaseSalary),
			"is_active":   input.IsActive,
		})
	}

	// Only touch role assignments when the caller actually sent them (nil = leave unchanged).
	if input.RoleIDs != nil {
		if err := s.userRepo.AssignRoles(user.ID, input.RoleIDs); err != nil {
			return nil, err
		}
	}

	return s.userRepo.FindByID(user.ID)
}

func (s *rbacService) DeleteUser(actorID, id uuid.UUID) error {
	if actorID == id {
		return errors.New("tidak dapat menghapus akun sendiri")
	}

	user, err := s.userRepo.FindByID(id)
	if err != nil {
		return err
	}

	// Never allow the last super admin to be deleted; with role based authority there would be
	// no way back into the system.
	for _, role := range user.Roles {
		if role.Slug != "super_admin" && role.Slug != "sysadmin" && role.Slug != "owner" {
			continue
		}
		remaining, err := s.userRepo.CountActiveSuperAdmins(id)
		if err != nil {
			return err
		}
		if remaining == 0 {
			return errors.New("tidak dapat menghapus super admin terakhir")
		}
		break
	}

	return s.userRepo.Delete(id)
}

// sameRoleSet reports whether the given role ids match the user's current roles.
func sameRoleSet(current []models.Role, roleIDs []uuid.UUID) bool {
	if len(current) != len(roleIDs) {
		return false
	}

	wanted := make(map[uuid.UUID]bool, len(roleIDs))
	for _, roleID := range roleIDs {
		wanted[roleID] = true
	}

	for _, role := range current {
		if !wanted[role.ID] {
			return false
		}
	}
	return true
}

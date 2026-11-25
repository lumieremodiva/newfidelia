package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type RBACHandler struct {
	rbacService services.RBACService
}

func NewRBACHandler(rbacService services.RBACService) *RBACHandler {
	return &RBACHandler{rbacService: rbacService}
}

type CreateRoleRequest struct {
	Name           string      `json:"name" binding:"required"`
	Slug           string      `json:"slug" binding:"required"`
	Description    string      `json:"description"`
	HierarchyLevel int         `json:"hierarchy_level"`
	PermissionIDs  []uuid.UUID `json:"permission_ids"`
}

type UpdateRoleRequest struct {
	Name           string      `json:"name" binding:"required"`
	Description    string      `json:"description"`
	HierarchyLevel int         `json:"hierarchy_level"`
	PermissionIDs  []uuid.UUID `json:"permission_ids"`
}

type CreateUserRequest struct {
	Username          string      `json:"username" binding:"required"`
	Email             string      `json:"email" binding:"omitempty,email"`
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

type UpdateUserRequest struct {
	Username          string      `json:"username" binding:"required"`
	Email             string      `json:"email" binding:"omitempty,email"`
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

// Roles
func (h *RBACHandler) GetAllRoles(c *gin.Context) {
	roles, err := h.rbacService.GetAllRoles()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, roles)
}

func (h *RBACHandler) GetRoleByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid role ID")
		return
	}
	role, err := h.rbacService.GetRoleByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Role not found")
		return
	}
	SuccessResponse(c, role)
}

func (h *RBACHandler) CreateRole(c *gin.Context) {
	var req CreateRoleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	role, err := h.rbacService.CreateRole(req.Name, req.Slug, req.Description, req.HierarchyLevel, req.PermissionIDs)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, role, "Role created successfully")
}

func (h *RBACHandler) UpdateRole(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid role ID")
		return
	}
	var req UpdateRoleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	role, err := h.rbacService.UpdateRole(id, req.Name, req.Description, req.HierarchyLevel, req.PermissionIDs)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, role, "Role updated successfully")
}

type UpdateRolePermissionsRequest struct {
	PermissionIDs []uuid.UUID `json:"permission_ids"`
}

func (h *RBACHandler) UpdateRolePermissions(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid role ID")
		return
	}
	var req UpdateRolePermissionsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	role, err := h.rbacService.GetRoleByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Role not found")
		return
	}
	updatedRole, err := h.rbacService.UpdateRole(id, role.Name, role.Description, role.HierarchyLevel, req.PermissionIDs)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updatedRole, "Role permissions updated successfully")
}

func (h *RBACHandler) DeleteRole(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid role ID")
		return
	}
	if err := h.rbacService.DeleteRole(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Role deleted successfully")
}

// Permissions
func (h *RBACHandler) GetAllPermissions(c *gin.Context) {
	perms, err := h.rbacService.GetAllPermissions()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, perms)
}

// Users
func (h *RBACHandler) GetAllUsers(c *gin.Context) {
	users, err := h.rbacService.GetAllUsers()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, users)
}

func (h *RBACHandler) GetUserByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid user ID")
		return
	}
	user, err := h.rbacService.GetUserByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "User not found")
		return
	}
	SuccessResponse(c, user)
}

func (h *RBACHandler) CreateUser(c *gin.Context) {
	var req CreateUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	user, err := h.rbacService.CreateUser(services.CreateUserInput{
		Username:          req.Username,
		Email:             req.Email,
		Password:          req.Password,
		FullName:          req.FullName,
		NIK:               req.NIK,
		Phone:             req.Phone,
		Address:           req.Address,
		BirthDate:         req.BirthDate,
		JoinedDate:        req.JoinedDate,
		PositionID:        req.PositionID,
		JobTitle:          req.JobTitle,
		BankName:          req.BankName,
		BankAccountNumber: req.BankAccountNumber,
		BankAccountHolder: req.BankAccountHolder,
		BaseSalary:        req.BaseSalary,
		RoleIDs:           req.RoleIDs,
	})
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, user, "User created successfully")
}

func (h *RBACHandler) UpdateUser(c *gin.Context) {
	actorID, ok := middleware.GetAuthUserID(c)
	if !ok {
		ErrorResponse(c, http.StatusUnauthorized, "Unauthorized")
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid user ID")
		return
	}
	var req UpdateUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	user, err := h.rbacService.UpdateUser(actorID, id, services.UpdateUserInput{
		Username:          req.Username,
		Email:             req.Email,
		Password:          req.Password,
		FullName:          req.FullName,
		NIK:               req.NIK,
		Phone:             req.Phone,
		Address:           req.Address,
		BirthDate:         req.BirthDate,
		JoinedDate:        req.JoinedDate,
		PositionID:        req.PositionID,
		JobTitle:          req.JobTitle,
		BankName:          req.BankName,
		BankAccountNumber: req.BankAccountNumber,
		BankAccountHolder: req.BankAccountHolder,
		BaseSalary:        req.BaseSalary,
		IsActive:          req.IsActive,
		RoleIDs:           req.RoleIDs,
	})
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, user, "User updated successfully")
}

func (h *RBACHandler) DeleteUser(c *gin.Context) {
	actorID, ok := middleware.GetAuthUserID(c)
	if !ok {
		ErrorResponse(c, http.StatusUnauthorized, "Unauthorized")
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid user ID")
		return
	}
	if err := h.rbacService.DeleteUser(actorID, id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "User deleted successfully")
}

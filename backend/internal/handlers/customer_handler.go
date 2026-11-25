package handlers

import (
	"net/http"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type CustomerHandler struct {
	custService services.CustomerService
}

func NewCustomerHandler(custService services.CustomerService) *CustomerHandler {
	return &CustomerHandler{custService: custService}
}

type TopUpRequest struct {
	Amount float64 `json:"amount" binding:"required,gt=0"`
}

func (h *CustomerHandler) GetAllCustomers(c *gin.Context) {
	search := c.Query("search")
	list, err := h.custService.GetAllCustomers(search)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, list)
}

func (h *CustomerHandler) GetCustomerByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid customer ID")
		return
	}
	cust, err := h.custService.GetCustomerByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Customer not found")
		return
	}
	SuccessResponse(c, cust)
}

// CreateCustomerRequest is the allow-list of fields a client may set when registering a
// customer. deposit_balance, total_points and total_spend are intentionally absent: they are
// produced by checkout and by the top-up endpoint, never by the browser.
type CreateCustomerRequest struct {
	Name             string     `json:"name" binding:"required,max=150"`
	Phone            string     `json:"phone" binding:"required,max=30"`
	Email            string     `json:"email" binding:"omitempty,email,max=100"`
	MembershipTierID *uuid.UUID `json:"membership_tier_id"`
	Notes            string     `json:"notes" binding:"max=2000"`
}

func (h *CustomerHandler) CreateCustomer(c *gin.Context) {
	var req CreateCustomerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	cust := models.Customer{
		Name:             strings.TrimSpace(req.Name),
		Phone:            strings.TrimSpace(req.Phone),
		Email:            strings.TrimSpace(req.Email),
		MembershipTierID: req.MembershipTierID,
		Notes:            req.Notes,
	}
	if cust.Name == "" || cust.Phone == "" {
		ErrorResponse(c, http.StatusBadRequest, "Customer name and phone number are required")
		return
	}

	created, err := h.custService.CreateCustomer(&cust)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, created, "Customer registered successfully")
}

func (h *CustomerHandler) UpdateCustomer(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid customer ID")
		return
	}

	var req services.CustomerUpdateInput
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	updated, err := h.custService.UpdateCustomer(id, req)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updated, "Customer updated successfully")
}

func (h *CustomerHandler) DeleteCustomer(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid customer ID")
		return
	}
	if err := h.custService.DeleteCustomer(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Customer deleted successfully")
}

func (h *CustomerHandler) TopUpDeposit(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid customer ID")
		return
	}
	var req TopUpRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	updated, err := h.custService.TopUpDeposit(id, req.Amount)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updated, "Deposit balance topped up successfully")
}

// Membership Tiers
func (h *CustomerHandler) GetAllTiers(c *gin.Context) {
	tiers, err := h.custService.GetAllTiers()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, tiers)
}

func (h *CustomerHandler) CreateTier(c *gin.Context) {
	var tier models.MembershipTier
	if err := c.ShouldBindJSON(&tier); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	created, err := h.custService.CreateTier(&tier)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, created, "Membership tier created successfully")
}

func (h *CustomerHandler) UpdateTier(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid tier ID")
		return
	}
	var tier models.MembershipTier
	if err := c.ShouldBindJSON(&tier); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	tier.ID = id
	updated, err := h.custService.UpdateTier(&tier)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updated, "Membership tier updated successfully")
}

package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type CommissionHandler struct {
	commService services.CommissionService
}

func NewCommissionHandler(commService services.CommissionService) *CommissionHandler {
	return &CommissionHandler{commService: commService}
}

// GetMySummary implements Stylist Portal Scoped API (Row-Level Security)
func (h *CommissionHandler) GetMySummary(c *gin.Context) {
	empID, hasEmp := middleware.GetAuthEmployeeID(c)
	if !hasEmp || empID == nil {
		ErrorResponse(c, http.StatusForbidden, "Your user account is not linked to any employee record")
		return
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	summary, err := h.commService.GetMyCommissionSummary(*empID, startDate, endDate)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, summary)
}

// GetMyHistory implements Stylist Portal Scoped API (Row-Level Security)
func (h *CommissionHandler) GetMyHistory(c *gin.Context) {
	empID, hasEmp := middleware.GetAuthEmployeeID(c)
	if !hasEmp || empID == nil {
		ErrorResponse(c, http.StatusForbidden, "Your user account is not linked to any employee record")
		return
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	var isPaid *bool
	if isPaidStr := c.Query("is_paid"); isPaidStr != "" {
		val := isPaidStr == "true"
		isPaid = &val
	}

	commissions, err := h.commService.GetMyCommissions(*empID, startDate, endDate, isPaid)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, commissions)
}

// GetEmployeeCommissions is an Admin/Owner endpoint to view any employee's commissions
func (h *CommissionHandler) GetEmployeeCommissions(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid employee ID")
		return
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	var isPaid *bool
	if isPaidStr := c.Query("is_paid"); isPaidStr != "" {
		val := isPaidStr == "true"
		isPaid = &val
	}

	commissions, err := h.commService.GetEmployeeCommissions(id, startDate, endDate, isPaid)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, commissions)
}

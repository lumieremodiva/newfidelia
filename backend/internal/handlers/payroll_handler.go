package handlers

import (
	"errors"
	"net/http"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type PayrollHandler struct {
	payService services.PayrollService
}

func NewPayrollHandler(payService services.PayrollService) *PayrollHandler {
	return &PayrollHandler{payService: payService}
}

type UpdateRecordStatusRequest struct {
	Status string `json:"status" binding:"required"` // DRAFT, APPROVED, PAID
}

// GetPeriodRecords returns every payslip of one period. The payroll screen needs this to show
// the slips it has just generated (it previously called a route that did not exist).
func (h *PayrollHandler) GetPeriodRecords(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid payroll period ID")
		return
	}

	records, err := h.payService.GetPeriodRecords(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Payroll period not found")
		return
	}

	SuccessResponse(c, records)
}

// Components
func (h *PayrollHandler) GetAllComponents(c *gin.Context) {
	activeOnly := c.Query("active_only") != "false"
	list, err := h.payService.GetAllComponents(activeOnly)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, list)
}

func (h *PayrollHandler) CreateComponent(c *gin.Context) {
	var comp models.PayrollComponent
	if err := c.ShouldBindJSON(&comp); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	created, err := h.payService.CreateComponent(&comp)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, created, "Payroll component created successfully")
}

func (h *PayrollHandler) UpdateComponent(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid component ID")
		return
	}
	var comp models.PayrollComponent
	if err := c.ShouldBindJSON(&comp); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	comp.ID = id
	updated, err := h.payService.UpdateComponent(&comp)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updated, "Payroll component updated successfully")
}

func (h *PayrollHandler) DeleteComponent(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid component ID")
		return
	}
	if err := h.payService.DeleteComponent(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Payroll component deactivated successfully")
}

// Periods & Processing
func (h *PayrollHandler) GetAllPeriods(c *gin.Context) {
	list, err := h.payService.GetAllPeriods()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, list)
}

func (h *PayrollHandler) GetPeriodByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid period ID")
		return
	}
	period, err := h.payService.GetPeriodByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Payroll period not found")
		return
	}
	SuccessResponse(c, period)
}

func (h *PayrollHandler) DeletePeriod(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID periode penggajian tidak valid.")
		return
	}
	err = h.payService.DeletePeriod(id)
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		ErrorResponse(c, http.StatusNotFound, "Periode penggajian tidak ditemukan.")
	case errors.Is(err, repository.ErrPayrollPeriodNotDraft):
		ErrorResponse(c, http.StatusConflict, err.Error())
	case err != nil:
		ErrorResponse(c, http.StatusInternalServerError, "Periode penggajian gagal dihapus.")
	default:
		c.Status(http.StatusNoContent)
	}
}

func (h *PayrollHandler) GeneratePeriod(c *gin.Context) {
	userID, exists := middleware.GetAuthUserID(c)
	if !exists {
		ErrorResponse(c, http.StatusUnauthorized, "Unauthorized")
		return
	}

	var req services.GeneratePayrollRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	period, err := h.payService.GeneratePayrollPeriod(userID, req)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	CreatedResponse(c, period, "Payroll generated successfully")
}

func (h *PayrollHandler) GetRecordByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid record ID")
		return
	}
	record, err := h.payService.GetRecordByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Payroll record not found")
		return
	}
	SuccessResponse(c, record)
}

func (h *PayrollHandler) UpdateRecordStatus(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid record ID")
		return
	}
	var req UpdateRecordStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	if err := h.payService.UpdateRecordStatus(id, req.Status); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Payroll status updated successfully")
}

// GetMyPayslips implements Employee Scoped API (Row-Level Security)
func (h *PayrollHandler) GetMyPayslips(c *gin.Context) {
	empID, hasEmp := middleware.GetAuthEmployeeID(c)
	if !hasEmp || empID == nil {
		ErrorResponse(c, http.StatusForbidden, "Your user account is not linked to any employee record")
		return
	}

	slips, err := h.payService.GetMyPayslips(*empID)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, slips)
}

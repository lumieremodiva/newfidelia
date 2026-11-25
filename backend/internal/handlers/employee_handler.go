package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type EmployeeHandler struct {
	empService services.EmployeeService
}

func NewEmployeeHandler(empService services.EmployeeService) *EmployeeHandler {
	return &EmployeeHandler{empService: empService}
}

type SetDayOffRequest struct {
	EmployeeID uuid.UUID `json:"employee_id" binding:"required"`
	OffDate    string    `json:"off_date" binding:"required"` // YYYY-MM-DD
	Reason     string    `json:"reason"`                      // SCHEDULED_DAY_OFF, ANNUAL_LEAVE, SICK_LEAVE
}

func (h *EmployeeHandler) GetAllEmployees(c *gin.Context) {
	activeOnly := c.Query("active_only") != "false"
	employees, err := h.empService.GetAllEmployees(activeOnly)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, employees)
}

// StylistSummary is the lean projection used by the cashier and booking pickers. It exists so
// that GET /employees/stylists - which every authenticated account may call - cannot leak
// salary, NIK, phone, email or bank details of the staff.
type StylistSummary struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	JobTitle string    `json:"job_title"`
	IsActive bool      `json:"is_active"`
}

func (h *EmployeeHandler) GetStylists(c *gin.Context) {
	stylists, err := h.empService.GetStylistsAndAssistants()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	summaries := make([]StylistSummary, 0, len(stylists))
	for _, e := range stylists {
		summaries = append(summaries, StylistSummary{
			ID:       e.ID,
			Name:     e.Name,
			JobTitle: e.JobTitle,
			IsActive: e.IsActive,
		})
	}
	SuccessResponse(c, summaries)
}

func (h *EmployeeHandler) GetEmployeeByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid employee ID")
		return
	}
	emp, err := h.empService.GetEmployeeByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Employee not found")
		return
	}
	SuccessResponse(c, emp)
}

func (h *EmployeeHandler) CreateEmployee(c *gin.Context) {
	var emp models.Employee
	if err := c.ShouldBindJSON(&emp); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	created, err := h.empService.CreateEmployee(&emp)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, created, "Employee created successfully")
}

func (h *EmployeeHandler) UpdateEmployee(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid employee ID")
		return
	}

	var req services.EmployeeUpdateInput
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	updated, err := h.empService.UpdateEmployee(id, req)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updated, "Employee updated successfully")
}

func (h *EmployeeHandler) DeleteEmployee(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid employee ID")
		return
	}
	if err := h.empService.DeleteEmployee(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Employee deactivated successfully")
}

// Day Offs
func (h *EmployeeHandler) SetDayOff(c *gin.Context) {
	var req SetDayOffRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	var approvedBy *uuid.UUID
	if userID, exists := middleware.GetAuthUserID(c); exists {
		approvedBy = &userID
	}
	dayOff, err := h.empService.SetDayOff(req.EmployeeID, req.OffDate, req.Reason, approvedBy)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, dayOff, "Day-off scheduled successfully")
}

func (h *EmployeeHandler) DeleteDayOff(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid day-off ID")
		return
	}
	if err := h.empService.DeleteDayOff(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Day-off schedule removed")
}

func (h *EmployeeHandler) GetDayOffs(c *gin.Context) {
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	empIDStr := c.Query("employee_id")

	// Staff without a roster-management right may only read their OWN leave schedule. Without
	// this scope a cashier could list every colleague's leave and its reason.
	if !middleware.HasAnyPermission(c, "day_off:view", "day_off:manage", "attendance:view", "attendance:manage") {
		ownEmployeeID, hasOwn := middleware.GetAuthEmployeeID(c)
		if !hasOwn || ownEmployeeID == nil {
			ErrorResponse(c, http.StatusForbidden, "Your user account is not linked to any employee record")
			return
		}
		empIDStr = ownEmployeeID.String()
	}

	if empIDStr != "" {
		empID, err := uuid.Parse(empIDStr)
		if err != nil {
			// Fail closed: an unparsable filter used to fall through and return EVERY
			// employee's leave schedule instead of an error.
			ErrorResponse(c, http.StatusBadRequest, "Invalid employee_id filter")
			return
		}
		list, err := h.empService.GetEmployeeDayOffs(empID, startDate, endDate)
		if err != nil {
			ErrorResponse(c, http.StatusInternalServerError, err.Error())
			return
		}
		SuccessResponse(c, list)
		return
	}

	list, err := h.empService.GetAllDayOffs(startDate, endDate)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, list)
}

package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type AppointmentHandler struct {
	appService services.AppointmentService
}

func NewAppointmentHandler(appService services.AppointmentService) *AppointmentHandler {
	return &AppointmentHandler{appService: appService}
}

type UpdateAppointmentStatusRequest struct {
	Status string `json:"status" binding:"required"`
}

func (h *AppointmentHandler) ListAppointments(c *gin.Context) {
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	// `date=YYYY-MM-DD` is the single-day shorthand the booking calendar sends.
	if singleDate := c.Query("date"); singleDate != "" && startDate == "" && endDate == "" {
		startDate = singleDate
		endDate = singleDate
	}
	status := c.Query("status")

	var stylistID *uuid.UUID
	if sid := c.Query("stylist_id"); sid != "" {
		parsed, err := uuid.Parse(sid)
		if err != nil {
			ErrorResponse(c, http.StatusBadRequest, "Invalid stylist_id filter")
			return
		}
		stylistID = &parsed
	}

	list, err := h.appService.ListAppointments(startDate, endDate, status, stylistID)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, list)
}

// GetMySchedule implements Stylist Portal Scoped API (Row-Level Security)
func (h *AppointmentHandler) GetMySchedule(c *gin.Context) {
	empID, hasEmp := middleware.GetAuthEmployeeID(c)
	if !hasEmp || empID == nil {
		ErrorResponse(c, http.StatusForbidden, "Your user account is not linked to any employee record")
		return
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	status := c.Query("status")

	list, err := h.appService.ListAppointments(startDate, endDate, status, empID)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, list)
}

func (h *AppointmentHandler) GetAppointmentByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid appointment ID")
		return
	}
	app, err := h.appService.GetAppointmentByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Appointment not found")
		return
	}
	SuccessResponse(c, app)
}

func (h *AppointmentHandler) CreateAppointment(c *gin.Context) {
	var input services.CreateAppointmentInput
	if err := c.ShouldBindJSON(&input); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	created, err := h.appService.CreateAppointment(input)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	CreatedResponse(c, created, "Appointment created successfully")
}

func (h *AppointmentHandler) UpdateAppointment(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid appointment ID")
		return
	}

	var input services.CreateAppointmentInput
	if err := c.ShouldBindJSON(&input); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	updated, err := h.appService.UpdateAppointment(id, input)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	SuccessResponse(c, updated, "Appointment updated successfully")
}

func (h *AppointmentHandler) UpdateStatus(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid appointment ID")
		return
	}

	var req UpdateAppointmentStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	updated, err := h.appService.UpdateStatus(id, req.Status)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	SuccessResponse(c, updated, "Appointment status updated")
}

func (h *AppointmentHandler) DeleteAppointment(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid appointment ID")
		return
	}
	if err := h.appService.DeleteAppointment(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Appointment deleted successfully")
}

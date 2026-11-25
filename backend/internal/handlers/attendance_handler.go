package handlers

import (
	"errors"
	"fmt"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/fidelia/pos-backend/internal/config"
	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/fidelia/pos-backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// photoLinkTTL is how long a signed attendance-photo URL stays valid.
const photoLinkTTL = 30 * time.Minute

type AttendanceHandler struct {
	attService services.AttendanceService
	cfg        *config.Config
}

func NewAttendanceHandler(attService services.AttendanceService, cfg *config.Config) *AttendanceHandler {
	return &AttendanceHandler{attService: attService, cfg: cfg}
}

// signAttendancePhotos replaces the stored "/uploads/..." paths with short-lived signed URLs.
// The static /uploads route is gone, so an unsigned path is no longer downloadable.
func (h *AttendanceHandler) signAttendancePhotos(list []models.Attendance) {
	if h.cfg == nil {
		return
	}
	for i := range list {
		list[i].ClockInPhotoURL = utils.SignPhotoURL(h.cfg.JWTSecret, list[i].ClockInPhotoURL, photoLinkTTL)
		list[i].ClockOutPhotoURL = utils.SignPhotoURL(h.cfg.JWTSecret, list[i].ClockOutPhotoURL, photoLinkTTL)
	}
}

func (h *AttendanceHandler) signOne(att *models.Attendance) {
	if att == nil {
		return
	}
	list := []models.Attendance{*att}
	h.signAttendancePhotos(list)
	*att = list[0]
}

// ServePhoto serves a watermarked attendance photo for a valid signed URL.
//
// It is intentionally NOT behind the JWT middleware: an <img> tag cannot send an
// Authorization header. Authorization comes from the HMAC signature + expiry instead, so a
// photo is only reachable by someone who received the link from the authenticated API.
func (h *AttendanceHandler) ServePhoto(c *gin.Context) {
	if h.cfg == nil {
		c.Status(http.StatusNotFound)
		return
	}

	fileName, err := utils.VerifyPhotoSignature(
		h.cfg.JWTSecret,
		c.Query("f"),
		c.Query("e"),
		c.Query("s"),
	)
	if err != nil {
		// Same response for "bad signature" and "expired": do not help an attacker probe.
		c.JSON(http.StatusForbidden, gin.H{"success": false, "error": "invalid or expired photo link"})
		return
	}

	filePath := filepath.Join(h.cfg.AttDir, fileName)
	if info, statErr := os.Stat(filePath); statErr != nil || info.IsDir() {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "error": "photo not found"})
		return
	}

	c.Header("Cache-Control", "private, max-age=300")
	c.Header("Content-Disposition", "inline")
	c.Header("X-Content-Type-Options", "nosniff")
	c.File(filePath)
}

// resolveAttendanceEmployee decides whose attendance is being recorded.
//
// The employee linked to the token always wins, UNLESS the caller is allowed to manage other
// people's attendance (attendance:view / attendance:manage). Without that restriction any
// cashier could post employee_id=<someone else> and forge a colleague's clock-in - complete
// with a watermark showing the victim's name.
func resolveAttendanceEmployee(c *gin.Context) *uuid.UUID {
	ownID, hasOwn := middleware.GetAuthEmployeeID(c)

	requestedEmployeeID := c.PostForm("employee_id")
	if requestedEmployeeID == "" {
		if hasOwn && ownID != nil {
			return ownID
		}
		return nil
	}

	parsed, err := uuid.Parse(requestedEmployeeID)
	if err != nil {
		return nil
	}

	// Recording attendance for a different employee requires the attendance management right.
	if hasOwn && ownID != nil && *ownID == parsed {
		return ownID
	}
	if middleware.HasAnyPermission(c, "attendance:view", "attendance:manage") {
		return &parsed
	}
	if hasOwn && ownID != nil {
		return ownID
	}
	return nil
}

func (h *AttendanceHandler) ClockIn(c *gin.Context) {
	empID := resolveAttendanceEmployee(c)
	if empID == nil {
		ErrorResponse(c, http.StatusForbidden,
			"Your user account is not linked to any employee record, and you are not allowed to record attendance for another employee")
		return
	}

	// Read multipart photo file
	fileHeader, err := c.FormFile("photo")
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Live camera stream photo is strictly required: 'photo' field missing")
		return
	}

	if err := validateAttendancePhotoSize(h, fileHeader); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Failed to read uploaded photo: "+err.Error())
		return
	}
	defer file.Close()

	notes := c.PostForm("notes")

	att, err := h.attService.ClockIn(*empID, file, notes)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	h.signOne(att)
	SuccessResponse(c, att, "Clock-in recorded successfully")
}

func (h *AttendanceHandler) ClockOut(c *gin.Context) {
	empID := resolveAttendanceEmployee(c)
	if empID == nil {
		ErrorResponse(c, http.StatusForbidden,
			"Your user account is not linked to any employee record, and you are not allowed to record attendance for another employee")
		return
	}

	fileHeader, err := c.FormFile("photo")
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Live camera stream photo is strictly required: 'photo' field missing")
		return
	}

	if err := validateAttendancePhotoSize(h, fileHeader); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Failed to read uploaded photo: "+err.Error())
		return
	}
	defer file.Close()

	notes := c.PostForm("notes")

	att, err := h.attService.ClockOut(*empID, file, notes)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	h.signOne(att)
	SuccessResponse(c, att, "Clock-out recorded successfully")
}

// validateAttendancePhotoSize enforces MAX_UPLOAD_SIZE_MB, which used to be read from the
// environment but never applied to the actual upload.
func validateAttendancePhotoSize(h *AttendanceHandler, fileHeader *multipart.FileHeader) error {
	maxBytes := h.attService.MaxUploadBytes()
	if maxBytes <= 0 {
		return nil
	}
	if fileHeader.Size <= 0 {
		return errors.New("uploaded photo is empty")
	}
	if fileHeader.Size > maxBytes {
		return fmt.Errorf("photo is too large: %.1f MB (maximum %d MB)",
			float64(fileHeader.Size)/(1024*1024), maxBytes/(1024*1024))
	}
	return nil
}

// GetMyHistory implements Stylist Portal Scoped API (Row-Level Security)
func (h *AttendanceHandler) GetMyHistory(c *gin.Context) {
	empID, hasEmp := middleware.GetAuthEmployeeID(c)
	if !hasEmp || empID == nil {
		ErrorResponse(c, http.StatusForbidden, "Your user account is not linked to any employee record")
		return
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	history, err := h.attService.GetMyAttendanceHistory(*empID, startDate, endDate)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	h.signAttendancePhotos(history)
	SuccessResponse(c, history)
}

func (h *AttendanceHandler) GetDailySummary(c *gin.Context) {
	date := c.Query("date")
	list, err := h.attService.GetDailyAttendanceSummary(date)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	h.signAttendancePhotos(list)
	SuccessResponse(c, list)
}

func (h *AttendanceHandler) GetAllAttendances(c *gin.Context) {
	var empID *uuid.UUID
	empIDStr := c.Query("employee_id")
	if empIDStr != "" {
		parsed, err := uuid.Parse(empIDStr)
		if err != nil {
			ErrorResponse(c, http.StatusBadRequest, "Invalid employee_id filter")
			return
		}
		empID = &parsed
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	// `date=YYYY-MM-DD` is accepted as a shorthand for a single-day filter. The UI sent this
	// parameter while the handler only understood start_date/end_date, so the filter was
	// silently ignored and the whole history came back.
	if singleDate := c.Query("date"); singleDate != "" && startDate == "" && endDate == "" {
		startDate = singleDate
		endDate = singleDate
	}
	status := c.Query("status")

	list, err := h.attService.GetAllAttendances(empID, startDate, endDate, status)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	h.signAttendancePhotos(list)
	SuccessResponse(c, list)
}

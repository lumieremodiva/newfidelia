package services

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/config"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/fidelia/pos-backend/internal/utils"
	"github.com/google/uuid"
)

// LateCutoffHour/LateCutoffMinute define the single lateness boundary (09:30 WIB) shared by
// the attendance status and the payroll late-day counter.
const (
	LateCutoffHour   = 9
	LateCutoffMinute = 30
)

type AttendanceService interface {
	ClockIn(employeeID uuid.UUID, photoReader io.Reader, notes string) (*models.Attendance, error)
	ClockOut(employeeID uuid.UUID, photoReader io.Reader, notes string) (*models.Attendance, error)
	GetMyAttendanceHistory(employeeID uuid.UUID, startDate, endDate string) ([]models.Attendance, error)
	GetDailyAttendanceSummary(date string) ([]models.Attendance, error)
	GetAllAttendances(employeeID *uuid.UUID, startDate, endDate, status string) ([]models.Attendance, error)
	// MaxUploadBytes exposes MAX_UPLOAD_SIZE_MB so the handler can reject oversized photos
	// before they are read or decoded.
	MaxUploadBytes() int64
}

type attendanceService struct {
	attRepo repository.AttendanceRepository
	empRepo repository.EmployeeRepository
	cfg     *config.Config
}

func NewAttendanceService(attRepo repository.AttendanceRepository, empRepo repository.EmployeeRepository, cfg *config.Config) AttendanceService {
	return &attendanceService{
		attRepo: attRepo,
		empRepo: empRepo,
		cfg:     cfg,
	}
}

func (s *attendanceService) ClockIn(employeeID uuid.UUID, photoReader io.Reader, notes string) (*models.Attendance, error) {
	if photoReader == nil {
		return nil, errors.New("live camera photo is strictly required for attendance")
	}

	emp, err := s.empRepo.FindByID(employeeID)
	if err != nil {
		return nil, fmt.Errorf("employee not found: %w", err)
	}

	serverNow := time.Now()
	todayDate := timeutil.DateKey(serverNow)

	// Check if today is scheduled Day-Off
	isOff, dayOff, err := s.empRepo.IsDayOff(employeeID, todayDate)
	if err != nil {
		return nil, err
	}
	if isOff {
		return nil, fmt.Errorf("today (%s) is your scheduled day off (%s), clock-in is not required", todayDate, dayOff.Reason)
	}

	// Check if already clocked in today
	existing, err := s.attRepo.FindByEmployeeAndDate(employeeID, todayDate)
	if err == nil && existing != nil && existing.ClockInAt != nil {
		return nil, errors.New("you have already clocked in today")
	}

	// Create unique photo file path. The name is a crypto-random token, never a predictable
	// employee id + timestamp: attendance photos are biometric data and must not be
	// enumerable from the /uploads path.
	photoFileName := fmt.Sprintf("att_clockin_%s.jpg", utils.RandomFileToken())
	relativeURL := "/uploads/attendances/" + photoFileName
	destPath := filepath.Join(s.cfg.AttDir, photoFileName)

	// Ensure upload directory exists
	if err := os.MkdirAll(s.cfg.AttDir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create attendance upload folder: %w", err)
	}

	// Stamp watermark and save
	if err := utils.ProcessAndWatermarkImage(photoReader, destPath, emp.Name, "CLOCK IN", serverNow); err != nil {
		return nil, fmt.Errorf("photo processing and watermarking failed: %w", err)
	}

	// Calculate status. The cutoff is shared with the payroll engine so a "LATE" attendance and
	// the late penalty always agree (the two used to use 09:15 and 09:30 respectively).
	timeWIB := serverNow.In(timeutil.Zone)
	status := "PRESENT"
	if timeWIB.Hour() > LateCutoffHour || (timeWIB.Hour() == LateCutoffHour && timeWIB.Minute() > LateCutoffMinute) {
		status = "LATE"
	}

	if existing != nil {
		// Update existing attendance record
		existing.ClockInAt = &serverNow
		existing.ClockInPhotoURL = relativeURL
		existing.ClockInNotes = notes
		existing.Status = status
		if err := s.attRepo.Update(existing); err != nil {
			// Do not leave the freshly written photo behind when the row
			// could not be saved.
			_ = os.Remove(destPath)
			return nil, err
		}
		return existing, nil
	}

	att := &models.Attendance{
		EmployeeID:      employeeID,
		AttendanceDate:  todayDate,
		ClockInAt:       &serverNow,
		ClockInPhotoURL: relativeURL,
		ClockInNotes:    notes,
		Status:          status,
	}

	if err := s.attRepo.Create(att); err != nil {
		// The unique index ux_attendance_employee_date is the real guard against a
		// double clock-in race: two concurrent requests can both pass the
		// FindByEmployeeAndDate check above, but only one insert survives. Surface
		// the constraint violation as the same friendly message as the pre-check.
		// (String match on SQLSTATE 23505: AutoMigrate names the index
		// ux_attendance_employee_date, the reference DDL in
		// migrations/000001_init_schema.sql names it unique_emp_attendance_date,
		// so accept either.)
		msg := err.Error()
		if strings.Contains(msg, "23505") &&
			(strings.Contains(msg, "ux_attendance_employee_date") || strings.Contains(msg, "unique_emp_attendance_date")) {
			// The insert lost the race: remove the photo that was written
			// for a row that will never exist.
			_ = os.Remove(destPath)
			return nil, errors.New("you have already clocked in today")
		}
		// Any other insert failure also leaves an orphaned photo behind.
		_ = os.Remove(destPath)
		return nil, err
	}

	return s.attRepo.FindByID(att.ID)
}

func (s *attendanceService) ClockOut(employeeID uuid.UUID, photoReader io.Reader, notes string) (*models.Attendance, error) {
	if photoReader == nil {
		return nil, errors.New("live camera photo is strictly required for attendance")
	}

	emp, err := s.empRepo.FindByID(employeeID)
	if err != nil {
		return nil, fmt.Errorf("employee not found: %w", err)
	}

	serverNow := time.Now()
	todayDate := timeutil.DateKey(serverNow)

	att, err := s.attRepo.FindByEmployeeAndDate(employeeID, todayDate)
	if err != nil || att == nil || att.ClockInAt == nil {
		return nil, errors.New("cannot clock out: no clock-in record found for today")
	}

	if att.ClockOutAt != nil {
		return nil, errors.New("you have already clocked out today")
	}

	// Create unique photo file path (crypto-random, see ClockIn)
	photoFileName := fmt.Sprintf("att_clockout_%s.jpg", utils.RandomFileToken())
	relativeURL := "/uploads/attendances/" + photoFileName
	destPath := filepath.Join(s.cfg.AttDir, photoFileName)

	if err := os.MkdirAll(s.cfg.AttDir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create attendance upload folder: %w", err)
	}

	// Stamp watermark and save
	if err := utils.ProcessAndWatermarkImage(photoReader, destPath, emp.Name, "CLOCK OUT", serverNow); err != nil {
		return nil, fmt.Errorf("photo processing and watermarking failed: %w", err)
	}

	// Calculate work duration in minutes
	duration := int(serverNow.Sub(*att.ClockInAt).Minutes())
	if duration < 0 {
		duration = 0
	}

	att.ClockOutAt = &serverNow
	att.ClockOutPhotoURL = relativeURL
	att.ClockOutNotes = notes
	att.WorkDurationMinutes = duration

	if err := s.attRepo.Update(att); err != nil {
		// Do not leave the freshly written photo behind when the row
		// could not be saved.
		_ = os.Remove(destPath)
		return nil, err
	}

	return s.attRepo.FindByID(att.ID)
}

func (s *attendanceService) GetMyAttendanceHistory(employeeID uuid.UUID, startDate, endDate string) ([]models.Attendance, error) {
	return s.attRepo.FindHistoryByEmployee(employeeID, startDate, endDate)
}

func (s *attendanceService) GetDailyAttendanceSummary(date string) ([]models.Attendance, error) {
	if date == "" {
		date = timeutil.TodayKey()
	}
	return s.attRepo.FindDailyAttendance(date)
}

func (s *attendanceService) GetAllAttendances(employeeID *uuid.UUID, startDate, endDate, status string) ([]models.Attendance, error) {
	return s.attRepo.FindAllWithFilters(employeeID, startDate, endDate, status)
}

func (s *attendanceService) MaxUploadBytes() int64 {
	if s.cfg == nil || s.cfg.MaxUploadMB <= 0 {
		return 0
	}
	return s.cfg.MaxUploadMB * 1024 * 1024
}

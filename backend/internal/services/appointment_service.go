package services

import (
	"errors"
	"fmt"
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
)

type CreateAppointmentInput struct {
	CustomerID uuid.UUID `json:"customer_id"`
	StylistID  uuid.UUID `json:"stylist_id"`
	ServiceID  uuid.UUID `json:"service_id"`
	StartTime  time.Time `json:"start_time"`
	Notes      string    `json:"notes"`
}

type AppointmentService interface {
	CreateAppointment(input CreateAppointmentInput) (*models.Appointment, error)
	UpdateAppointment(id uuid.UUID, input CreateAppointmentInput) (*models.Appointment, error)
	UpdateStatus(id uuid.UUID, status string) (*models.Appointment, error)
	GetAppointmentByID(id uuid.UUID) (*models.Appointment, error)
	ListAppointments(startDate, endDate, status string, stylistID *uuid.UUID) ([]models.Appointment, error)
	DeleteAppointment(id uuid.UUID) error
}

type appointmentService struct {
	appRepo  repository.AppointmentRepository
	srvRepo  repository.ServiceRepository
	custRepo repository.CustomerRepository
	empRepo  repository.EmployeeRepository
}

func NewAppointmentService(
	appRepo repository.AppointmentRepository,
	srvRepo repository.ServiceRepository,
	custRepo repository.CustomerRepository,
	empRepo repository.EmployeeRepository,
) AppointmentService {
	return &appointmentService{
		appRepo:  appRepo,
		srvRepo:  srvRepo,
		custRepo: custRepo,
		empRepo:  empRepo,
	}
}

func (s *appointmentService) CreateAppointment(input CreateAppointmentInput) (*models.Appointment, error) {
	// 1. Fetch Service to calculate end time
	srv, err := s.srvRepo.FindByID(input.ServiceID)
	if err != nil {
		return nil, fmt.Errorf("service not found: %w", err)
	}

	duration := srv.DurationMinutes
	if duration <= 0 {
		duration = 30
	}
	endTime := input.StartTime.Add(time.Duration(duration) * time.Minute)

	// 2. Check Stylist Day Off
	dateStr := input.StartTime.Format("2006-01-02")
	isOff, dayOff, err := s.empRepo.IsDayOff(input.StylistID, dateStr)
	if err != nil {
		return nil, err
	}
	if isOff {
		return nil, fmt.Errorf("stylist is scheduled off on %s (%s)", dateStr, dayOff.Reason)
	}

	// 3. Double Booking Conflict Prevention
	hasConflict, err := s.appRepo.FindStylistScheduleConflict(input.StylistID, input.StartTime, endTime, nil)
	if err != nil {
		return nil, err
	}
	if hasConflict {
		return nil, errors.New("stylist already has a scheduled appointment during this time window")
	}

	app := &models.Appointment{
		CustomerID: input.CustomerID,
		StylistID:  input.StylistID,
		ServiceID:  input.ServiceID,
		StartTime:  input.StartTime,
		EndTime:    endTime,
		Status:     "PENDING",
		Notes:      input.Notes,
	}

	if err := s.appRepo.Create(app); err != nil {
		return nil, err
	}

	return s.appRepo.FindByID(app.ID)
}

func (s *appointmentService) UpdateAppointment(id uuid.UUID, input CreateAppointmentInput) (*models.Appointment, error) {
	app, err := s.appRepo.FindByID(id)
	if err != nil {
		return nil, errors.New("appointment not found")
	}

	srv, err := s.srvRepo.FindByID(input.ServiceID)
	if err != nil {
		return nil, fmt.Errorf("service not found: %w", err)
	}

	endTime := input.StartTime.Add(time.Duration(srv.DurationMinutes) * time.Minute)

	// Check conflict excluding current appointment
	hasConflict, err := s.appRepo.FindStylistScheduleConflict(input.StylistID, input.StartTime, endTime, &id)
	if err != nil {
		return nil, err
	}
	if hasConflict {
		return nil, errors.New("stylist already has another appointment during this time window")
	}

	app.CustomerID = input.CustomerID
	app.StylistID = input.StylistID
	app.ServiceID = input.ServiceID
	app.StartTime = input.StartTime
	app.EndTime = endTime
	app.Notes = input.Notes

	if err := s.appRepo.Update(app); err != nil {
		return nil, err
	}

	return s.appRepo.FindByID(id)
}

func (s *appointmentService) UpdateStatus(id uuid.UUID, status string) (*models.Appointment, error) {
	validStatuses := map[string]bool{
		"PENDING": true, "CONFIRMED": true, "IN_PROGRESS": true,
		"COMPLETED": true, "CANCELLED": true, "NO_SHOW": true,
	}
	if !validStatuses[status] {
		return nil, fmt.Errorf("invalid appointment status: %s", status)
	}

	if err := s.appRepo.UpdateStatus(id, status); err != nil {
		return nil, err
	}

	return s.appRepo.FindByID(id)
}

func (s *appointmentService) GetAppointmentByID(id uuid.UUID) (*models.Appointment, error) {
	return s.appRepo.FindByID(id)
}

func (s *appointmentService) ListAppointments(startDate, endDate, status string, stylistID *uuid.UUID) ([]models.Appointment, error) {
	return s.appRepo.FindAll(startDate, endDate, status, stylistID)
}

func (s *appointmentService) DeleteAppointment(id uuid.UUID) error {
	return s.appRepo.Delete(id)
}

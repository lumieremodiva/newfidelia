package repository

import (
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type AppointmentRepository interface {
	Create(app *models.Appointment) error
	Update(app *models.Appointment) error
	Delete(id uuid.UUID) error
	FindByID(id uuid.UUID) (*models.Appointment, error)
	FindAll(startDate, endDate, status string, stylistID *uuid.UUID) ([]models.Appointment, error)
	FindStylistScheduleConflict(stylistID uuid.UUID, startTime, endTime time.Time, excludeID *uuid.UUID) (bool, error)
	UpdateStatus(id uuid.UUID, status string) error
}

type appointmentRepository struct {
	db *gorm.DB
}

func NewAppointmentRepository(db *gorm.DB) AppointmentRepository {
	return &appointmentRepository{db: db}
}

func (r *appointmentRepository) Create(app *models.Appointment) error {
	return r.db.Create(app).Error
}

func (r *appointmentRepository) Update(app *models.Appointment) error {
	return r.db.Save(app).Error
}

func (r *appointmentRepository) Delete(id uuid.UUID) error {
	return r.db.Delete(&models.Appointment{}, "id = ?", id).Error
}

func (r *appointmentRepository) FindByID(id uuid.UUID) (*models.Appointment, error) {
	var app models.Appointment
	err := r.db.Preload("Customer").Preload("Stylist").Preload("Service").Where("id = ?", id).First(&app).Error
	if err != nil {
		return nil, err
	}
	return &app, nil
}

func (r *appointmentRepository) FindAll(startDate, endDate, status string, stylistID *uuid.UUID) ([]models.Appointment, error) {
	var list []models.Appointment
	query := r.db.Preload("Customer").Preload("Stylist").Preload("Service")

	if startDate != "" && endDate != "" {
		if start, end, ok := timeutil.DayRange(startDate, endDate); ok {
			query = query.Where("start_time >= ? AND start_time < ?", start, end)
		}
	}
	if status != "" {
		query = query.Where("status = ?", status)
	}
	if stylistID != nil && *stylistID != uuid.Nil {
		query = query.Where("stylist_id = ?", *stylistID)
	}

	err := query.Order("start_time ASC").Find(&list).Error
	return list, err
}

// FindStylistScheduleConflict checks if a stylist already has a non-cancelled booking overlapping the given time range
func (r *appointmentRepository) FindStylistScheduleConflict(stylistID uuid.UUID, startTime, endTime time.Time, excludeID *uuid.UUID) (bool, error) {
	var count int64
	query := r.db.Model(&models.Appointment{}).
		Where("stylist_id = ? AND status NOT IN ('CANCELLED', 'NO_SHOW')", stylistID).
		Where("start_time < ? AND end_time > ?", endTime, startTime)

	if excludeID != nil && *excludeID != uuid.Nil {
		query = query.Where("id != ?", *excludeID)
	}

	if err := query.Count(&count).Error; err != nil {
		return false, err
	}

	return count > 0, nil
}

func (r *appointmentRepository) UpdateStatus(id uuid.UUID, status string) error {
	return r.db.Model(&models.Appointment{}).Where("id = ?", id).Update("status", status).Error
}

package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type AttendanceRepository interface {
	Create(att *models.Attendance) error
	Update(att *models.Attendance) error
	FindByID(id uuid.UUID) (*models.Attendance, error)
	FindByEmployeeAndDate(employeeID uuid.UUID, date string) (*models.Attendance, error)
	FindHistoryByEmployee(employeeID uuid.UUID, startDate, endDate string) ([]models.Attendance, error)
	FindDailyAttendance(date string) ([]models.Attendance, error)
	FindAllWithFilters(employeeID *uuid.UUID, startDate, endDate, status string) ([]models.Attendance, error)
}

type attendanceRepository struct {
	db *gorm.DB
}

func NewAttendanceRepository(db *gorm.DB) AttendanceRepository {
	return &attendanceRepository{db: db}
}

func (r *attendanceRepository) Create(att *models.Attendance) error {
	return r.db.Create(att).Error
}

func (r *attendanceRepository) Update(att *models.Attendance) error {
	return r.db.Save(att).Error
}

func (r *attendanceRepository) FindByID(id uuid.UUID) (*models.Attendance, error) {
	var att models.Attendance
	err := r.db.Preload("Employee").Where("id = ?", id).First(&att).Error
	if err != nil {
		return nil, err
	}
	return &att, nil
}

func (r *attendanceRepository) FindByEmployeeAndDate(employeeID uuid.UUID, date string) (*models.Attendance, error) {
	var att models.Attendance
	err := r.db.Preload("Employee").Where("employee_id = ? AND attendance_date = ?", employeeID, date).First(&att).Error
	if err != nil {
		return nil, err
	}
	return &att, nil
}

func (r *attendanceRepository) FindHistoryByEmployee(employeeID uuid.UUID, startDate, endDate string) ([]models.Attendance, error) {
	var list []models.Attendance
	query := r.db.Preload("Employee").Where("employee_id = ?", employeeID)
	if startDate != "" && endDate != "" {
		query = query.Where("attendance_date BETWEEN ? AND ?", startDate, endDate)
	}
	err := query.Order("attendance_date DESC").Find(&list).Error
	return list, err
}

func (r *attendanceRepository) FindDailyAttendance(date string) ([]models.Attendance, error) {
	var list []models.Attendance
	err := r.db.Preload("Employee").Where("attendance_date = ?", date).Order("created_at ASC").Find(&list).Error
	return list, err
}

func (r *attendanceRepository) FindAllWithFilters(employeeID *uuid.UUID, startDate, endDate, status string) ([]models.Attendance, error) {
	var list []models.Attendance
	query := r.db.Preload("Employee")
	if employeeID != nil && *employeeID != uuid.Nil {
		query = query.Where("employee_id = ?", *employeeID)
	}
	if startDate != "" && endDate != "" {
		query = query.Where("attendance_date BETWEEN ? AND ?", startDate, endDate)
	}
	if status != "" {
		query = query.Where("status = ?", status)
	}
	err := query.Order("attendance_date DESC, created_at DESC").Find(&list).Error
	return list, err
}

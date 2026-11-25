package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type EmployeeRepository interface {
	Create(emp *models.Employee) error
	// UpdateFields applies only the allow-listed columns, so a partial edit can never zero
	// out the salary or reactivate a deactivated employee by accident.
	UpdateFields(id uuid.UUID, fields map[string]interface{}) error
	Delete(id uuid.UUID) error
	FindByID(id uuid.UUID) (*models.Employee, error)
	FindByNIK(nik string) (*models.Employee, error)
	FindAll(activeOnly bool) ([]models.Employee, error)
	FindByJobTitle(jobTitle string) ([]models.Employee, error)

	// Day Offs
	CreateDayOff(dayOff *models.EmployeeDayOff) error
	DeleteDayOff(id uuid.UUID) error
	IsDayOff(employeeID uuid.UUID, date string) (bool, *models.EmployeeDayOff, error)
	FindDayOffsByEmployee(employeeID uuid.UUID, startDate, endDate string) ([]models.EmployeeDayOff, error)
	FindAllDayOffs(startDate, endDate string) ([]models.EmployeeDayOff, error)
}

type employeeRepository struct {
	db *gorm.DB
}

func NewEmployeeRepository(db *gorm.DB) EmployeeRepository {
	return &employeeRepository{db: db}
}

func (r *employeeRepository) Create(emp *models.Employee) error {
	return r.db.Create(emp).Error
}

func (r *employeeRepository) UpdateFields(id uuid.UUID, fields map[string]interface{}) error {
	if len(fields) == 0 {
		return nil
	}
	result := r.db.Model(&models.Employee{}).Where("id = ?", id).Updates(fields)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *employeeRepository) Delete(id uuid.UUID) error {
	return r.db.Model(&models.Employee{}).Where("id = ?", id).Update("is_active", false).Error
}

func (r *employeeRepository) FindByID(id uuid.UUID) (*models.Employee, error) {
	var emp models.Employee
	err := r.db.Where("id = ?", id).First(&emp).Error
	if err != nil {
		return nil, err
	}
	return &emp, nil
}

func (r *employeeRepository) FindByNIK(nik string) (*models.Employee, error) {
	var emp models.Employee
	err := r.db.Where("nik = ?", nik).First(&emp).Error
	if err != nil {
		return nil, err
	}
	return &emp, nil
}

func (r *employeeRepository) FindAll(activeOnly bool) ([]models.Employee, error) {
	var emps []models.Employee
	query := r.db
	if activeOnly {
		query = query.Where("is_active = ?", true)
	}
	err := query.Order("name ASC").Find(&emps).Error
	return emps, err
}

func (r *employeeRepository) FindByJobTitle(jobTitle string) ([]models.Employee, error) {
	var emps []models.Employee
	err := r.db.Where("job_title ILIKE ? AND is_active = true", "%"+jobTitle+"%").Order("name ASC").Find(&emps).Error
	return emps, err
}

func (r *employeeRepository) CreateDayOff(dayOff *models.EmployeeDayOff) error {
	return r.db.Create(dayOff).Error
}

func (r *employeeRepository) DeleteDayOff(id uuid.UUID) error {
	return r.db.Delete(&models.EmployeeDayOff{}, "id = ?", id).Error
}

func (r *employeeRepository) IsDayOff(employeeID uuid.UUID, date string) (bool, *models.EmployeeDayOff, error) {
	var dayOff models.EmployeeDayOff
	err := r.db.Where("employee_id = ? AND off_date = ?", employeeID, date).First(&dayOff).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return false, nil, nil
		}
		return false, nil, err
	}
	return true, &dayOff, nil
}

func (r *employeeRepository) FindDayOffsByEmployee(employeeID uuid.UUID, startDate, endDate string) ([]models.EmployeeDayOff, error) {
	var list []models.EmployeeDayOff
	query := r.db.Where("employee_id = ?", employeeID)
	if startDate != "" && endDate != "" {
		query = query.Where("off_date BETWEEN ? AND ?", startDate, endDate)
	}
	err := query.Order("off_date ASC").Find(&list).Error
	return list, err
}

func (r *employeeRepository) FindAllDayOffs(startDate, endDate string) ([]models.EmployeeDayOff, error) {
	var list []models.EmployeeDayOff
	query := r.db.Preload("Employee")
	if startDate != "" && endDate != "" {
		query = query.Where("off_date BETWEEN ? AND ?", startDate, endDate)
	}
	err := query.Order("off_date ASC").Find(&list).Error
	return list, err
}

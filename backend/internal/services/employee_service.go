package services

import (
	"errors"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type EmployeeService interface {
	GetAllEmployees(activeOnly bool) ([]models.Employee, error)
	GetEmployeeByID(id uuid.UUID) (*models.Employee, error)
	GetStylistsAndAssistants() ([]models.Employee, error)
	CreateEmployee(emp *models.Employee) (*models.Employee, error)
	UpdateEmployee(id uuid.UUID, input EmployeeUpdateInput) (*models.Employee, error)
	DeleteEmployee(id uuid.UUID) error

	// Day Offs
	SetDayOff(employeeID uuid.UUID, offDate, reason string, approvedBy *uuid.UUID) (*models.EmployeeDayOff, error)
	DeleteDayOff(id uuid.UUID) error
	GetEmployeeDayOffs(employeeID uuid.UUID, startDate, endDate string) ([]models.EmployeeDayOff, error)
	GetAllDayOffs(startDate, endDate string) ([]models.EmployeeDayOff, error)
}

// EmployeeUpdateInput is the allow-list for editing an employee master record.
type EmployeeUpdateInput struct {
	NIK        *string  `json:"nik"`
	Name       *string  `json:"name"`
	Phone      *string  `json:"phone"`
	Email      *string  `json:"email"`
	JobTitle   *string  `json:"job_title"`
	BaseSalary *float64 `json:"base_salary"`
	IsActive   *bool    `json:"is_active"`
	JoinedDate *string  `json:"joined_date"`
}

func (in EmployeeUpdateInput) fields() map[string]interface{} {
	fields := make(map[string]interface{}, 8)
	if in.NIK != nil {
		fields["nik"] = strings.TrimSpace(*in.NIK)
	}
	if in.Name != nil {
		fields["name"] = strings.TrimSpace(*in.Name)
	}
	if in.Phone != nil {
		fields["phone"] = strings.TrimSpace(*in.Phone)
	}
	if in.Email != nil {
		fields["email"] = strings.TrimSpace(*in.Email)
	}
	if in.JobTitle != nil {
		fields["job_title"] = strings.TrimSpace(*in.JobTitle)
	}
	if in.BaseSalary != nil {
		fields["base_salary"] = *in.BaseSalary
	}
	if in.IsActive != nil {
		fields["is_active"] = *in.IsActive
	}
	if in.JoinedDate != nil {
		fields["joined_date"] = strings.TrimSpace(*in.JoinedDate)
	}
	return fields
}

type employeeService struct {
	empRepo repository.EmployeeRepository
}

func NewEmployeeService(empRepo repository.EmployeeRepository) EmployeeService {
	return &employeeService{empRepo: empRepo}
}

func (s *employeeService) GetAllEmployees(activeOnly bool) ([]models.Employee, error) {
	return s.empRepo.FindAll(activeOnly)
}

func (s *employeeService) GetEmployeeByID(id uuid.UUID) (*models.Employee, error) {
	return s.empRepo.FindByID(id)
}

func (s *employeeService) GetStylistsAndAssistants() ([]models.Employee, error) {
	all, err := s.empRepo.FindAll(true)
	if err != nil {
		return nil, err
	}
	var filtered []models.Employee
	for _, e := range all {
		// Include stylists, capsters, assistants
		filtered = append(filtered, e)
	}
	return filtered, nil
}

func (s *employeeService) CreateEmployee(emp *models.Employee) (*models.Employee, error) {
	if err := s.empRepo.Create(emp); err != nil {
		return nil, err
	}
	return emp, nil
}

func (s *employeeService) UpdateEmployee(id uuid.UUID, input EmployeeUpdateInput) (*models.Employee, error) {
	if input.Name != nil && strings.TrimSpace(*input.Name) == "" {
		return nil, errors.New("employee name cannot be empty")
	}
	if input.NIK != nil && strings.TrimSpace(*input.NIK) == "" {
		return nil, errors.New("employee NIK cannot be empty")
	}
	if input.BaseSalary != nil {
		if *input.BaseSalary < 0 {
			return nil, errors.New("base salary cannot be negative")
		}
		// Map updates bypass GORM hooks: normalise the amount before it reaches the column.
		rounded := roundMoney(*input.BaseSalary)
		input.BaseSalary = &rounded
	}

	if err := s.empRepo.UpdateFields(id, input.fields()); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("employee not found")
		}
		return nil, err
	}
	return s.empRepo.FindByID(id)
}

func (s *employeeService) DeleteEmployee(id uuid.UUID) error {
	return s.empRepo.Delete(id)
}

func (s *employeeService) SetDayOff(employeeID uuid.UUID, offDate, reason string, approvedBy *uuid.UUID) (*models.EmployeeDayOff, error) {
	if reason == "" {
		reason = "SCHEDULED_DAY_OFF"
	}
	dayOff := &models.EmployeeDayOff{
		EmployeeID: employeeID,
		OffDate:    offDate,
		Reason:     reason,
		ApprovedBy: approvedBy,
	}
	if err := s.empRepo.CreateDayOff(dayOff); err != nil {
		return nil, err
	}
	return dayOff, nil
}

func (s *employeeService) DeleteDayOff(id uuid.UUID) error {
	return s.empRepo.DeleteDayOff(id)
}

func (s *employeeService) GetEmployeeDayOffs(employeeID uuid.UUID, startDate, endDate string) ([]models.EmployeeDayOff, error) {
	return s.empRepo.FindDayOffsByEmployee(employeeID, startDate, endDate)
}

func (s *employeeService) GetAllDayOffs(startDate, endDate string) ([]models.EmployeeDayOff, error) {
	return s.empRepo.FindAllDayOffs(startDate, endDate)
}

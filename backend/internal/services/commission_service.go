package services

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
)

type CommissionService interface {
	GetMyCommissionSummary(employeeID uuid.UUID, startDate, endDate string) (*repository.CommissionSummary, error)
	GetMyCommissions(employeeID uuid.UUID, startDate, endDate string, isPaid *bool) ([]models.Commission, error)
	GetEmployeeCommissions(employeeID uuid.UUID, startDate, endDate string, isPaid *bool) ([]models.Commission, error)
}

type commissionService struct {
	commRepo repository.CommissionRepository
}

func NewCommissionService(commRepo repository.CommissionRepository) CommissionService {
	return &commissionService{commRepo: commRepo}
}

func (s *commissionService) GetMyCommissionSummary(employeeID uuid.UUID, startDate, endDate string) (*repository.CommissionSummary, error) {
	return s.commRepo.GetEmployeeSummary(employeeID, startDate, endDate)
}

func (s *commissionService) GetMyCommissions(employeeID uuid.UUID, startDate, endDate string, isPaid *bool) ([]models.Commission, error) {
	return s.commRepo.FindByEmployee(employeeID, startDate, endDate, isPaid)
}

func (s *commissionService) GetEmployeeCommissions(employeeID uuid.UUID, startDate, endDate string, isPaid *bool) ([]models.Commission, error) {
	return s.commRepo.FindByEmployee(employeeID, startDate, endDate, isPaid)
}

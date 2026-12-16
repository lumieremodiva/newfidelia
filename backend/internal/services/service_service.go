package services

import (
	"fmt"
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
)

type ServiceService interface {
	GetAllServices(category string, activeOnly bool) ([]models.Service, error)
	GetServiceByID(id uuid.UUID) (*models.Service, error)
	CreateService(service *models.Service) (*models.Service, error)
	UpdateService(service *models.Service) (*models.Service, error)
	// DeleteService permanently removes an unused service, and only deactivates one that
	// has already been sold. The bool reports whether the row was removed for good.
	DeleteService(id uuid.UUID) (bool, error)
	// DeleteAllServices deactivates every active service (history stays intact) and
	// reports how many were deactivated.
	DeleteAllServices(ids ...uuid.UUID) (int64, error)

	// BOM Recipe Management
	SetServiceRecipes(serviceID uuid.UUID, recipes []models.ServiceRecipe) ([]models.ServiceRecipe, error)
	GetServiceRecipes(serviceID uuid.UUID) ([]models.ServiceRecipe, error)
}

type serviceService struct {
	srvRepo repository.ServiceRepository
}

func NewServiceService(srvRepo repository.ServiceRepository) ServiceService {
	return &serviceService{srvRepo: srvRepo}
}

func (s *serviceService) GetAllServices(category string, activeOnly bool) ([]models.Service, error) {
	return s.srvRepo.FindAll(category, activeOnly)
}

func (s *serviceService) GetServiceByID(id uuid.UUID) (*models.Service, error) {
	return s.srvRepo.FindByID(id)
}

func (s *serviceService) CreateService(service *models.Service) (*models.Service, error) {
	if service.Code == "" {
		service.Code = fmt.Sprintf("SRV-%d", time.Now().UnixNano()%100000000)
	}
	if service.CommissionType == "" {
		service.CommissionType = "PERCENT"
	}
	if service.CommissionValue <= 0 {
		service.CommissionValue = 10 // Default komisi 10%
	}
	if err := s.srvRepo.Create(service); err != nil {
		return nil, err
	}
	return service, nil
}

func (s *serviceService) UpdateService(service *models.Service) (*models.Service, error) {
	if service.CommissionType == "" {
		service.CommissionType = "PERCENT"
	}
	if service.CommissionValue <= 0 {
		service.CommissionValue = 10
	}
	if err := s.srvRepo.Update(service); err != nil {
		return nil, err
	}
	return service, nil
}

func (s *serviceService) DeleteService(id uuid.UUID) (bool, error) {
	used, err := s.srvRepo.CountUsage(id)
	if err != nil {
		return false, err
	}
	if used > 0 {
		// Already sold at least once: keep the row so the transaction history stays intact.
		return false, s.srvRepo.Delete(id)
	}
	return true, s.srvRepo.DeletePermanently(id)
}

func (s *serviceService) DeleteAllServices(ids ...uuid.UUID) (int64, error) {
	return s.srvRepo.DeleteAll(ids...)
}

func (s *serviceService) SetServiceRecipes(serviceID uuid.UUID, recipes []models.ServiceRecipe) ([]models.ServiceRecipe, error) {
	if err := s.srvRepo.SetServiceRecipes(serviceID, recipes); err != nil {
		return nil, err
	}
	return s.srvRepo.GetServiceRecipes(serviceID)
}

func (s *serviceService) GetServiceRecipes(serviceID uuid.UUID) ([]models.ServiceRecipe, error) {
	return s.srvRepo.GetServiceRecipes(serviceID)
}

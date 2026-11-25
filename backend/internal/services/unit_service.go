package services

import (
	"errors"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type UnitService interface {
	GetUnits(activeOnly bool) ([]models.Unit, error)
	GetUnitByID(id uuid.UUID) (*models.Unit, error)
	CreateUnit(unit *models.Unit) (*models.Unit, error)
	UpdateUnit(unit *models.Unit) (*models.Unit, error)
	DeleteUnit(id uuid.UUID) error
}

type unitService struct {
	unitRepo repository.UnitRepository
}

func NewUnitService(unitRepo repository.UnitRepository) UnitService {
	return &unitService{unitRepo: unitRepo}
}

func (s *unitService) GetUnits(activeOnly bool) ([]models.Unit, error) {
	return s.unitRepo.FindAll(activeOnly)
}

func (s *unitService) GetUnitByID(id uuid.UUID) (*models.Unit, error) {
	return s.unitRepo.FindByID(id)
}

func (s *unitService) CreateUnit(unit *models.Unit) (*models.Unit, error) {
	unit.Name = strings.TrimSpace(unit.Name)
	unit.Code = strings.ToUpper(strings.TrimSpace(unit.Code))
	unit.Symbol = strings.TrimSpace(unit.Symbol)

	if unit.Name == "" {
		return nil, errors.New("nama satuan / tolok ukur wajib diisi")
	}
	if unit.Code == "" {
		// Auto-generate code from name
		words := strings.Fields(unit.Name)
		if len(words) > 1 {
			unit.Code = strings.ToUpper(string(words[0][0]) + string(words[1][0]))
		} else if len(unit.Name) >= 3 {
			unit.Code = strings.ToUpper(unit.Name[:3])
		} else {
			unit.Code = strings.ToUpper(unit.Name)
		}
	}
	if unit.Symbol == "" {
		unit.Symbol = strings.ToLower(unit.Code)
	}

	// Check unique code
	existing, err := s.unitRepo.FindByCode(unit.Code)
	if err == nil && existing != nil {
		return nil, errors.New("kode satuan sudah digunakan")
	} else if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	if err := s.unitRepo.Create(unit); err != nil {
		return nil, err
	}
	return unit, nil
}

func (s *unitService) UpdateUnit(unit *models.Unit) (*models.Unit, error) {
	existing, err := s.unitRepo.FindByID(unit.ID)
	if err != nil {
		return nil, errors.New("satuan tidak ditemukan")
	}

	unit.Name = strings.TrimSpace(unit.Name)
	unit.Code = strings.ToUpper(strings.TrimSpace(unit.Code))
	unit.Symbol = strings.TrimSpace(unit.Symbol)

	if unit.Name == "" {
		return nil, errors.New("nama satuan wajib diisi")
	}

	if unit.Code != "" && unit.Code != existing.Code {
		duplicate, err := s.unitRepo.FindByCode(unit.Code)
		if err == nil && duplicate != nil && duplicate.ID != unit.ID {
			return nil, errors.New("kode satuan sudah digunakan")
		}
		existing.Code = unit.Code
	}

	existing.Name = unit.Name
	if unit.Symbol != "" {
		existing.Symbol = unit.Symbol
	}
	existing.Description = unit.Description
	existing.IsActive = unit.IsActive

	if err := s.unitRepo.Update(existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (s *unitService) DeleteUnit(id uuid.UUID) error {
	return s.unitRepo.Delete(id)
}

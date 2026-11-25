package services

import (
	"fmt"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
)

type AdditionalChargeService interface {
	GetAll(activeOnly bool) ([]models.AdditionalCharge, error)
	GetByID(id uuid.UUID) (*models.AdditionalCharge, error)
	Create(req CreateAdditionalChargeRequest) (*models.AdditionalCharge, error)
	Update(id uuid.UUID, req UpdateAdditionalChargeRequest) (*models.AdditionalCharge, error)
	Delete(id uuid.UUID) error
	ToggleActive(id uuid.UUID) (*models.AdditionalCharge, error)
	CalculateCharge(amount float64, charge *models.AdditionalCharge) float64
}

type CreateAdditionalChargeRequest struct {
	Name        string  `json:"name" binding:"required"`
	Code        string  `json:"code"`
	ChargeType  string  `json:"charge_type"`
	Rate        float64 `json:"rate"`
	IsActive    *bool   `json:"is_active"`
	SortOrder   int     `json:"sort_order"`
	Description string  `json:"description"`
}

type UpdateAdditionalChargeRequest struct {
	Name        string  `json:"name" binding:"required"`
	Code        string  `json:"code"`
	ChargeType  string  `json:"charge_type"`
	Rate        float64 `json:"rate"`
	IsActive    *bool   `json:"is_active"`
	SortOrder   int     `json:"sort_order"`
	Description string  `json:"description"`
}

type additionalChargeService struct {
	repo repository.AdditionalChargeRepository
}

func NewAdditionalChargeService(repo repository.AdditionalChargeRepository) AdditionalChargeService {
	return &additionalChargeService{repo: repo}
}

func (s *additionalChargeService) GetAll(activeOnly bool) ([]models.AdditionalCharge, error) {
	return s.repo.FindAll(activeOnly)
}

func (s *additionalChargeService) GetByID(id uuid.UUID) (*models.AdditionalCharge, error) {
	return s.repo.FindByID(id)
}

func (s *additionalChargeService) Create(req CreateAdditionalChargeRequest) (*models.AdditionalCharge, error) {
	code := strings.ToUpper(strings.TrimSpace(req.Code))
	if code == "" {
		code = strings.ToUpper(strings.ReplaceAll(req.Name, " ", "_"))
	}

	chargeType := strings.ToUpper(strings.TrimSpace(req.ChargeType))
	if chargeType == "" {
		chargeType = "PERCENT"
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	charge := &models.AdditionalCharge{
		ID:          uuid.New(),
		Name:        strings.TrimSpace(req.Name),
		Code:        code,
		ChargeType:  chargeType,
		Rate:        req.Rate,
		IsActive:    isActive,
		SortOrder:   req.SortOrder,
		Description: strings.TrimSpace(req.Description),
	}

	if err := s.repo.Create(charge); err != nil {
		return nil, fmt.Errorf("gagal membuat biaya tambahan: %w", err)
	}

	return charge, nil
}

func (s *additionalChargeService) Update(id uuid.UUID, req UpdateAdditionalChargeRequest) (*models.AdditionalCharge, error) {
	charge, err := s.repo.FindByID(id)
	if err != nil {
		return nil, fmt.Errorf("biaya tambahan tidak ditemukan: %w", err)
	}

	chargeType := strings.ToUpper(strings.TrimSpace(req.ChargeType))
	if chargeType == "" {
		chargeType = "PERCENT"
	}

	code := strings.ToUpper(strings.TrimSpace(req.Code))
	if code == "" {
		code = strings.ToUpper(strings.ReplaceAll(req.Name, " ", "_"))
	}

	charge.Name = strings.TrimSpace(req.Name)
	charge.Code = code
	charge.ChargeType = chargeType
	charge.Rate = req.Rate
	if req.IsActive != nil {
		charge.IsActive = *req.IsActive
	}
	charge.SortOrder = req.SortOrder
	charge.Description = strings.TrimSpace(req.Description)

	if err := s.repo.Update(charge); err != nil {
		return nil, fmt.Errorf("gagal memperbarui biaya tambahan: %w", err)
	}

	return charge, nil
}

func (s *additionalChargeService) Delete(id uuid.UUID) error {
	return s.repo.Delete(id)
}

func (s *additionalChargeService) ToggleActive(id uuid.UUID) (*models.AdditionalCharge, error) {
	charge, err := s.repo.FindByID(id)
	if err != nil {
		return nil, fmt.Errorf("biaya tambahan tidak ditemukan: %w", err)
	}

	charge.IsActive = !charge.IsActive
	if err := s.repo.Update(charge); err != nil {
		return nil, fmt.Errorf("gagal mengubah status biaya tambahan: %w", err)
	}

	return charge, nil
}

func (s *additionalChargeService) CalculateCharge(amount float64, charge *models.AdditionalCharge) float64 {
	if charge == nil || !charge.IsActive || charge.Rate <= 0 {
		return 0
	}

	if charge.ChargeType == "FIXED" {
		return charge.Rate
	}

	// Default PERCENT
	return (charge.Rate / 100.0) * amount
}

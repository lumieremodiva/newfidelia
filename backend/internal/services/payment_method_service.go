package services

import (
	"fmt"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
)

type PaymentMethodService interface {
	GetAll(activeOnly bool) ([]models.PaymentMethod, error)
	GetByID(id uuid.UUID) (*models.PaymentMethod, error)
	Create(req CreatePaymentMethodRequest) (*models.PaymentMethod, error)
	Update(id uuid.UUID, req UpdatePaymentMethodRequest) (*models.PaymentMethod, error)
	Delete(id uuid.UUID) error
	ToggleActive(id uuid.UUID) (*models.PaymentMethod, error)
	CalculateNetto(amount float64, pm *models.PaymentMethod) (chargeAmount float64, netAmount float64)
}

type CreatePaymentMethodRequest struct {
	Name          string  `json:"name" binding:"required"`
	Code          string  `json:"code" binding:"required"`
	Category      string  `json:"category" binding:"required"`
	ChargeType    string  `json:"charge_type"`
	ChargeRate    float64 `json:"charge_rate"`
	AccountNumber string  `json:"account_number"`
	AccountName   string  `json:"account_name"`
	IsActive      *bool   `json:"is_active"`
	SortOrder     int     `json:"sort_order"`
	Notes         string  `json:"notes"`
}

type UpdatePaymentMethodRequest struct {
	Name          string  `json:"name" binding:"required"`
	Code          string  `json:"code" binding:"required"`
	Category      string  `json:"category" binding:"required"`
	ChargeType    string  `json:"charge_type"`
	ChargeRate    float64 `json:"charge_rate"`
	AccountNumber string  `json:"account_number"`
	AccountName   string  `json:"account_name"`
	IsActive      *bool   `json:"is_active"`
	SortOrder     int     `json:"sort_order"`
	Notes         string  `json:"notes"`
}

type paymentMethodService struct {
	repo repository.PaymentMethodRepository
}

func NewPaymentMethodService(repo repository.PaymentMethodRepository) PaymentMethodService {
	return &paymentMethodService{repo: repo}
}

func (s *paymentMethodService) GetAll(activeOnly bool) ([]models.PaymentMethod, error) {
	return s.repo.FindAll(activeOnly)
}

func (s *paymentMethodService) GetByID(id uuid.UUID) (*models.PaymentMethod, error) {
	return s.repo.FindByID(id)
}

func (s *paymentMethodService) Create(req CreatePaymentMethodRequest) (*models.PaymentMethod, error) {
	code := strings.ToUpper(strings.TrimSpace(req.Code))
	if code == "" {
		code = strings.ToUpper(strings.ReplaceAll(req.Name, " ", "_"))
	}

	chargeType := req.ChargeType
	if chargeType == "" {
		chargeType = "PERCENTAGE"
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	pm := &models.PaymentMethod{
		ID:            uuid.New(),
		Name:          strings.TrimSpace(req.Name),
		Code:          code,
		Category:      strings.ToUpper(strings.TrimSpace(req.Category)),
		ChargeType:    chargeType,
		ChargeRate:    req.ChargeRate,
		AccountNumber: strings.TrimSpace(req.AccountNumber),
		AccountName:   strings.TrimSpace(req.AccountName),
		IsActive:      isActive,
		SortOrder:     req.SortOrder,
		Notes:         strings.TrimSpace(req.Notes),
	}

	if err := s.repo.Create(pm); err != nil {
		return nil, fmt.Errorf("gagal membuat metode pembayaran: %w", err)
	}

	return pm, nil
}

func (s *paymentMethodService) Update(id uuid.UUID, req UpdatePaymentMethodRequest) (*models.PaymentMethod, error) {
	pm, err := s.repo.FindByID(id)
	if err != nil {
		return nil, fmt.Errorf("metode pembayaran tidak ditemukan: %w", err)
	}

	chargeType := req.ChargeType
	if chargeType == "" {
		chargeType = "PERCENTAGE"
	}

	pm.Name = strings.TrimSpace(req.Name)
	pm.Code = strings.ToUpper(strings.TrimSpace(req.Code))
	pm.Category = strings.ToUpper(strings.TrimSpace(req.Category))
	pm.ChargeType = chargeType
	pm.ChargeRate = req.ChargeRate
	pm.AccountNumber = strings.TrimSpace(req.AccountNumber)
	pm.AccountName = strings.TrimSpace(req.AccountName)
	if req.IsActive != nil {
		pm.IsActive = *req.IsActive
	}
	pm.SortOrder = req.SortOrder
	pm.Notes = strings.TrimSpace(req.Notes)

	if err := s.repo.Update(pm); err != nil {
		return nil, fmt.Errorf("gagal memperbarui metode pembayaran: %w", err)
	}

	return pm, nil
}

func (s *paymentMethodService) Delete(id uuid.UUID) error {
	return s.repo.Delete(id)
}

func (s *paymentMethodService) ToggleActive(id uuid.UUID) (*models.PaymentMethod, error) {
	pm, err := s.repo.FindByID(id)
	if err != nil {
		return nil, fmt.Errorf("metode pembayaran tidak ditemukan: %w", err)
	}

	pm.IsActive = !pm.IsActive
	if err := s.repo.Update(pm); err != nil {
		return nil, fmt.Errorf("gagal mengubah status metode pembayaran: %w", err)
	}

	return pm, nil
}

func (s *paymentMethodService) CalculateNetto(amount float64, pm *models.PaymentMethod) (float64, float64) {
	if pm == nil || pm.ChargeRate <= 0 {
		return 0, amount
	}

	var charge float64
	if pm.ChargeType == "FIXED" {
		charge = pm.ChargeRate
	} else {
		// Percentage, e.g. 0.7% = 0.7 / 100 * amount
		charge = (pm.ChargeRate / 100.0) * amount
	}

	if charge > amount {
		charge = amount
	}

	netto := amount - charge
	return charge, netto
}

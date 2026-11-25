package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type AdditionalChargeRepository interface {
	FindAll(activeOnly bool) ([]models.AdditionalCharge, error)
	FindByID(id uuid.UUID) (*models.AdditionalCharge, error)
	FindByCode(code string) (*models.AdditionalCharge, error)
	Create(charge *models.AdditionalCharge) error
	Update(charge *models.AdditionalCharge) error
	Delete(id uuid.UUID) error
	SeedDefaults() error
}

type additionalChargeRepository struct {
	db *gorm.DB
}

func NewAdditionalChargeRepository(db *gorm.DB) AdditionalChargeRepository {
	return &additionalChargeRepository{db: db}
}

func (r *additionalChargeRepository) FindAll(activeOnly bool) ([]models.AdditionalCharge, error) {
	var list []models.AdditionalCharge
	query := r.db.Model(&models.AdditionalCharge{}).Order("sort_order ASC, name ASC")
	if activeOnly {
		query = query.Where("is_active = ?", true)
	}
	err := query.Find(&list).Error
	return list, err
}

func (r *additionalChargeRepository) FindByID(id uuid.UUID) (*models.AdditionalCharge, error) {
	var charge models.AdditionalCharge
	err := r.db.First(&charge, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &charge, nil
}

func (r *additionalChargeRepository) FindByCode(code string) (*models.AdditionalCharge, error) {
	var charge models.AdditionalCharge
	err := r.db.First(&charge, "code = ?", code).Error
	if err != nil {
		return nil, err
	}
	return &charge, nil
}

func (r *additionalChargeRepository) Create(charge *models.AdditionalCharge) error {
	return r.db.Create(charge).Error
}

func (r *additionalChargeRepository) Update(charge *models.AdditionalCharge) error {
	return r.db.Save(charge).Error
}

func (r *additionalChargeRepository) Delete(id uuid.UUID) error {
	return r.db.Delete(&models.AdditionalCharge{}, "id = ?", id).Error
}

func (r *additionalChargeRepository) SeedDefaults() error {
	var count int64
	r.db.Model(&models.AdditionalCharge{}).Count(&count)
	if count > 0 {
		return nil
	}

	defaults := []models.AdditionalCharge{
		{
			ID:          uuid.New(),
			Name:        "PPN (Pajak Pertambahan Nilai)",
			Code:        "PPN_11",
			ChargeType:  "PERCENT",
			Rate:        11.0,
			IsActive:    true,
			SortOrder:   1,
			Description: "Pajak Pertambahan Nilai standar pemerintah 11%",
		},
	}

	return r.db.Create(&defaults).Error
}

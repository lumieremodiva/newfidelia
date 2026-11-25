package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type UnitRepository interface {
	FindAll(activeOnly bool) ([]models.Unit, error)
	FindByID(id uuid.UUID) (*models.Unit, error)
	FindByCode(code string) (*models.Unit, error)
	Create(unit *models.Unit) error
	Update(unit *models.Unit) error
	Delete(id uuid.UUID) error
}

type unitRepository struct {
	db *gorm.DB
}

func NewUnitRepository(db *gorm.DB) UnitRepository {
	return &unitRepository{db: db}
}

func (r *unitRepository) FindAll(activeOnly bool) ([]models.Unit, error) {
	var units []models.Unit
	query := r.db.Order("name asc")
	if activeOnly {
		query = query.Where("is_active = ?", true)
	}
	err := query.Find(&units).Error
	return units, err
}

func (r *unitRepository) FindByID(id uuid.UUID) (*models.Unit, error) {
	var unit models.Unit
	err := r.db.First(&unit, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &unit, nil
}

func (r *unitRepository) FindByCode(code string) (*models.Unit, error) {
	var unit models.Unit
	err := r.db.First(&unit, "LOWER(code) = LOWER(?)", code).Error
	if err != nil {
		return nil, err
	}
	return &unit, nil
}

func (r *unitRepository) Create(unit *models.Unit) error {
	return r.db.Create(unit).Error
}

func (r *unitRepository) Update(unit *models.Unit) error {
	return r.db.Save(unit).Error
}

func (r *unitRepository) Delete(id uuid.UUID) error {
	return r.db.Delete(&models.Unit{}, "id = ?", id).Error
}

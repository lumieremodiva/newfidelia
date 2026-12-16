package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type ServiceRepository interface {
	Create(service *models.Service) error
	Update(service *models.Service) error
	Delete(id uuid.UUID) error
	DeleteAll(selectedIDs ...uuid.UUID) (int64, error)
	// CountUsage counts the transaction lines that reference this service. A service that was
	// already sold must be deactivated (history), never removed.
	CountUsage(serviceID uuid.UUID) (int64, error)
	// DeletePermanently removes the row and its BOM recipes (used only when unused).
	DeletePermanently(serviceID uuid.UUID) error
	FindByID(id uuid.UUID) (*models.Service, error)
	FindByCode(code string) (*models.Service, error)
	FindAll(category string, activeOnly bool) ([]models.Service, error)

	// BOM Recipes
	SetServiceRecipes(serviceID uuid.UUID, recipes []models.ServiceRecipe) error
	GetServiceRecipes(serviceID uuid.UUID) ([]models.ServiceRecipe, error)
	DeleteServiceRecipe(recipeID uuid.UUID) error
}

type serviceRepository struct {
	db *gorm.DB
}

func NewServiceRepository(db *gorm.DB) ServiceRepository {
	return &serviceRepository{db: db}
}

func (r *serviceRepository) Create(service *models.Service) error {
	return r.db.Create(service).Error
}

func (r *serviceRepository) Update(service *models.Service) error {
	return r.db.Save(service).Error
}

func (r *serviceRepository) Delete(id uuid.UUID) error {
	return r.db.Model(&models.Service{}).Where("id = ?", id).Update("is_active", false).Error
}

func (r *serviceRepository) DeleteAll(selectedIDs ...uuid.UUID) (int64, error) {
	query := r.db.Model(&models.Service{}).Where("is_active = ?", true)
	if len(selectedIDs) > 0 {
		query = query.Where("id IN ?", selectedIDs)
	}
	res := query.Update("is_active", false)
	return res.RowsAffected, res.Error
}

func (r *serviceRepository) FindByID(id uuid.UUID) (*models.Service, error) {
	var s models.Service
	err := r.db.Preload("Recipes.Product").Where("id = ?", id).First(&s).Error
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func (r *serviceRepository) FindByCode(code string) (*models.Service, error) {
	var s models.Service
	err := r.db.Preload("Recipes.Product").Where("code = ?", code).First(&s).Error
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func (r *serviceRepository) FindAll(category string, activeOnly bool) ([]models.Service, error) {
	var list []models.Service
	query := r.db.Preload("Recipes.Product")
	if category != "" {
		query = query.Where("category = ?", category)
	}
	if activeOnly {
		query = query.Where("is_active = true")
	}
	err := query.Order("name ASC").Find(&list).Error
	return list, err
}

func (r *serviceRepository) SetServiceRecipes(serviceID uuid.UUID, recipes []models.ServiceRecipe) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		// Delete existing recipes
		if err := tx.Where("service_id = ?", serviceID).Delete(&models.ServiceRecipe{}).Error; err != nil {
			return err
		}
		for i := range recipes {
			recipes[i].ServiceID = serviceID
			if err := tx.Create(&recipes[i]).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *serviceRepository) GetServiceRecipes(serviceID uuid.UUID) ([]models.ServiceRecipe, error) {
	var recipes []models.ServiceRecipe
	err := r.db.Preload("Product").Where("service_id = ?", serviceID).Find(&recipes).Error
	return recipes, err
}

func (r *serviceRepository) DeleteServiceRecipe(recipeID uuid.UUID) error {
	return r.db.Delete(&models.ServiceRecipe{}, "id = ?", recipeID).Error
}

// CountUsage counts transaction lines that reference this service.
func (r *serviceRepository) CountUsage(serviceID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.Model(&models.TransactionItem{}).Where("service_id = ?", serviceID).Count(&count).Error
	return count, err
}

// DeletePermanently removes the service row together with its BOM recipe rows.
func (r *serviceRepository) DeletePermanently(serviceID uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("service_id = ?", serviceID).Delete(&models.ServiceRecipe{}).Error; err != nil {
			return err
		}
		return tx.Unscoped().Delete(&models.Service{}, "id = ?", serviceID).Error
	})
}

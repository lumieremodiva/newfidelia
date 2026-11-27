package repository

import (
	"errors"
	"fmt"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CategoryRepository interface {
	FindAll(categoryType string) ([]models.Category, error)
	FindByID(id uuid.UUID) (*models.Category, error)
	Create(cat *models.Category) error
	Update(cat *models.Category) error
	Delete(id uuid.UUID) error
	// DeleteAllEmpty removes every category that has no services or products attached and
	// returns how many were removed; categories still in use are left untouched.
	DeleteAllEmpty() (int64, error)
	// CountItems counts the services and products attached to this category.
	CountItems(categoryID uuid.UUID) (int64, error)
	// DeletePermanently removes the row (used only when the category is empty).
	DeletePermanently(categoryID uuid.UUID) error
	AddItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error
	RemoveItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error
}

type categoryRepository struct {
	db *gorm.DB
}

func NewCategoryRepository(db *gorm.DB) CategoryRepository {
	return &categoryRepository{db: db}
}

func (r *categoryRepository) FindAll(categoryType string) ([]models.Category, error) {
	var categories []models.Category
	query := r.db.Preload("Services").Preload("Products").Order("created_at asc")
	if categoryType != "" {
		query = query.Where("type = ? OR type = 'BOTH'", categoryType)
	}
	err := query.Find(&categories).Error
	if err != nil {
		return nil, err
	}

	// Calculate item counts for each category
	for i := range categories {
		categories[i].ItemCount = int64(len(categories[i].Services) + len(categories[i].Products))
	}

	return categories, nil
}

func (r *categoryRepository) FindByID(id uuid.UUID) (*models.Category, error) {
	var cat models.Category
	err := r.db.Preload("Services").Preload("Products").First(&cat, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	cat.ItemCount = int64(len(cat.Services) + len(cat.Products))
	return &cat, nil
}

func (r *categoryRepository) Create(cat *models.Category) error {
	return r.db.Create(cat).Error
}

func (r *categoryRepository) Update(cat *models.Category) error {
	cat.Services = nil
	cat.Products = nil
	return r.db.Model(cat).Select("*").Omit("Services", "Products").Updates(cat).Error
}

func (r *categoryRepository) Delete(id uuid.UUID) error {
	return r.db.Delete(&models.Category{}, "id = ?", id).Error
}

func (r *categoryRepository) DeleteAllEmpty() (int64, error) {
	var count int64
	err := r.db.Transaction(func(tx *gorm.DB) error {
		used := func() *gorm.DB {
			return tx.Where(
				"id NOT IN (?)", tx.Model(&models.Service{}).Select("category_id").Where("category_id IS NOT NULL"),
			).Where(
				"id NOT IN (?)", tx.Model(&models.Product{}).Select("category_id").Where("category_id IS NOT NULL"),
			)
		}
		if err := used().Model(&models.Category{}).Count(&count).Error; err != nil {
			return err
		}
		if count == 0 {
			return nil
		}
		return used().Delete(&models.Category{}).Error
	})
	return count, err
}

func (r *categoryRepository) AddItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error {
	var cat models.Category
	if err := r.db.First(&cat, "id = ?", categoryID).Error; err != nil {
		return errors.New("kategori tujuan tidak ditemukan")
	}

	if itemType == "SERVICE" {
		var srv models.Service
		if err := r.db.First(&srv, "id = ?", itemID).Error; err != nil {
			return errors.New("layanan tidak ditemukan")
		}
		if srv.CategoryID != nil && *srv.CategoryID != cat.ID {
			var existingCat models.Category
			if err := r.db.First(&existingCat, "id = ?", *srv.CategoryID).Error; err == nil {
				return fmt.Errorf("layanan '%s' sudah terhubung dengan kategori '%s'. Lepaskan terlebih dahulu dari kategori lamanya", srv.Name, existingCat.Name)
			}
			return fmt.Errorf("layanan '%s' sudah terhubung dengan kategori lain", srv.Name)
		}
		return r.db.Model(&models.Service{}).Where("id = ?", itemID).Updates(map[string]interface{}{
			"category_id": &cat.ID,
			"category":    cat.Name,
		}).Error
	} else {
		var prod models.Product
		if err := r.db.First(&prod, "id = ?", itemID).Error; err != nil {
			return errors.New("produk tidak ditemukan")
		}
		if prod.CategoryID != nil && *prod.CategoryID != cat.ID {
			var existingCat models.Category
			if err := r.db.First(&existingCat, "id = ?", *prod.CategoryID).Error; err == nil {
				return fmt.Errorf("produk '%s' sudah terhubung dengan kategori '%s'. Lepaskan terlebih dahulu dari kategori lamanya", prod.Name, existingCat.Name)
			}
			return fmt.Errorf("produk '%s' sudah terhubung dengan kategori lain", prod.Name)
		}
		return r.db.Model(&models.Product{}).Where("id = ?", itemID).Updates(map[string]interface{}{
			"category_id": &cat.ID,
			"category":    cat.Name,
		}).Error
	}
}

func (r *categoryRepository) RemoveItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error {
	if itemType == "SERVICE" {
		return r.db.Model(&models.Service{}).Where("id = ?", itemID).Updates(map[string]interface{}{
			"category_id": nil,
			"category":    "",
		}).Error
	} else {
		return r.db.Model(&models.Product{}).Where("id = ?", itemID).Updates(map[string]interface{}{
			"category_id": nil,
			"category":    "",
		}).Error
	}
}

// CountItems counts services and products attached to the category.
func (r *categoryRepository) CountItems(categoryID uuid.UUID) (int64, error) {
	var services, products int64
	if err := r.db.Model(&models.Service{}).Where("category_id = ?", categoryID).Count(&services).Error; err != nil {
		return 0, err
	}
	if err := r.db.Model(&models.Product{}).Where("category_id = ?", categoryID).Count(&products).Error; err != nil {
		return 0, err
	}
	return services + products, nil
}

// DeletePermanently removes an empty category row.
func (r *categoryRepository) DeletePermanently(categoryID uuid.UUID) error {
	return r.db.Unscoped().Delete(&models.Category{}, "id = ?", categoryID).Error
}

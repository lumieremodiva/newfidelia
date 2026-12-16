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
	// FindAllIncludingDeleted returns soft-deleted rows too (used by the Excel importer so a
	// deleted category can be revived by name instead of duplicated).
	FindAllIncludingDeleted() ([]models.Category, error)
	// Restore clears deleted_at so the category becomes visible again.
	Restore(id uuid.UUID) error
	// UpdatePosTabOrders menyimpan urutan tab kasir sekaligus dalam satu transaksi.
	UpdatePosTabOrders(orders map[uuid.UUID]int) error
	// DeleteAllDetaching removes every category. Services and products that still point at a
	// category are detached first (category_id = NULL, category = '') so catalogue data and
	// sales history survive; only the category rows are removed. Returns how many categories
	// were deleted and how many services/products were detached.
	DeleteAllDetaching(selectedIDs ...uuid.UUID) (categories int64, services int64, products int64, err error)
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

func (r *categoryRepository) DeleteAllDetaching(selectedIDs ...uuid.UUID) (int64, int64, int64, error) {
	var categories, services, products int64
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var ids []uuid.UUID
		query := tx.Model(&models.Category{})
		if len(selectedIDs) > 0 {
			query = query.Where("id IN ?", selectedIDs)
		}
		if err := query.Pluck("id", &ids).Error; err != nil {
			return err
		}
		if len(ids) == 0 {
			return nil
		}

		// Detach, don't delete: a category is only a grouping label. Removing the label must
		// never destroy a service/product the salon still sells (nor the history behind it).
		resSvc := tx.Model(&models.Service{}).
			Where("category_id IN ?", ids).
			Updates(map[string]interface{}{"category_id": nil, "category": ""})
		if resSvc.Error != nil {
			return resSvc.Error
		}
		services = resSvc.RowsAffected

		resProd := tx.Model(&models.Product{}).
			Where("category_id IN ?", ids).
			Updates(map[string]interface{}{"category_id": nil, "category": ""})
		if resProd.Error != nil {
			return resProd.Error
		}
		products = resProd.RowsAffected

		// Soft delete keeps the rows recoverable while every query stops returning them.
		resCat := tx.Where("id IN ?", ids).Delete(&models.Category{})
		if resCat.Error != nil {
			return resCat.Error
		}
		categories = resCat.RowsAffected
		return nil
	})
	return categories, services, products, err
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
func (r *categoryRepository) FindAllIncludingDeleted() ([]models.Category, error) {
	var categories []models.Category
	err := r.db.Unscoped().Order("created_at asc").Find(&categories).Error
	return categories, err
}

func (r *categoryRepository) UpdatePosTabOrders(orders map[uuid.UUID]int) error {
	if len(orders) == 0 {
		return nil
	}
	return r.db.Transaction(func(tx *gorm.DB) error {
		for id, order := range orders {
			if err := tx.Model(&models.Category{}).Where("id = ?", id).Update("pos_tab_order", order).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *categoryRepository) Restore(id uuid.UUID) error {
	return r.db.Unscoped().Model(&models.Category{}).Where("id = ?", id).Update("deleted_at", nil).Error
}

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

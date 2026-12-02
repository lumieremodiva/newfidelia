package repository

import (
	"errors"
	"fmt"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ProductRepository interface {
	// GetDB exposes the handle so multi-step stock operations can run in one transaction.
	GetDB() *gorm.DB
	Create(product *models.Product) error
	// UpdateFields applies only the allow-listed columns. stock_qty is excluded on purpose:
	// stock changes must go through DeductStock/AddStock/AdjustStock so they leave a movement.
	UpdateFields(productID uuid.UUID, fields map[string]interface{}) error
	Delete(id uuid.UUID) error
	DeleteAll() (int64, error)
	// CountUsage counts transaction lines, stock movements and BOM recipes referencing this
	// product. Anything above zero means the row must be deactivated, not deleted.
	CountUsage(productID uuid.UUID) (int64, error)
	// DeletePermanently removes an unused product row (and nothing else).
	DeletePermanently(productID uuid.UUID) error
	FindByID(id uuid.UUID) (*models.Product, error)
	FindBySKU(sku string) (*models.Product, error)
	FindAll(category string, activeOnly bool) ([]models.Product, error)
	FindLowStock() ([]models.Product, error)

	// Inventory & Movements
	DeductStock(tx *gorm.DB, productID uuid.UUID, qty float64, movementType string, refID *uuid.UUID, notes string, userID, transactionItemID *uuid.UUID) error
	AddStock(tx *gorm.DB, productID uuid.UUID, qty float64, movementType string, cost float64, refID *uuid.UUID, notes string, userID *uuid.UUID) error
	AdjustStock(tx *gorm.DB, productID uuid.UUID, actualQty float64, notes string, userID *uuid.UUID) error
	GetStockMovements(productID *uuid.UUID, movementType string, limit int) ([]models.StockMovement, error)
}

type productRepository struct {
	db *gorm.DB
}

func NewProductRepository(db *gorm.DB) ProductRepository {
	return &productRepository{db: db}
}

func (r *productRepository) GetDB() *gorm.DB {
	return r.db
}

func (r *productRepository) Create(product *models.Product) error {
	return r.db.Create(product).Error
}

func (r *productRepository) UpdateFields(productID uuid.UUID, fields map[string]interface{}) error {
	if len(fields) == 0 {
		return nil
	}
	result := r.db.Model(&models.Product{}).Where("id = ?", productID).Updates(fields)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *productRepository) Delete(id uuid.UUID) error {
	return r.db.Model(&models.Product{}).Where("id = ?", id).Update("is_active", false).Error
}

func (r *productRepository) DeleteAll() (int64, error) {
	res := r.db.Model(&models.Product{}).Where("is_active = ?", true).Update("is_active", false)
	return res.RowsAffected, res.Error
}

func (r *productRepository) FindByID(id uuid.UUID) (*models.Product, error) {
	var p models.Product
	err := r.db.Where("id = ?", id).First(&p).Error
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *productRepository) FindBySKU(sku string) (*models.Product, error) {
	var p models.Product
	err := r.db.Where("sku = ?", sku).First(&p).Error
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *productRepository) FindAll(category string, activeOnly bool) ([]models.Product, error) {
	var list []models.Product
	query := r.db
	if category != "" {
		query = query.Where("category = ?", category)
	}
	if activeOnly {
		query = query.Where("is_active = true")
	}
	err := query.Order("name ASC").Find(&list).Error
	return list, err
}

func (r *productRepository) FindLowStock() ([]models.Product, error) {
	var list []models.Product
	err := r.db.Where("is_active = true AND stock_qty <= min_stock_alert").Order("stock_qty ASC").Find(&list).Error
	return list, err
}

// DeductStock atomically locks the product row with SELECT ... FOR UPDATE, verifies stock, updates product stock, and creates movement record.
func (r *productRepository) DeductStock(tx *gorm.DB, productID uuid.UUID, qty float64, movementType string, refID *uuid.UUID, notes string, userID, transactionItemID *uuid.UUID) error {
	if qty <= 0 {
		return nil
	}
	db := r.db
	if tx != nil {
		db = tx
	}

	var product models.Product
	if err := db.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", productID).First(&product).Error; err != nil {
		return fmt.Errorf("product not found for stock deduction: %w", err)
	}

	if product.StockQty < qty {
		return fmt.Errorf("insufficient stock for [%s (%s)]: required %.2f %s, available %.2f %s",
			product.Name, product.SKU, qty, product.Unit, product.StockQty, product.Unit)
	}

	newStock := product.StockQty - qty
	if err := db.Model(&product).Update("stock_qty", newStock).Error; err != nil {
		return err
	}

	movement := models.StockMovement{
		ProductID:         productID,
		MovementType:      movementType,
		ReferenceID:       refID,
		TransactionItemID: transactionItemID,
		Quantity:          -qty,
		CostAtTime:        product.CostPrice,
		RemainingStock:    newStock,
		Notes:             notes,
		CreatedBy:         userID,
	}

	return db.Create(&movement).Error
}

func (r *productRepository) AddStock(tx *gorm.DB, productID uuid.UUID, qty float64, movementType string, cost float64, refID *uuid.UUID, notes string, userID *uuid.UUID) error {
	if qty <= 0 {
		return errors.New("quantity to add must be positive")
	}
	db := r.db
	if tx != nil {
		db = tx
	}

	var product models.Product
	if err := db.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", productID).First(&product).Error; err != nil {
		return fmt.Errorf("product not found: %w", err)
	}

	newStock := product.StockQty + qty
	updates := map[string]interface{}{
		"stock_qty": newStock,
	}
	if cost > 0 {
		updates["cost_price"] = cost
		product.CostPrice = cost
	}

	if err := db.Model(&product).Updates(updates).Error; err != nil {
		return err
	}

	movement := models.StockMovement{
		ProductID:      productID,
		MovementType:   movementType,
		ReferenceID:    refID,
		Quantity:       qty,
		CostAtTime:     product.CostPrice,
		RemainingStock: newStock,
		Notes:          notes,
		CreatedBy:      userID,
	}

	return db.Create(&movement).Error
}

func (r *productRepository) AdjustStock(tx *gorm.DB, productID uuid.UUID, actualQty float64, notes string, userID *uuid.UUID) error {
	db := r.db
	if tx != nil {
		db = tx
	}

	var product models.Product
	if err := db.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", productID).First(&product).Error; err != nil {
		return err
	}

	diff := actualQty - product.StockQty
	if err := db.Model(&product).Update("stock_qty", actualQty).Error; err != nil {
		return err
	}

	movement := models.StockMovement{
		ProductID:      productID,
		MovementType:   "ADJUSTMENT",
		Quantity:       diff,
		CostAtTime:     product.CostPrice,
		RemainingStock: actualQty,
		Notes:          fmt.Sprintf("Stock Opname: %s (diff: %.2f)", notes, diff),
		CreatedBy:      userID,
	}

	return db.Create(&movement).Error
}

func (r *productRepository) GetStockMovements(productID *uuid.UUID, movementType string, limit int) ([]models.StockMovement, error) {
	var list []models.StockMovement
	query := r.db.Preload("Product")
	if productID != nil && *productID != uuid.Nil {
		query = query.Where("product_id = ?", *productID)
	}
	if movementType != "" {
		query = query.Where("movement_type = ?", movementType)
	}
	if limit <= 0 {
		limit = 100
	}
	err := query.Order("created_at DESC").Limit(limit).Find(&list).Error
	return list, err
}

// CountUsage counts every place that still points at this product: sold lines, stock movements
// and BOM recipes. Deleting a referenced product would corrupt the history or a recipe.
func (r *productRepository) CountUsage(productID uuid.UUID) (int64, error) {
	var sold, movements, recipes int64
	if err := r.db.Model(&models.TransactionItem{}).Where("product_id = ?", productID).Count(&sold).Error; err != nil {
		return 0, err
	}
	if err := r.db.Model(&models.StockMovement{}).Where("product_id = ?", productID).Count(&movements).Error; err != nil {
		return 0, err
	}
	if err := r.db.Model(&models.ServiceRecipe{}).Where("product_id = ?", productID).Count(&recipes).Error; err != nil {
		return 0, err
	}
	return sold + movements + recipes, nil
}

// DeletePermanently removes an unused product row.
func (r *productRepository) DeletePermanently(productID uuid.UUID) error {
	return r.db.Unscoped().Delete(&models.Product{}, "id = ?", productID).Error
}

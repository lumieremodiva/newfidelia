package services

import (
	"errors"
	"math"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/fidelia/pos-backend/internal/utils"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type ProductService interface {
	GetAllProducts(category string, activeOnly bool) ([]models.Product, error)
	GetProductByID(id uuid.UUID) (*models.Product, error)
	CreateProduct(product *models.Product, initialStock float64) (*models.Product, error)
	UpdateProduct(id uuid.UUID, input ProductUpdateInput, userID *uuid.UUID) (*models.Product, error)
	// DeleteProduct permanently removes an unused product, and only deactivates one that is
	// referenced by sales, stock movements or a BOM recipe.
	DeleteProduct(id uuid.UUID) (bool, error)
	// DeleteAllProducts deactivates every active product (sales history stays intact) and
	// reports how many were deactivated.
	DeleteAllProducts() (int64, error)
	GetLowStockProducts() ([]models.Product, error)

	// Stock Operations
	RestockProduct(productID uuid.UUID, qty, cost float64, notes string, userID *uuid.UUID) error
	StockOpname(productID uuid.UUID, actualQty float64, notes string, userID *uuid.UUID) error
	GetStockMovements(productID *uuid.UUID, movementType string, limit int) ([]models.StockMovement, error)
}

// ProductUpdateInput is the allow-list for editing a product. Stock quantity is handled
// separately (as a stock movement) instead of being blindly written to the row.
type ProductUpdateInput struct {
	SKU           *string    `json:"sku"`
	Name          *string    `json:"name"`
	Category      *string    `json:"category"`
	CategoryID    *uuid.UUID `json:"category_id"`
	Unit          *string    `json:"unit"`
	CostPrice     *float64   `json:"cost_price"`
	SellPrice     *float64   `json:"sell_price"`
	StockQty      *float64   `json:"stock_qty"`
	MinStockAlert *float64   `json:"min_stock_alert"`
	IsActive      *bool      `json:"is_active"`
}

func (in ProductUpdateInput) fields() map[string]interface{} {
	fields := make(map[string]interface{}, 9)
	if in.SKU != nil {
		fields["sku"] = *in.SKU
	}
	if in.Name != nil {
		fields["name"] = *in.Name
	}
	if in.Category != nil {
		fields["category"] = *in.Category
	}
	if in.CategoryID != nil {
		fields["category_id"] = *in.CategoryID
	}
	if in.Unit != nil {
		fields["unit"] = *in.Unit
	}
	if in.CostPrice != nil {
		fields["cost_price"] = *in.CostPrice
	}
	if in.SellPrice != nil {
		fields["sell_price"] = *in.SellPrice
	}
	if in.MinStockAlert != nil {
		fields["min_stock_alert"] = *in.MinStockAlert
	}
	if in.IsActive != nil {
		fields["is_active"] = *in.IsActive
	}
	return fields
}

type productService struct {
	prodRepo repository.ProductRepository
}

func NewProductService(prodRepo repository.ProductRepository) ProductService {
	return &productService{prodRepo: prodRepo}
}

func (s *productService) GetAllProducts(category string, activeOnly bool) ([]models.Product, error) {
	return s.prodRepo.FindAll(category, activeOnly)
}

func (s *productService) GetProductByID(id uuid.UUID) (*models.Product, error) {
	return s.prodRepo.FindByID(id)
}

// CreateProduct creates the catalogue row and, when the admin already knows the physical
// count, records the opening stock as a proper ADJUSTMENT movement instead of writing
// stock_qty directly. Every unit that ever enters the warehouse therefore has a trace.
func (s *productService) CreateProduct(product *models.Product, initialStock float64) (*models.Product, error) {
	if strings.TrimSpace(product.SKU) == "" {
		// SKU is optional: a salon's backbar items usually have none. Generate an internal one
		// so the unique index stays satisfied; it is never required from the user.
		product.SKU = "PRD-" + strings.ToUpper(utils.RandomFileToken()[:8])
	}
	product.SKU = strings.TrimSpace(product.SKU)
	if strings.TrimSpace(product.Name) == "" {
		return nil, errors.New("product name is required")
	}
	if product.Category == "" {
		return nil, errors.New("product category is required (RETAIL or BACKBAR)")
	}
	if product.CostPrice < 0 || product.SellPrice < 0 {
		return nil, errors.New("prices cannot be negative")
	}

	// Money is whole rupiah (see internal/money).
	product.CostPrice = roundMoney(product.CostPrice)
	product.SellPrice = roundMoney(product.SellPrice)

	// The opening balance is applied below through AdjustStock, so the row starts at zero.
	product.StockQty = 0
	if err := s.prodRepo.Create(product); err != nil {
		return nil, err
	}

	if initialStock > 0 {
		if err := s.prodRepo.AdjustStock(nil, product.ID, initialStock, "Opening stock at product creation", nil); err != nil {
			return nil, err
		}
	}
	return s.prodRepo.FindByID(product.ID)
}

func (s *productService) UpdateProduct(id uuid.UUID, input ProductUpdateInput, userID *uuid.UUID) (*models.Product, error) {
	if input.Category != nil {
		category := strings.ToUpper(strings.TrimSpace(*input.Category))
		if category != "RETAIL" && category != "BACKBAR" {
			return nil, errors.New("product category must be RETAIL or BACKBAR")
		}
		*input.Category = category
	}
	// An empty SKU means "leave it alone": the value may have been auto-generated.
	if input.SKU != nil && strings.TrimSpace(*input.SKU) == "" {
		input.SKU = nil
	}
	if input.Name != nil && strings.TrimSpace(*input.Name) == "" {
		return nil, errors.New("product name cannot be empty")
	}
	if (input.CostPrice != nil && *input.CostPrice < 0) || (input.SellPrice != nil && *input.SellPrice < 0) {
		return nil, errors.New("prices cannot be negative")
	}
	if input.StockQty != nil && *input.StockQty < 0 {
		return nil, errors.New("stock quantity cannot be negative")
	}
	// Map updates bypass GORM hooks, so money is normalised here too (whole rupiah).
	if input.CostPrice != nil {
		rounded := roundMoney(*input.CostPrice)
		input.CostPrice = &rounded
	}
	if input.SellPrice != nil {
		rounded := roundMoney(*input.SellPrice)
		input.SellPrice = &rounded
	}
	if input.StockQty != nil {
		rounded := math.Round(*input.StockQty*100) / 100
		input.StockQty = &rounded
	}

	if err := s.prodRepo.UpdateFields(id, input.fields()); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("product not found")
		}
		return nil, err
	}

	// A stock value typed in the product editor is an opname, not a silent overwrite: record
	// the difference so the movement log stays complete and auditable.
	if input.StockQty != nil {
		current, err := s.prodRepo.FindByID(id)
		if err != nil {
			return nil, err
		}
		if current.StockQty != *input.StockQty {
			if err := s.prodRepo.AdjustStock(nil, id, *input.StockQty, "Adjusted from product editor", userID); err != nil {
				return nil, err
			}
		}
	}

	return s.prodRepo.FindByID(id)
}

func (s *productService) DeleteProduct(id uuid.UUID) (bool, error) {
	used, err := s.prodRepo.CountUsage(id)
	if err != nil {
		return false, err
	}
	if used > 0 {
		// Referenced by a sale, a stock movement or a recipe: deactivate instead of deleting.
		return false, s.prodRepo.Delete(id)
	}
	return true, s.prodRepo.DeletePermanently(id)
}

func (s *productService) DeleteAllProducts() (int64, error) {
	return s.prodRepo.DeleteAll()
}

func (s *productService) GetLowStockProducts() ([]models.Product, error) {
	return s.prodRepo.FindLowStock()
}

// RestockProduct and StockOpname run inside a transaction. The repository locks the product
// row with SELECT ... FOR UPDATE, but that lock is only meaningful inside a transaction:
// called with a nil handle it ran in autocommit, so two concurrent adjustments could read the
// same stale quantity and one of them silently overwrote the other.
func (s *productService) RestockProduct(productID uuid.UUID, qty, cost float64, notes string, userID *uuid.UUID) error {
	if qty <= 0 {
		return errors.New("restock quantity must be greater than zero")
	}
	return s.prodRepo.GetDB().Transaction(func(tx *gorm.DB) error {
		return s.prodRepo.AddStock(tx, productID, qty, "PURCHASE_IN", cost, nil, notes, userID)
	})
}

func (s *productService) StockOpname(productID uuid.UUID, actualQty float64, notes string, userID *uuid.UUID) error {
	if actualQty < 0 {
		return errors.New("actual stock cannot be negative")
	}
	return s.prodRepo.GetDB().Transaction(func(tx *gorm.DB) error {
		return s.prodRepo.AdjustStock(tx, productID, actualQty, notes, userID)
	})
}

func (s *productService) GetStockMovements(productID *uuid.UUID, movementType string, limit int) ([]models.StockMovement, error) {
	return s.prodRepo.GetStockMovements(productID, movementType, limit)
}

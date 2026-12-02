package handlers

import (
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type ProductHandler struct {
	prodService services.ProductService
}

func NewProductHandler(prodService services.ProductService) *ProductHandler {
	return &ProductHandler{prodService: prodService}
}

type RestockRequest struct {
	ProductID uuid.UUID `json:"product_id" binding:"required"`
	Quantity  float64   `json:"quantity" binding:"required,gt=0"`
	CostPrice float64   `json:"cost_price"`
	Notes     string    `json:"notes"`
}

type StockOpnameRequest struct {
	ProductID uuid.UUID `json:"product_id" binding:"required"`
	ActualQty float64   `json:"actual_qty" binding:"required,gte=0"`
	Notes     string    `json:"notes"`
}

func canAccessProductCost(c *gin.Context) bool {
	roles, _ := c.Get(middleware.CtxRolesKey)
	roleSlugs, _ := roles.([]string)
	return !slices.Contains(roleSlugs, "cashier") || middleware.HasAnyPermission(c, "product:update", "product:manage")
}

func hideProductCosts(c *gin.Context, products []models.Product) {
	if !canAccessProductCost(c) {
		for i := range products {
			products[i].CostPrice = 0
		}
	}
}

func (h *ProductHandler) GetAllProducts(c *gin.Context) {
	category := c.Query("category") // 'RETAIL', 'BACKBAR'
	activeOnly := c.Query("active_only") != "false"
	list, err := h.prodService.GetAllProducts(category, activeOnly)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	hideProductCosts(c, list)
	SuccessResponse(c, list)
}

func (h *ProductHandler) GetLowStock(c *gin.Context) {
	list, err := h.prodService.GetLowStockProducts()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	hideProductCosts(c, list)
	SuccessResponse(c, list)
}

func (h *ProductHandler) GetProductByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid product ID")
		return
	}
	p, err := h.prodService.GetProductByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Product not found")
		return
	}
	if !canAccessProductCost(c) {
		p.CostPrice = 0
	}
	SuccessResponse(c, p)
}

// CreateProductRequest is the allow-list for creating a product. stock_qty is the OPENING
// balance only and is converted into a stock movement by the service.
type CreateProductRequest struct {
	SKU           string     `json:"sku" binding:"required,max=50"`
	Name          string     `json:"name" binding:"required,max=150"`
	Category      string     `json:"category" binding:"required,oneof=RETAIL BACKBAR"`
	CategoryID    *uuid.UUID `json:"category_id"`
	Unit          string     `json:"unit" binding:"required,max=30"`
	CostPrice     float64    `json:"cost_price"`
	SellPrice     float64    `json:"sell_price"`
	StockQty      float64    `json:"stock_qty"`
	MinStockAlert float64    `json:"min_stock_alert"`
	IsActive      *bool      `json:"is_active"`
}

func (h *ProductHandler) CreateProduct(c *gin.Context) {
	var req CreateProductRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	if !canAccessProductCost(c) {
		req.CostPrice = 0
	}
	p := models.Product{
		SKU:           strings.TrimSpace(req.SKU),
		Name:          strings.TrimSpace(req.Name),
		Category:      strings.ToUpper(req.Category),
		CategoryID:    req.CategoryID,
		Unit:          req.Unit,
		CostPrice:     req.CostPrice,
		SellPrice:     req.SellPrice,
		MinStockAlert: req.MinStockAlert,
		IsActive:      true,
	}
	if req.IsActive != nil {
		p.IsActive = *req.IsActive
	}

	created, err := h.prodService.CreateProduct(&p, req.StockQty)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, created, "Product created successfully")
}

func (h *ProductHandler) UpdateProduct(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid product ID")
		return
	}

	var req services.ProductUpdateInput
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	var userID *uuid.UUID
	if uid, exists := middleware.GetAuthUserID(c); exists {
		userID = &uid
	}

	updated, err := h.prodService.UpdateProduct(id, req, userID)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updated, "Product updated successfully")
}

func (h *ProductHandler) DeleteProduct(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid product ID")
		return
	}
	removed, err := h.prodService.DeleteProduct(id)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, gin.H{"permanently_deleted": removed}, "Produk dihapus")
}

func (h *ProductHandler) Restock(c *gin.Context) {
	var req RestockRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	var userID *uuid.UUID
	if uid, exists := middleware.GetAuthUserID(c); exists {
		userID = &uid
	}
	if err := h.prodService.RestockProduct(req.ProductID, req.Quantity, req.CostPrice, req.Notes, userID); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Stock restocked successfully")
}

func (h *ProductHandler) StockOpname(c *gin.Context) {
	var req StockOpnameRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	var userID *uuid.UUID
	if uid, exists := middleware.GetAuthUserID(c); exists {
		userID = &uid
	}
	if err := h.prodService.StockOpname(req.ProductID, req.ActualQty, req.Notes, userID); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Stock opname adjustment recorded successfully")
}

func (h *ProductHandler) GetMovements(c *gin.Context) {
	var prodID *uuid.UUID
	prodIDStr := c.Query("product_id")
	if prodIDStr != "" {
		if parsed, err := uuid.Parse(prodIDStr); err == nil {
			prodID = &parsed
		}
	}
	movementType := c.Query("movement_type")
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))

	list, err := h.prodService.GetStockMovements(prodID, movementType, limit)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	if !canAccessProductCost(c) {
		for i := range list {
			list[i].CostAtTime = 0
			if list[i].Product != nil {
				list[i].Product.CostPrice = 0
			}
		}
	}
	SuccessResponse(c, list)
}

// DeleteAll deactivates every active product; sales history and stock movements stay intact.
func (h *ProductHandler) DeleteAll(c *gin.Context) {
	count, err := h.prodService.DeleteAllProducts()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, gin.H{"deleted": count}, fmt.Sprintf("%d product berhasil dinonaktifkan", count))
}

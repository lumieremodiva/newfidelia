package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type DiscountHandler struct {
	discService services.DiscountService
}

func NewDiscountHandler(discService services.DiscountService) *DiscountHandler {
	return &DiscountHandler{discService: discService}
}

type DiscountRuleItemInput struct {
	ItemType string    `json:"item_type" binding:"required"` // 'SERVICE', 'PRODUCT'
	ItemID   uuid.UUID `json:"item_id" binding:"required"`
}

type CreateDiscountRuleRequest struct {
	Name              string                  `json:"name" binding:"required"`
	Scope             string                  `json:"scope" binding:"required"`         // 'ALL_ITEMS', 'SPECIFIC_ITEMS', 'TOTAL_BILL'
	DiscountType      string                  `json:"discount_type" binding:"required"` // 'PERCENT', 'FIXED_AMOUNT'
	DiscountValue     float64                 `json:"discount_value" binding:"required,gt=0"`
	MinOrderAmount    float64                 `json:"min_order_amount"`
	MaxDiscountAmount *float64                `json:"max_discount_amount"`
	StartDate         string                  `json:"start_date" binding:"required"` // YYYY-MM-DD
	EndDate           string                  `json:"end_date" binding:"required"`   // YYYY-MM-DD
	StartTime         *string                 `json:"start_time"`                    // HH:MM:SS
	EndTime           *string                 `json:"end_time"`                      // HH:MM:SS
	ApplicableDays    string                  `json:"applicable_days"`               // '1,2,3,4,5'
	IsActive          bool                    `json:"is_active"`
	Items             []DiscountRuleItemInput `json:"items"`
	TierIDs           []uuid.UUID             `json:"tier_ids"`
}

func (h *DiscountHandler) GetAllDiscounts(c *gin.Context) {
	activeOnly := c.Query("active_only") != "false"
	list, err := h.discService.GetAllDiscountRules(activeOnly)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, list)
}

func (h *DiscountHandler) GetDiscountByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid discount rule ID")
		return
	}
	rule, err := h.discService.GetDiscountRuleByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Discount rule not found")
		return
	}
	SuccessResponse(c, rule)
}

func (h *DiscountHandler) CreateDiscount(c *gin.Context) {
	var req CreateDiscountRuleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	rule := models.DiscountRule{
		Name:              req.Name,
		Scope:             req.Scope,
		DiscountType:      req.DiscountType,
		DiscountValue:     req.DiscountValue,
		MinOrderAmount:    req.MinOrderAmount,
		MaxDiscountAmount: req.MaxDiscountAmount,
		StartDate:         req.StartDate,
		EndDate:           req.EndDate,
		StartTime:         req.StartTime,
		EndTime:           req.EndTime,
		ApplicableDays:    req.ApplicableDays,
		IsActive:          req.IsActive,
	}

	var items []models.DiscountRuleItem
	for _, it := range req.Items {
		items = append(items, models.DiscountRuleItem{
			ItemType: it.ItemType,
			ItemID:   it.ItemID,
		})
	}

	created, err := h.discService.CreateDiscountRule(&rule, items, req.TierIDs)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	CreatedResponse(c, created, "Discount rule created successfully")
}

func (h *DiscountHandler) UpdateDiscount(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid discount rule ID")
		return
	}
	var req CreateDiscountRuleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	rule := models.DiscountRule{
		ID:                id,
		Name:              req.Name,
		Scope:             req.Scope,
		DiscountType:      req.DiscountType,
		DiscountValue:     req.DiscountValue,
		MinOrderAmount:    req.MinOrderAmount,
		MaxDiscountAmount: req.MaxDiscountAmount,
		StartDate:         req.StartDate,
		EndDate:           req.EndDate,
		StartTime:         req.StartTime,
		EndTime:           req.EndTime,
		ApplicableDays:    req.ApplicableDays,
		IsActive:          req.IsActive,
	}

	var items []models.DiscountRuleItem
	for _, it := range req.Items {
		items = append(items, models.DiscountRuleItem{
			DiscountRuleID: id,
			ItemType:       it.ItemType,
			ItemID:         it.ItemID,
		})
	}

	updated, err := h.discService.UpdateDiscountRule(&rule, items, req.TierIDs)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	SuccessResponse(c, updated, "Discount rule updated successfully")
}

func (h *DiscountHandler) DeleteDiscount(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid discount rule ID")
		return
	}
	if err := h.discService.DeleteDiscountRule(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Discount rule deleted successfully")
}

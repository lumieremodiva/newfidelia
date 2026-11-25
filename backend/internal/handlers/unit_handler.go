package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type UnitHandler struct {
	unitService services.UnitService
}

func NewUnitHandler(unitService services.UnitService) *UnitHandler {
	return &UnitHandler{unitService: unitService}
}

type CreateUnitRequest struct {
	Code        string `json:"code"`
	Name        string `json:"name" binding:"required"`
	Symbol      string `json:"symbol"`
	Description string `json:"description"`
	IsActive    *bool  `json:"is_active"`
}

type UpdateUnitRequest struct {
	Code        string `json:"code"`
	Name        string `json:"name" binding:"required"`
	Symbol      string `json:"symbol"`
	Description string `json:"description"`
	IsActive    *bool  `json:"is_active"`
}

func (h *UnitHandler) GetAllUnits(c *gin.Context) {
	activeOnly := c.Query("active_only") == "true"
	units, err := h.unitService.GetUnits(activeOnly)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, units)
}

func (h *UnitHandler) GetUnitByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID satuan tidak valid")
		return
	}
	unit, err := h.unitService.GetUnitByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Satuan tidak ditemukan")
		return
	}
	SuccessResponse(c, unit)
}

func (h *UnitHandler) CreateUnit(c *gin.Context) {
	var req CreateUnitRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	unit := models.Unit{
		Code:        req.Code,
		Name:        req.Name,
		Symbol:      req.Symbol,
		Description: req.Description,
		IsActive:    isActive,
	}

	created, err := h.unitService.CreateUnit(&unit)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, created, "Satuan / tolok ukur berhasil dibuat")
}

func (h *UnitHandler) UpdateUnit(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID satuan tidak valid")
		return
	}

	var req UpdateUnitRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	unit := models.Unit{
		ID:          id,
		Code:        req.Code,
		Name:        req.Name,
		Symbol:      req.Symbol,
		Description: req.Description,
		IsActive:    isActive,
	}

	updated, err := h.unitService.UpdateUnit(&unit)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updated, "Satuan / tolok ukur berhasil diperbarui")
}

func (h *UnitHandler) DeleteUnit(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID satuan tidak valid")
		return
	}

	if err := h.unitService.DeleteUnit(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Satuan berhasil dihapus")
}

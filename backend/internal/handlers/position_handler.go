package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type PositionHandler struct {
	posService services.PositionService
}

func NewPositionHandler(posService services.PositionService) *PositionHandler {
	return &PositionHandler{posService: posService}
}

type CreatePositionRequest struct {
	Name string `json:"name" binding:"required"`
}

type UpdatePositionRequest struct {
	Name     string `json:"name" binding:"required"`
	IsActive bool   `json:"is_active"`
}

func (h *PositionHandler) GetAllPositions(c *gin.Context) {
	positions, err := h.posService.GetAllPositions()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, positions)
}

func (h *PositionHandler) GetPositionByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid position ID")
		return
	}
	pos, err := h.posService.GetPositionByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Position not found")
		return
	}
	SuccessResponse(c, pos)
}

func (h *PositionHandler) CreatePosition(c *gin.Context) {
	var req CreatePositionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	pos, err := h.posService.CreatePosition(req.Name)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, pos, "Position created successfully")
}

func (h *PositionHandler) UpdatePosition(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid position ID")
		return
	}
	var req UpdatePositionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	pos, err := h.posService.UpdatePosition(id, req.Name, req.IsActive)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, pos, "Position updated successfully")
}

func (h *PositionHandler) DeletePosition(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid position ID")
		return
	}
	if err := h.posService.DeletePosition(id); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Position deleted successfully")
}

type AddPositionStaffRequest struct {
	UserID uuid.UUID `json:"user_id" binding:"required"`
}

func (h *PositionHandler) AddStaff(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid position ID")
		return
	}
	var req AddPositionStaffRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	if err := h.posService.AddStaff(id, req.UserID); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Staff added to position successfully")
}

func (h *PositionHandler) RemoveStaff(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid position ID")
		return
	}
	userID, err := uuid.Parse(c.Param("userId"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid user ID")
		return
	}
	if err := h.posService.RemoveStaff(id, userID); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, nil, "Staff removed from position successfully")
}

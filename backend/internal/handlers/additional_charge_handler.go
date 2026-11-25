package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type AdditionalChargeHandler struct {
	service services.AdditionalChargeService
}

func NewAdditionalChargeHandler(service services.AdditionalChargeService) *AdditionalChargeHandler {
	return &AdditionalChargeHandler{service: service}
}

func (h *AdditionalChargeHandler) GetAll(c *gin.Context) {
	activeOnly := c.Query("active_only") != "false"
	charges, err := h.service.GetAll(activeOnly)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, charges)
}

func (h *AdditionalChargeHandler) GetByID(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID tidak valid")
		return
	}

	charge, err := h.service.GetByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, err.Error())
		return
	}
	SuccessResponse(c, charge)
}

func (h *AdditionalChargeHandler) Create(c *gin.Context) {
	var req services.CreateAdditionalChargeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Input tidak valid: "+err.Error())
		return
	}

	charge, err := h.service.Create(req)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	CreatedResponse(c, charge, "Biaya tambahan berhasil dibuat")
}

func (h *AdditionalChargeHandler) Update(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID tidak valid")
		return
	}

	var req services.UpdateAdditionalChargeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Input tidak valid: "+err.Error())
		return
	}

	charge, err := h.service.Update(id, req)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, charge, "Biaya tambahan berhasil diperbarui")
}

func (h *AdditionalChargeHandler) Delete(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID tidak valid")
		return
	}

	if err := h.service.Delete(id); err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, nil, "Biaya tambahan berhasil dihapus")
}

func (h *AdditionalChargeHandler) ToggleActive(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID tidak valid")
		return
	}

	charge, err := h.service.ToggleActive(id)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, charge, "Status biaya tambahan berhasil diubah")
}

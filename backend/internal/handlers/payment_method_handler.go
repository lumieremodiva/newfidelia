package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type PaymentMethodHandler struct {
	service services.PaymentMethodService
}

func NewPaymentMethodHandler(service services.PaymentMethodService) *PaymentMethodHandler {
	return &PaymentMethodHandler{service: service}
}

func (h *PaymentMethodHandler) GetAll(c *gin.Context) {
	activeOnly := c.Query("active_only") != "false"
	list, err := h.service.GetAll(activeOnly)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, list)
}

func (h *PaymentMethodHandler) GetByID(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "invalid payment method id")
		return
	}

	pm, err := h.service.GetByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "payment method not found")
		return
	}

	SuccessResponse(c, pm)
}

func (h *PaymentMethodHandler) Create(c *gin.Context) {
	var req services.CreatePaymentMethodRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	pm, err := h.service.Create(req)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	CreatedResponse(c, pm)
}

func (h *PaymentMethodHandler) Update(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "invalid payment method id")
		return
	}

	var req services.UpdatePaymentMethodRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	pm, err := h.service.Update(id, req)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	SuccessResponse(c, pm)
}

func (h *PaymentMethodHandler) Delete(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "invalid payment method id")
		return
	}

	if err := h.service.Delete(id); err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, nil, "metode pembayaran berhasil dihapus")
}

func (h *PaymentMethodHandler) ToggleActive(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "invalid payment method id")
		return
	}

	pm, err := h.service.ToggleActive(id)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	SuccessResponse(c, pm)
}

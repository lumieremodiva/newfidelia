package handlers

import (
	"fmt"
	"net/http"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type ServiceHandler struct {
	srvService services.ServiceService
}

func NewServiceHandler(srvService services.ServiceService) *ServiceHandler {
	return &ServiceHandler{srvService: srvService}
}

type SetRecipeItemRequest struct {
	ProductID    uuid.UUID `json:"product_id" binding:"required"`
	Unit         string    `json:"unit"`
	QuantityUsed float64   `json:"quantity_used" binding:"required,gt=0"`
}

type SetRecipesRequest struct {
	Recipes []SetRecipeItemRequest `json:"recipes"`
}

func (h *ServiceHandler) GetAllServices(c *gin.Context) {
	category := c.Query("category")
	activeOnly := c.Query("active_only") != "false"
	list, err := h.srvService.GetAllServices(category, activeOnly)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, list)
}

func (h *ServiceHandler) GetServiceByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid service ID")
		return
	}
	s, err := h.srvService.GetServiceByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Service not found")
		return
	}
	SuccessResponse(c, s)
}

func (h *ServiceHandler) CreateService(c *gin.Context) {
	var s models.Service
	if err := c.ShouldBindJSON(&s); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	created, err := h.srvService.CreateService(&s)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	CreatedResponse(c, created, "Service created successfully")
}

func (h *ServiceHandler) UpdateService(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid service ID")
		return
	}
	var s models.Service
	if err := c.ShouldBindJSON(&s); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	s.ID = id
	updated, err := h.srvService.UpdateService(&s)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, updated, "Service updated successfully")
}

func (h *ServiceHandler) DeleteService(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid service ID")
		return
	}
	removed, err := h.srvService.DeleteService(id)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, gin.H{"permanently_deleted": removed}, "Layanan dihapus")
}

// BOM Recipes
func (h *ServiceHandler) GetRecipes(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid service ID")
		return
	}
	recipes, err := h.srvService.GetServiceRecipes(id)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, recipes)
}

func (h *ServiceHandler) SetRecipes(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid service ID")
		return
	}
	var req SetRecipesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	var recipeModels []models.ServiceRecipe
	for _, r := range req.Recipes {
		recipeModels = append(recipeModels, models.ServiceRecipe{
			ServiceID:    id,
			ProductID:    r.ProductID,
			Unit:         r.Unit,
			QuantityUsed: r.QuantityUsed,
		})
	}

	recipes, err := h.srvService.SetServiceRecipes(id, recipeModels)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, recipes, "BOM recipes updated successfully")
}

// DeleteAll deactivates every active service; sales history stays intact.
func (h *ServiceHandler) DeleteAll(c *gin.Context) {
	h.deactivateServices(c, nil)
}

func (h *ServiceHandler) DeleteSelected(c *gin.Context) {
	var req struct {
		IDs []uuid.UUID `json:"ids" binding:"required,min=1"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Pilih minimal satu layanan dengan ID yang valid")
		return
	}
	h.deactivateServices(c, req.IDs)
}

func (h *ServiceHandler) deactivateServices(c *gin.Context, ids []uuid.UUID) {
	count, err := h.srvService.DeleteAllServices(ids...)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	SuccessResponse(c, gin.H{"deleted": count}, fmt.Sprintf("%d layanan berhasil dinonaktifkan", count))
}

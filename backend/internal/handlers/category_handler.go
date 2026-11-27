package handlers

import (
	"fmt"
	"net/http"

	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type CategoryHandler struct {
	service services.CategoryService
}

func NewCategoryHandler(service services.CategoryService) *CategoryHandler {
	return &CategoryHandler{service: service}
}

func (h *CategoryHandler) GetAll(c *gin.Context) {
	catType := c.Query("type")
	cats, err := h.service.GetAllCategories(catType)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal mengambil daftar kategori: "+err.Error())
		return
	}
	SuccessResponse(c, cats)
}

func (h *CategoryHandler) GetByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID kategori tidak valid")
		return
	}
	cat, err := h.service.GetCategoryByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Kategori tidak ditemukan")
		return
	}
	SuccessResponse(c, cat)
}

func (h *CategoryHandler) Create(c *gin.Context) {
	var req services.CreateCategoryDTO
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Data tidak valid: "+err.Error())
		return
	}
	cat, err := h.service.CreateCategory(req)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal membuat kategori: "+err.Error())
		return
	}
	CreatedResponse(c, cat, "Kategori berhasil dibuat")
}

func (h *CategoryHandler) Update(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID kategori tidak valid")
		return
	}
	var req services.UpdateCategoryDTO
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Data tidak valid: "+err.Error())
		return
	}
	cat, err := h.service.UpdateCategory(id, req)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal memperbarui kategori: "+err.Error())
		return
	}
	SuccessResponse(c, cat, "Kategori berhasil diperbarui")
}

func (h *CategoryHandler) Delete(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID kategori tidak valid")
		return
	}
	removed, err := h.service.DeleteCategory(id)
	if err != nil {
		// The service refuses to delete a category that still groups items; that is a client
		// problem (409/400), not a server failure.
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	if !removed {
		ErrorResponse(c, http.StatusBadRequest, "Kategori tidak dapat dihapus")
		return
	}
	SuccessResponse(c, gin.H{"permanently_deleted": true}, "Kategori dihapus")
}

// DeleteAll removes every category that is not used by any service or product. Categories
// still in use are reported back so the caller knows why nothing happened to them.
func (h *CategoryHandler) DeleteAll(c *gin.Context) {
	count, err := h.service.DeleteAllEmptyCategories()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal menghapus semua kategori: "+err.Error())
		return
	}
	SuccessResponse(c, gin.H{"deleted": count}, fmt.Sprintf("%d kategori yang kosong berhasil dihapus", count))
}

type AddCategoryItemRequest struct {
	ItemType string    `json:"item_type" binding:"required"` // 'SERVICE' or 'PRODUCT'
	ItemID   uuid.UUID `json:"item_id" binding:"required"`
}

func (h *CategoryHandler) AddItem(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID kategori tidak valid")
		return
	}

	var req AddCategoryItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Payload tidak valid: "+err.Error())
		return
	}

	if err := h.service.AddItem(id, req.ItemType, req.ItemID); err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal menambahkan item ke kategori: "+err.Error())
		return
	}

	SuccessResponse(c, nil, "Item berhasil ditambahkan ke kategori")
}

func (h *CategoryHandler) RemoveItem(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID kategori tidak valid")
		return
	}

	itemID, err := uuid.Parse(c.Param("itemId"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID item tidak valid")
		return
	}

	itemType := c.Query("item_type")
	if itemType == "" {
		itemType = "SERVICE"
	}

	if err := h.service.RemoveItem(id, itemType, itemID); err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal melepaskan item dari kategori: "+err.Error())
		return
	}

	SuccessResponse(c, nil, "Item berhasil dilepaskan dari kategori")
}

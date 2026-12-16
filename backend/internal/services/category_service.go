package services

import (
	"fmt"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
)

type CategoryService interface {
	GetAllCategories(categoryType string) ([]models.Category, error)
	// GetAllCategoriesIncludingDeleted is for the Excel importer only.
	GetAllCategoriesIncludingDeleted() ([]models.Category, error)
	// RestoreCategory revives a soft-deleted category (used when re-importing a name).
	RestoreCategory(id uuid.UUID) error
	// SetPosTabOrder menyimpan urutan tab kasir sesuai posisi hasil drag & drop.
	SetPosTabOrder(items []PosTabOrderItem) error
	GetCategoryByID(id uuid.UUID) (*models.Category, error)
	CreateCategory(req CreateCategoryDTO) (*models.Category, error)
	UpdateCategory(id uuid.UUID, req UpdateCategoryDTO) (*models.Category, error)
	// DeleteCategory permanently removes an empty category and refuses to delete one that
	// still groups services or products.
	DeleteCategory(id uuid.UUID) (bool, error)
	// DeleteAllCategories deletes every category. Services and products that still reference
	// a category are detached (not deleted), so no catalogue or sales data is lost. Returns
	// the number of categories deleted and items detached.
	DeleteAllCategories(ids ...uuid.UUID) (categories int64, services int64, products int64, err error)
	AddItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error
	RemoveItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error
}

type CreateCategoryDTO struct {
	Name        string `json:"name" binding:"required"`
	Type        string `json:"type" binding:"required"` // 'SERVICE', 'PRODUCT', 'BOTH'
	Description string `json:"description"`
}

type UpdateCategoryDTO struct {
	Name        *string `json:"name"`
	Type        *string `json:"type"`
	Description *string `json:"description"`
	IsActive    *bool   `json:"is_active"`
	// ShowInPos = tampilkan kategori ini sebagai tab di katalog kasir.
	ShowInPos *bool `json:"show_in_pos"`
}

// PosTabOrderItem adalah satu entri urutan tab kasir (1 = paling kiri).
type PosTabOrderItem struct {
	ID    uuid.UUID `json:"id" binding:"required"`
	Order int       `json:"order"`
}

type categoryService struct {
	repo repository.CategoryRepository
}

func NewCategoryService(repo repository.CategoryRepository) CategoryService {
	return &categoryService{repo: repo}
}

func (s *categoryService) GetAllCategories(categoryType string) ([]models.Category, error) {
	return s.repo.FindAll(categoryType)
}

func (s *categoryService) GetAllCategoriesIncludingDeleted() ([]models.Category, error) {
	return s.repo.FindAllIncludingDeleted()
}

func (s *categoryService) RestoreCategory(id uuid.UUID) error {
	return s.repo.Restore(id)
}

func (s *categoryService) SetPosTabOrder(items []PosTabOrderItem) error {
	orders := make(map[uuid.UUID]int, len(items))
	for _, item := range items {
		orders[item.ID] = item.Order
	}
	return s.repo.UpdatePosTabOrders(orders)
}

func (s *categoryService) GetCategoryByID(id uuid.UUID) (*models.Category, error) {
	return s.repo.FindByID(id)
}

func (s *categoryService) CreateCategory(req CreateCategoryDTO) (*models.Category, error) {
	cat := &models.Category{
		Name:        strings.TrimSpace(req.Name),
		Type:        req.Type,
		Description: req.Description,
		IsActive:    true,
		ShowInPos:   true,
	}
	if err := s.repo.Create(cat); err != nil {
		return nil, err
	}
	return cat, nil
}

func (s *categoryService) UpdateCategory(id uuid.UUID, req UpdateCategoryDTO) (*models.Category, error) {
	cat, err := s.repo.FindByID(id)
	if err != nil {
		return nil, err
	}
	if req.Name != nil {
		cat.Name = strings.TrimSpace(*req.Name)
	}
	if req.Type != nil {
		cat.Type = *req.Type
	}
	if req.Description != nil {
		cat.Description = *req.Description
	}

	if req.ShowInPos != nil {
		cat.ShowInPos = *req.ShowInPos
	}
	if req.IsActive != nil {
		cat.IsActive = *req.IsActive
	}
	if err := s.repo.Update(cat); err != nil {
		return nil, err
	}
	return cat, nil
}

func (s *categoryService) DeleteCategory(id uuid.UUID) (bool, error) {
	items, err := s.repo.CountItems(id)
	if err != nil {
		return false, err
	}
	if items > 0 {
		return false, fmt.Errorf("kategori masih dipakai oleh %d layanan/produk; pindahkan atau hapus itemnya dulu", items)
	}
	return true, s.repo.DeletePermanently(id)
}

func (s *categoryService) DeleteAllCategories(ids ...uuid.UUID) (int64, int64, int64, error) {
	return s.repo.DeleteAllDetaching(ids...)
}

func (s *categoryService) AddItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error {
	return s.repo.AddItem(categoryID, itemType, itemID)
}

func (s *categoryService) RemoveItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error {
	return s.repo.RemoveItem(categoryID, itemType, itemID)
}

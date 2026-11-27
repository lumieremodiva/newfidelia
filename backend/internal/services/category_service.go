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
	GetCategoryByID(id uuid.UUID) (*models.Category, error)
	CreateCategory(req CreateCategoryDTO) (*models.Category, error)
	UpdateCategory(id uuid.UUID, req UpdateCategoryDTO) (*models.Category, error)
	// DeleteCategory permanently removes an empty category and refuses to delete one that
	// still groups services or products.
	DeleteCategory(id uuid.UUID) (bool, error)
	// DeleteAllEmptyCategories removes every category that still groups services or
	// products, and reports how many were removed.
	DeleteAllEmptyCategories() (int64, error)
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

func (s *categoryService) GetCategoryByID(id uuid.UUID) (*models.Category, error) {
	return s.repo.FindByID(id)
}

func (s *categoryService) CreateCategory(req CreateCategoryDTO) (*models.Category, error) {
	cat := &models.Category{
		Name:        strings.TrimSpace(req.Name),
		Type:        req.Type,
		Description: req.Description,
		IsActive:    true,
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

func (s *categoryService) DeleteAllEmptyCategories() (int64, error) {
	return s.repo.DeleteAllEmpty()
}

func (s *categoryService) AddItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error {
	return s.repo.AddItem(categoryID, itemType, itemID)
}

func (s *categoryService) RemoveItem(categoryID uuid.UUID, itemType string, itemID uuid.UUID) error {
	return s.repo.RemoveItem(categoryID, itemType, itemID)
}

package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type PositionRepository interface {
	FindAll() ([]models.Position, error)
	FindByID(id uuid.UUID) (*models.Position, error)
	Create(pos *models.Position) error
	Update(pos *models.Position) error
	Delete(id uuid.UUID) error
}

type positionRepository struct {
	db *gorm.DB
}

func NewPositionRepository(db *gorm.DB) PositionRepository {
	return &positionRepository{db: db}
}

// positionUserColumns is the safe projection of users attached to a position. The full User
// row carries salary, NIK and bank details; GET /positions is reachable by every logged-in
// account, so only identity and assignment columns are loaded.
const positionUserColumns = "id, username, full_name, job_title, position_id, employee_id, is_active"

func preloadPositionUsers(db *gorm.DB) *gorm.DB {
	return db.Preload("Users", func(q *gorm.DB) *gorm.DB {
		return q.Select(positionUserColumns)
	}).Preload("Users.Roles")
}

func (r *positionRepository) FindAll() ([]models.Position, error) {
	var positions []models.Position
	err := preloadPositionUsers(r.db).Order("name ASC").Find(&positions).Error
	return positions, err
}

func (r *positionRepository) FindByID(id uuid.UUID) (*models.Position, error) {
	var pos models.Position
	err := preloadPositionUsers(r.db).Where("id = ?", id).First(&pos).Error
	if err != nil {
		return nil, err
	}
	return &pos, nil
}

func (r *positionRepository) Create(pos *models.Position) error {
	return r.db.Create(pos).Error
}

func (r *positionRepository) Update(pos *models.Position) error {
	return r.db.Save(pos).Error
}

func (r *positionRepository) Delete(id uuid.UUID) error {
	return r.db.Delete(&models.Position{}, "id = ?", id).Error
}

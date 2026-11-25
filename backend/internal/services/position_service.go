package services

import (
	"errors"
	"fmt"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
)

type PositionService interface {
	GetAllPositions() ([]models.Position, error)
	GetPositionByID(id uuid.UUID) (*models.Position, error)
	CreatePosition(name string) (*models.Position, error)
	UpdatePosition(id uuid.UUID, name string, isActive bool) (*models.Position, error)
	DeletePosition(id uuid.UUID) error
	AddStaff(positionID uuid.UUID, userID uuid.UUID) error
	RemoveStaff(positionID uuid.UUID, userID uuid.UUID) error
}

type positionService struct {
	posRepo  repository.PositionRepository
	userRepo repository.UserRepository
}

func NewPositionService(posRepo repository.PositionRepository, userRepo repository.UserRepository) PositionService {
	return &positionService{
		posRepo:  posRepo,
		userRepo: userRepo,
	}
}

func (s *positionService) GetAllPositions() ([]models.Position, error) {
	return s.posRepo.FindAll()
}

func (s *positionService) GetPositionByID(id uuid.UUID) (*models.Position, error) {
	return s.posRepo.FindByID(id)
}

func (s *positionService) CreatePosition(name string) (*models.Position, error) {
	pos := &models.Position{
		Name:     strings.TrimSpace(name),
		IsActive: true,
	}
	if err := s.posRepo.Create(pos); err != nil {
		return nil, err
	}
	return pos, nil
}

func (s *positionService) UpdatePosition(id uuid.UUID, name string, isActive bool) (*models.Position, error) {
	pos, err := s.posRepo.FindByID(id)
	if err != nil {
		return nil, errors.New("jabatan tidak ditemukan")
	}

	pos.Name = strings.TrimSpace(name)
	pos.IsActive = isActive

	if err := s.posRepo.Update(pos); err != nil {
		return nil, err
	}
	return pos, nil
}

func (s *positionService) DeletePosition(id uuid.UUID) error {
	pos, err := s.posRepo.FindByID(id)
	if err != nil {
		return errors.New("jabatan tidak ditemukan")
	}
	if len(pos.Users) > 0 {
		return errors.New("tidak dapat menghapus jabatan yang masih digunakan oleh akun pengguna")
	}
	return s.posRepo.Delete(id)
}

func (s *positionService) AddStaff(positionID uuid.UUID, userID uuid.UUID) error {
	pos, err := s.posRepo.FindByID(positionID)
	if err != nil {
		return errors.New("jabatan tujuan tidak ditemukan")
	}
	user, err := s.userRepo.FindByID(userID)
	if err != nil {
		return errors.New("user tidak ditemukan")
	}

	if user.PositionID != nil && *user.PositionID != pos.ID {
		prevPosName := user.JobTitle
		if user.Position != nil && user.Position.Name != "" {
			prevPosName = user.Position.Name
		}
		if prevPosName == "" {
			prevPosName = "jabatan lain"
		}
		displayName := user.FullName
		if displayName == "" {
			displayName = user.Username
		}
		return fmt.Errorf("staf '%s' sudah memiliki jabatan '%s'. Lepaskan terlebih dahulu dari jabatan lamanya", displayName, prevPosName)
	}

	return s.userRepo.UpdatePosition(userID, &pos.ID, pos.Name)
}

func (s *positionService) RemoveStaff(positionID uuid.UUID, userID uuid.UUID) error {
	_, err := s.userRepo.FindByID(userID)
	if err != nil {
		return errors.New("user tidak ditemukan")
	}

	return s.userRepo.UpdatePosition(userID, nil, "")
}

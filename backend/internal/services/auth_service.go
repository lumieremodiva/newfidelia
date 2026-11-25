package services

import (
	"errors"

	"github.com/fidelia/pos-backend/internal/config"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/fidelia/pos-backend/internal/utils"
	"github.com/google/uuid"
)

type AuthService interface {
	Login(identifier, password string) (string, *models.UserWithPermissions, error)
	GetProfile(userID uuid.UUID) (*models.UserWithPermissions, error)
}

type authService struct {
	userRepo repository.UserRepository
	cfg      *config.Config
}

func NewAuthService(userRepo repository.UserRepository, cfg *config.Config) AuthService {
	return &authService{userRepo: userRepo, cfg: cfg}
}

func (s *authService) Login(identifier, password string) (string, *models.UserWithPermissions, error) {
	user, err := s.userRepo.FindByUsernameOrEmail(identifier)
	if err != nil {
		return "", nil, errors.New("invalid credentials")
	}

	if !user.IsActive || !utils.CheckPassword(user.PasswordHash, password) {
		// Same message for both cases so an attacker cannot probe which usernames exist.
		return "", nil, errors.New("invalid credentials")
	}

	// Extract roles and permissions. Authority comes ONLY from assigned roles: a username such
	// as "admin" or "sysadmin" must never grant anything by itself.
	var roleSlugs []string
	for _, r := range user.Roles {
		roleSlugs = append(roleSlugs, r.Slug)
	}

	permissions, err := s.userRepo.GetUserPermissions(user.ID)
	if err != nil {
		return "", nil, err
	}

	token, err := utils.GenerateJWT(
		s.cfg.JWTSecret,
		s.cfg.JWTExpHours,
		user.ID,
		user.Username,
		user.Email,
		user.EmployeeID,
		roleSlugs,
		permissions,
	)
	if err != nil {
		return "", nil, err
	}

	userWithPerms := &models.UserWithPermissions{
		User:        *user,
		Permissions: permissions,
	}

	return token, userWithPerms, nil
}

func (s *authService) GetProfile(userID uuid.UUID) (*models.UserWithPermissions, error) {
	user, err := s.userRepo.FindByID(userID)
	if err != nil {
		return nil, err
	}

	permissions, err := s.userRepo.GetUserPermissions(user.ID)
	if err != nil {
		return nil, err
	}

	return &models.UserWithPermissions{
		User:        *user,
		Permissions: permissions,
	}, nil
}

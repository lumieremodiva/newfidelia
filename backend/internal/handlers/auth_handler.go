package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
)

type AuthHandler struct {
	authService services.AuthService
}

func NewAuthHandler(authService services.AuthService) *AuthHandler {
	return &AuthHandler{authService: authService}
}

type LoginRequest struct {
	Identifier      string `json:"identifier"`
	UsernameOrEmail string `json:"username_or_email"`
	Username        string `json:"username"`
	Email           string `json:"email"`
	Password        string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token string      `json:"token"`
	User  interface{} `json:"user"`
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Username/Email and Password are required")
		return
	}

	identifier := req.Identifier
	if identifier == "" {
		identifier = req.UsernameOrEmail
	}
	if identifier == "" {
		identifier = req.Username
	}
	if identifier == "" {
		identifier = req.Email
	}

	if identifier == "" {
		ErrorResponse(c, http.StatusBadRequest, "Identifier (username/email) is required")
		return
	}

	c.Set("login_identifier", identifier)

	token, user, err := h.authService.Login(identifier, req.Password)

	if err != nil {
		ErrorResponse(c, http.StatusUnauthorized, err.Error())
		return
	}

	SuccessResponse(c, LoginResponse{
		Token: token,
		User:  user,
	}, "Login successful")
}

func (h *AuthHandler) GetMe(c *gin.Context) {
	userID, exists := middleware.GetAuthUserID(c)
	if !exists {
		ErrorResponse(c, http.StatusUnauthorized, "Unauthorized")
		return
	}

	profile, err := h.authService.GetProfile(userID)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "User profile not found")
		return
	}

	SuccessResponse(c, profile)
}

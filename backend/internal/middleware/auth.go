package middleware

import (
	"net/http"
	"strings"

	"github.com/fidelia/pos-backend/internal/config"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/fidelia/pos-backend/internal/utils"
	"github.com/gin-gonic/gin"
)

const (
	CtxUserIDKey      = "user_id"
	CtxUsernameKey    = "username"
	CtxEmailKey       = "email"
	CtxEmployeeIDKey  = "employee_id"
	CtxRolesKey       = "roles"
	CtxPermissionsKey = "permissions"
)

// AuthMiddleware validates the bearer token and then REVALIDATES the account against the
// database on every request. The token is only proof of identity; the authority (account
// status, roles and permissions) always comes from live data, so deactivating a user or
// revoking a role takes effect immediately instead of surviving until the token expires.
func AuthMiddleware(userRepo repository.UserRepository, cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "Authorization header missing",
			})
			return
		}

		parts := strings.SplitN(authHeader, " ", 2)
		if !(len(parts) == 2 && strings.ToLower(parts[0]) == "bearer") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "Invalid authorization format, must be Bearer token",
			})
			return
		}

		claims, err := utils.ValidateJWT(cfg.JWTSecret, parts[1])
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "Invalid or expired token: " + err.Error(),
			})
			return
		}

		user, roleSlugs, permissions, err := userRepo.FindSessionState(claims.UserID)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "Session is no longer valid, please sign in again",
			})
			return
		}

		if !user.IsActive {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "User account is deactivated",
			})
			return
		}

		// Inject live identity and authority into the Gin context.
		c.Set(CtxUserIDKey, user.ID)
		c.Set(CtxUsernameKey, user.Username)
		c.Set(CtxEmailKey, user.Email)
		c.Set(CtxRolesKey, roleSlugs)
		c.Set(CtxPermissionsKey, permissions)
		if user.EmployeeID != nil {
			c.Set(CtxEmployeeIDKey, *user.EmployeeID)
		}

		c.Next()
	}
}

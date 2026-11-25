package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// RequirePermission checks if the authenticated user has the required permission code
// Super Admin / SysAdmin role automatically bypasses all checks.
func RequirePermission(requiredPermission string) gin.HandlerFunc {
	return RequireAnyPermission(requiredPermission)
}

// RequireAnyPermission checks if user has at least one of the specified permission codes
func RequireAnyPermission(requiredPermissions ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		rolesVal, exists := c.Get(CtxRolesKey)
		if exists {
			if roles, ok := rolesVal.([]string); ok {
				for _, r := range roles {
					if r == "super_admin" || r == "sysadmin" || r == "owner" {
						c.Next()
						return
					}
				}
			}
		}

		permsVal, exists := c.Get(CtxPermissionsKey)
		if exists {
			if perms, ok := permsVal.([]string); ok {
				for _, p := range perms {
					if p == "*:*" {
						c.Next()
						return
					}
					for _, req := range requiredPermissions {
						if p == req {
							c.Next()
							return
						}
					}
				}
			}
		}

		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
			"success": false,
			"error":   "Access denied: Missing required permission",
		})
	}
}

// RequireAnyRole checks if user has at least one of specified roles
func RequireAnyRole(allowedRoles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		rolesVal, exists := c.Get(CtxRolesKey)
		if !exists {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "Access denied: No roles attached to token",
			})
			return
		}

		roles, ok := rolesVal.([]string)
		if !ok {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "Access denied: Invalid roles format",
			})
			return
		}

		for _, r := range roles {
			if r == "super_admin" || r == "sysadmin" || r == "owner" {
				c.Next()
				return
			}
			for _, allowed := range allowedRoles {
				if r == allowed {
					c.Next()
					return
				}
			}
		}

		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
			"success": false,
			"error":   "Access denied: Role not authorized for this resource",
		})
	}
}

// HasAnyPermission reports whether the authenticated caller holds at least one of the given
// permission codes (or a super role / wildcard). Handlers use it when a fallback branch must
// be restricted to privileged accounts, instead of trusting a value from the request body.
func HasAnyPermission(c *gin.Context, requiredPermissions ...string) bool {
	if rolesVal, exists := c.Get(CtxRolesKey); exists {
		if roles, ok := rolesVal.([]string); ok {
			for _, r := range roles {
				if r == "super_admin" || r == "sysadmin" || r == "owner" {
					return true
				}
			}
		}
	}

	permsVal, exists := c.Get(CtxPermissionsKey)
	if !exists {
		return false
	}
	perms, ok := permsVal.([]string)
	if !ok {
		return false
	}
	for _, p := range perms {
		if p == "*:*" {
			return true
		}
		for _, req := range requiredPermissions {
			if p == req {
				return true
			}
		}
	}
	return false
}

// GetAuthEmployeeID helper extracts employee ID from context if available
func GetAuthEmployeeID(c *gin.Context) (*uuid.UUID, bool) {
	empVal, exists := c.Get(CtxEmployeeIDKey)
	if !exists {
		return nil, false
	}
	empID, ok := empVal.(uuid.UUID)
	if !ok {
		return nil, false
	}
	return &empID, true
}

// GetAuthUserID helper extracts user ID from context
func GetAuthUserID(c *gin.Context) (uuid.UUID, bool) {
	userVal, exists := c.Get(CtxUserIDKey)
	if !exists {
		return uuid.Nil, false
	}
	userID, ok := userVal.(uuid.UUID)
	if !ok {
		return uuid.Nil, false
	}
	return userID, true
}

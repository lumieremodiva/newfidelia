package middleware

import (
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/config"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func CORSMiddleware(cfg *config.Config) gin.HandlerFunc {
	// Auth uses the Authorization header, not cookies, so credentials are never needed.
	// AllowCredentials with a wildcard origin is rejected by browsers, so the origin
	// whitelist comes from config (APP_URL) with localhost dev ports as a fallback.
	if cfg == nil || !cfg.IsProduction() {
		// Dev/preview hosts (localhost ports, *.vercel.run preview URLs) are not known
		// in advance, so allow any origin; auth uses the Authorization header, never
		// cookies, so a wildcard is safe without credentials.
		return cors.New(cors.Config{
			AllowMethods:  []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
			AllowHeaders:  []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Requested-With"},
			ExposeHeaders: []string{"Content-Length", "Content-Disposition"},
			AllowOrigins:  []string{"*"},
			MaxAge:        12 * time.Hour,
		})
	}

	origins := []string{}
	if cfg != nil && strings.TrimSpace(cfg.AppURL) != "" {
		origins = append(origins, strings.TrimRight(strings.TrimSpace(cfg.AppURL), "/"))
	}

	return cors.New(cors.Config{
		AllowOrigins:     origins,
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Requested-With"},
		ExposeHeaders:    []string{"Content-Length", "Content-Disposition"},
		AllowCredentials: false,
		MaxAge:           12 * time.Hour,
	})
}

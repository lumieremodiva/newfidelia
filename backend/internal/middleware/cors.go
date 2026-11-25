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
	origins := []string{}
	if cfg != nil && strings.TrimSpace(cfg.AppURL) != "" {
		origins = append(origins, strings.TrimRight(strings.TrimSpace(cfg.AppURL), "/"))
	}
	if cfg == nil || !cfg.IsProduction() {
		origins = append(origins,
			"http://localhost:5173",
			"http://127.0.0.1:5173",
			"http://localhost:3000",
			"http://127.0.0.1:3000",
		)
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

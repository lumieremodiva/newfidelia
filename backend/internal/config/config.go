package config

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

// fallbackJWTSecret is the historical example secret. It is public knowledge, so it is only
// tolerated in development: a production process refuses to start with it.
const fallbackJWTSecret = "super_secret_jwt_key_fidelia_pos_2026"

// minJWTSecretLength is the shortest secret we accept in production (256 bit hex/random).
const minJWTSecretLength = 32

type Config struct {
	AppName     string
	AppEnv      string
	AppPort     string
	AppURL      string
	DBHost      string
	DBPort      string
	DBUser      string
	DBPassword  string
	DBName      string
	DBSSLMode   string
	JWTSecret   string
	JWTExpHours int
	UploadDir   string
	AttDir      string
	MaxUploadMB int64

	SeedAdminEmail    string
	SeedAdminUsername string
	SeedAdminPassword string
	// SeedDemoData controls the demo dataset (sample staff accounts, demo catalogue). It is
	// off by default and can never be enabled together with APP_ENV=production.
	SeedDemoData bool
}

// IsProduction reports whether the app runs with production hardening enabled.
func (c *Config) IsProduction() bool {
	return strings.EqualFold(strings.TrimSpace(c.AppEnv), "production")
}

var AppConfig *Config

func LoadConfig() *Config {
	// Try loading .env file if it exists, otherwise fall back to system env
	if err := godotenv.Load(); err != nil {
		log.Println("Note: .env file not found or could not be loaded, using environment variables")
	}

	jwtExpHours, err := strconv.Atoi(getEnv("JWT_EXPIRED_HOURS", "24"))
	if err != nil {
		jwtExpHours = 24
	}

	maxUploadMB, err := strconv.ParseInt(getEnv("MAX_UPLOAD_SIZE_MB", "10"), 10, 64)
	if err != nil {
		maxUploadMB = 10
	}

	seedDemoData, err := strconv.ParseBool(getEnv("SEED_DEMO_DATA", "false"))
	if err != nil {
		seedDemoData = false
	}

	cfg := &Config{
		AppName:           getEnv("APP_NAME", "fidelia-pos"),
		AppEnv:            getEnv("APP_ENV", "development"),
		AppPort:           getEnv("APP_PORT", "8080"),
		AppURL:            getEnv("APP_URL", "http://localhost:8080"),
		DBHost:            getEnv("DB_HOST", "localhost"),
		DBPort:            getEnv("DB_PORT", "5432"),
		DBUser:            getEnv("DB_USER", "postgres"),
		DBPassword:        getEnv("DB_PASSWORD", "postgres"),
		DBName:            getEnv("DB_NAME", "fidelia_pos"),
		DBSSLMode:         getEnv("DB_SSLMODE", "disable"),
		JWTSecret:         getEnv("JWT_SECRET", fallbackJWTSecret),
		JWTExpHours:       jwtExpHours,
		UploadDir:         getEnv("UPLOAD_DIR", "./uploads"),
		AttDir:            getEnv("ATTENDANCE_UPLOAD_DIR", "./uploads/attendances"),
		MaxUploadMB:       maxUploadMB,
		SeedAdminEmail:    getEnv("SEED_SUPERADMIN_EMAIL", "admin@fideliapos.com"),
		SeedAdminUsername: getEnv("SEED_SUPERADMIN_USERNAME", "admin"),
		SeedAdminPassword: getEnv("SEED_SUPERADMIN_PASSWORD", "admin123"),
		SeedDemoData:      seedDemoData,
	}

	if err := cfg.validate(); err != nil {
		log.Fatalf("Invalid configuration: %v", err)
	}

	AppConfig = cfg
	return cfg
}

// validate enforces the minimum security posture for a production deployment. Development
// keeps working with the historical defaults so `go run` stays frictionless.
func (c *Config) validate() error {
	if !c.IsProduction() {
		if c.JWTSecret == fallbackJWTSecret {
			log.Println("WARNING: JWT_SECRET is still the public example value. This is only acceptable outside APP_ENV=production.")
		}
		return nil
	}

	if c.SeedDemoData {
		return fmt.Errorf("SEED_DEMO_DATA must stay disabled when APP_ENV=production")
	}

	secret := strings.TrimSpace(c.JWTSecret)
	if secret == "" || secret == fallbackJWTSecret || strings.HasPrefix(secret, "super_secret") {
		return fmt.Errorf(
			"JWT_SECRET still uses a public example value; set a unique random secret " +
				"(for example: openssl rand -hex 32) before running in production",
		)
	}
	if len(secret) < minJWTSecretLength {
		return fmt.Errorf("JWT_SECRET must be at least %d characters in production", minJWTSecretLength)
	}

	if c.SeedAdminPassword == "" || c.SeedAdminPassword == "admin123" || len(c.SeedAdminPassword) < 8 {
		log.Println("WARNING: SEED_SUPERADMIN_PASSWORD is empty, 'admin123', or shorter than 8 characters. " +
			"The seeded super admin account will be created with a weak password. Change it after the first login.")
	}

	return nil
}

func getEnv(key, defaultVal string) string {
	if val, exists := os.LookupEnv(key); exists && val != "" {
		return val
	}
	return defaultVal
}

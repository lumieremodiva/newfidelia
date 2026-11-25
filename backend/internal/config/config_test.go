package config

import (
	"strings"
	"testing"
)

func baseConfig() *Config {
	return &Config{
		AppEnv:            "production",
		JWTSecret:         strings.Repeat("a", 64),
		SeedAdminPassword: "A-strong-password-1",
	}
}

func TestValidate_AcceptsStrongProductionConfig(t *testing.T) {
	if err := baseConfig().validate(); err != nil {
		t.Errorf("unexpected error: %v", err)
	}
}

func TestValidate_RejectsPublicJWTSecretInProduction(t *testing.T) {
	for _, secret := range []string{
		"",
		fallbackJWTSecret,
		"super_secret_jwt_key_fidelia_pos_2026_change_in_production",
	} {
		cfg := baseConfig()
		cfg.JWTSecret = secret
		if err := cfg.validate(); err == nil {
			t.Errorf("secret %q should be rejected in production", secret)
		}
	}
}

func TestValidate_RejectsShortSecretInProduction(t *testing.T) {
	cfg := baseConfig()
	cfg.JWTSecret = "too-short"
	if err := cfg.validate(); err == nil {
		t.Fatal("a short secret should be rejected in production")
	}
}

func TestValidate_RejectsDemoDataInProduction(t *testing.T) {
	cfg := baseConfig()
	cfg.SeedDemoData = true
	if err := cfg.validate(); err == nil {
		t.Fatal("SEED_DEMO_DATA must be refused when APP_ENV=production")
	}
}

func TestValidate_AllowsDefaultsInDevelopment(t *testing.T) {
	cfg := &Config{
		AppEnv:            "development",
		JWTSecret:         fallbackJWTSecret,
		SeedAdminPassword: "admin123",
		SeedDemoData:      true,
	}
	if err := cfg.validate(); err != nil {
		t.Errorf("development must stay frictionless, got: %v", err)
	}
}

func TestIsProduction(t *testing.T) {
	for _, env := range []string{"production", "PRODUCTION", " production "} {
		if !(&Config{AppEnv: env}).IsProduction() {
			t.Errorf("IsProduction(%q) = false", env)
		}
	}
	for _, env := range []string{"development", "staging", ""} {
		if (&Config{AppEnv: env}).IsProduction() {
			t.Errorf("IsProduction(%q) = true", env)
		}
	}
}

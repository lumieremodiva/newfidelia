package services

import (
	"testing"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
)

func TestRuleIneligibilityReason(t *testing.T) {
	tierGold := uuid.New()
	tierSilver := uuid.New()

	base := func() *models.DiscountRule {
		return &models.DiscountRule{
			IsActive:       true,
			StartDate:      "2026-01-01",
			EndDate:        "2026-12-31",
			DiscountType:   "PERCENT",
			DiscountValue:  10,
			MinOrderAmount: 0,
			ApplicableDays: "",
		}
	}

	ctx := ruleEligibility{
		currentDate: "2026-11-22",
		currentTime: "12:00:00",
		weekday:     7,
		subtotal:    200000,
	}

	t.Run("valid rule is applicable", func(t *testing.T) {
		if reason := ruleIneligibilityReason(base(), ctx); reason != "" {
			t.Errorf("unexpected rejection: %s", reason)
		}
	})

	t.Run("inactive rule", func(t *testing.T) {
		rule := base()
		rule.IsActive = false
		if reason := ruleIneligibilityReason(rule, ctx); reason == "" {
			t.Error("inactive rule must be rejected")
		}
	})

	t.Run("outside date window", func(t *testing.T) {
		rule := base()
		rule.StartDate = "2026-12-01"
		if reason := ruleIneligibilityReason(rule, ctx); reason == "" {
			t.Error("rule that has not started yet must be rejected")
		}

		expired := base()
		expired.EndDate = "2026-11-21"
		if reason := ruleIneligibilityReason(expired, ctx); reason == "" {
			t.Error("expired rule must be rejected")
		}
	})

	t.Run("happy hour window", func(t *testing.T) {
		rule := base()
		start := "2026-11-22T09:00:00+07:00"
		end := "2026-11-22T11:00:00+07:00"
		rule.StartTime = &start
		rule.EndTime = &end
		if reason := ruleIneligibilityReason(rule, ctx); reason == "" {
			t.Error("rule outside its happy-hour window must be rejected")
		}

		startOK := "2026-11-22T11:00:00+07:00"
		endOK := "2026-11-22T23:00:00+07:00"
		rule.StartTime = &startOK
		rule.EndTime = &endOK
		if reason := ruleIneligibilityReason(rule, ctx); reason != "" {
			t.Errorf("rule inside its window should pass, got: %s", reason)
		}
	})

	t.Run("applicable days", func(t *testing.T) {
		rule := base()
		rule.ApplicableDays = "1,2,3,4,5" // Mon-Fri, context is Sunday (7)
		if reason := ruleIneligibilityReason(rule, ctx); reason == "" {
			t.Error("rule must be rejected on a non-listed day")
		}
		rule.ApplicableDays = "6,7"
		if reason := ruleIneligibilityReason(rule, ctx); reason != "" {
			t.Errorf("rule should pass on Sunday, got: %s", reason)
		}
	})

	t.Run("membership tier restriction", func(t *testing.T) {
		rule := base()
		rule.Tiers = []models.DiscountRuleTier{{MembershipTierID: tierGold}}

		noTier := ctx
		noTier.tierID = nil
		if reason := ruleIneligibilityReason(rule, noTier); reason == "" {
			t.Error("tier-only rule must be rejected for a non-member")
		}

		wrongTier := ctx
		wrongTier.tierID = &tierSilver
		if reason := ruleIneligibilityReason(rule, wrongTier); reason == "" {
			t.Error("tier-only rule must be rejected for a different tier")
		}

		rightTier := ctx
		rightTier.tierID = &tierGold
		if reason := ruleIneligibilityReason(rule, rightTier); reason != "" {
			t.Errorf("matching tier should pass, got: %s", reason)
		}
	})

	t.Run("minimum order amount", func(t *testing.T) {
		rule := base()
		rule.MinOrderAmount = 500000
		if reason := ruleIneligibilityReason(rule, ctx); reason == "" {
			t.Error("rule must be rejected below its minimum spend")
		}
	})

	t.Run("nil rule", func(t *testing.T) {
		if reason := ruleIneligibilityReason(nil, ctx); reason == "" {
			t.Error("nil rule must be rejected")
		}
	})
}

func TestNormalizeTimeOnly(t *testing.T) {
	cases := map[string]string{
		"2026-11-02T09:30:00+07:00": "09:30:00",
		"09:30:00":                  "09:30:00",
		"09:30":                     "09:30",
		"  10:15:00  ":              "10:15:00",
		"":                          "",
	}
	for in, want := range cases {
		if got := normalizeTimeOnly(in); got != want {
			t.Errorf("normalizeTimeOnly(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestNormalizeDateOnly(t *testing.T) {
	cases := map[string]string{
		"2026-11-22":                "2026-11-22",
		"2026-11-22T00:00:00+07:00": "2026-11-22",
		" 2026-01-05 ":              "2026-01-05",
		"":                          "",
	}
	for in, want := range cases {
		if got := normalizeDateOnly(in); got != want {
			t.Errorf("normalizeDateOnly(%q) = %q, want %q", in, got, want)
		}
	}
}

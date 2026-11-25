package services

import (
	"math"
	"testing"
)

func TestEvaluateFormula(t *testing.T) {
	cases := []struct {
		name      string
		formula   string
		vars      map[string]float64
		want      float64
		wantError bool
	}{
		{
			name:    "late days times rate",
			formula: "{total_late_days} * 10000",
			vars:    map[string]float64{"total_late_days": 3},
			want:    30000,
		},
		{
			name:    "parentheses and division",
			formula: "{total_weekend_alpha_days} * ({base_salary} / {days_in_month}) * 2",
			vars: map[string]float64{
				"total_weekend_alpha_days": 2,
				"base_salary":              4500000,
				"days_in_month":            30,
			},
			want: 600000,
		},
		{
			name:    "meal allowance sum",
			formula: "({total_present_days} + {total_paid_leave_days}) * 20000 + ({total_holiday_attend_days} * 20000)",
			vars: map[string]float64{
				"total_present_days":        20,
				"total_paid_leave_days":     2,
				"total_holiday_attend_days": 1,
			},
			want: 460000,
		},
		{
			name:    "unknown variable becomes zero",
			formula: "{does_not_exist} + 5",
			vars:    map[string]float64{},
			want:    5,
		},
		{
			name:    "empty formula is zero",
			formula: "   ",
			vars:    nil,
			want:    0,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := EvaluateFormula(tc.formula, tc.vars)
			if tc.wantError {
				if err == nil {
					t.Fatal("expected an error")
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if math.Abs(got-tc.want) > 0.001 {
				t.Errorf("EvaluateFormula(%q) = %v, want %v", tc.formula, got, tc.want)
			}
		})
	}
}

func TestEvaluateFormulaRejectsBrokenSyntax(t *testing.T) {
	// An unterminated expression must return an error instead of silently paying 0.
	if _, err := EvaluateFormula("{a} * (", map[string]float64{"a": 1}); err == nil {
		t.Error("expected a parse error for an unbalanced parenthesis")
	}
	if _, err := EvaluateFormula("{a} ^ {b}", map[string]float64{"a": 2, "b": 3}); err == nil {
		t.Error("expected an error for an unsupported operator")
	}
}

// Package money implements the Fidelia monetary policy.
//
// POLICY: Rupiah is stored and displayed as WHOLE rupiah (0 decimals).
//
// Rationale: Indonesian salon transactions never use cents. Rounding every monetary amount to
// an integer also removes almost all floating-point risk, because every integer up to 2^53 is
// exactly representable in float64: addition, subtraction, comparison and multiplication by an
// integer are exact. Fractions are only produced by percentages and divisions, and those are
// rounded back to whole rupiah immediately at the boundary.
//
// Rates and percentages (0.7% MDR, 11% PPN, 20% commission, tier multipliers, split percents)
// are NOT money and must never be passed through Round - rounding 0.7 to 1 would change the
// MDR by 40%. Use RoundRate for them.
package money

import "math"

// Round rounds a monetary amount to the nearest whole rupiah, halves away from zero
// (the common Indonesian cash-rounding rule: 1.500,50 -> 1.501).
func Round(value float64) float64 {
	if math.IsNaN(value) || math.IsInf(value, 0) {
		return 0
	}
	return math.Round(value)
}

// RoundRate rounds a rate/percentage/ratio to the given number of decimals. It exists so call
// sites are explicit that they are touching a rate and not an amount.
func RoundRate(value float64, decimals int) float64 {
	if math.IsNaN(value) || math.IsInf(value, 0) {
		return 0
	}
	factor := math.Pow(10, float64(decimals))
	return math.Round(value*factor) / factor
}

// PercentOf returns `percent` percent of `amount`, rounded to whole rupiah.
// Example: PercentOf(33333, 11) = 3667 (3666.63 rounded).
func PercentOf(amount, percent float64) float64 {
	return Round(amount * percent / 100.0)
}

// AllocatePercent returns the share of `total` for a participant holding `percent` of the
// split, rounded to whole rupiah. Callers that distribute a total across several participants
// must absorb the remaining difference into the last participant so the sum stays exact.
func AllocatePercent(total, percent float64) float64 {
	return Round(total * percent / 100.0)
}

// IsWhole reports whether the value already is a whole rupiah amount (used by tests and by
// defensive checks before persisting).
func IsWhole(value float64) bool {
	return value == math.Trunc(value)
}

package money

import "math"

// ServiceCommission applies the service rate after both item and bill discounts.
// The bill-level discount is allocated over the whole basket, including retail items.
func ServiceCommission(itemNet, basketNet, billDiscount float64) float64 {
	if itemNet <= 0 || basketNet <= 0 {
		return 0
	}
	retained := 1 - math.Min(math.Max(billDiscount, 0), basketNet)/basketNet
	return PercentOf(itemNet*retained, 10)
}

// SplitServiceCommission divides a rounded service commission using the saved staff weights.
func SplitServiceCommission(total float64, weights []float64) []float64 {
	shares := make([]float64, len(weights))
	var weightTotal float64
	for _, weight := range weights {
		weightTotal += math.Max(weight, 0)
	}
	remaining := total
	for i, weight := range weights {
		if i == len(weights)-1 {
			shares[i] = remaining
			break
		}
		share := Round(total / float64(len(weights)))
		if weightTotal > 0 {
			share = Round(total * math.Max(weight, 0) / weightTotal)
		}
		shares[i] = math.Min(remaining, share)
		remaining -= shares[i]
	}
	return shares
}

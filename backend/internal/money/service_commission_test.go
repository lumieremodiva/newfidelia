package money

import "testing"

func TestServiceCommissionUsesDiscountedAmount(t *testing.T) {
	for _, tc := range []struct{ itemNet, basketNet, billDiscount, want float64 }{
		{315000, 315000, 0, 31500},
		{350000, 350000, 35000, 31500},
		{350000, 450000, 45000, 31500},
		{350000, 350000, 350000, 0},
	} {
		if got := ServiceCommission(tc.itemNet, tc.basketNet, tc.billDiscount); got != tc.want {
			t.Errorf("ServiceCommission(%v) = %v, want %v", tc, got, tc.want)
		}
	}
	shares := SplitServiceCommission(31500, []float64{70, 30})
	if shares[0] != 22050 || shares[1] != 9450 {
		t.Fatalf("split = %v, want [22050 9450]", shares)
	}
}

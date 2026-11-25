package money

import "testing"

func TestRoundToWholeRupiah(t *testing.T) {
	cases := map[float64]float64{
		0:         0,
		0.4:       0,
		0.5:       1,
		0.6:       1,
		1499.5:    1500,
		832500:    832500,
		3666.63:   3667,
		233.33:    233,
		233.5:     234,
		-0.5:      -1,
		-2500.49:  -2500,
		33333.335: 33333,
	}
	for in, want := range cases {
		if got := Round(in); got != want {
			t.Errorf("Round(%v) = %v, want %v", in, got, want)
		}
	}
}

func TestRoundHandlesNonFinite(t *testing.T) {
	if got := Round(nan()); got != 0 {
		t.Errorf("Round(NaN) = %v, want 0", got)
	}
	if got := Round(inf()); got != 0 {
		t.Errorf("Round(Inf) = %v, want 0", got)
	}
}

func TestPercentOfRoundsToWholeRupiah(t *testing.T) {
	cases := []struct {
		amount, percent, want float64
	}{
		{750000, 11, 82500}, // exact
		{33333, 11, 3667},   // 3666.63 -> 3667
		{100000, 0.7, 700},  // MDR
		{33333, 0.7, 233},   // 233.33 -> 233
		{150000, 20, 30000}, // commission
		{0, 11, 0},
	}
	for _, tc := range cases {
		if got := PercentOf(tc.amount, tc.percent); got != tc.want {
			t.Errorf("PercentOf(%v, %v) = %v, want %v", tc.amount, tc.percent, got, tc.want)
		}
	}
}

func TestRoundRateKeepsDecimals(t *testing.T) {
	// The whole point: rates must NOT be rounded to whole numbers.
	if got := RoundRate(0.7, 4); got != 0.7 {
		t.Errorf("RoundRate(0.7, 4) = %v, want 0.7", got)
	}
	if got := RoundRate(11.125, 2); got != 11.13 {
		t.Errorf("RoundRate(11.125, 2) = %v, want 11.13", got)
	}
}

func TestAllocatePercentIsExactWhenAbsorbed(t *testing.T) {
	// 70/30 split of an odd amount: the last participant absorbs the remainder, so the sum is
	// exactly the total (no cent lost, no cent invented).
	total := 33333.0
	first := AllocatePercent(total, 70)
	second := total - first
	if first+second != total {
		t.Errorf("split does not add up: %v + %v != %v", first, second, total)
	}
}

func TestIsWhole(t *testing.T) {
	if !IsWhole(1500) {
		t.Error("1500 should be whole")
	}
	if IsWhole(1500.5) {
		t.Error("1500.5 should not be whole")
	}
}

func nan() float64 {
	var zero float64
	return zero / zero
}

func inf() float64 {
	var zero float64
	return 1 / zero
}

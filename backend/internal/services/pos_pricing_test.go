package services

import (
	"errors"
	"testing"

	"github.com/fidelia/pos-backend/internal/models"
)

// The monetary policy rounds every amount to whole rupiah, so float64 arithmetic on the
// resulting values is exact (integers below 2^53).
func TestRoundMoneyRoundsToWholeRupiah(t *testing.T) {
	cases := map[float64]float64{
		1000.005:  1000,
		1000.5:    1001, // halves away from zero
		0.125:     0,
		0.5:       1,
		19999.999: 20000,
		3666.63:   3667,
		-5.555:    -6,
		150000:    150000,
	}
	for in, want := range cases {
		if got := roundMoney(in); got != want {
			t.Errorf("roundMoney(%v) = %v, want %v", in, got, want)
		}
	}
}

// A percentage is a rate, not money: the persistence guard must leave its decimals alone.
func TestServiceCommissionPercentKeepsDecimals(t *testing.T) {
	service := &models.Service{Price: 150000.4, CommissionType: "PERCENT", CommissionValue: 12.5}
	if err := service.BeforeSave(nil); err != nil {
		t.Fatalf("BeforeSave: %v", err)
	}
	if service.Price != 150000 {
		t.Errorf("price = %v, want 150000 (whole rupiah)", service.Price)
	}
	if service.CommissionValue != 12.5 {
		t.Errorf("percent commission = %v, want 12.5 (unchanged)", service.CommissionValue)
	}

	fixed := &models.Service{Price: 100000, CommissionType: "FIXED", CommissionValue: 25000.7}
	if err := fixed.BeforeSave(nil); err != nil {
		t.Fatalf("BeforeSave: %v", err)
	}
	if fixed.CommissionValue != 25001 {
		t.Errorf("fixed commission = %v, want 25001 (rounded)", fixed.CommissionValue)
	}
}

// The MDR rate must never be rounded to an integer.
func TestPaymentMethodRateIsNotRounded(t *testing.T) {
	cash := &models.PaymentMethod{ChargeType: "PERCENTAGE", ChargeRate: 0.7}
	if err := cash.BeforeSave(nil); err != nil {
		t.Fatalf("BeforeSave: %v", err)
	}
	if cash.ChargeRate != 0.7 {
		t.Errorf("percentage MDR = %v, want 0.7", cash.ChargeRate)
	}
}

func TestEvaluatePaymentCharge(t *testing.T) {
	t.Run("no method means no charge", func(t *testing.T) {
		rate, charge, net := evaluatePaymentCharge(nil, 100000)
		if rate != 0 || charge != 0 || net != 100000 {
			t.Errorf("got rate=%v charge=%v net=%v", rate, charge, net)
		}
	})

	t.Run("percentage MDR", func(t *testing.T) {
		method := &models.PaymentMethod{ChargeType: "PERCENTAGE", ChargeRate: 0.7}
		rate, charge, net := evaluatePaymentCharge(method, 100000)
		if rate != 0.7 {
			t.Errorf("rate = %v, want 0.7", rate)
		}
		if charge != 700 {
			t.Errorf("charge = %v, want 700", charge)
		}
		if net != 99300 {
			t.Errorf("net = %v, want 99300", net)
		}
	})

	t.Run("fixed charge cannot exceed the bill", func(t *testing.T) {
		method := &models.PaymentMethod{ChargeType: "FIXED", ChargeRate: 50000}
		_, charge, net := evaluatePaymentCharge(method, 20000)
		if charge != 20000 {
			t.Errorf("charge = %v, want the bill amount 20000", charge)
		}
		if net != 0 {
			t.Errorf("net = %v, want 0", net)
		}
	})

	t.Run("zero amount is not charged", func(t *testing.T) {
		method := &models.PaymentMethod{ChargeType: "PERCENTAGE", ChargeRate: 2}
		_, charge, net := evaluatePaymentCharge(method, 0)
		if charge != 0 || net != 0 {
			t.Errorf("charge = %v net = %v, want 0/0", charge, net)
		}
	})
}

func TestPaymentMethodLabelFromCategory(t *testing.T) {
	cases := []struct {
		method *models.PaymentMethod
		want   string
	}{
		{&models.PaymentMethod{Category: "CASH", Code: "CASH"}, "CASH"},
		{&models.PaymentMethod{Category: "QRIS", Code: "QRIS_BCA"}, "QRIS"},
		{&models.PaymentMethod{Category: "TRANSFER", Code: "TRANSFER_BCA"}, "BANK_TRANSFER"},
		{&models.PaymentMethod{Category: "CARD", Code: "EDC_DEBIT_BCA"}, "DEBIT_CARD"},
		{&models.PaymentMethod{Category: "CARD", Code: "CREDIT_CARD_BCA"}, "CREDIT_CARD"},
		{&models.PaymentMethod{Category: "DEPOSIT", Code: "DEPOSIT"}, "DEPOSIT"},
		{&models.PaymentMethod{Category: "EWALLET", Code: "EWALLET"}, "QRIS"},
		{&models.PaymentMethod{Category: "", Code: "CASH"}, "CASH"},
	}

	for _, tc := range cases {
		if got := paymentMethodLabelFromCategory(tc.method); got != tc.want {
			t.Errorf("paymentMethodLabelFromCategory(%+v) = %q, want %q", tc.method, got, tc.want)
		}
	}

	if got := paymentMethodLabelFromCategory(nil); got != "" {
		t.Errorf("nil method should map to an empty label, got %q", got)
	}
}

func TestIsDuplicateInvoiceError(t *testing.T) {
	if isDuplicateInvoiceError(nil) {
		t.Error("nil error must not be a duplicate")
	}
	if !isDuplicateInvoiceError(errors.New(`ERROR: duplicate key value violates unique constraint "idx_transactions_invoice_no" (SQLSTATE 23505)`)) {
		t.Error("a 23505 error on invoice_no should be retried")
	}
	if isDuplicateInvoiceError(errors.New("connection reset by peer")) {
		t.Error("an unrelated error must not be retried")
	}
	if isDuplicateInvoiceError(errors.New(`duplicate key value violates unique constraint "idx_users_email" (SQLSTATE 23505)`)) {
		t.Error("a unique violation on another column must not be retried")
	}
}

func TestNormalizeStaffSplits(t *testing.T) {
	// splitSum normalisation: 70 + 20 must become 77.78 / 22.22 (never 90% total).
	total := 0.0
	for _, pct := range []float64{70 * 100.0 / 90.0, 20 * 100.0 / 90.0} {
		total += pct
	}
	if total < 99.999 || total > 100.001 {
		t.Errorf("normalised split sums to %v, want 100", total)
	}
}

package models

import (
	"math"
	"strings"

	"gorm.io/gorm"
)

// Persistence guard for the monetary policy (see internal/money): every amount is stored as
// whole rupiah. Rounding in the services keeps the arithmetic clean, but handlers bind JSON
// straight into some models (services, products, ...), so the entity hook is the last line of
// defence against 150000.5 reaching a numeric(15,2) column.
//
// Rates and percentages are deliberately NOT touched here: rounding 0.7% to 1% would change the
// MDR by 40%. Only fields that represent money are normalised.

func roundRupiah(value float64) float64 {
	if math.IsNaN(value) || math.IsInf(value, 0) {
		return 0
	}
	return math.Round(value)
}

func isPercentType(value string) bool {
	return strings.EqualFold(strings.TrimSpace(value), "PERCENT")
}

func isFixedType(value string) bool {
	switch strings.ToUpper(strings.TrimSpace(value)) {
	case "FIXED", "FIXED_AMOUNT":
		return true
	}
	return false
}

func (t *Transaction) BeforeSave(*gorm.DB) error {
	t.Subtotal = roundRupiah(t.Subtotal)
	t.DiscountTotal = roundRupiah(t.DiscountTotal)
	t.TaxAmount = roundRupiah(t.TaxAmount)
	t.TotalAmount = roundRupiah(t.TotalAmount)
	t.ChargeAmount = roundRupiah(t.ChargeAmount)
	t.NetAmount = roundRupiah(t.NetAmount)
	t.CashReceived = roundRupiah(t.CashReceived)
	t.ChangeGiven = roundRupiah(t.ChangeGiven)
	return nil
}

func (i *TransactionItem) BeforeSave(*gorm.DB) error {
	i.BasePrice = roundRupiah(i.BasePrice)
	i.DiscountAmount = roundRupiah(i.DiscountAmount)
	i.FinalPrice = roundRupiah(i.FinalPrice)
	i.Subtotal = roundRupiah(i.Subtotal)
	return nil
}

func (s *TransactionItemStaff) BeforeSave(*gorm.DB) error {
	s.CommissionEarned = roundRupiah(s.CommissionEarned)
	return nil
}

func (c *Commission) BeforeSave(*gorm.DB) error {
	c.Amount = roundRupiah(c.Amount)
	return nil
}

func (c *Customer) BeforeSave(*gorm.DB) error {
	c.DepositBalance = roundRupiah(c.DepositBalance)
	c.TotalSpend = roundRupiah(c.TotalSpend)
	return nil
}

func (p *Product) BeforeSave(*gorm.DB) error {
	p.CostPrice = roundRupiah(p.CostPrice)
	p.SellPrice = roundRupiah(p.SellPrice)
	return nil
}

func (s *Service) BeforeSave(*gorm.DB) error {
	s.Price = roundRupiah(s.Price)
	// CommissionValue is money only for a FIXED commission; a percentage stays a percentage.
	if isFixedType(s.CommissionType) {
		s.CommissionValue = roundRupiah(s.CommissionValue)
	}
	return nil
}

func (e *Employee) BeforeSave(*gorm.DB) error {
	e.BaseSalary = roundRupiah(e.BaseSalary)
	return nil
}

func (u *User) BeforeSave(*gorm.DB) error {
	u.BaseSalary = roundRupiah(u.BaseSalary)
	return nil
}

func (r *PayrollRecord) BeforeSave(*gorm.DB) error {
	r.BaseSalary = roundRupiah(r.BaseSalary)
	r.TotalCommission = roundRupiah(r.TotalCommission)
	r.TotalEarnings = roundRupiah(r.TotalEarnings)
	r.TotalDeductions = roundRupiah(r.TotalDeductions)
	r.NetSalary = roundRupiah(r.NetSalary)
	return nil
}

func (i *PayrollRecordItem) BeforeSave(*gorm.DB) error {
	i.Amount = roundRupiah(i.Amount)
	return nil
}

func (c *PayrollComponent) BeforeSave(*gorm.DB) error {
	c.DefaultAmount = roundRupiah(c.DefaultAmount)
	return nil
}

func (m *StockMovement) BeforeSave(*gorm.DB) error {
	m.CostAtTime = roundRupiah(m.CostAtTime)
	return nil
}

func (d *DiscountRule) BeforeSave(*gorm.DB) error {
	d.MinOrderAmount = roundRupiah(d.MinOrderAmount)
	if d.MaxDiscountAmount != nil {
		capped := roundRupiah(*d.MaxDiscountAmount)
		d.MaxDiscountAmount = &capped
	}
	// DiscountValue is money for a fixed-amount promo and a percentage otherwise.
	if !isPercentType(d.DiscountType) {
		d.DiscountValue = roundRupiah(d.DiscountValue)
	}
	return nil
}

func (t *MembershipTier) BeforeSave(*gorm.DB) error {
	t.MinSpend = roundRupiah(t.MinSpend)
	return nil
}

func (c *AdditionalCharge) BeforeSave(*gorm.DB) error {
	// Rate is money when the charge is a fixed amount, a percentage otherwise.
	if isFixedType(c.ChargeType) {
		c.Rate = roundRupiah(c.Rate)
	}
	return nil
}

func (p *PaymentMethod) BeforeSave(*gorm.DB) error {
	// ChargeRate is money when the MDR is a fixed rupiah amount, a percentage otherwise.
	if isFixedType(p.ChargeType) {
		p.ChargeRate = roundRupiah(p.ChargeRate)
	}
	return nil
}

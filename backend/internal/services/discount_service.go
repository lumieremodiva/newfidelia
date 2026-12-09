package services

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/money"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
)

type CartItemInput struct {
	ItemType  string     `json:"item_type"` // 'SERVICE', 'PRODUCT'
	ServiceID *uuid.UUID `json:"service_id,omitempty"`
	ProductID *uuid.UUID `json:"product_id,omitempty"`
	Name      string     `json:"name"`
	BasePrice float64    `json:"base_price"`
	Qty       int        `json:"qty"`
}

type EvaluatedCartItem struct {
	CartItemInput
	DiscountAmount float64 `json:"discount_amount"`
	FinalPrice     float64 `json:"final_price"`
	Subtotal       float64 `json:"subtotal"`
}

type DiscountCalculationResult struct {
	Subtotal           float64    `json:"subtotal"`
	DiscountTotal      float64    `json:"discount_total"`
	AppliedRuleID      *uuid.UUID `json:"applied_rule_id,omitempty"`
	AppliedRuleName    string     `json:"applied_rule_name,omitempty"`
	MemberDiscountTier string     `json:"member_discount_tier,omitempty"`
	TaxAmount          float64    `json:"tax_amount"`
	TotalAmount        float64    `json:"total_amount"`
	ItemDiscountTotal  float64    `json:"item_discount_total"`
	BillDiscountTotal  float64    `json:"bill_discount_total"`
	// RejectionReason is filled when the caller explicitly requested a rule that cannot be
	// applied to this cart (expired, outside happy-hour, wrong tier, below minimum spend...).
	// It is informational for the cashier; Checkout refuses the sale when it is set.
	RejectionReason string              `json:"rejection_reason,omitempty"`
	Items           []EvaluatedCartItem `json:"items"`
}

type DiscountService interface {
	GetAllDiscountRules(activeOnly bool) ([]models.DiscountRule, error)
	GetDiscountRuleByID(id uuid.UUID) (*models.DiscountRule, error)
	CreateDiscountRule(rule *models.DiscountRule, itemIDs []models.DiscountRuleItem, tierIDs []uuid.UUID) (*models.DiscountRule, error)
	UpdateDiscountRule(rule *models.DiscountRule, itemIDs []models.DiscountRuleItem, tierIDs []uuid.UUID) (*models.DiscountRule, error)
	DeleteDiscountRule(id uuid.UUID) error

	// Engine Evaluation
	EvaluateCartDiscounts(items []CartItemInput, customerID *uuid.UUID, explicitRuleID *uuid.UUID, skipDiscounts bool) (*DiscountCalculationResult, error)
}

type discountService struct {
	discRepo repository.DiscountRepository
	custRepo repository.CustomerRepository
}

func NewDiscountService(discRepo repository.DiscountRepository, custRepo repository.CustomerRepository) DiscountService {
	return &discountService{
		discRepo: discRepo,
		custRepo: custRepo,
	}
}

func (s *discountService) GetAllDiscountRules(activeOnly bool) ([]models.DiscountRule, error) {
	return s.discRepo.FindAll(activeOnly)
}

func (s *discountService) GetDiscountRuleByID(id uuid.UUID) (*models.DiscountRule, error) {
	return s.discRepo.FindByID(id)
}

func (s *discountService) CreateDiscountRule(rule *models.DiscountRule, itemIDs []models.DiscountRuleItem, tierIDs []uuid.UUID) (*models.DiscountRule, error) {
	if err := s.discRepo.Create(rule); err != nil {
		return nil, err
	}
	if err := s.discRepo.SetRuleItemsAndTiers(rule.ID, itemIDs, tierIDs); err != nil {
		return nil, err
	}
	return s.discRepo.FindByID(rule.ID)
}

func (s *discountService) UpdateDiscountRule(rule *models.DiscountRule, itemIDs []models.DiscountRuleItem, tierIDs []uuid.UUID) (*models.DiscountRule, error) {
	if err := s.discRepo.Update(rule); err != nil {
		return nil, err
	}
	if err := s.discRepo.SetRuleItemsAndTiers(rule.ID, itemIDs, tierIDs); err != nil {
		return nil, err
	}
	return s.discRepo.FindByID(rule.ID)
}

func (s *discountService) DeleteDiscountRule(id uuid.UUID) error {
	return s.discRepo.Delete(id)
}

// EvaluateCartDiscounts runs the Dynamic Discount Engine Pipeline
func (s *discountService) EvaluateCartDiscounts(items []CartItemInput, customerID *uuid.UUID, explicitRuleID *uuid.UUID, skipDiscounts bool) (*DiscountCalculationResult, error) {
	now := time.Now()
	wibLoc := time.FixedZone("WIB", 7*3600)
	nowWIB := now.In(wibLoc)
	currentDate := nowWIB.Format("2006-01-02")
	currentTime := nowWIB.Format("15:04:05")
	currentWeekday := int(nowWIB.Weekday()) // 0=Sun, 1=Mon... 6=Sat
	if currentWeekday == 0 {
		currentWeekday = 7 // 1=Mon..7=Sun
	}

	// 1. Initial cart subtotal calculation
	var subtotal float64
	evaluatedItems := make([]EvaluatedCartItem, len(items))
	for i, it := range items {
		itemSubtotal := roundMoney(it.BasePrice * float64(it.Qty))
		subtotal += itemSubtotal
		evaluatedItems[i] = EvaluatedCartItem{
			CartItemInput:  it,
			DiscountAmount: 0,
			FinalPrice:     it.BasePrice,
			Subtotal:       itemSubtotal,
		}
	}

	// 2. Fetch Customer and Membership Tier
	var customerTierID *uuid.UUID
	var tierDiscountPercent float64
	var tierName string
	if customerID != nil && *customerID != uuid.Nil {
		if cust, err := s.custRepo.FindCustomerByID(*customerID); err == nil && cust != nil {
			if cust.MembershipTier != nil {
				customerTierID = &cust.MembershipTier.ID
				tierDiscountPercent = cust.MembershipTier.DiscountPercentage
				tierName = cust.MembershipTier.Name
			}
		}
	}

	// 3. Find Candidate Active Promo Rules
	var activeRules []models.DiscountRule
	var rejectionReason string

	eligibility := ruleEligibility{
		currentDate: currentDate,
		currentTime: currentTime,
		weekday:     currentWeekday,
		tierID:      customerTierID,
		subtotal:    subtotal,
	}

	if !skipDiscounts && explicitRuleID != nil && *explicitRuleID != uuid.Nil {
		// An explicitly requested rule must pass exactly the same eligibility gates as an
		// automatically selected one. Sending an arbitrary rule id (e.g. a happy-hour promo
		// outside its window, or a tier-only promo for a non member) must not work.
		rule, err := s.discRepo.FindActiveRuleByID(*explicitRuleID, currentDate)
		if err != nil {
			rejectionReason = "promo tidak ditemukan, tidak aktif, atau di luar periode berlaku"
		} else if reason := ruleIneligibilityReason(rule, eligibility); reason != "" {
			rejectionReason = reason
		} else {
			activeRules = append(activeRules, *rule)
		}
	} else if !skipDiscounts {
		candidates, err := s.discRepo.FindActiveRulesForDate(currentDate)
		if err == nil {
			for i := range candidates {
				if ruleIneligibilityReason(&candidates[i], eligibility) != "" {
					continue
				}
				activeRules = append(activeRules, candidates[i])
			}
		}
	}

	// 4. Select and Apply Best Discount Rule or Default Membership Discount
	var bestDiscountTotal float64
	var bestAppliedRule *models.DiscountRule
	bestItems := evaluatedItems

	for _, rule := range activeRules {
		currentDisc := 0.0
		tempItems := make([]EvaluatedCartItem, len(evaluatedItems))
		copy(tempItems, evaluatedItems)

		switch rule.Scope {
		case "TOTAL_BILL":
			if rule.DiscountType == "PERCENT" {
				currentDisc = money.PercentOf(subtotal, rule.DiscountValue)
			} else {
				currentDisc = roundMoney(rule.DiscountValue)
			}
			if currentDisc > subtotal {
				currentDisc = subtotal
			}
		case "ALL_ITEMS":
			for i, it := range tempItems {
				lineTotal := it.BasePrice * float64(it.Qty)
				var itDisc float64
				if rule.DiscountType == "PERCENT" {
					itDisc = money.PercentOf(lineTotal, rule.DiscountValue)
				} else {
					itDisc = roundMoney(rule.DiscountValue * float64(it.Qty))
				}
				if itDisc > it.Subtotal {
					itDisc = it.Subtotal
				}
				itDisc = roundMoney(itDisc)
				tempItems[i].DiscountAmount = itDisc
				tempItems[i].Subtotal = roundMoney(it.Subtotal - itDisc)
				if it.Qty > 0 {
					tempItems[i].FinalPrice = roundMoney(tempItems[i].Subtotal / float64(it.Qty))
				} else {
					tempItems[i].FinalPrice = 0
				}
				currentDisc += itDisc
			}
		case "SPECIFIC_ITEMS":
			itemTargetMap := make(map[string]bool)
			for _, dri := range rule.Items {
				itemTargetMap[fmt.Sprintf("%s:%s", dri.ItemType, dri.ItemID.String())] = true
			}

			for i, it := range tempItems {
				var targetKey string
				if it.ItemType == "SERVICE" && it.ServiceID != nil {
					targetKey = fmt.Sprintf("SERVICE:%s", it.ServiceID.String())
				} else if it.ItemType == "PRODUCT" && it.ProductID != nil {
					targetKey = fmt.Sprintf("PRODUCT:%s", it.ProductID.String())
				}

				if itemTargetMap[targetKey] {
					lineTotal := it.BasePrice * float64(it.Qty)
					var itDisc float64
					if rule.DiscountType == "PERCENT" {
						itDisc = money.PercentOf(lineTotal, rule.DiscountValue)
					} else {
						itDisc = roundMoney(rule.DiscountValue * float64(it.Qty))
					}
					if itDisc > it.Subtotal {
						itDisc = it.Subtotal
					}
					itDisc = roundMoney(itDisc)
					tempItems[i].DiscountAmount = itDisc
					tempItems[i].Subtotal = roundMoney(it.Subtotal - itDisc)
					if it.Qty > 0 {
						tempItems[i].FinalPrice = roundMoney(tempItems[i].Subtotal / float64(it.Qty))
					} else {
						tempItems[i].FinalPrice = 0
					}
					currentDisc += itDisc
				}
			}
		}

		// Apply Max Discount Amount Cap (if configured and percentage discount).
		// When the cap kicks in, the per-item discounts are scaled down by the same ratio so
		// that SUM(item.discount) still equals the discount stored on the transaction header.
		if rule.DiscountType == "PERCENT" && rule.MaxDiscountAmount != nil && *rule.MaxDiscountAmount > 0 && currentDisc > *rule.MaxDiscountAmount {
			capped := roundMoney(*rule.MaxDiscountAmount)
			if currentDisc > 0 {
				ratio := capped / currentDisc
				for i := range tempItems {
					if tempItems[i].DiscountAmount <= 0 {
						continue
					}
					tempItems[i].DiscountAmount = roundMoney(tempItems[i].DiscountAmount * ratio)
					base := tempItems[i].BasePrice * float64(tempItems[i].Qty)
					tempItems[i].Subtotal = roundMoney(base - tempItems[i].DiscountAmount)
					if tempItems[i].Qty > 0 {
						tempItems[i].FinalPrice = roundMoney(tempItems[i].Subtotal / float64(tempItems[i].Qty))
					}
				}
			}
			currentDisc = capped
		}

		if currentDisc > bestDiscountTotal {
			bestDiscountTotal = currentDisc
			bestAppliedRule = &rule
			bestItems = tempItems
		}
	}

	if !skipDiscounts && explicitRuleID != nil && *explicitRuleID != uuid.Nil && bestAppliedRule == nil && rejectionReason == "" {
		rejectionReason = "promo tidak memberikan potongan untuk item dalam keranjang ini"
	}

	// 5. Fallback: If no promo rule applied, apply Membership Tier discount if available
	var appliedRuleID *uuid.UUID
	var appliedRuleName string
	if bestAppliedRule != nil {
		appliedRuleID = &bestAppliedRule.ID
		appliedRuleName = bestAppliedRule.Name
	} else if !skipDiscounts && tierDiscountPercent > 0 {
		tierDisc := money.PercentOf(subtotal, tierDiscountPercent)
		bestDiscountTotal = tierDisc
		appliedRuleName = fmt.Sprintf("Membership Tier Discount (%s - %.1f%%)", tierName, tierDiscountPercent)
	}

	totalAmount := roundMoney(subtotal - bestDiscountTotal)
	if totalAmount < 0 {
		totalAmount = 0
	}

	// Split the applied discount into the per-item part and the bill-level part so the
	// receipt and the stored transaction stay reconcilable.
	var itemDiscountTotal float64
	for _, it := range bestItems {
		itemDiscountTotal += it.DiscountAmount
	}
	itemDiscountTotal = roundMoney(itemDiscountTotal)
	discountTotal := roundMoney(bestDiscountTotal)
	billDiscountTotal := roundMoney(discountTotal - itemDiscountTotal)
	if billDiscountTotal < 0 {
		billDiscountTotal = 0
	}

	return &DiscountCalculationResult{
		Subtotal:           roundMoney(subtotal),
		DiscountTotal:      discountTotal,
		AppliedRuleID:      appliedRuleID,
		AppliedRuleName:    appliedRuleName,
		MemberDiscountTier: tierName,
		TaxAmount:          0, // filled by the POS service from the AdditionalCharge master data
		TotalAmount:        roundMoney(totalAmount),
		ItemDiscountTotal:  itemDiscountTotal,
		BillDiscountTotal:  billDiscountTotal,
		RejectionReason:    rejectionReason,
		Items:              bestItems,
	}, nil
}

// ruleEligibility carries the cart/time context needed to decide whether a promo rule may
// be applied. It is shared by the automatic selection path and by explicitly requested
// rule ids so both enforce the same rules.
type ruleEligibility struct {
	currentDate string
	currentTime string
	weekday     int
	tierID      *uuid.UUID
	subtotal    float64
}

// ruleIneligibilityReason returns "" when the rule can be applied, otherwise a short
// Indonesian explanation suitable for showing to the cashier.
func ruleIneligibilityReason(rule *models.DiscountRule, ctx ruleEligibility) string {
	if rule == nil {
		return "promo tidak ditemukan"
	}
	if !rule.IsActive {
		return "promo sedang tidak aktif"
	}

	startDate := normalizeDateOnly(rule.StartDate)
	endDate := normalizeDateOnly(rule.EndDate)
	if startDate != "" && ctx.currentDate < startDate {
		return fmt.Sprintf("promo baru berlaku mulai %s", startDate)
	}
	if endDate != "" && ctx.currentDate > endDate {
		return fmt.Sprintf("promo sudah berakhir pada %s", endDate)
	}

	// The happy-hour window is compared as plain HH:MM:SS values. The column may hand us a
	// full timestamp (the current schema stores timestamptz), so only the clock part is used.
	ruleStartTime := ""
	if rule.StartTime != nil {
		ruleStartTime = normalizeTimeOnly(*rule.StartTime)
	}
	ruleEndTime := ""
	if rule.EndTime != nil {
		ruleEndTime = normalizeTimeOnly(*rule.EndTime)
	}
	if ruleStartTime != "" && ruleEndTime != "" {
		if ctx.currentTime < ruleStartTime || ctx.currentTime > ruleEndTime {
			return fmt.Sprintf("promo hanya berlaku antara jam %s - %s", ruleStartTime, ruleEndTime)
		}
	}

	if strings.TrimSpace(rule.ApplicableDays) != "" {
		dayMatch := false
		for _, d := range strings.Split(rule.ApplicableDays, ",") {
			if strings.TrimSpace(d) == strconv.Itoa(ctx.weekday) {
				dayMatch = true
				break
			}
		}
		if !dayMatch {
			return "promo tidak berlaku pada hari ini"
		}
	}

	if len(rule.Tiers) > 0 {
		if ctx.tierID == nil {
			return "promo hanya untuk member dengan tier tertentu"
		}
		tierMatch := false
		for _, rt := range rule.Tiers {
			if rt.MembershipTierID == *ctx.tierID {
				tierMatch = true
				break
			}
		}
		if !tierMatch {
			return "promo tidak tersedia untuk tier membership pelanggan ini"
		}
	}

	if rule.MinOrderAmount > 0 && ctx.subtotal < rule.MinOrderAmount {
		return fmt.Sprintf("minimal belanja Rp %.0f untuk memakai promo ini", rule.MinOrderAmount)
	}

	return ""
}

// normalizeDateOnly makes a date safe to compare as "YYYY-MM-DD" regardless of whether the
// driver rendered the DATE column as "2026-01-31" or as an RFC3339 timestamp.
func normalizeDateOnly(value string) string {
	value = strings.TrimSpace(value)
	if len(value) >= 10 {
		return value[:10]
	}
	return value
}

// normalizeTimeOnly extracts "HH:MM:SS" from either "09:30:00" or a full timestamp such as
// "2026-11-02T09:30:00+07:00", so time window comparisons stay lexicographic and correct.
func normalizeTimeOnly(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return ""
	}
	if idx := strings.IndexAny(value, "T "); idx >= 0 && len(value) > idx+1 {
		value = value[idx+1:]
	}
	if len(value) > 8 {
		value = value[:8]
	}
	return value
}

package services

import (
	crand "crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"math"
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/money"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

const (
	itemTypeService    = "SERVICE"
	itemTypeProduct    = "PRODUCT"
	recipeServiceUsage = "SERVICE_USAGE_OUT"
	manualServiceUsage = "MANUAL_SERVICE_USAGE_OUT"

	rolePrimaryStylist = "PRIMARY_STYLIST"
	roleAssistant      = "ASSISTANT"
)

var allowedPaymentMethods = map[string]bool{
	"CASH": true, "QRIS": true, "DEBIT_CARD": true, "CREDIT_CARD": true,
	"BANK_TRANSFER": true, "DEPOSIT": true,
}

// roundMoney applies the Fidelia monetary policy: every amount is whole rupiah.
// See internal/money for the rationale (integers are exact in float64).
func roundMoney(value float64) float64 {
	return money.Round(value)
}

func generateTransactionUniqueCode() string {
	b := make([]byte, 3)
	_, _ = crand.Read(b)
	return fmt.Sprintf("FDL-%s-%s", time.Now().Format("060102"), strings.ToUpper(hex.EncodeToString(b)))
}

type StaffAssignmentInput struct {
	EmployeeID uuid.UUID `json:"employee_id"`
	RoleType   string    `json:"role_type"` // 'PRIMARY_STYLIST', 'ASSISTANT'
	// CommissionSplitPercent is only a proportion (70 means 70% of the item commission).
	// It is validated and normalised to 100 on the server; it never changes the total.
	CommissionSplitPercent float64 `json:"commission_split_percent"`
}

type ServiceStockUsageInput struct {
	ProductID uuid.UUID `json:"product_id"`
	Quantity  float64   `json:"quantity"` // Stock units per service
}

type CheckoutItemInput struct {
	ItemType   string                   `json:"item_type" binding:"required,oneof=SERVICE PRODUCT"`
	ServiceID  *uuid.UUID               `json:"service_id,omitempty"`
	ProductID  *uuid.UUID               `json:"product_id,omitempty"`
	Qty        int                      `json:"qty" binding:"required,gt=0"`
	Staff      []StaffAssignmentInput   `json:"staff,omitempty"`
	StockUsage []ServiceStockUsageInput `json:"stock_usage,omitempty"`
}

// CheckoutRequest only carries what the cashier is allowed to decide: which items, how
// many, which staff, which customer, which payment method, and how much cash was handed
// over. Prices, discounts, tax, totals, MDR charge, net amount and commissions are ALL
// derived on the server from the database and are never taken from the request body.
type CheckoutRequest struct {
	CustomerID       *uuid.UUID          `json:"customer_id,omitempty"`
	CustomerName     string              `json:"customer_name,omitempty"`
	CustomerPhone    string              `json:"customer_phone,omitempty"`
	DiscountRuleID   *uuid.UUID          `json:"discount_rule_id,omitempty"`
	PaymentMethod    string              `json:"payment_method"`
	PaymentMethodID  *uuid.UUID          `json:"payment_method_id,omitempty"`
	CashReceived     float64             `json:"cash_received"`
	PaymentReference string              `json:"payment_reference,omitempty"`
	Notes            string              `json:"notes,omitempty"`
	Items            []CheckoutItemInput `json:"items" binding:"required,min=1"`

	// Legacy preview values sent by the browser. They are NEVER used to persist anything;
	// they only exist so a mismatch with the server calculation can be logged for audit.
	PreviewSubtotal      float64 `json:"subtotal"`
	PreviewDiscountTotal float64 `json:"discount_total"`
	PreviewTaxAmount     float64 `json:"tax_amount"`
	PreviewTotalAmount   float64 `json:"total_amount"`
}

type ReceiptData struct {
	Transaction  *models.Transaction `json:"transaction"`
	PrintedAt    string              `json:"printed_at"`
	SalonName    string              `json:"salon_name"`
	SalonPhone   string              `json:"salon_phone"`
	SalonAddress string              `json:"salon_address"`
}

type POSService interface {
	CalculateCart(req CheckoutRequest) (*DiscountCalculationResult, error)
	Checkout(cashierUserID uuid.UUID, req CheckoutRequest) (*models.Transaction, error)
	VoidTransaction(cashierUserID uuid.UUID, transactionID uuid.UUID, reason string) error
	GetTransactionByID(id uuid.UUID) (*models.Transaction, error)
	GetTransactionByInvoice(invoiceNo string) (*models.Transaction, error)
	GetReceipt(transactionID uuid.UUID) (*ReceiptData, error)
	ListTransactions(startDate, endDate, paymentMethod, status, search string, cashierID, customerID *uuid.UUID, page, limit int) ([]models.Transaction, int64, error)
	// UpdateTransaction hanya boleh mengubah data pelengkap (catatan & identitas pelanggan).
	// Nominal, item, dan komisi sengaja tidak bisa diubah: itu akan merusak stok & payroll.
	UpdateTransaction(id uuid.UUID, input UpdateTransactionInput) (*models.Transaction, error)
	GetClosingSummary(cashierID *uuid.UUID, startDate, endDate string) (*repository.ClosingSummary, error)
}

// resolvedItem is a cart line whose price, name and entity were read from the database.
type resolvedItem struct {
	ItemType   string
	ServiceID  *uuid.UUID
	ProductID  *uuid.UUID
	Name       string
	UnitPrice  float64
	Qty        int
	Service    *models.Service
	Product    *models.Product
	Staff      []StaffAssignmentInput
	StockUsage []ServiceStockUsageInput
	// NormalizedStaff is filled during Checkout after validation.
	NormalizedStaff []StaffAssignmentInput
}

type posService struct {
	txRepo     repository.TransactionRepository
	prodRepo   repository.ProductRepository
	srvRepo    repository.ServiceRepository
	discRepo   repository.DiscountRepository
	custRepo   repository.CustomerRepository
	commRepo   repository.CommissionRepository
	chargeRepo repository.AdditionalChargeRepository
	pmRepo     repository.PaymentMethodRepository
	empRepo    repository.EmployeeRepository
	discServ   DiscountService
}

func NewPOSService(
	txRepo repository.TransactionRepository,
	prodRepo repository.ProductRepository,
	srvRepo repository.ServiceRepository,
	discRepo repository.DiscountRepository,
	custRepo repository.CustomerRepository,
	commRepo repository.CommissionRepository,
	chargeRepo repository.AdditionalChargeRepository,
	pmRepo repository.PaymentMethodRepository,
	empRepo repository.EmployeeRepository,
	discServ DiscountService,
) POSService {
	return &posService{
		txRepo:     txRepo,
		prodRepo:   prodRepo,
		srvRepo:    srvRepo,
		discRepo:   discRepo,
		custRepo:   custRepo,
		commRepo:   commRepo,
		chargeRepo: chargeRepo,
		pmRepo:     pmRepo,
		empRepo:    empRepo,
		discServ:   discServ,
	}
}

// CalculateCart evaluates the cart for the cashier preview. It performs exactly the same
// resolution and pricing pipeline as Checkout(), so the amount shown on screen is the
// amount that will be charged.
func (s *posService) CalculateCart(req CheckoutRequest) (*DiscountCalculationResult, error) {
	resolved, err := s.resolveItems(req.Items)
	if err != nil {
		return nil, err
	}
	return s.evaluateCart(resolved, req.CustomerID, req.DiscountRuleID)
}

// resolveItems validates every cart line and replaces the client supplied name/price with
// the authoritative values stored in the database.
func (s *posService) resolveItems(items []CheckoutItemInput) ([]resolvedItem, error) {
	if len(items) == 0 {
		return nil, errors.New("cart must contain at least one item")
	}

	resolved := make([]resolvedItem, 0, len(items))
	for i, item := range items {
		if item.Qty <= 0 {
			return nil, fmt.Errorf("item #%d: quantity must be greater than zero", i+1)
		}

		switch item.ItemType {
		case itemTypeService:
			if item.ServiceID == nil || *item.ServiceID == uuid.Nil {
				return nil, fmt.Errorf("item #%d: service_id is required for a SERVICE item", i+1)
			}
			service, err := s.srvRepo.FindByID(*item.ServiceID)
			if err != nil {
				return nil, fmt.Errorf("item #%d: service not found", i+1)
			}
			if !service.IsActive {
				return nil, fmt.Errorf("item #%d: service [%s] is no longer active", i+1, service.Name)
			}
			for _, usage := range item.StockUsage {
				cents := usage.Quantity * 100
				if usage.ProductID == uuid.Nil || !(usage.Quantity >= 0.01 && usage.Quantity <= 9999999999999/float64(item.Qty)) ||
					math.Abs(cents-math.Round(cents)) > 0.000001 {
					return nil, fmt.Errorf("item #%d: penggunaan stok harus memiliki barang dan jumlah positif (maksimal 2 desimal)", i+1)
				}
				product, err := s.prodRepo.FindByID(usage.ProductID)
				if err != nil || !product.IsActive {
					return nil, fmt.Errorf("item #%d: barang untuk penggunaan stok tidak ditemukan atau tidak aktif", i+1)
				}
			}
			resolved = append(resolved, resolvedItem{
				ItemType:   itemTypeService,
				ServiceID:  item.ServiceID,
				Name:       service.Name,
				UnitPrice:  service.Price,
				Qty:        item.Qty,
				Service:    service,
				Staff:      item.Staff,
				StockUsage: item.StockUsage,
			})

		case itemTypeProduct:
			if len(item.StockUsage) > 0 {
				return nil, fmt.Errorf("item #%d: penggunaan stok hanya berlaku untuk layanan", i+1)
			}
			if item.ProductID == nil || *item.ProductID == uuid.Nil {
				return nil, fmt.Errorf("item #%d: product_id is required for a PRODUCT item", i+1)
			}
			product, err := s.prodRepo.FindByID(*item.ProductID)
			if err != nil {
				return nil, fmt.Errorf("item #%d: product not found", i+1)
			}
			if !product.IsActive {
				return nil, fmt.Errorf("item #%d: product [%s] is no longer active", i+1, product.Name)
			}
			resolved = append(resolved, resolvedItem{
				ItemType:  itemTypeProduct,
				ProductID: item.ProductID,
				Name:      product.Name,
				UnitPrice: product.SellPrice,
				Qty:       item.Qty,
				Product:   product,
			})

		default:
			return nil, fmt.Errorf("item #%d: invalid item_type %q (must be SERVICE or PRODUCT)", i+1, item.ItemType)
		}
	}

	return resolved, nil
}

// evaluateCart runs the discount engine and adds the tax/service charges from the
// AdditionalCharge master data.
func (s *posService) evaluateCart(items []resolvedItem, customerID, explicitRuleID *uuid.UUID) (*DiscountCalculationResult, error) {
	cartInputs := make([]CartItemInput, len(items))
	for i, item := range items {
		cartInputs[i] = CartItemInput{
			ItemType:  item.ItemType,
			ServiceID: item.ServiceID,
			ProductID: item.ProductID,
			Name:      item.Name,
			BasePrice: item.UnitPrice,
			Qty:       item.Qty,
		}
	}

	calc, err := s.discServ.EvaluateCartDiscounts(cartInputs, customerID, explicitRuleID)
	if err != nil {
		return nil, err
	}

	taxableBase := calc.Subtotal - calc.DiscountTotal
	if taxableBase < 0 {
		taxableBase = 0
	}
	taxAmount, err := s.evaluateAdditionalCharges(taxableBase)
	if err != nil {
		return nil, err
	}

	calc.TaxAmount = taxAmount
	calc.TotalAmount = roundMoney(calc.Subtotal - calc.DiscountTotal + taxAmount)
	if calc.TotalAmount < 0 {
		calc.TotalAmount = 0
	}

	return calc, nil
}

// evaluateAdditionalCharges sums every active charge/tax configured by the admin.
func (s *posService) evaluateAdditionalCharges(taxableBase float64) (float64, error) {
	charges, err := s.chargeRepo.FindAll(true)
	if err != nil {
		return 0, fmt.Errorf("failed to load additional charges: %w", err)
	}

	var total float64
	for _, charge := range charges {
		if !charge.IsActive || charge.Rate <= 0 {
			continue
		}
		if strings.EqualFold(strings.TrimSpace(charge.ChargeType), "FIXED") {
			total += roundMoney(charge.Rate)
		} else {
			total += money.PercentOf(taxableBase, charge.Rate)
		}
	}

	return roundMoney(total), nil
}

// Checkout executes the atomic Single Payment POS transaction. Every monetary value is
// computed here, so a tampered request body cannot change what is stored or reported.
func (s *posService) Checkout(cashierUserID uuid.UUID, req CheckoutRequest) (*models.Transaction, error) {
	// 1. Prices and names come from the database, never from the request body.
	resolved, err := s.resolveItems(req.Items)
	if err != nil {
		return nil, err
	}

	// 2. Payment method (MDR rate and cash/non-cash classification) also comes from the DB.
	paymentMethod, err := s.resolvePaymentMethod(req.PaymentMethodID, req.PaymentMethod)
	if err != nil {
		return nil, err
	}
	paymentMethodLabel := strings.ToUpper(strings.TrimSpace(req.PaymentMethod))
	if paymentMethod != nil {
		paymentMethodLabel = paymentMethodLabelFromCategory(paymentMethod)
	}
	if !allowedPaymentMethods[paymentMethodLabel] {
		return nil, fmt.Errorf("invalid single payment method: %s. Split payment is not supported", paymentMethodLabel)
	}

	// 3. Discounts and tax are evaluated server side.
	calc, err := s.evaluateCart(resolved, req.CustomerID, req.DiscountRuleID)
	if err != nil {
		return nil, fmt.Errorf("discount calculation failed: %w", err)
	}
	if calc.RejectionReason != "" {
		return nil, fmt.Errorf("promo tidak dapat dipakai: %s", calc.RejectionReason)
	}
	if len(calc.Items) != len(resolved) {
		return nil, errors.New("internal error: cart evaluation did not match the submitted items")
	}

	subtotal := calc.Subtotal
	discountTotal := calc.DiscountTotal
	taxAmount := calc.TaxAmount
	totalAmount := calc.TotalAmount

	// 4. MDR / merchant discount and the resulting net amount are derived here.
	chargeRate, chargeAmount, netAmount := evaluatePaymentCharge(paymentMethod, totalAmount)

	// 5. Cash is validated against the server total, and the change is computed here.
	var cashReceived, changeGiven float64
	if paymentMethodLabel == "CASH" {
		if req.CashReceived < 0 {
			return nil, errors.New("cash received cannot be negative")
		}
		if req.CashReceived < totalAmount {
			return nil, fmt.Errorf("insufficient cash received: required Rp %.2f, received Rp %.2f", totalAmount, req.CashReceived)
		}
		cashReceived = req.CashReceived
		changeGiven = roundMoney(cashReceived - totalAmount)
	} else {
		cashReceived = totalAmount
	}

	// 6. Customer lookup and deposit pre-check.
	var customer *models.Customer
	if req.CustomerID != nil && *req.CustomerID != uuid.Nil {
		cust, err := s.custRepo.FindCustomerByID(*req.CustomerID)
		if err != nil {
			return nil, errors.New("customer not found")
		}
		customer = cust

		if paymentMethodLabel == "DEPOSIT" && customer.DepositBalance < totalAmount {
			return nil, fmt.Errorf("insufficient deposit balance: available Rp %.2f, required Rp %.2f", customer.DepositBalance, totalAmount)
		}
	} else if paymentMethodLabel == "DEPOSIT" {
		return nil, errors.New("customer selection is required for deposit payment method")
	}

	// 6b. Loyalty points are computed here (not inside the transaction) so the exact amount can
	// be stored on the sale and reversed verbatim by a later void.
	var pointsEarned int
	if customer != nil {
		multiplier := 1.0
		if customer.MembershipTier != nil && customer.MembershipTier.PointMultiplier > 0 {
			multiplier = customer.MembershipTier.PointMultiplier
		}
		pointsEarned = int(math.Round((totalAmount / 10000.0) * multiplier))
	}

	// 7. Commission recipients are validated (and their split normalised) before any write.
	for i := range resolved {
		if resolved[i].ItemType != itemTypeService || len(resolved[i].Staff) == 0 {
			continue
		}
		normalized, err := s.normalizeStaffAssignments(resolved[i].Name, resolved[i].Staff)
		if err != nil {
			return nil, err
		}
		resolved[i].NormalizedStaff = normalized
	}

	// 8. Audit: flag requests whose previewed numbers disagree with the server calculation.
	logPreviewMismatch(cashierUserID, req, subtotal, discountTotal, taxAmount, totalAmount)

	invoiceNo, err := s.txRepo.GenerateInvoiceNo()
	if err != nil {
		return nil, fmt.Errorf("failed to generate invoice number: %w", err)
	}

	// 9. ACID database transaction.
	db := s.txRepo.GetDB()
	var createdTransaction *models.Transaction

	err = db.Transaction(func(tx *gorm.DB) error {
		// A. Deduct customer deposit atomically (fails if the balance is no longer enough).
		if paymentMethodLabel == "DEPOSIT" && customer != nil {
			if err := s.custRepo.DeductDeposit(tx, customer.ID, totalAmount); err != nil {
				return fmt.Errorf("failed to deduct deposit balance: %w", err)
			}
		}

		// B. Invoice header.
		custName := req.CustomerName
		custPhone := req.CustomerPhone
		if customer != nil {
			if custName == "" {
				custName = customer.Name
			}
			if custPhone == "" {
				custPhone = customer.Phone
			}
		}

		trans := &models.Transaction{
			InvoiceNo:        invoiceNo,
			UniqueCode:       generateTransactionUniqueCode(),
			CustomerID:       req.CustomerID,
			CustomerName:     custName,
			CustomerPhone:    custPhone,
			CashierID:        cashierUserID,
			Subtotal:         subtotal,
			DiscountTotal:    discountTotal,
			DiscountRuleID:   calc.AppliedRuleID,
			TaxAmount:        taxAmount,
			TotalAmount:      totalAmount,
			PaymentMethod:    paymentMethodLabel,
			PaymentMethodID:  req.PaymentMethodID,
			ChargeRate:       chargeRate,
			ChargeAmount:     chargeAmount,
			NetAmount:        netAmount,
			PaymentStatus:    "PAID",
			CashReceived:     cashReceived,
			ChangeGiven:      changeGiven,
			PointsEarned:     pointsEarned,
			PaymentReference: req.PaymentReference,
			Notes:            req.Notes,
		}

		// Invoice numbers are random, and the column is unique. A collision used to abort the
		// whole checkout with "failed to create transaction header"; regenerate and retry
		// instead. Retrying is safe because nothing else has been written by this transaction.
		var createErr error
		for attempt := 0; attempt < 5; attempt++ {
			createErr = tx.Create(trans).Error
			if createErr == nil {
				break
			}
			if !isDuplicateInvoiceError(createErr) {
				break
			}
			retryNo, genErr := s.txRepo.GenerateInvoiceNo()
			if genErr != nil {
				return fmt.Errorf("failed to generate invoice number: %w", genErr)
			}
			log.Printf("[POS] invoice number collision on %s, retrying with %s", trans.InvoiceNo, retryNo)
			trans.InvoiceNo = retryNo
		}
		if createErr != nil {
			return fmt.Errorf("failed to create transaction header: %w", createErr)
		}
		// Keep the enclosing invoiceNo in sync with the number that was actually stored (a retry
		// may have replaced it) so the BOM/movement notes reference the real invoice.
		invoiceNo = trans.InvoiceNo

		earnedDate := time.Now().Format("2006-01-02")

		// C. Line items, BOM deduction and commissions.
		for i := range resolved {
			item := resolved[i]
			evalItem := calc.Items[i]

			txItem := models.TransactionItem{
				TransactionID:  trans.ID,
				ItemType:       item.ItemType,
				ServiceID:      item.ServiceID,
				ProductID:      item.ProductID,
				Name:           item.Name,
				BasePrice:      roundMoney(item.UnitPrice),
				DiscountAmount: roundMoney(evalItem.DiscountAmount),
				FinalPrice:     roundMoney(evalItem.FinalPrice),
				Qty:            item.Qty,
				Subtotal:       roundMoney(evalItem.Subtotal),
			}

			if err := tx.Create(&txItem).Error; err != nil {
				return fmt.Errorf("failed to save transaction item: %w", err)
			}

			switch item.ItemType {
			case itemTypeService:
				service := item.Service

				// Auto-deduct BOM ingredients.
				for _, recipe := range service.Recipes {
					deductQty := recipe.QuantityUsed * float64(item.Qty)
					notes := fmt.Sprintf("BOM Usage for %s (Invoice: %s)", service.Name, invoiceNo)
					if err := s.prodRepo.DeductStock(tx, recipe.ProductID, deductQty, recipeServiceUsage, &trans.ID, notes, &cashierUserID, &txItem.ID); err != nil {
						return fmt.Errorf("BOM stock deduction failed: %w", err)
					}
				}

				for _, usage := range item.StockUsage {
					deductQty := math.Round(usage.Quantity*100) * float64(item.Qty) / 100
					notes := fmt.Sprintf("Penggunaan tambahan untuk %s (%s)", service.Name, invoiceNo)
					if err := s.prodRepo.DeductStock(tx, usage.ProductID, deductQty, manualServiceUsage, &trans.ID, notes, &cashierUserID, &txItem.ID); err != nil {
						return fmt.Errorf("gagal mengurangi stok pemakaian layanan: %w", err)
					}
				}

				// Service commission, computed from the server side discounted subtotal.
				var totalItemCommission float64
				if service.CommissionValue > 0 {
					if strings.EqualFold(strings.TrimSpace(service.CommissionType), "PERCENT") {
						totalItemCommission = money.PercentOf(evalItem.Subtotal, service.CommissionValue)
					} else {
						totalItemCommission = roundMoney(service.CommissionValue * float64(item.Qty))
					}
					totalItemCommission = roundMoney(totalItemCommission)
				}
				if totalItemCommission <= 0 {
					break
				}

				remaining := totalItemCommission
				for idx, staffInput := range item.NormalizedStaff {
					var staffCommission float64
					if idx == len(item.NormalizedStaff)-1 {
						// Last one absorbs the rounding remainder so the ledger stays exact.
						staffCommission = roundMoney(remaining)
					} else {
						staffCommission = money.AllocatePercent(totalItemCommission, staffInput.CommissionSplitPercent)
						remaining -= staffCommission
					}

					itemStaff := models.TransactionItemStaff{
						TransactionItemID:      txItem.ID,
						EmployeeID:             staffInput.EmployeeID,
						RoleType:               staffInput.RoleType,
						CommissionSplitPercent: staffInput.CommissionSplitPercent,
						CommissionEarned:       staffCommission,
					}
					if err := tx.Create(&itemStaff).Error; err != nil {
						return fmt.Errorf("failed to save item staff: %w", err)
					}

					commRecord := models.Commission{
						EmployeeID:        staffInput.EmployeeID,
						TransactionItemID: txItem.ID,
						Amount:            staffCommission,
						EarnedDate:        earnedDate,
						IsPaid:            false,
					}
					if err := s.commRepo.Create(tx, &commRecord); err != nil {
						return fmt.Errorf("failed to record commission: %w", err)
					}
				}

			case itemTypeProduct:
				notes := fmt.Sprintf("Retail sale (Invoice: %s)", invoiceNo)
				if err := s.prodRepo.DeductStock(tx, item.Product.ID, float64(item.Qty), "RETAIL_SALE_OUT", &trans.ID, notes, &cashierUserID, nil); err != nil {
					return fmt.Errorf("retail product stock deduction failed: %w", err)
				}
			}
		}

		// D. Loyalty points and lifetime spend, based on the server total. pointsEarned was
		//    computed before the transaction and stored on the sale, so a void can reverse it.
		if customer != nil {
			if err := s.custRepo.AddPointsAndSpend(tx, customer.ID, pointsEarned, totalAmount); err != nil {
				return fmt.Errorf("failed to update customer points: %w", err)
			}
		}

		createdTransaction = trans
		return nil
	})

	if err != nil {
		return nil, err
	}

	return s.txRepo.FindByID(createdTransaction.ID)
}

// resolvePaymentMethod loads the payment method from the database so the MDR rate and the
// cash/non-cash category are authoritative.
func (s *posService) resolvePaymentMethod(id *uuid.UUID, fallbackCode string) (*models.PaymentMethod, error) {
	if id != nil && *id != uuid.Nil {
		method, err := s.pmRepo.FindByID(*id)
		if err != nil {
			return nil, errors.New("payment method not found")
		}
		if !method.IsActive {
			return nil, fmt.Errorf("payment method [%s] is inactive", method.Name)
		}
		return method, nil
	}

	code := strings.ToUpper(strings.TrimSpace(fallbackCode))
	if code == "" {
		return nil, nil
	}

	method, err := s.pmRepo.FindByCode(code)
	if err != nil || method == nil {
		// Legacy clients only send the enum label; MDR simply cannot be resolved.
		return nil, nil
	}
	if !method.IsActive {
		return nil, fmt.Errorf("payment method [%s] is inactive", method.Name)
	}
	return method, nil
}

// paymentMethodLabelFromCategory maps the master data category onto the legacy enum that
// the transaction and the closing summary use, so a request cannot label a cash payment as
// a transfer (or vice versa) to distort the drawer reconciliation.
func paymentMethodLabelFromCategory(method *models.PaymentMethod) string {
	if method == nil {
		return ""
	}

	category := strings.ToUpper(strings.TrimSpace(method.Category))
	code := strings.ToUpper(method.Code)

	switch category {
	case "CASH":
		return "CASH"
	case "DEPOSIT":
		return "DEPOSIT"
	case "QRIS":
		return "QRIS"
	case "TRANSFER":
		return "BANK_TRANSFER"
	case "CARD":
		if strings.Contains(code, "CREDIT") {
			return "CREDIT_CARD"
		}
		return "DEBIT_CARD"
	case "EWALLET":
		// The legacy enum has no e-wallet entry; QRIS is the closest non-cash bucket.
		return "QRIS"
	default:
		if allowedPaymentMethods[code] {
			return code
		}
		return "BANK_TRANSFER"
	}
}

// evaluatePaymentCharge derives the MDR/charge rate, its amount and the net amount that is
// actually credited to the salon.
func evaluatePaymentCharge(method *models.PaymentMethod, amount float64) (rate, charge, net float64) {
	net = roundMoney(amount)
	if method == nil || method.ChargeRate <= 0 || amount <= 0 {
		return 0, 0, net
	}

	rate = method.ChargeRate
	if strings.EqualFold(strings.TrimSpace(method.ChargeType), "FIXED") {
		charge = rate
	} else {
		charge = amount * rate / 100.0
	}

	charge = roundMoney(charge)
	if charge > amount {
		charge = roundMoney(amount)
	}

	return rate, charge, roundMoney(amount - charge)
}

// normalizeStaffAssignments validates the commission recipients and normalises the split
// proportions so the item commission is distributed exactly once (100%), never 130% and
// never silently leaving a part of the commission unassigned.
func (s *posService) normalizeStaffAssignments(itemName string, staff []StaffAssignmentInput) ([]StaffAssignmentInput, error) {
	if len(staff) == 0 {
		return nil, nil
	}

	normalized := make([]StaffAssignmentInput, 0, len(staff))
	seen := make(map[uuid.UUID]bool, len(staff))
	primaryCount := 0
	var splitSum float64

	for _, assignment := range staff {
		if assignment.EmployeeID == uuid.Nil {
			return nil, fmt.Errorf("item [%s]: employee_id is required for every assigned staff", itemName)
		}
		if seen[assignment.EmployeeID] {
			return nil, fmt.Errorf("item [%s]: the same staff member is assigned more than once", itemName)
		}
		seen[assignment.EmployeeID] = true

		role := strings.ToUpper(strings.TrimSpace(assignment.RoleType))
		if role != rolePrimaryStylist && role != roleAssistant {
			return nil, fmt.Errorf("item [%s]: invalid role_type %q", itemName, assignment.RoleType)
		}
		if role == rolePrimaryStylist {
			primaryCount++
		}

		employee, err := s.empRepo.FindByID(assignment.EmployeeID)
		if err != nil {
			return nil, fmt.Errorf("item [%s]: assigned staff not found", itemName)
		}
		if !employee.IsActive {
			return nil, fmt.Errorf("item [%s]: assigned staff [%s] is inactive", itemName, employee.Name)
		}

		split := assignment.CommissionSplitPercent
		if split < 0 {
			split = 0
		}
		if split > 100 {
			split = 100
		}
		splitSum += split

		normalized = append(normalized, StaffAssignmentInput{
			EmployeeID:             assignment.EmployeeID,
			RoleType:               role,
			CommissionSplitPercent: split,
		})
	}

	if primaryCount > 1 {
		return nil, fmt.Errorf("item [%s]: only one primary stylist is allowed per item", itemName)
	}

	if splitSum <= 0 {
		equal := 100.0 / float64(len(normalized))
		for i := range normalized {
			normalized[i].CommissionSplitPercent = equal
		}
		return normalized, nil
	}

	for i := range normalized {
		normalized[i].CommissionSplitPercent = normalized[i].CommissionSplitPercent * 100.0 / splitSum
	}

	return normalized, nil
}

// logPreviewMismatch records (without revealing anything sensitive) when the totals shown
// by the browser differ from the ones computed by the server. Useful to spot tampering.
func logPreviewMismatch(cashierUserID uuid.UUID, req CheckoutRequest, subtotal, discount, tax, total float64) {
	if req.PreviewSubtotal == 0 && req.PreviewDiscountTotal == 0 && req.PreviewTaxAmount == 0 && req.PreviewTotalAmount == 0 {
		return
	}

	same := math.Abs(req.PreviewSubtotal-subtotal) < 0.01 &&
		math.Abs(req.PreviewDiscountTotal-discount) < 0.01 &&
		math.Abs(req.PreviewTaxAmount-tax) < 0.01 &&
		math.Abs(req.PreviewTotalAmount-total) < 0.01
	if same {
		return
	}

	log.Printf(
		"[POS] client preview mismatch, server values used (cashier=%s): client[sub=%.2f disc=%.2f tax=%.2f total=%.2f] server[sub=%.2f disc=%.2f tax=%.2f total=%.2f]",
		cashierUserID,
		req.PreviewSubtotal, req.PreviewDiscountTotal, req.PreviewTaxAmount, req.PreviewTotalAmount,
		subtotal, discount, tax, total,
	)
}

func (s *posService) VoidTransaction(cashierUserID uuid.UUID, transactionID uuid.UUID, reason string) error {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return errors.New("void reason is required")
	}

	trans, err := s.txRepo.FindByID(transactionID)
	if err != nil {
		return errors.New("transaction not found")
	}

	if trans.PaymentStatus != "PAID" {
		return fmt.Errorf("transaction cannot be voided (current status: %s)", trans.PaymentStatus)
	}

	db := s.txRepo.GetDB()
	return db.Transaction(func(tx *gorm.DB) error {
		// 1. Flip the status and record the audit trail. The conditional UPDATE also guards
		//    against two concurrent voids restoring the stock twice.
		if err := s.txRepo.MarkVoid(tx, transactionID, cashierUserID, reason); err != nil {
			return err
		}

		// 2. Restore stock and void commissions. Every error is propagated: a partially
		//    restored sale must roll back instead of being reported as a success.
		for _, item := range trans.Items {
			switch {
			case item.ItemType == itemTypeService && item.ServiceID != nil:
				recipes, err := s.srvRepo.GetServiceRecipes(*item.ServiceID)
				if err != nil {
					return fmt.Errorf("failed to load recipe for %s: %w", item.Name, err)
				}
				for _, r := range recipes {
					returnQty := r.QuantityUsed * float64(item.Qty)
					notes := fmt.Sprintf("Void return: BOM %s (Invoice: %s)", item.Name, trans.InvoiceNo)
					if err := s.prodRepo.AddStock(tx, r.ProductID, returnQty, "RETURN", 0, &trans.ID, notes, &cashierUserID); err != nil {
						return fmt.Errorf("failed to restore ingredient stock for %s: %w", item.Name, err)
					}
				}
				// Commissions are marked voided, not deleted, so the payslip that already
				// consumed them can still be reconciled.
				if err := s.commRepo.VoidByTransactionItemID(tx, item.ID); err != nil {
					return fmt.Errorf("failed to void commission for %s: %w", item.Name, err)
				}

			case item.ItemType == itemTypeProduct && item.ProductID != nil:
				notes := fmt.Sprintf("Void return: Product %s (Invoice: %s)", item.Name, trans.InvoiceNo)
				if err := s.prodRepo.AddStock(tx, *item.ProductID, float64(item.Qty), "RETURN", 0, &trans.ID, notes, &cashierUserID); err != nil {
					return fmt.Errorf("failed to restore product stock for %s: %w", item.Name, err)
				}
			}
		}

		// Manual usage is restored from the posted movements, independent of today's recipes.
		var manualMovements []models.StockMovement
		if err := tx.Where("reference_id = ? AND movement_type = ?", trans.ID, manualServiceUsage).
			Order("product_id, id").Find(&manualMovements).Error; err != nil {
			return fmt.Errorf("failed to load manual service stock movements: %w", err)
		}
		for _, movement := range manualMovements {
			notes := fmt.Sprintf("Void return: %s", movement.Notes)
			if err := s.prodRepo.AddStock(tx, movement.ProductID, -movement.Quantity, "RETURN", 0, &trans.ID, notes, &cashierUserID); err != nil {
				return fmt.Errorf("failed to restore manual service stock: %w", err)
			}
		}

		// 3. Give the customer back what the sale consumed.
		if trans.CustomerID != nil {
			if trans.PaymentMethod == "DEPOSIT" && trans.TotalAmount > 0 {
				if err := s.custRepo.IncrementDeposit(tx, *trans.CustomerID, trans.TotalAmount); err != nil {
					return fmt.Errorf("failed to restore deposit balance: %w", err)
				}
			}
			if trans.PointsEarned > 0 {
				if err := s.custRepo.RestorePointsAndSpend(tx, *trans.CustomerID, trans.PointsEarned, trans.TotalAmount); err != nil {
					return fmt.Errorf("failed to reverse loyalty points: %w", err)
				}
			}
		}

		return nil
	})
}

// isDuplicateInvoiceError reports whether the error is a PostgreSQL unique-violation (SQLSTATE
// 23505), which is the only failure the checkout retries (invoice number collision).
func isDuplicateInvoiceError(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "23505") && strings.Contains(strings.ToLower(msg), "invoice")
}

func (s *posService) GetTransactionByID(id uuid.UUID) (*models.Transaction, error) {
	trans, err := s.txRepo.FindByID(id)
	if err != nil {
		return nil, err
	}

	itemsByID := make(map[uuid.UUID]*models.TransactionItem)
	itemsByNote := make(map[string]*models.TransactionItem)
	for i := range trans.Items {
		item := &trans.Items[i]
		if item.ItemType != itemTypeService {
			continue
		}
		itemsByID[item.ID] = item
		// Old movements recorded the service name in their note. Attach them only
		// when a single service line matches. Duplicate names remain at invoice level.
		for _, note := range []string{
			fmt.Sprintf("BOM Usage for %s (Invoice: %s)", item.Name, trans.InvoiceNo),
			fmt.Sprintf("Penggunaan tambahan untuk %s (%s)", item.Name, trans.InvoiceNo),
		} {
			if _, exists := itemsByNote[note]; exists {
				itemsByNote[note] = nil
			} else {
				itemsByNote[note] = item
			}
		}
	}

	var movements []models.StockMovement
	if err := s.txRepo.GetDB().
		Preload("Product", func(db *gorm.DB) *gorm.DB {
			return db.Unscoped().Select("id", "name", "unit")
		}).
		Where("reference_id = ? AND movement_type IN ? AND quantity < 0", trans.ID, []string{recipeServiceUsage, manualServiceUsage}).
		Order("created_at, id").Find(&movements).Error; err != nil {
		return nil, fmt.Errorf("failed to load transaction stock usage: %w", err)
	}
	for _, movement := range movements {
		usage := models.TransactionStockUsage{ID: movement.ID, Name: "Barang", Quantity: -movement.Quantity}
		if movement.Product != nil {
			usage.Name = movement.Product.Name
			usage.Unit = movement.Product.Unit
		}

		var item *models.TransactionItem
		if movement.TransactionItemID != nil {
			item = itemsByID[*movement.TransactionItemID]
		} else {
			item = itemsByNote[movement.Notes]
		}
		if item != nil {
			item.StockUsage = append(item.StockUsage, usage)
		} else {
			trans.UnassignedStockUsage = append(trans.UnassignedStockUsage, usage)
		}
	}
	return trans, nil
}

func (s *posService) GetTransactionByInvoice(invoiceNo string) (*models.Transaction, error) {
	return s.txRepo.FindByInvoiceNo(invoiceNo)
}

func (s *posService) GetReceipt(transactionID uuid.UUID) (*ReceiptData, error) {
	trans, err := s.txRepo.FindByID(transactionID)
	if err != nil {
		return nil, err
	}

	return &ReceiptData{
		Transaction:  trans,
		PrintedAt:    time.Now().Format("2006-01-02 15:04:05"),
		SalonName:    "FIDELIA BEAUTY & HAIR SALON",
		SalonPhone:   "+62 812-3456-7890",
		SalonAddress: "Jl. Boulevard Raya No. 88, Jakarta",
	}, nil
}

// UpdateTransactionInput adalah field yang boleh dikoreksi setelah transaksi selesai.
type UpdateTransactionInput struct {
	Notes            *string    `json:"notes"`
	CustomerID       *uuid.UUID `json:"customer_id"`
	CustomerName     *string    `json:"customer_name"`
	CustomerPhone    *string    `json:"customer_phone"`
	PaymentReference *string    `json:"payment_reference"`
}

func (s *posService) ListTransactions(startDate, endDate, paymentMethod, status, search string, cashierID, customerID *uuid.UUID, page, limit int) ([]models.Transaction, int64, error) {
	return s.txRepo.FindAll(startDate, endDate, paymentMethod, status, search, cashierID, customerID, page, limit)
}

func (s *posService) UpdateTransaction(id uuid.UUID, input UpdateTransactionInput) (*models.Transaction, error) {
	tx, err := s.txRepo.FindByID(id)
	if err != nil {
		return nil, err
	}
	if tx.PaymentStatus == "VOID" {
		return nil, errors.New("transaksi yang sudah dibatalkan (VOID) tidak dapat diubah")
	}

	fields := map[string]interface{}{}
	if input.Notes != nil {
		fields["notes"] = strings.TrimSpace(*input.Notes)
	}
	if input.PaymentReference != nil {
		fields["payment_reference"] = strings.TrimSpace(*input.PaymentReference)
	}
	if input.CustomerID != nil && *input.CustomerID != uuid.Nil {
		customer, err := s.custRepo.FindCustomerByID(*input.CustomerID)
		if err != nil {
			return nil, errors.New("pelanggan tidak ditemukan")
		}
		fields["customer_id"] = customer.ID
		fields["customer_name"] = customer.Name
		fields["customer_phone"] = customer.Phone
	} else {
		if input.CustomerName != nil {
			fields["customer_name"] = strings.TrimSpace(*input.CustomerName)
		}
		if input.CustomerPhone != nil {
			fields["customer_phone"] = strings.TrimSpace(*input.CustomerPhone)
		}
	}

	if len(fields) == 0 {
		return tx, nil
	}
	if err := s.txRepo.UpdateFields(id, fields); err != nil {
		return nil, err
	}
	return s.txRepo.FindByID(id)
}

func (s *posService) GetClosingSummary(cashierID *uuid.UUID, startDate, endDate string) (*repository.ClosingSummary, error) {
	return s.txRepo.GetShiftClosingSummary(cashierID, startDate, endDate)
}

package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Transaction struct {
	ID              uuid.UUID  `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	InvoiceNo       string     `gorm:"type:varchar(50);uniqueIndex;not null" json:"invoice_no"`
	UniqueCode      string     `gorm:"type:varchar(50);index" json:"unique_code,omitempty"`
	CustomerID      *uuid.UUID `gorm:"type:uuid" json:"customer_id,omitempty"`
	CustomerName    string     `gorm:"type:varchar(150)" json:"customer_name,omitempty"`
	CustomerPhone   string     `gorm:"type:varchar(50)" json:"customer_phone,omitempty"`
	CashierID       uuid.UUID  `gorm:"type:uuid;not null" json:"cashier_id"`
	Subtotal        float64    `gorm:"type:numeric(15,2);not null;default:0" json:"subtotal"`
	DiscountTotal   float64    `gorm:"type:numeric(15,2);not null;default:0" json:"discount_total"`
	DiscountRuleID  *uuid.UUID `gorm:"type:uuid" json:"discount_rule_id,omitempty"`
	TaxAmount       float64    `gorm:"type:numeric(15,2);not null;default:0" json:"tax_amount"`
	TotalAmount     float64    `gorm:"type:numeric(15,2);not null;default:0" json:"total_amount"`
	PaymentMethod   string     `gorm:"type:varchar(30);not null" json:"payment_method"` // 'CASH', 'QRIS', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'DEPOSIT'
	PaymentMethodID *uuid.UUID `gorm:"type:uuid" json:"payment_method_id,omitempty"`
	ChargeRate      float64    `gorm:"type:numeric(10,4);default:0" json:"charge_rate"`
	ChargeAmount    float64    `gorm:"type:numeric(15,2);default:0" json:"charge_amount"`
	NetAmount       float64    `gorm:"type:numeric(15,2);default:0" json:"net_amount"`
	PaymentStatus   string     `gorm:"type:varchar(30);default:'PAID'" json:"payment_status"` // 'PAID', 'VOID', 'REFUNDED'
	CashReceived    float64    `gorm:"type:numeric(15,2);default:0" json:"cash_received"`
	ChangeGiven     float64    `gorm:"type:numeric(15,2);default:0" json:"change_given"`
	// PointsEarned is stored so a void can reverse exactly the points this sale granted, even
	// if the customer's tier changed in the meantime.
	PointsEarned     int       `gorm:"default:0" json:"points_earned"`
	PaymentReference string    `gorm:"type:varchar(100)" json:"payment_reference,omitempty"`
	Notes            string    `gorm:"type:text" json:"notes"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
	// Void audit trail: who voided the sale, when, and why. Without it a voided invoice had
	// no trace besides its status.
	VoidedAt   *time.Time     `json:"voided_at,omitempty"`
	VoidedBy   *uuid.UUID     `gorm:"type:uuid;index" json:"voided_by,omitempty"`
	VoidReason string         `gorm:"type:text" json:"void_reason,omitempty"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Customer         *Customer         `gorm:"foreignKey:CustomerID" json:"customer,omitempty"`
	Cashier          *User             `gorm:"foreignKey:CashierID" json:"cashier,omitempty"`
	DiscountRule     *DiscountRule     `gorm:"foreignKey:DiscountRuleID" json:"discount_rule,omitempty"`
	PaymentMethodRef *PaymentMethod    `gorm:"foreignKey:PaymentMethodID" json:"payment_method_ref,omitempty"`
	Items            []TransactionItem `gorm:"foreignKey:TransactionID" json:"items,omitempty"`

	// Flattened cashier name for the thermal receipt (it printed a hardcoded placeholder).
	CashierName          string                  `gorm:"-" json:"cashier_name,omitempty"`
	UnassignedStockUsage []TransactionStockUsage `gorm:"-" json:"unassigned_stock_usage,omitempty"`
}

func (t *Transaction) AfterFind(*gorm.DB) error {
	if t.Cashier != nil {
		if t.Cashier.FullName != "" {
			t.CashierName = t.Cashier.FullName
		} else {
			t.CashierName = t.Cashier.Username
		}
	}
	return nil
}

type TransactionItem struct {
	ID             uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	TransactionID  uuid.UUID      `gorm:"type:uuid;not null;index" json:"transaction_id"`
	ItemType       string         `gorm:"type:varchar(20);not null" json:"item_type"` // 'SERVICE', 'PRODUCT'
	ServiceID      *uuid.UUID     `gorm:"type:uuid" json:"service_id,omitempty"`
	ProductID      *uuid.UUID     `gorm:"type:uuid" json:"product_id,omitempty"`
	Name           string         `gorm:"type:varchar(150);not null" json:"name"`
	BasePrice      float64        `gorm:"type:numeric(15,2);not null" json:"base_price"`
	DiscountAmount float64        `gorm:"type:numeric(15,2);default:0" json:"discount_amount"`
	FinalPrice     float64        `gorm:"type:numeric(15,2);not null" json:"final_price"`
	Qty            int            `gorm:"not null;default:1" json:"qty"`
	Subtotal       float64        `gorm:"type:numeric(15,2);not null" json:"subtotal"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Service     *Service                `gorm:"foreignKey:ServiceID" json:"service,omitempty"`
	Product     *Product                `gorm:"foreignKey:ProductID" json:"product,omitempty"`
	Transaction *Transaction            `gorm:"foreignKey:TransactionID" json:"transaction,omitempty"`
	Staff       []TransactionItemStaff  `gorm:"foreignKey:TransactionItemID" json:"staff,omitempty"`
	StockUsage  []TransactionStockUsage `gorm:"-" json:"stock_usage,omitempty"`
}

type TransactionStockUsage struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Quantity float64   `json:"quantity"`
	Unit     string    `json:"unit"`
}

type TransactionItemStaff struct {
	ID                     uuid.UUID `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	TransactionItemID      uuid.UUID `gorm:"type:uuid;not null;index" json:"transaction_item_id"`
	EmployeeID             uuid.UUID `gorm:"type:uuid;not null" json:"employee_id"`
	RoleType               string    `gorm:"type:varchar(30);not null" json:"role_type"` // 'PRIMARY_STYLIST', 'ASSISTANT'
	CommissionSplitPercent float64   `gorm:"type:numeric(5,2);not null;default:100.0" json:"commission_split_percent"`
	CommissionEarned       float64   `gorm:"type:numeric(15,2);not null;default:0" json:"commission_earned"`

	Employee *Employee `gorm:"foreignKey:EmployeeID" json:"employee,omitempty"`
}

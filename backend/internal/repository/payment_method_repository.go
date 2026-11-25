package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type PaymentMethodRepository interface {
	FindAll(activeOnly bool) ([]models.PaymentMethod, error)
	FindByID(id uuid.UUID) (*models.PaymentMethod, error)
	FindByCode(code string) (*models.PaymentMethod, error)
	Create(pm *models.PaymentMethod) error
	Update(pm *models.PaymentMethod) error
	Delete(id uuid.UUID) error
	SeedDefaults() error
}

type paymentMethodRepository struct {
	db *gorm.DB
}

func NewPaymentMethodRepository(db *gorm.DB) PaymentMethodRepository {
	return &paymentMethodRepository{db: db}
}

func (r *paymentMethodRepository) FindAll(activeOnly bool) ([]models.PaymentMethod, error) {
	var list []models.PaymentMethod
	query := r.db.Model(&models.PaymentMethod{}).Order("sort_order ASC, name ASC")
	if activeOnly {
		query = query.Where("is_active = ?", true)
	}
	err := query.Find(&list).Error
	return list, err
}

func (r *paymentMethodRepository) FindByID(id uuid.UUID) (*models.PaymentMethod, error) {
	var pm models.PaymentMethod
	err := r.db.First(&pm, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &pm, nil
}

func (r *paymentMethodRepository) FindByCode(code string) (*models.PaymentMethod, error) {
	var pm models.PaymentMethod
	err := r.db.First(&pm, "code = ?", code).Error
	if err != nil {
		return nil, err
	}
	return &pm, nil
}

func (r *paymentMethodRepository) Create(pm *models.PaymentMethod) error {
	return r.db.Create(pm).Error
}

func (r *paymentMethodRepository) Update(pm *models.PaymentMethod) error {
	return r.db.Save(pm).Error
}

func (r *paymentMethodRepository) Delete(id uuid.UUID) error {
	return r.db.Delete(&models.PaymentMethod{}, "id = ?", id).Error
}

func (r *paymentMethodRepository) SeedDefaults() error {
	var count int64
	r.db.Model(&models.PaymentMethod{}).Count(&count)
	if count > 0 {
		return nil
	}

	defaults := []models.PaymentMethod{
		{
			ID:         uuid.New(),
			Name:       "Tunai (Cash)",
			Code:       "CASH",
			Category:   "CASH",
			ChargeType: "PERCENTAGE",
			ChargeRate: 0,
			IsActive:   true,
			SortOrder:  1,
			Notes:      "Pembayaran uang tunai langsung di kasir tanpa MDR/charge.",
		},
		{
			ID:            uuid.New(),
			Name:          "QRIS Statis & Dinamis BCA",
			Code:          "QRIS_BCA",
			Category:      "QRIS",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    0.7, // 0.7% MDR standard BI
			AccountNumber: "NMID: ID10200389102",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     2,
			Notes:         "Potongan biaya MDR Bank Indonesia 0.70% per transaksi.",
		},
		{
			ID:            uuid.New(),
			Name:          "EDC BCA Debit",
			Code:          "EDC_DEBIT_BCA",
			Category:      "CARD",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    0.15, // 0.15% MDR Debit
			AccountNumber: "EDC-BCA-01",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     3,
			Notes:         "Gesek / Dip Kartu Debit BCA di mesin EDC kasir.",
		},
		{
			ID:            uuid.New(),
			Name:          "EDC Mandiri Debit",
			Code:          "EDC_DEBIT_MANDIRI",
			Category:      "CARD",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    0.15,
			AccountNumber: "EDC-MANDIRI-01",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     4,
			Notes:         "Gesek / Dip Kartu Debit Bank Mandiri di EDC.",
		},
		{
			ID:            uuid.New(),
			Name:          "Kartu Kredit (Visa / Mastercard)",
			Code:          "CREDIT_CARD_BCA",
			Category:      "CARD",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    1.8, // 1.8% MDR Kartu Kredit
			AccountNumber: "EDC-BCA-CC",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     5,
			Notes:         "MDR Kartu Kredit Merchant Absorbed 1.80%.",
		},
		{
			ID:            uuid.New(),
			Name:          "Transfer Bank BCA",
			Code:          "TRANSFER_BCA",
			Category:      "TRANSFER",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    0,
			AccountNumber: "7120-8899-00",
			AccountName:   "PT FIDELIA BEAUTY SALON",
			IsActive:      true,
			SortOrder:     6,
			Notes:         "Transfer langsung rekening BCA salon (Wajib lampirkan bukti transfer).",
		},
		{
			ID:            uuid.New(),
			Name:          "GoPay / ShopeePay / OVO",
			Code:          "EWALLET",
			Category:      "EWALLET",
			ChargeType:    "PERCENTAGE",
			ChargeRate:    1.5,
			AccountNumber: "0812-3456-7890",
			AccountName:   "FIDELIA SALON",
			IsActive:      true,
			SortOrder:     7,
			Notes:         "Pembayaran dompet digital / e-wallet.",
		},
	}

	return r.db.Create(&defaults).Error
}

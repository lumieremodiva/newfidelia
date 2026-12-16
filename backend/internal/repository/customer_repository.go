package repository

import (
	"errors"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type CustomerRepository interface {
	CreateCustomer(customer *models.Customer) error
	// UpdateCustomerFields applies only the columns the caller explicitly allowed, so a
	// partial update can never reset deposit balance, points or lifetime spend.
	UpdateCustomerFields(customerID uuid.UUID, fields map[string]interface{}) error
	DeleteCustomer(id uuid.UUID) error
	FindCustomerByID(id uuid.UUID) (*models.Customer, error)
	FindCustomerByPhone(phone string) (*models.Customer, error)
	FindAllCustomers(search string) ([]models.Customer, error)
	UpdateDepositBalance(tx *gorm.DB, customerID uuid.UUID, newBalance float64) error
	// IncrementDeposit adds the amount atomically (no read-then-write race).
	IncrementDeposit(tx *gorm.DB, customerID uuid.UUID, amount float64) error
	// RestorePointsAndSpend reverses loyalty points and lifetime spend when a sale is voided.
	RestorePointsAndSpend(tx *gorm.DB, customerID uuid.UUID, points int, spend float64) error
	// DeductDeposit subtracts amount atomically and fails when the balance is insufficient,
	// so two concurrent checkouts can never spend the same deposit twice.
	DeductDeposit(tx *gorm.DB, customerID uuid.UUID, amount float64) error
	AddPointsAndSpend(tx *gorm.DB, customerID uuid.UUID, points int, spend float64) error

	// Membership Tiers
	CreateTier(tier *models.MembershipTier) error
	UpdateTier(tier *models.MembershipTier) error
	UpdateTierDiscount(id uuid.UUID, percent float64) (*models.MembershipTier, error)
	DeleteTier(id uuid.UUID) error
	FindTierByID(id uuid.UUID) (*models.MembershipTier, error)
	FindAllTiers() ([]models.MembershipTier, error)
}

type customerRepository struct {
	db *gorm.DB
}

func NewCustomerRepository(db *gorm.DB) CustomerRepository {
	return &customerRepository{db: db}
}

func (r *customerRepository) CreateCustomer(customer *models.Customer) error {
	return r.db.Create(customer).Error
}

func (r *customerRepository) UpdateCustomerFields(customerID uuid.UUID, fields map[string]interface{}) error {
	if len(fields) == 0 {
		return nil
	}
	result := r.db.Model(&models.Customer{}).Where("id = ?", customerID).Updates(fields)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *customerRepository) DeleteCustomer(id uuid.UUID) error {
	return r.db.Delete(&models.Customer{}, "id = ?", id).Error
}

func (r *customerRepository) FindCustomerByID(id uuid.UUID) (*models.Customer, error) {
	var cust models.Customer
	err := r.db.Preload("MembershipTier").Where("id = ?", id).First(&cust).Error
	if err != nil {
		return nil, err
	}
	return &cust, nil
}

func (r *customerRepository) FindCustomerByPhone(phone string) (*models.Customer, error) {
	var cust models.Customer
	err := r.db.Preload("MembershipTier").Where("phone = ?", phone).First(&cust).Error
	if err != nil {
		return nil, err
	}
	return &cust, nil
}

func (r *customerRepository) FindAllCustomers(search string) ([]models.Customer, error) {
	var list []models.Customer
	query := r.db.Preload("MembershipTier")
	if search != "" {
		s := "%" + search + "%"
		query = query.Where("name ILIKE ? OR phone ILIKE ? OR email ILIKE ?", s, s, s)
	}
	err := query.Order("name ASC").Find(&list).Error
	return list, err
}

func (r *customerRepository) UpdateDepositBalance(tx *gorm.DB, customerID uuid.UUID, newBalance float64) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.Model(&models.Customer{}).Where("id = ?", customerID).Update("deposit_balance", newBalance).Error
}

// IncrementDeposit adds amount in a single statement. A read-then-write balance let two
// concurrent top-ups overwrite each other; the database now performs the arithmetic.
func (r *customerRepository) IncrementDeposit(tx *gorm.DB, customerID uuid.UUID, amount float64) error {
	if amount <= 0 {
		return errors.New("top-up amount must be positive")
	}
	db := r.db
	if tx != nil {
		db = tx
	}
	result := db.Model(&models.Customer{}).
		Where("id = ?", customerID).
		Update("deposit_balance", gorm.Expr("deposit_balance + ?", amount))
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

// RestorePointsAndSpend reverses the loyalty effect of a voided sale.
func (r *customerRepository) RestorePointsAndSpend(tx *gorm.DB, customerID uuid.UUID, points int, spend float64) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.Model(&models.Customer{}).
		Where("id = ?", customerID).
		Updates(map[string]interface{}{
			"total_points": gorm.Expr("GREATEST(total_points - ?, 0)", points),
			"total_spend":  gorm.Expr("GREATEST(total_spend - ?, 0)", spend),
		}).Error
}

// DeductDeposit subtracts the amount with a single conditional UPDATE. The condition is
// evaluated by the database, so concurrent checkouts cannot spend the same balance twice.
func (r *customerRepository) DeductDeposit(tx *gorm.DB, customerID uuid.UUID, amount float64) error {
	if amount <= 0 {
		return errors.New("deposit deduction amount must be positive")
	}
	db := r.db
	if tx != nil {
		db = tx
	}
	result := db.Model(&models.Customer{}).
		Where("id = ? AND deposit_balance >= ?", customerID, amount).
		Update("deposit_balance", gorm.Expr("deposit_balance - ?", amount))
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return errors.New("insufficient deposit balance")
	}
	return nil
}

func (r *customerRepository) AddPointsAndSpend(tx *gorm.DB, customerID uuid.UUID, points int, spend float64) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.Model(&models.Customer{}).Where("id = ?", customerID).Updates(map[string]interface{}{
		"total_points": gorm.Expr("total_points + ?", points),
		"total_spend":  gorm.Expr("total_spend + ?", spend),
	}).Error
}
func (r *customerRepository) CreateTier(tier *models.MembershipTier) error {
	return r.db.Create(tier).Error
}

func (r *customerRepository) UpdateTier(tier *models.MembershipTier) error {
	return r.db.Save(tier).Error
}

func (r *customerRepository) UpdateTierDiscount(id uuid.UUID, percent float64) (*models.MembershipTier, error) {
	var tier models.MembershipTier
	result := r.db.Model(&tier).Clauses(clause.Returning{}).Where("id = ?", id).Update("discount_percentage", percent)
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, gorm.ErrRecordNotFound
	}
	return &tier, nil
}

func (r *customerRepository) DeleteTier(id uuid.UUID) error {
	return r.db.Delete(&models.MembershipTier{}, "id = ?", id).Error
}

func (r *customerRepository) FindTierByID(id uuid.UUID) (*models.MembershipTier, error) {
	var tier models.MembershipTier
	err := r.db.Where("id = ?", id).First(&tier).Error
	if err != nil {
		return nil, err
	}
	return &tier, nil
}

func (r *customerRepository) FindAllTiers() ([]models.MembershipTier, error) {
	var list []models.MembershipTier
	err := r.db.Order("CASE name WHEN 'Member' THEN 0 WHEN 'MDF' THEN 1 WHEN 'Karyawan' THEN 2 WHEN 'Family' THEN 3 ELSE 4 END, min_spend ASC, name ASC").Find(&list).Error
	return list, err
}

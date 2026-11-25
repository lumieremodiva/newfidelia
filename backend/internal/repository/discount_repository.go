package repository

import (
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type DiscountRepository interface {
	Create(rule *models.DiscountRule) error
	Update(rule *models.DiscountRule) error
	Delete(id uuid.UUID) error
	FindByID(id uuid.UUID) (*models.DiscountRule, error)
	FindAll(activeOnly bool) ([]models.DiscountRule, error)
	FindActiveRulesForDate(currentDate string) ([]models.DiscountRule, error)
	FindActiveRuleByID(id uuid.UUID, currentDate string) (*models.DiscountRule, error)
	SetRuleItemsAndTiers(ruleID uuid.UUID, items []models.DiscountRuleItem, tierIDs []uuid.UUID) error
}

type discountRepository struct {
	db *gorm.DB
}

func NewDiscountRepository(db *gorm.DB) DiscountRepository {
	return &discountRepository{db: db}
}

func (r *discountRepository) Create(rule *models.DiscountRule) error {
	return r.db.Create(rule).Error
}

func (r *discountRepository) Update(rule *models.DiscountRule) error {
	return r.db.Save(rule).Error
}

func (r *discountRepository) Delete(id uuid.UUID) error {
	return r.db.Delete(&models.DiscountRule{}, "id = ?", id).Error
}

func (r *discountRepository) FindByID(id uuid.UUID) (*models.DiscountRule, error) {
	var rule models.DiscountRule
	err := r.db.Preload("Items").Preload("Tiers.MembershipTier").Where("id = ?", id).First(&rule).Error
	if err != nil {
		return nil, err
	}
	return &rule, nil
}

func (r *discountRepository) FindAll(activeOnly bool) ([]models.DiscountRule, error) {
	var list []models.DiscountRule
	query := r.db.Preload("Items").Preload("Tiers.MembershipTier")
	if activeOnly {
		query = query.Where("is_active = true")
	}
	err := query.Order("created_at DESC").Find(&list).Error
	return list, err
}

func (r *discountRepository) FindActiveRulesForDate(currentDate string) ([]models.DiscountRule, error) {
	var list []models.DiscountRule
	err := r.db.Preload("Items").Preload("Tiers.MembershipTier").
		Where("is_active = true AND start_date <= ? AND end_date >= ?", currentDate, currentDate).
		Find(&list).Error
	return list, err
}

// FindActiveRuleByID loads a single rule only when it is inside its validity date range.
// The date check is done in SQL so it cannot be bypassed by a client sending an arbitrary
// rule id, and so we never depend on how the driver renders a DATE column into Go.
func (r *discountRepository) FindActiveRuleByID(id uuid.UUID, currentDate string) (*models.DiscountRule, error) {
	var rule models.DiscountRule
	err := r.db.Preload("Items").Preload("Tiers.MembershipTier").
		Where("id = ? AND is_active = true AND start_date <= ? AND end_date >= ?", id, currentDate, currentDate).
		First(&rule).Error
	if err != nil {
		return nil, err
	}
	return &rule, nil
}

func (r *discountRepository) SetRuleItemsAndTiers(ruleID uuid.UUID, items []models.DiscountRuleItem, tierIDs []uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		// Clean existing items and tiers
		if err := tx.Where("discount_rule_id = ?", ruleID).Delete(&models.DiscountRuleItem{}).Error; err != nil {
			return err
		}
		if err := tx.Where("discount_rule_id = ?", ruleID).Delete(&models.DiscountRuleTier{}).Error; err != nil {
			return err
		}

		// Insert items
		for i := range items {
			items[i].DiscountRuleID = ruleID
			if err := tx.Create(&items[i]).Error; err != nil {
				return err
			}
		}

		// Insert tiers
		for _, tid := range tierIDs {
			dt := models.DiscountRuleTier{
				DiscountRuleID:   ruleID,
				MembershipTierID: tid,
			}
			if err := tx.Create(&dt).Error; err != nil {
				return err
			}
		}

		return nil
	})
}

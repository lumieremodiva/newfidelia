package repository

import (
	"errors"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type PayrollRepository interface {
	// Components
	CreateComponent(c *models.PayrollComponent) error
	UpdateComponent(c *models.PayrollComponent) error
	DeleteComponent(id uuid.UUID) error
	FindComponentByID(id uuid.UUID) (*models.PayrollComponent, error)
	FindAllComponents(activeOnly bool) ([]models.PayrollComponent, error)
	FindRecurringComponents() ([]models.PayrollComponent, error)

	// Periods
	CreatePeriod(p *models.PayrollPeriod) error
	UpdatePeriod(p *models.PayrollPeriod) error
	// FindPeriodByRange returns an existing period with the exact same range, or nil when the
	// range has never been generated. Used to make payroll generation idempotent.
	FindPeriodByRange(startDate, endDate string) (*models.PayrollPeriod, error)
	FindPeriodByID(id uuid.UUID) (*models.PayrollPeriod, error)
	FindAllPeriods() ([]models.PayrollPeriod, error)

	// Records & Items
	CreatePayrollRecord(tx *gorm.DB, record *models.PayrollRecord) error
	FindRecordByID(id uuid.UUID) (*models.PayrollRecord, error)
	FindRecordsByPeriod(periodID uuid.UUID) ([]models.PayrollRecord, error)
	FindRecordsByEmployee(employeeID uuid.UUID) ([]models.PayrollRecord, error)
	UpdateRecordStatus(id uuid.UUID, status string) error
	DeletePeriod(id uuid.UUID) error
}

type payrollRepository struct {
	db *gorm.DB
}

func NewPayrollRepository(db *gorm.DB) PayrollRepository {
	return &payrollRepository{db: db}
}

func (r *payrollRepository) CreateComponent(c *models.PayrollComponent) error {
	return r.db.Create(c).Error
}

func (r *payrollRepository) UpdateComponent(c *models.PayrollComponent) error {
	return r.db.Save(c).Error
}

func (r *payrollRepository) DeleteComponent(id uuid.UUID) error {
	return r.db.Model(&models.PayrollComponent{}).Where("id = ?", id).Update("is_active", false).Error
}

func (r *payrollRepository) FindComponentByID(id uuid.UUID) (*models.PayrollComponent, error) {
	var comp models.PayrollComponent
	err := r.db.Where("id = ?", id).First(&comp).Error
	if err != nil {
		return nil, err
	}
	return &comp, nil
}

func (r *payrollRepository) FindAllComponents(activeOnly bool) ([]models.PayrollComponent, error) {
	var list []models.PayrollComponent
	query := r.db
	if activeOnly {
		query = query.Where("is_active = true")
	}
	err := query.Order("type ASC, name ASC").Find(&list).Error
	return list, err
}

func (r *payrollRepository) FindRecurringComponents() ([]models.PayrollComponent, error) {
	var list []models.PayrollComponent
	err := r.db.Where("is_active = true AND is_recurring = true").Find(&list).Error
	return list, err
}

func (r *payrollRepository) CreatePeriod(p *models.PayrollPeriod) error {
	return r.db.Create(p).Error
}

func (r *payrollRepository) UpdatePeriod(p *models.PayrollPeriod) error {
	return r.db.Save(p).Error
}

func (r *payrollRepository) FindPeriodByRange(startDate, endDate string) (*models.PayrollPeriod, error) {
	var period models.PayrollPeriod
	err := r.db.Where("start_date = ? AND end_date = ?", startDate, endDate).First(&period).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &period, nil
}

func (r *payrollRepository) FindPeriodByID(id uuid.UUID) (*models.PayrollPeriod, error) {
	var period models.PayrollPeriod
	err := r.db.Preload("Records.Employee").
		Preload("Records.Items.Component").
		Where("id = ?", id).First(&period).Error
	if err != nil {
		return nil, err
	}
	return &period, nil
}

func (r *payrollRepository) FindAllPeriods() ([]models.PayrollPeriod, error) {
	var list []models.PayrollPeriod
	err := r.db.Preload("Records").Order("start_date DESC").Find(&list).Error
	return list, err
}

func (r *payrollRepository) CreatePayrollRecord(tx *gorm.DB, record *models.PayrollRecord) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.Create(record).Error
}

func (r *payrollRepository) FindRecordByID(id uuid.UUID) (*models.PayrollRecord, error) {
	var record models.PayrollRecord
	err := r.db.Preload("Employee").
		Preload("PayrollPeriod").
		Preload("Items.Component").
		Where("id = ?", id).First(&record).Error
	if err != nil {
		return nil, err
	}
	return &record, nil
}

func (r *payrollRepository) FindRecordsByPeriod(periodID uuid.UUID) ([]models.PayrollRecord, error) {
	var list []models.PayrollRecord
	err := r.db.Preload("Employee").
		Preload("PayrollPeriod").
		Preload("Items.Component").
		Where("payroll_period_id = ?", periodID).
		Find(&list).Error
	return list, err
}

func (r *payrollRepository) FindRecordsByEmployee(employeeID uuid.UUID) ([]models.PayrollRecord, error) {
	var list []models.PayrollRecord
	err := r.db.Preload("Employee").
		Preload("PayrollPeriod").
		Preload("Items.Component").
		Where("employee_id = ?", employeeID).
		Order("created_at DESC").
		Find(&list).Error
	return list, err
}

func (r *payrollRepository) UpdateRecordStatus(id uuid.UUID, status string) error {
	return r.db.Model(&models.PayrollRecord{}).Where("id = ?", id).Update("status", status).Error
}

func (r *payrollRepository) DeletePeriod(id uuid.UUID) error {
	return r.db.Delete(&models.PayrollPeriod{}, "id = ?", id).Error
}

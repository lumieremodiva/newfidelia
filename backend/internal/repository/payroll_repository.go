package repository

import (
	"errors"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var ErrPayrollPeriodNotDraft = errors.New("periode tertutup atau memiliki slip yang sudah disetujui atau dibayar")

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

func payrollExcludedEmployees(db *gorm.DB) *gorm.DB {
	return db.Session(&gorm.Session{NewDB: true}).Table("users").Select("users.employee_id").
		Joins("JOIN user_roles ON user_roles.user_id = users.id").
		Joins("JOIN roles ON roles.id = user_roles.role_id").
		Where("users.employee_id IS NOT NULL AND roles.slug IN ?", []string{"super_admin", "manager", "sysadmin", "owner"})
}

func PayrollExcludedEmployees(db *gorm.DB) (map[uuid.UUID]bool, error) {
	var ids []uuid.UUID
	err := payrollExcludedEmployees(db).Pluck("users.employee_id", &ids).Error
	excluded := make(map[uuid.UUID]bool, len(ids))
	for _, id := range ids {
		excluded[id] = true
	}
	return excluded, err
}

func payrollEligibleRecords(db *gorm.DB) *gorm.DB {
	return db.Where("employee_id NOT IN (?)", payrollExcludedEmployees(db))
}

// Filter after AfterFind so deletion eligibility still considers all saved slips.
func filterPayrollPeriodRecords(period *models.PayrollPeriod, excluded map[uuid.UUID]bool) {
	records := period.Records[:0]
	period.TotalPayout = 0
	for _, record := range period.Records {
		if excluded[record.EmployeeID] {
			continue
		}
		records = append(records, record)
		period.TotalPayout += record.NetSalary
	}
	period.Records = records
	period.RecordsCount = len(records)
}

func (r *payrollRepository) FindPeriodByID(id uuid.UUID) (*models.PayrollPeriod, error) {
	var period models.PayrollPeriod
	err := r.db.Preload("Records.Employee").
		Preload("Records.Items.Component").
		Where("id = ?", id).First(&period).Error
	if err != nil {
		return nil, err
	}
	excluded, err := PayrollExcludedEmployees(r.db)
	if err != nil {
		return nil, err
	}
	filterPayrollPeriodRecords(&period, excluded)
	return &period, nil
}

func (r *payrollRepository) FindAllPeriods() ([]models.PayrollPeriod, error) {
	var list []models.PayrollPeriod
	err := r.db.Preload("Records").Order("start_date DESC").Find(&list).Error
	if err != nil {
		return nil, err
	}
	excluded, err := PayrollExcludedEmployees(r.db)
	if err != nil {
		return nil, err
	}
	for i := range list {
		filterPayrollPeriodRecords(&list[i], excluded)
	}
	return list, nil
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
	err := r.db.Scopes(payrollEligibleRecords).Preload("Employee").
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
	err := r.db.Scopes(payrollEligibleRecords).Preload("Employee").
		Preload("PayrollPeriod").
		Preload("Items.Component").
		Where("payroll_period_id = ?", periodID).
		Find(&list).Error
	return list, err
}

func (r *payrollRepository) FindRecordsByEmployee(employeeID uuid.UUID) ([]models.PayrollRecord, error) {
	var list []models.PayrollRecord
	err := r.db.Scopes(payrollEligibleRecords).Preload("Employee").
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
	return r.db.Transaction(func(tx *gorm.DB) error {
		var period models.PayrollPeriod
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&period, "id = ?", id).Error; err != nil {
			return err
		}
		if period.IsClosed {
			return ErrPayrollPeriodNotDraft
		}

		var records []models.PayrollRecord
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Select("id", "status").
			Where("payroll_period_id = ?", id).Find(&records).Error; err != nil {
			return err
		}
		recordIDs := make([]uuid.UUID, 0, len(records))
		for _, record := range records {
			if record.Status != "DRAFT" {
				return ErrPayrollPeriodNotDraft
			}
			recordIDs = append(recordIDs, record.ID)
		}
		if len(recordIDs) > 0 {
			if err := tx.Model(&models.Commission{}).Where("payroll_record_id IN ?", recordIDs).
				Updates(map[string]interface{}{"is_paid": false, "payroll_record_id": nil}).Error; err != nil {
				return err
			}
			if err := tx.Delete(&models.PayrollRecord{}, "id IN ?", recordIDs).Error; err != nil {
				return err
			}
		}
		return tx.Delete(&period).Error
	})
}

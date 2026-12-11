package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type PayrollComponent struct {
	ID              uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Name            string         `gorm:"type:varchar(100);not null" json:"name"`                     // e.g., 'Tunjangan Uang Makan', 'Denda Keterlambatan', 'Upah Lembur'
	Type            string         `gorm:"type:varchar(20);not null" json:"type"`                      // 'EARNING', 'DEDUCTION'
	CalculationType string         `gorm:"type:varchar(50);default:'FORMULA'" json:"calculation_type"` // 'FORMULA', 'FIXED', etc.
	Formula         string         `gorm:"type:text" json:"formula"`                                   // Custom mathematical formula with dynamic tags e.g. "{total_late_days} * 10000"
	Description     string         `gorm:"type:text" json:"description"`                               // Brief description of what this formula computes
	ParameterJSON   string         `gorm:"type:text" json:"parameter_json"`                            // JSON string for configuration options
	IsRecurring     bool           `gorm:"default:false" json:"is_recurring"`
	DefaultAmount   float64        `gorm:"type:numeric(15,2);default:0" json:"default_amount"`
	IsActive        bool           `gorm:"default:true" json:"is_active"`
	CreatedAt       time.Time      `json:"created_at"`
	DeletedAt       gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
}

type PayrollPeriod struct {
	ID          uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	PeriodName  string         `gorm:"type:varchar(100);not null" json:"period_name"` // e.g., 'Gaji Periode Agustus 2026'
	StartDate   string         `gorm:"type:date;not null" json:"start_date"`          // YYYY-MM-DD
	EndDate     string         `gorm:"type:date;not null" json:"end_date"`            // YYYY-MM-DD
	IsClosed    bool           `gorm:"default:false" json:"is_closed"`
	ProcessedAt *time.Time     `json:"processed_at,omitempty"`
	ProcessedBy *uuid.UUID     `gorm:"type:uuid" json:"processed_by,omitempty"`
	CreatedAt   time.Time      `json:"created_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Records []PayrollRecord `gorm:"foreignKey:PayrollPeriodID" json:"records,omitempty"`

	// Aggregates for the period list. They are computed from the preloaded Records instead of
	// being stored, so they can never drift from the slips they summarise.
	CanDelete    bool    `gorm:"-" json:"can_delete"`
	RecordsCount int     `gorm:"-" json:"records_count"`
	TotalPayout  float64 `gorm:"-" json:"total_payout"`
}

func (p *PayrollPeriod) AfterFind(*gorm.DB) error {
	p.StartDate = dateKey(p.StartDate)
	p.EndDate = dateKey(p.EndDate)
	if p.Records == nil {
		return nil
	}
	p.CanDelete = !p.IsClosed
	p.RecordsCount = len(p.Records)
	var total float64
	for _, r := range p.Records {
		total += r.NetSalary
		if r.Status != "DRAFT" {
			p.CanDelete = false
		}
	}
	p.TotalPayout = total
	return nil
}

type PayrollRecord struct {
	ID              uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	PayrollPeriodID uuid.UUID      `gorm:"type:uuid;not null;index;uniqueIndex:ux_payroll_period_employee" json:"payroll_period_id"`
	EmployeeID      uuid.UUID      `gorm:"type:uuid;not null;index;uniqueIndex:ux_payroll_period_employee" json:"employee_id"`
	BaseSalary      float64        `gorm:"type:numeric(15,2);not null;default:0" json:"base_salary"`
	TotalCommission float64        `gorm:"type:numeric(15,2);not null;default:0" json:"total_commission"`
	TotalEarnings   float64        `gorm:"type:numeric(15,2);not null;default:0" json:"total_earnings"`
	TotalDeductions float64        `gorm:"type:numeric(15,2);not null;default:0" json:"total_deductions"`
	NetSalary       float64        `gorm:"type:numeric(15,2);not null;default:0" json:"net_salary"`
	Status          string         `gorm:"type:varchar(30);default:'DRAFT'" json:"status"` // 'DRAFT', 'APPROVED', 'PAID'
	CreatedAt       time.Time      `json:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at"`
	DeletedAt       gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Employee      *Employee           `gorm:"foreignKey:EmployeeID" json:"employee,omitempty"`
	PayrollPeriod *PayrollPeriod      `gorm:"foreignKey:PayrollPeriodID" json:"payroll_period,omitempty"`
	Items         []PayrollRecordItem `gorm:"foreignKey:PayrollRecordID" json:"items,omitempty"`

	EmployeeName      string `gorm:"-" json:"employee_name,omitempty"`
	EmployeeNIK       string `gorm:"-" json:"employee_nik,omitempty"`
	EmployeeJobTitle  string `gorm:"-" json:"employee_job_title,omitempty"`
	PayrollPeriodName string `gorm:"-" json:"payroll_period_name,omitempty"`
}

func (r *PayrollRecord) AfterFind(*gorm.DB) error {
	if r.Employee != nil {
		r.EmployeeName = r.Employee.Name
		r.EmployeeNIK = r.Employee.NIK
		r.EmployeeJobTitle = r.Employee.JobTitle
	}
	if r.PayrollPeriod != nil {
		r.PayrollPeriodName = r.PayrollPeriod.PeriodName
	}
	return nil
}

type PayrollRecordItem struct {
	ID              uuid.UUID  `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	PayrollRecordID uuid.UUID  `gorm:"type:uuid;not null;index" json:"payroll_record_id"`
	ComponentID     *uuid.UUID `gorm:"type:uuid" json:"component_id,omitempty"`
	Name            string     `gorm:"type:varchar(100);not null" json:"name"`
	Type            string     `gorm:"type:varchar(20);not null" json:"type"` // 'EARNING', 'DEDUCTION'
	Amount          float64    `gorm:"type:numeric(15,2);not null" json:"amount"`
	Notes           string     `gorm:"type:text" json:"notes"`

	Component *PayrollComponent `gorm:"foreignKey:ComponentID" json:"component,omitempty"`
}

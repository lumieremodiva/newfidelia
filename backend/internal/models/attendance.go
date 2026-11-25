package models

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// dateKey normalises a DATE column value to YYYY-MM-DD.
//
// The PostgreSQL driver returns a DATE as an RFC3339 timestamp ("2026-11-22T00:00:00Z") when
// it is scanned into a Go string. Comparing that value with a "2026-11-22" map key silently
// fails, which made the payroll engine believe nobody was ever present.
func dateKey(value string) string {
	value = strings.TrimSpace(value)
	if len(value) >= 10 && value[4] == '-' && value[7] == '-' {
		return value[:10]
	}
	return value
}

type Holiday struct {
	ID        uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	Date      string         `gorm:"type:date;uniqueIndex;not null" json:"date"` // YYYY-MM-DD
	Name      string         `gorm:"type:varchar(150);not null" json:"name"`     // e.g., 'Tahun Baru Imlek', 'Idul Fitri'
	IsActive  bool           `gorm:"default:true" json:"is_active"`
	CreatedAt time.Time      `json:"created_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
}

type EmployeeDayOff struct {
	ID         uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	EmployeeID uuid.UUID      `gorm:"type:uuid;not null;index;uniqueIndex:ux_day_off_employee_date" json:"employee_id"`
	OffDate    string         `gorm:"type:date;not null;uniqueIndex:ux_day_off_employee_date" json:"off_date"` // YYYY-MM-DD
	Reason     string         `gorm:"type:varchar(100);default:'SCHEDULED_DAY_OFF'" json:"reason"`             // SCHEDULED_DAY_OFF, ANNUAL_LEAVE, SICK_LEAVE
	ApprovedBy *uuid.UUID     `gorm:"type:uuid" json:"approved_by,omitempty"`
	CreatedAt  time.Time      `json:"created_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Employee *Employee `gorm:"foreignKey:EmployeeID" json:"employee,omitempty"`

	// Flattened view for the UI (employee_name), derived from the preloaded Employee.
	EmployeeName string `gorm:"-" json:"employee_name,omitempty"`
}

func (d *EmployeeDayOff) AfterFind(*gorm.DB) error {
	d.OffDate = dateKey(d.OffDate)
	if d.Employee != nil {
		d.EmployeeName = d.Employee.Name
	}
	return nil
}

func (h *Holiday) AfterFind(*gorm.DB) error {
	h.Date = dateKey(h.Date)
	return nil
}

type Attendance struct {
	ID                  uuid.UUID      `gorm:"type:uuid;default:uuid_generate_v4();primaryKey" json:"id"`
	EmployeeID          uuid.UUID      `gorm:"type:uuid;not null;index;uniqueIndex:ux_attendance_employee_date" json:"employee_id"`
	AttendanceDate      string         `gorm:"type:date;not null;index;uniqueIndex:ux_attendance_employee_date" json:"attendance_date"` // YYYY-MM-DD
	ClockInAt           *time.Time     `json:"clock_in_at,omitempty"`
	ClockInPhotoURL     string         `gorm:"type:text" json:"clock_in_photo_url,omitempty"`
	ClockInNotes        string         `gorm:"type:text" json:"clock_in_notes,omitempty"`
	ClockOutAt          *time.Time     `json:"clock_out_at,omitempty"`
	ClockOutPhotoURL    string         `gorm:"type:text" json:"clock_out_photo_url,omitempty"`
	ClockOutNotes       string         `gorm:"type:text" json:"clock_out_notes,omitempty"`
	WorkDurationMinutes int            `gorm:"default:0" json:"work_duration_minutes"`
	Status              string         `gorm:"type:varchar(30);default:'PRESENT'" json:"status"` // PRESENT, LATE, EARLY_LEAVE, OFF, ALPHA
	CreatedAt           time.Time      `json:"created_at"`
	UpdatedAt           time.Time      `json:"updated_at"`
	DeletedAt           gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`

	Employee *Employee `gorm:"foreignKey:EmployeeID" json:"employee,omitempty"`

	// Flattened views for the UI. The nested objects stay available, but every list screen
	// renders employee_name / employee_job_title without having to walk the relation.
	EmployeeName     string `gorm:"-" json:"employee_name,omitempty"`
	EmployeeJobTitle string `gorm:"-" json:"employee_job_title,omitempty"`
	EmployeeNIK      string `gorm:"-" json:"employee_nik,omitempty"`
}

func (a *Attendance) AfterFind(*gorm.DB) error {
	a.AttendanceDate = dateKey(a.AttendanceDate)
	if a.Employee != nil {
		a.EmployeeName = a.Employee.Name
		a.EmployeeJobTitle = a.Employee.JobTitle
		a.EmployeeNIK = a.Employee.NIK
	}
	return nil
}

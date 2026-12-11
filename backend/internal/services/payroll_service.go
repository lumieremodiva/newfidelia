package services

import (
	"errors"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CustomPayrollItemInput struct {
	ComponentID *uuid.UUID `json:"component_id,omitempty"`
	Name        string     `json:"name"`
	Type        string     `json:"type"` // 'EARNING', 'DEDUCTION'
	Amount      float64    `json:"amount"`
	Notes       string     `json:"notes"`
}

type GeneratePayrollRequest struct {
	PeriodName        string                              `json:"period_name"`
	StartDate         string                              `json:"start_date"`                   // YYYY-MM-DD
	EndDate           string                              `json:"end_date"`                     // YYYY-MM-DD
	EmployeeOverrides map[string][]CustomPayrollItemInput `json:"employee_overrides,omitempty"` // map[employee_id]items
}

type PayrollService interface {
	// Components
	GetAllComponents(activeOnly bool) ([]models.PayrollComponent, error)
	GetComponentByID(id uuid.UUID) (*models.PayrollComponent, error)
	CreateComponent(comp *models.PayrollComponent) (*models.PayrollComponent, error)
	UpdateComponent(comp *models.PayrollComponent) (*models.PayrollComponent, error)
	DeleteComponent(id uuid.UUID) error

	// Periods & Processing
	GetAllPeriods() ([]models.PayrollPeriod, error)
	GetPeriodByID(id uuid.UUID) (*models.PayrollPeriod, error)
	GeneratePayrollPeriod(adminUserID uuid.UUID, req GeneratePayrollRequest) (*models.PayrollPeriod, error)
	DeletePeriod(id uuid.UUID) error
	UpdateRecordStatus(recordID uuid.UUID, status string) error
	GetRecordByID(recordID uuid.UUID) (*models.PayrollRecord, error)
	// GetPeriodRecords lists the payslips of one period (used by the payroll screen).
	GetPeriodRecords(periodID uuid.UUID) ([]models.PayrollRecord, error)
	GetMyPayslips(employeeID uuid.UUID) ([]models.PayrollRecord, error)
}

type payrollService struct {
	payRepo  repository.PayrollRepository
	empRepo  repository.EmployeeRepository
	commRepo repository.CommissionRepository
	txRepo   repository.TransactionRepository
	attRepo  repository.AttendanceRepository
}

func NewPayrollService(
	payRepo repository.PayrollRepository,
	empRepo repository.EmployeeRepository,
	commRepo repository.CommissionRepository,
	txRepo repository.TransactionRepository,
	attRepo repository.AttendanceRepository,
) PayrollService {
	return &payrollService{
		payRepo:  payRepo,
		empRepo:  empRepo,
		commRepo: commRepo,
		txRepo:   txRepo,
		attRepo:  attRepo,
	}
}

func (s *payrollService) GetAllComponents(activeOnly bool) ([]models.PayrollComponent, error) {
	return s.payRepo.FindAllComponents(activeOnly)
}

func (s *payrollService) GetComponentByID(id uuid.UUID) (*models.PayrollComponent, error) {
	return s.payRepo.FindComponentByID(id)
}

func (s *payrollService) CreateComponent(comp *models.PayrollComponent) (*models.PayrollComponent, error) {
	if comp.Name == "" {
		return nil, errors.New("component name is required")
	}
	if comp.Type != "EARNING" && comp.Type != "DEDUCTION" {
		return nil, errors.New("component type must be EARNING or DEDUCTION")
	}
	if err := s.payRepo.CreateComponent(comp); err != nil {
		return nil, err
	}
	return comp, nil
}

func (s *payrollService) UpdateComponent(comp *models.PayrollComponent) (*models.PayrollComponent, error) {
	if err := s.payRepo.UpdateComponent(comp); err != nil {
		return nil, err
	}
	return comp, nil
}

func (s *payrollService) DeleteComponent(id uuid.UUID) error {
	return s.payRepo.DeleteComponent(id)
}

func (s *payrollService) GetAllPeriods() ([]models.PayrollPeriod, error) {
	return s.payRepo.FindAllPeriods()
}

func (s *payrollService) GetPeriodByID(id uuid.UUID) (*models.PayrollPeriod, error) {
	return s.payRepo.FindPeriodByID(id)
}

// GeneratePayrollPeriod creates a payroll period and computes salary slips for all active employees with dynamic rules engine
func (s *payrollService) GeneratePayrollPeriod(adminUserID uuid.UUID, req GeneratePayrollRequest) (*models.PayrollPeriod, error) {
	if req.PeriodName == "" || req.StartDate == "" || req.EndDate == "" {
		return nil, errors.New("period_name, start_date, and end_date are required")
	}

	// Parse date boundaries
	startDateParsed, err := time.Parse("2006-01-02", req.StartDate)
	if err != nil {
		return nil, fmt.Errorf("invalid start_date format: %w", err)
	}
	endDateParsed, err := time.Parse("2006-01-02", req.EndDate)
	if err != nil {
		return nil, fmt.Errorf("invalid end_date format: %w", err)
	}

	// Calculate total days in the month/period
	daysInMonth := int(endDateParsed.Sub(startDateParsed).Hours()/24) + 1
	if daysInMonth <= 0 {
		daysInMonth = 30
	}

	// 1. Fetch Active Employees
	employees, err := s.empRepo.FindAll(true)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch employees: %w", err)
	}

	// 2. Fetch Active Payroll Components
	activeComps, err := s.payRepo.FindAllComponents(true)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch payroll components: %w", err)
	}

	db := s.txRepo.GetDB()

	// 3. Fetch Holidays in Period
	var holidays []models.Holiday
	_ = db.Where("date BETWEEN ? AND ? AND is_active = true", req.StartDate, req.EndDate).Find(&holidays).Error
	holidayMap := make(map[string]models.Holiday)
	for _, h := range holidays {
		holidayMap[h.Date] = h
	}

	now := timeutil.Now()
	period := &models.PayrollPeriod{
		PeriodName:  strings.TrimSpace(req.PeriodName),
		StartDate:   req.StartDate,
		EndDate:     req.EndDate,
		IsClosed:    false,
		ProcessedAt: &now,
		ProcessedBy: &adminUserID,
	}

	// Idempotency: generating the same range twice used to create a second period and a second
	// set of slips, i.e. the staff were paid twice for the same days.
	existing, err := s.payRepo.FindPeriodByRange(req.StartDate, req.EndDate)
	if err != nil {
		return nil, fmt.Errorf("failed to check existing payroll period: %w", err)
	}
	if existing != nil {
		return nil, fmt.Errorf("payroll period for %s .. %s already exists (%s)", req.StartDate, req.EndDate, existing.PeriodName)
	}

	// 4. Process each employee in transaction (the period header is created inside it too, so a
	// failure cannot leave an empty period behind).
	err = db.Transaction(func(tx *gorm.DB) error {
		excluded, err := repository.PayrollExcludedEmployees(tx)
		if err != nil {
			return fmt.Errorf("gagal memuat peran karyawan: %w", err)
		}
		if err := tx.Create(period).Error; err != nil {
			return fmt.Errorf("failed to create payroll period: %w", err)
		}

		for _, emp := range employees {
			if excluded[emp.ID] {
				continue
			}
			baseSalary := roundMoney(emp.BaseSalary)

			// A. Calculate Commissions for the period
			commissions, err := s.commRepo.FindUnpaidForPeriod(emp.ID, req.StartDate, req.EndDate)
			if err != nil {
				return err
			}

			var totalCommission float64
			var commissionIDs []uuid.UUID
			for _, comm := range commissions {
				totalCommission += comm.Amount
				commissionIDs = append(commissionIDs, comm.ID)
			}

			// B. Fetch Attendance & Day-Off history for this employee
			attHistory, err := s.attRepo.FindHistoryByEmployee(emp.ID, req.StartDate, req.EndDate)
			if err != nil {
				attHistory = []models.Attendance{}
			}
			attMap := make(map[string]models.Attendance)
			for _, a := range attHistory {
				attMap[a.AttendanceDate] = a
			}

			dayOffs, err := s.empRepo.FindDayOffsByEmployee(emp.ID, req.StartDate, req.EndDate)
			if err != nil {
				dayOffs = []models.EmployeeDayOff{}
			}
			dayOffMap := make(map[string]models.EmployeeDayOff)
			for _, d := range dayOffs {
				dayOffMap[d.OffDate] = d
			}

			var totalEarnings float64
			var totalDeductions float64
			var recordItems []models.PayrollRecordItem

			// C. Build Dynamic Variables Map for Employee in Period
			presentCount := 0
			lateCount := 0
			lateMinutesTotal := 0
			overtimeHoursTotal := 0
			overtimeMinutesTotal := 0
			paidLeaveDays := len(dayOffs)
			holidayAttendDays := 0
			weekendAlphaDays := 0
			weekdayAlphaDays := 0

			otStartHour := 20
			otStartMinute := 10

			for d := startDateParsed; !d.After(endDateParsed); d = d.AddDate(0, 0, 1) {
				dateStr := d.Format("2006-01-02")
				weekday := d.Weekday()
				_, isHoliday := holidayMap[dateStr]
				att, hasAtt := attMap[dateStr]
				_, isApprovedDayOff := dayOffMap[dateStr]

				if hasAtt && (att.Status == "PRESENT" || att.Status == "LATE") {
					presentCount++
					if isHoliday && weekday != time.Sunday {
						holidayAttendDays++
					}

					// Late calculation (shared 09:30 WIB cutoff with the attendance status)
					if att.ClockInAt != nil {
						clockInLocal := att.ClockInAt.In(timeutil.Zone)
						if clockInLocal.Hour() > LateCutoffHour || (clockInLocal.Hour() == LateCutoffHour && clockInLocal.Minute() > LateCutoffMinute) {
							lateCount++
							minDiff := (clockInLocal.Hour()*60 + clockInLocal.Minute()) - (LateCutoffHour*60 + LateCutoffMinute)
							if minDiff > 0 {
								lateMinutesTotal += minDiff
							}
						}
					}

					// Overtime calculation (After 20:10 WIB)
					if att.ClockOutAt != nil {
						clockOutLocal := att.ClockOutAt.In(timeutil.Zone)
						if clockOutLocal.Hour() > otStartHour || (clockOutLocal.Hour() == otStartHour && clockOutLocal.Minute() > otStartMinute) {
							otBaseTime := time.Date(clockOutLocal.Year(), clockOutLocal.Month(), clockOutLocal.Day(), otStartHour, otStartMinute, 0, 0, clockOutLocal.Location())
							otDur := clockOutLocal.Sub(otBaseTime)
							if otDur.Minutes() >= 60 {
								hours := int(otDur.Hours())
								overtimeHoursTotal += hours
								overtimeMinutesTotal += int(otDur.Minutes())
							}
						}
					}
				} else if !isApprovedDayOff {
					// Absence
					if weekday == time.Saturday || weekday == time.Sunday {
						weekendAlphaDays++
					} else {
						weekdayAlphaDays++
					}
				}
			}

			formulaVariables := map[string]float64{
				"base_salary":               baseSalary,
				"days_in_month":             float64(daysInMonth),
				"total_commission":          totalCommission,
				"total_present_days":        float64(presentCount),
				"total_late_days":           float64(lateCount),
				"total_late_minutes":        float64(lateMinutesTotal),
				"total_overtime_hours":      float64(overtimeHoursTotal),
				"total_overtime_minutes":    float64(overtimeMinutesTotal),
				"total_paid_leave_days":     float64(paidLeaveDays),
				"total_holiday_attend_days": float64(holidayAttendDays),
				"total_weekend_alpha_days":  float64(weekendAlphaDays),
				"total_weekday_alpha_days":  float64(weekdayAlphaDays),
			}

			// Evaluate Active Payroll Components
			for _, comp := range activeComps {
				if strings.TrimSpace(comp.Formula) != "" {
					// Custom User-Defined Formula
					calcAmount, evalErr := EvaluateFormula(comp.Formula, formulaVariables)
					calcAmount = roundMoney(calcAmount)
					if evalErr == nil && calcAmount > 0 {
						item := models.PayrollRecordItem{
							ComponentID: &comp.ID,
							Name:        comp.Name,
							Type:        comp.Type,
							Amount:      calcAmount,
							Notes:       fmt.Sprintf("Rumus: %s", comp.Formula),
						}
						if comp.Type == "EARNING" {
							totalEarnings += calcAmount
						} else {
							totalDeductions += calcAmount
						}
						recordItems = append(recordItems, item)
					}
				} else if comp.CalculationType == "LATE_PENALTY" {
					if lateCount > 0 {
						rate := roundMoney(comp.DefaultAmount)
						if rate <= 0 {
							rate = 10000
						}
						penalty := roundMoney(float64(lateCount) * rate)
						item := models.PayrollRecordItem{
							ComponentID: &comp.ID,
							Name:        fmt.Sprintf("%s (%d x Terlambat)", comp.Name, lateCount),
							Type:        "DEDUCTION",
							Amount:      penalty,
							Notes:       fmt.Sprintf("%d hari terlambat masuk melewati jam 09:30", lateCount),
						}
						totalDeductions += penalty
						recordItems = append(recordItems, item)
					}
				} else if comp.CalculationType == "OVERTIME" {
					if overtimeHoursTotal > 0 {
						rate := roundMoney(comp.DefaultAmount)
						if rate <= 0 {
							rate = 10000
						}
						otPay := roundMoney(float64(overtimeHoursTotal) * rate)
						item := models.PayrollRecordItem{
							ComponentID: &comp.ID,
							Name:        fmt.Sprintf("%s (%d Jam)", comp.Name, overtimeHoursTotal),
							Type:        "EARNING",
							Amount:      otPay,
							Notes:       fmt.Sprintf("Tambahan upah lembur %d jam setelah jam 20:10", overtimeHoursTotal),
						}
						totalEarnings += otPay
						recordItems = append(recordItems, item)
					}
				} else if comp.CalculationType == "MEAL_ALLOWANCE" {
					rate := roundMoney(comp.DefaultAmount)
					if rate <= 0 {
						rate = 20000
					}
					mealTotal := roundMoney((float64(presentCount)+float64(paidLeaveDays))*rate + (float64(holidayAttendDays) * rate))
					if mealTotal > 0 {
						item := models.PayrollRecordItem{
							ComponentID: &comp.ID,
							Name:        comp.Name,
							Type:        "EARNING",
							Amount:      mealTotal,
							Notes:       fmt.Sprintf("%d hari hadir/cuti + %d hari raya libur (Double)", presentCount+paidLeaveDays, holidayAttendDays),
						}
						totalEarnings += mealTotal
						recordItems = append(recordItems, item)
					}
				} else if comp.CalculationType == "WEEKEND_ABSENCE_PENALTY" {
					if weekendAlphaDays > 0 {
						dailyRate := baseSalary / float64(daysInMonth)
						penalty := roundMoney(float64(weekendAlphaDays) * (dailyRate * 2))
						item := models.PayrollRecordItem{
							ComponentID: &comp.ID,
							Name:        fmt.Sprintf("%s (%d Hari)", comp.Name, weekendAlphaDays),
							Type:        "DEDUCTION",
							Amount:      penalty,
							Notes:       fmt.Sprintf("%d hari absen Sabtu/Minggu (Formula: (Gaji / %d) x 2)", weekendAlphaDays, daysInMonth),
						}
						totalDeductions += penalty
						recordItems = append(recordItems, item)
					}
				} else if comp.DefaultAmount > 0 {
					item := models.PayrollRecordItem{
						ComponentID: &comp.ID,
						Name:        comp.Name,
						Type:        comp.Type,
						Amount:      roundMoney(comp.DefaultAmount),
						Notes:       "Komponen Standar",
					}
					if comp.Type == "EARNING" {
						totalEarnings += roundMoney(comp.DefaultAmount)
					} else {
						totalDeductions += roundMoney(comp.DefaultAmount)
					}
					recordItems = append(recordItems, item)
				}
			}

			// D. Add Employee Specific Overrides (e.g. Kasbon/Bonus Manual)
			if customItems, exists := req.EmployeeOverrides[emp.ID.String()]; exists {
				for _, ci := range customItems {
					itemType := strings.ToUpper(strings.TrimSpace(ci.Type))
					if itemType != "EARNING" && itemType != "DEDUCTION" {
						return fmt.Errorf("employee %s: override %q has invalid type %q (must be EARNING or DEDUCTION)", emp.Name, ci.Name, ci.Type)
					}
					if ci.Amount < 0 {
						return fmt.Errorf("employee %s: override %q has a negative amount (%.2f)", emp.Name, ci.Name, ci.Amount)
					}
					if strings.TrimSpace(ci.Name) == "" {
						return fmt.Errorf("employee %s: override name is required", emp.Name)
					}

					item := models.PayrollRecordItem{
						ComponentID: ci.ComponentID,
						Name:        strings.TrimSpace(ci.Name),
						Type:        itemType,
						Amount:      roundMoney(ci.Amount),
						Notes:       ci.Notes,
					}
					if itemType == "EARNING" {
						totalEarnings += roundMoney(ci.Amount)
					} else {
						totalDeductions += roundMoney(ci.Amount)
					}
					recordItems = append(recordItems, item)
				}
			}

			// E. Calculate Net Salary (Take Home Pay). A negative result means the deductions
			// exceed the earnings; it is floored at zero for the payout, but logged so the admin
			// can see that something is off instead of silently swallowing it.
			netSalary := roundMoney((baseSalary + totalCommission + totalEarnings) - totalDeductions)
			if netSalary < 0 {
				log.Printf("[PAYROLL] warning: employee %s (%s) has deductions (%.2f) exceeding earnings; net salary floored to 0 (raw %.2f)",
					emp.Name, emp.NIK, totalDeductions, netSalary)
				netSalary = 0
			}

			// F. Create Payroll Record
			record := models.PayrollRecord{
				PayrollPeriodID: period.ID,
				EmployeeID:      emp.ID,
				BaseSalary:      baseSalary,
				TotalCommission: totalCommission,
				TotalEarnings:   totalEarnings,
				TotalDeductions: totalDeductions,
				NetSalary:       netSalary,
				Status:          "DRAFT",
			}

			if err := tx.Create(&record).Error; err != nil {
				return fmt.Errorf("failed to create payroll record for employee %s: %w", emp.Name, err)
			}

			// Attach items to record
			for i := range recordItems {
				recordItems[i].PayrollRecordID = record.ID
				if err := tx.Create(&recordItems[i]).Error; err != nil {
					return err
				}
			}

			// Mark Commissions as paid and link to record
			if len(commissionIDs) > 0 {
				if err := s.commRepo.MarkAsPaid(tx, commissionIDs, record.ID); err != nil {
					return err
				}
			}
		}
		return nil
	})

	// The period header is created inside the same transaction, so a failure rolls it back:
	// no compensating delete and no orphan empty period.
	if err != nil {
		return nil, err
	}

	return s.payRepo.FindPeriodByID(period.ID)
}

func (s *payrollService) DeletePeriod(id uuid.UUID) error {
	return s.payRepo.DeletePeriod(id)
}

func (s *payrollService) UpdateRecordStatus(recordID uuid.UUID, status string) error {
	valid := map[string]bool{"DRAFT": true, "APPROVED": true, "PAID": true}
	if !valid[status] {
		return errors.New("invalid status: must be DRAFT, APPROVED, or PAID")
	}
	return s.payRepo.UpdateRecordStatus(recordID, status)
}

func (s *payrollService) GetRecordByID(recordID uuid.UUID) (*models.PayrollRecord, error) {
	return s.payRepo.FindRecordByID(recordID)
}

func (s *payrollService) GetPeriodRecords(periodID uuid.UUID) ([]models.PayrollRecord, error) {
	return s.payRepo.FindRecordsByPeriod(periodID)
}

func (s *payrollService) GetMyPayslips(employeeID uuid.UUID) ([]models.PayrollRecord, error) {
	return s.payRepo.FindRecordsByEmployee(employeeID)
}

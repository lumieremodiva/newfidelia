package handlers

import (
	"net/http"
	"time"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/money"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CommissionHandler struct {
	commService services.CommissionService
	db          *gorm.DB
}

func NewCommissionHandler(commService services.CommissionService, db *gorm.DB) *CommissionHandler {
	return &CommissionHandler{commService: commService, db: db}
}

// GetMySummary implements Stylist Portal Scoped API (Row-Level Security)
func (h *CommissionHandler) GetMySummary(c *gin.Context) {
	empID, hasEmp := middleware.GetAuthEmployeeID(c)
	if !hasEmp || empID == nil {
		ErrorResponse(c, http.StatusForbidden, "Your user account is not linked to any employee record")
		return
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	summary, err := h.commService.GetMyCommissionSummary(*empID, startDate, endDate)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, summary)
}

// GetMyHistory implements Stylist Portal Scoped API (Row-Level Security)
func (h *CommissionHandler) GetMyHistory(c *gin.Context) {
	empID, hasEmp := middleware.GetAuthEmployeeID(c)
	if !hasEmp || empID == nil {
		ErrorResponse(c, http.StatusForbidden, "Your user account is not linked to any employee record")
		return
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	var isPaid *bool
	if isPaidStr := c.Query("is_paid"); isPaidStr != "" {
		val := isPaidStr == "true"
		isPaid = &val
	}

	commissions, err := h.commService.GetMyCommissions(*empID, startDate, endDate, isPaid)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, commissions)
}

// GetEmployeeCommissions is an Admin/Owner endpoint to view any employee's commissions
func (h *CommissionHandler) GetEmployeeCommissions(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid employee ID")
		return
	}

	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	var isPaid *bool
	if isPaidStr := c.Query("is_paid"); isPaidStr != "" {
		val := isPaidStr == "true"
		isPaid = &val
	}

	commissions, err := h.commService.GetEmployeeCommissions(id, startDate, endDate, isPaid)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, commissions)
}

// GetMonthlyReport recalculates the month at the current 10% policy, without rewriting payroll records.
func (h *CommissionHandler) GetMonthlyReport(c *gin.Context) {
	start, err := time.ParseInLocation("2006-01", c.Query("month"), timeutil.Zone)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Pilih bulan yang valid.")
		return
	}

	var employeeID uuid.UUID
	if value := c.Query("employee_id"); value != "" {
		employeeID, err = uuid.Parse(value)
		if err != nil || employeeID == uuid.Nil {
			ErrorResponse(c, http.StatusBadRequest, "ID karyawan tidak valid.")
			return
		}
	}

	db := h.db.WithContext(c.Request.Context())
	var excludedIDs []uuid.UUID
	if err := db.Table("users").Distinct("users.employee_id").
		Joins("JOIN user_roles ON user_roles.user_id = users.id").
		Joins("JOIN roles ON roles.id = user_roles.role_id").
		Where("users.employee_id IS NOT NULL AND roles.slug IN ?", []string{"super_admin", "manager", "sysadmin", "owner"}).
		Pluck("users.employee_id", &excludedIDs).Error; err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal memuat peran karyawan.")
		return
	}
	excluded := make(map[uuid.UUID]bool, len(excludedIDs))
	for _, id := range excludedIDs {
		excluded[id] = true
	}
	if excluded[employeeID] {
		ErrorResponse(c, http.StatusNotFound, "Karyawan tidak tersedia di laporan komisi.")
		return
	}

	type commissionServiceItem struct {
		ID       uuid.UUID `json:"id"`
		Name     string    `json:"name"`
		Quantity int       `json:"quantity"`
	}
	type transactionCommission struct {
		ID           uuid.UUID               `json:"transaction_id"`
		Date         string                  `json:"date"`
		Code         string                  `json:"code"`
		CustomerName string                  `json:"customer_name"`
		Amount       float64                 `json:"commission"`
		Services     []commissionServiceItem `json:"services"`
	}
	details := make([]transactionCommission, 0)
	var transactions []models.Transaction
	err = db.Select("id", "discount_total", "invoice_no", "customer_name", "customer_id", "created_at").
		Order("created_at DESC, id DESC").
		Preload("Customer", func(db *gorm.DB) *gorm.DB { return db.Unscoped().Select("id", "name") }).
		Where("payment_status = ? AND created_at >= ? AND created_at < ?", "PAID", start, start.AddDate(0, 1, 0)).
		Preload("Items").
		Preload("Items.Staff", func(db *gorm.DB) *gorm.DB { return db.Order("employee_id") }).
		Find(&transactions).Error
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Laporan komisi gagal dimuat.")
		return
	}

	byEmployee := make(map[uuid.UUID]float64)
	var unassigned int
	for _, transaction := range transactions {
		var basketNet, itemDiscounts, employeeAmount float64
		var serviceItems []commissionServiceItem
		for _, item := range transaction.Items {
			basketNet += item.Subtotal
			itemDiscounts += item.DiscountAmount
		}
		for _, item := range transaction.Items {
			if item.ItemType != "SERVICE" {
				continue
			}
			commission := money.ServiceCommission(item.Subtotal, basketNet, transaction.DiscountTotal-itemDiscounts)
			if len(item.Staff) == 0 && commission > 0 {
				unassigned++
				continue
			}
			weights := make([]float64, len(item.Staff))
			for i, staff := range item.Staff {
				weights[i] = staff.CommissionSplitPercent
			}
			for i, share := range money.SplitServiceCommission(commission, weights) {
				id := item.Staff[i].EmployeeID
				if excluded[id] {
					continue
				}
				byEmployee[id] += share
				if id == employeeID {
					employeeAmount += share
					serviceItems = append(serviceItems, commissionServiceItem{item.ID, item.Name, item.Qty})
				}
			}
		}
		if employeeAmount > 0 {
			name := transaction.CustomerName
			if name == "" && transaction.Customer != nil {
				name = transaction.Customer.Name
			}
			details = append(details, transactionCommission{transaction.ID, timeutil.DateKey(transaction.CreatedAt),
				transaction.InvoiceNo, name, employeeAmount, serviceItems})
		}
	}

	var employees []models.Employee
	if err := db.Unscoped().Select("id", "name", "deleted_at").Order("name, id").Find(&employees).Error; err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Daftar karyawan gagal dimuat.")
		return
	}
	type employeeCommission struct {
		ID     uuid.UUID `json:"employee_id"`
		Name   string    `json:"name"`
		Amount float64   `json:"commission"`
	}
	rows := make([]employeeCommission, 0, len(employees))
	var total float64
	for _, employee := range employees {
		if excluded[employee.ID] {
			continue
		}
		amount, assigned := byEmployee[employee.ID]
		if employee.DeletedAt.Valid && !assigned {
			continue
		}
		rows = append(rows, employeeCommission{employee.ID, employee.Name, amount})
		total += amount
		delete(byEmployee, employee.ID)
	}
	for id, amount := range byEmployee {
		rows = append(rows, employeeCommission{id, "Karyawan tidak ditemukan", amount})
		total += amount
	}
	if employeeID != uuid.Nil {
		for _, employee := range rows {
			if employee.ID == employeeID {
				SuccessResponse(c, gin.H{"employee": employee, "transactions": details})
				return
			}
		}
		ErrorResponse(c, http.StatusNotFound, "Karyawan tidak tersedia di laporan komisi.")
		return
	}
	SuccessResponse(c, gin.H{"employees": rows, "total_commission": total, "unassigned_services": unassigned})
}

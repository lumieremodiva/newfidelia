package handlers

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type TransactionArchiveHandler struct {
	db *gorm.DB
}

func NewTransactionArchiveHandler(db *gorm.DB) *TransactionArchiveHandler {
	return &TransactionArchiveHandler{db: db}
}

type archiveTransaction struct {
	ID              string  `json:"id,omitempty"`
	Code            string  `json:"code"`
	TransactionDate string  `json:"transaction_date"`
	CustomerName    string  `json:"customer_name"`
	Therapists      string  `json:"therapists"`
	Status          string  `json:"status"`
	Discount        float64 `json:"discount"`
	Subtotal        float64 `json:"subtotal"`
	AmountPaid      float64 `json:"amount_paid"`
}

const archiveTransactions = "fidelia_archive.transactions"
const archiveTransactionColumns = "code, transaction_date::text AS transaction_date, customer_name, status, discount, subtotal, amount_paid"

func (h *TransactionArchiveHandler) archiveDB(c *gin.Context) *gorm.DB {
	db := h.db.WithContext(c.Request.Context())
	var ready bool
	if err := db.Raw("SELECT to_regclass(?) IS NOT NULL", archiveTransactions).Scan(&ready).Error; err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Arsip transaksi gagal dimuat.")
		return nil
	}
	if !ready {
		ErrorResponse(c, http.StatusServiceUnavailable, "Arsip transaksi 2014–2022 belum diimpor.")
		return nil
	}
	return db
}

func reportPagination(c *gin.Context) (int, string, bool) {
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 || page > 100000 {
		ErrorResponse(c, http.StatusBadRequest, "Nomor halaman tidak valid.")
		return 0, "", false
	}
	search := strings.TrimSpace(c.Query("search"))
	if len(search) > 200 {
		ErrorResponse(c, http.StatusBadRequest, "Kata kunci terlalu panjang.")
		return 0, "", false
	}
	return page, search, true
}

func (h *TransactionArchiveHandler) List(c *gin.Context) {
	page, search, ok := reportPagination(c)
	if !ok {
		return
	}

	year := c.Query("year")
	yearNumber, yearErr := strconv.Atoi(year)
	if year != "" && (yearErr != nil || len(year) != 4 || yearNumber < 2014 || yearNumber > 2026) {
		ErrorResponse(c, http.StatusBadRequest, "Pilih tahun antara 2014 dan 2026.")
		return
	}
	status := c.Query("status")
	if status != "" && status != "Paid" && status != "Cancel" && status != "Input" {
		ErrorResponse(c, http.StatusBadRequest, "Status transaksi tidak valid.")
		return
	}

	db := h.archiveDB(c)
	if db == nil {
		return
	}
	base := db.Table(archiveTransactions)
	// Pisahkan sumber data: "kasir" = hasil impor kasir.salonfidelia.com (kode KS-...),
	// "legacy" = arsip lama (kode FIDELIA-...). Tanpa source = keduanya.
	switch c.Query("source") {
	case "kasir":
		base = base.Where("code LIKE 'KS-%'")
	case "legacy":
		base = base.Where("code LIKE 'FIDELIA-%'")
	}
	if year != "" {
		base = base.Where("transaction_date >= ?::date AND transaction_date < ?::date", year+"-01-01", strconv.Itoa(yearNumber+1)+"-01-01")
	}
	if status != "" {
		base = base.Where("status = ?", status)
	}
	if search != "" {
		base = base.Where("(strpos(lower(code), lower(?)) > 0 OR strpos(lower(customer_name), lower(?)) > 0)", search, search)
	}

	const therapistColumn = `, COALESCE((
		SELECT string_agg(DISTINCT btrim(item.therapist), ', ' ORDER BY btrim(item.therapist))
		FROM fidelia_archive.transaction_items AS item
		WHERE item.transaction_code = transactions.code AND btrim(item.therapist) <> ''
	), '') AS therapists`
	writeTransactionReport(c, base, page, archiveTransactionColumns+therapistColumn,
		"transaction_date DESC, code DESC", "status", "amount_paid", "Paid", nil)
}

func (h *TransactionArchiveHandler) Current(c *gin.Context) {
	page, search, ok := reportPagination(c)
	if !ok {
		return
	}
	status := c.Query("status")
	if status != "" && status != "PAID" && status != "VOID" && status != "REFUNDED" {
		ErrorResponse(c, http.StatusBadRequest, "Status transaksi tidak valid.")
		return
	}

	const customerName = "COALESCE(NULLIF(transactions.customer_name, ''), customer.name, '')"
	const fields = "transactions.id::text AS id, transactions.invoice_no AS code, " + customerName + " AS customer_name, " +
		"(transactions.created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS transaction_date, " +
		"transactions.payment_status AS status, transactions.discount_total AS discount, transactions.subtotal, transactions.total_amount AS amount_paid"
	const therapistColumn = `, COALESCE((
		SELECT string_agg(DISTINCT btrim(employee.name), ', ' ORDER BY btrim(employee.name))
		FROM transaction_items item
		JOIN transaction_item_staffs staff ON staff.transaction_item_id = item.id
		JOIN employees employee ON employee.id = staff.employee_id
		WHERE item.transaction_id = transactions.id AND item.deleted_at IS NULL AND btrim(employee.name) <> ''
	), '') AS therapists`

	db := h.db.WithContext(c.Request.Context())
	base := db.Table("transactions").
		Joins("LEFT JOIN customers AS customer ON customer.id = transactions.customer_id").
		Where("transactions.deleted_at IS NULL")

	var years []int
	const yearColumn = "EXTRACT(YEAR FROM created_at AT TIME ZONE 'Asia/Jakarta')::int"
	if err := db.Table("transactions").Where("deleted_at IS NULL AND created_at IS NOT NULL").
		Distinct(yearColumn).Order(yearColumn+" DESC").Pluck(yearColumn, &years).Error; err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Daftar tahun transaksi gagal dimuat.")
		return
	}

	year := c.Query("year")
	startDate, endDate := c.Query("start_date"), c.Query("end_date")
	if year != "" {
		number, err := strconv.Atoi(year)
		if err != nil || len(year) != 4 || number < 1000 {
			ErrorResponse(c, http.StatusBadRequest, "Tahun transaksi tidak valid.")
			return
		}
		start := time.Date(number, time.January, 1, 0, 0, 0, 0, timeutil.Zone)
		base = base.Where("transactions.created_at >= ? AND transactions.created_at < ?", start, start.AddDate(1, 0, 0))
	} else if startDate != "" || endDate != "" {
		start, end, valid := timeutil.DayRange(startDate, endDate)
		if !valid || len(startDate) != 10 || len(endDate) != 10 || !start.Before(end) {
			ErrorResponse(c, http.StatusBadRequest, "Rentang tanggal tidak valid.")
			return
		}
		base = base.Where("transactions.created_at >= ? AND transactions.created_at < ?", start, end)
	}
	if status != "" {
		base = base.Where("transactions.payment_status = ?", status)
	}
	if search != "" {
		base = base.Where("(strpos(lower(transactions.invoice_no), lower(?)) > 0 OR strpos(lower(transactions.unique_code), lower(?)) > 0 OR strpos(lower("+customerName+"), lower(?)) > 0)", search, search, search)
	}

	writeTransactionReport(c, base, page, fields+therapistColumn, "transactions.created_at DESC, transactions.id DESC",
		"transactions.payment_status", "transactions.total_amount", "PAID", years)
}

func writeTransactionReport(c *gin.Context, base *gorm.DB, page int, fields, order, statusColumn, amountColumn, paidStatus string, years []int) {
	const pageSize = 25
	var result struct {
		Items     []archiveTransaction `gorm:"-" json:"items"`
		Total     int64                `json:"total"`
		PaidCount int64                `json:"paid_count"`
		PaidTotal float64              `json:"paid_total"`
		Page      int                  `json:"page"`
		PageSize  int                  `json:"page_size"`
		Years     []int                `gorm:"-" json:"years,omitempty"`
	}
	paidCondition := statusColumn + " = ?"
	if err := base.Session(&gorm.Session{}).
		Select("count(*) AS total, count(*) FILTER (WHERE "+paidCondition+") AS paid_count, "+
			"COALESCE(sum("+amountColumn+") FILTER (WHERE "+paidCondition+"), 0) AS paid_total", paidStatus, paidStatus).
		Scan(&result).Error; err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Rekap transaksi gagal dimuat.")
		return
	}
	if err := base.Select(fields).Order(order).
		Limit(pageSize).Offset((page - 1) * pageSize).Find(&result.Items).Error; err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Daftar transaksi gagal dimuat.")
		return
	}
	result.Page = page
	result.PageSize = pageSize
	result.Years = years
	SuccessResponse(c, result)
}

func (h *TransactionArchiveHandler) Detail(c *gin.Context) {
	db := h.archiveDB(c)
	if db == nil {
		return
	}
	var result struct {
		archiveTransaction
		Items []struct {
			ID        int     `json:"id"`
			Name      string  `json:"name"`
			Quantity  int     `json:"quantity"`
			UnitPrice float64 `json:"unit_price"`
			Subtotal  float64 `json:"subtotal"`
			Therapist string  `json:"therapist"`
		} `json:"items"`
	}
	code := c.Param("code")
	err := db.Table(archiveTransactions).Select(archiveTransactionColumns).Take(&result.archiveTransaction, "code = ?", code).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		ErrorResponse(c, http.StatusNotFound, "Transaksi arsip tidak ditemukan.")
		return
	}
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Detail transaksi gagal dimuat.")
		return
	}
	if err := db.Table("fidelia_archive.transaction_items").Where("transaction_code = ?", code).Order("id").
		Find(&result.Items).Error; err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Item transaksi gagal dimuat.")
		return
	}
	SuccessResponse(c, result)
}

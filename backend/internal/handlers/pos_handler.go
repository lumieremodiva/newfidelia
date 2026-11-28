package handlers

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type POSHandler struct {
	posService services.POSService
}

func NewPOSHandler(posService services.POSService) *POSHandler {
	return &POSHandler{posService: posService}
}

type VoidRequest struct {
	Reason string `json:"reason" binding:"required"`
}

func (h *POSHandler) Calculate(c *gin.Context) {
	var req services.CheckoutRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	result, err := h.posService.CalculateCart(req)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	SuccessResponse(c, result)
}

func (h *POSHandler) Checkout(c *gin.Context) {
	userID, exists := middleware.GetAuthUserID(c)
	if !exists {
		ErrorResponse(c, http.StatusUnauthorized, "Unauthorized")
		return
	}

	var req services.CheckoutRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	transaction, err := h.posService.Checkout(userID, req)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	CreatedResponse(c, transaction, "Checkout completed successfully")
}

func (h *POSHandler) Void(c *gin.Context) {
	userID, exists := middleware.GetAuthUserID(c)
	if !exists {
		ErrorResponse(c, http.StatusUnauthorized, "Unauthorized")
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid transaction ID")
		return
	}

	var req VoidRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Void reason is required")
		return
	}

	if err := h.posService.VoidTransaction(userID, id, req.Reason); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	SuccessResponse(c, nil, "Transaction voided and stock restored successfully")
}

func (h *POSHandler) GetByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid transaction ID")
		return
	}
	trans, err := h.posService.GetTransactionByID(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Transaction not found")
		return
	}
	SuccessResponse(c, trans)
}

// UpdateTransaction mengoreksi data pelengkap transaksi (catatan / identitas pelanggan).
func (h *POSHandler) UpdateTransaction(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "ID transaksi tidak valid")
		return
	}
	var input services.UpdateTransactionInput
	if err := c.ShouldBindJSON(&input); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "format permintaan tidak valid: "+err.Error())
		return
	}
	tx, err := h.posService.UpdateTransaction(id, input)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	SuccessResponse(c, tx, "Transaksi berhasil diperbarui")
}

func (h *POSHandler) GetReceipt(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Invalid transaction ID")
		return
	}
	receipt, err := h.posService.GetReceipt(id)
	if err != nil {
		ErrorResponse(c, http.StatusNotFound, "Receipt not found")
		return
	}
	SuccessResponse(c, receipt)
}

func (h *POSHandler) ListTransactions(c *gin.Context) {
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	paymentMethod := c.Query("payment_method")
	status := c.Query("status")
	search := strings.TrimSpace(c.Query("search"))

	// If user is Cashier (not Super Admin or Manager), strictly restrict view to today's transactions only
	rolesVal, exists := c.Get(middleware.CtxRolesKey)
	if exists {
		if roles, ok := rolesVal.([]string); ok {
			isManagerOrAdmin := false
			for _, r := range roles {
				if r == "super_admin" || r == "manager" || r == "owner" || r == "sysadmin" {
					isManagerOrAdmin = true
					break
				}
			}
			if !isManagerOrAdmin {
				today := time.Now().Format("2006-01-02")
				startDate = today
				endDate = today
			}
		}
	}

	var cashierID *uuid.UUID
	if cid := c.Query("cashier_id"); cid != "" {
		if parsed, err := uuid.Parse(cid); err == nil {
			cashierID = &parsed
		}
	}

	var customerID *uuid.UUID
	if custId := c.Query("customer_id"); custId != "" {
		if parsed, err := uuid.Parse(custId); err == nil {
			customerID = &parsed
		}
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	// Bound the page size: an unbounded limit let one request pull the entire sales table into
	// memory.
	if page < 1 {
		page = 1
	}
	if limit < 1 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}

	list, total, err := h.posService.ListTransactions(startDate, endDate, paymentMethod, status, search, cashierID, customerID, page, limit)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	PaginatedResponse(c, list, total, page, limit)
}

func (h *POSHandler) GetClosingSummary(c *gin.Context) {
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	var cashierID *uuid.UUID
	if cid := c.Query("cashier_id"); cid != "" {
		if parsed, err := uuid.Parse(cid); err == nil {
			cashierID = &parsed
		}
	}

	// Same scoping rule as ListTransactions: without a manager/admin level right, a cashier may
	// only reconcile their OWN drawer for today. Previously the closing summary exposed the
	// salon-wide revenue to anyone holding pos:history.
	if !middleware.HasAnyPermission(c, "report:view", "pos:history") || !isManagerLevel(c) {
		today := timeutil.TodayKey()
		startDate = today
		endDate = today
		if ownID, ok := middleware.GetAuthUserID(c); ok {
			cashierID = &ownID
		}
	}

	summary, err := h.posService.GetClosingSummary(cashierID, startDate, endDate)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}

	SuccessResponse(c, summary)
}

// isManagerLevel reports whether the caller holds a role that may look at salon-wide figures.
func isManagerLevel(c *gin.Context) bool {
	rolesVal, exists := c.Get(middleware.CtxRolesKey)
	if !exists {
		return false
	}
	roles, ok := rolesVal.([]string)
	if !ok {
		return false
	}
	for _, r := range roles {
		switch r {
		case "super_admin", "sysadmin", "owner", "manager":
			return true
		}
	}
	return false
}

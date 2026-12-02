package handlers

import (
	"database/sql"
	"net/http"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/timeutil"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type CashHandler struct {
	db *gorm.DB
}

func NewCashHandler(db *gorm.DB) *CashHandler {
	return &CashHandler{db: db}
}

func (h *CashHandler) Get(c *gin.Context) {
	startDate, endDate := c.Query("start_date"), c.Query("end_date")
	filtered := startDate != "" || endDate != ""
	start, end, valid := timeutil.DayRange(startDate, endDate)
	if filtered && (!valid || len(startDate) != 10 || len(endDate) != 10 || !start.Before(end)) {
		ErrorResponse(c, http.StatusBadRequest, "Rentang tanggal tidak valid.")
		return
	}

	snapshot := struct {
		Balance int64              `json:"balance"`
		Entries []models.CashEntry `json:"entries"`
	}{}

	err := h.db.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.CashEntry{}).
			Select("COALESCE(SUM(CASE WHEN kind = 'deposit' THEN amount ELSE -amount END), 0)").
			Scan(&snapshot.Balance).Error; err != nil {
			return err
		}
		entries := tx.Order("created_at DESC, id DESC")
		if filtered {
			entries = entries.Where("created_at >= ? AND created_at < ?", start, end)
		} else {
			entries = entries.Limit(50)
		}
		return entries.Find(&snapshot.Entries).Error
	}, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal memuat saldo kas.")
		return
	}
	SuccessResponse(c, snapshot)
}

func (h *CashHandler) Save(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil || id == uuid.Nil {
		ErrorResponse(c, http.StatusBadRequest, "ID transaksi kas tidak valid.")
		return
	}

	var input struct {
		Kind        string `json:"kind" binding:"required,oneof=deposit expense"`
		Description string `json:"description"`
		Amount      int64  `json:"amount" binding:"required,min=1,max=999999999999"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		ErrorResponse(c, http.StatusBadRequest, "Masukkan jenis transaksi dan nominal Rupiah bulat yang valid.")
		return
	}
	if input.Kind == "deposit" {
		roles, _ := c.Get(middleware.CtxRolesKey)
		roleSlugs, _ := roles.([]string)
		if !slices.ContainsFunc(roleSlugs, func(role string) bool {
			return role == "manager" || role == "super_admin" || role == "sysadmin" || role == "owner"
		}) {
			ErrorResponse(c, http.StatusForbidden, "Setoran kas hanya dapat dicatat oleh Admin atau Manager.")
			return
		}
	}

	description := strings.TrimSpace(input.Description)
	if description == "" || utf8.RuneCountInString(description) > 200 || strings.ContainsRune(description, 0) {
		ErrorResponse(c, http.StatusBadRequest, "Keterangan wajib diisi dan maksimal 200 karakter.")
		return
	}

	db := h.db.WithContext(c.Request.Context())
	entry := models.CashEntry{ID: id, Kind: input.Kind, Description: description, Amount: input.Amount}
	result := db.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "id"}}, DoNothing: true}).Create(&entry)
	if result.Error != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal menyimpan transaksi kas.")
		return
	}
	if result.RowsAffected == 0 {
		if err := db.Unscoped().First(&entry, "id = ?", id).Error; err != nil {
			ErrorResponse(c, http.StatusInternalServerError, "Gagal memeriksa transaksi kas.")
			return
		}
		if entry.DeletedAt.Valid {
			ErrorResponse(c, http.StatusConflict, "Transaksi kas ini sudah dihapus.")
			return
		}
		if entry.Kind != input.Kind || entry.Description != description || entry.Amount != input.Amount {
			ErrorResponse(c, http.StatusConflict, "ID transaksi sudah digunakan untuk catatan lain.")
			return
		}
	}
	SuccessResponse(c, entry)
}

func (h *CashHandler) Delete(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil || id == uuid.Nil {
		ErrorResponse(c, http.StatusBadRequest, "ID transaksi kas tidak valid.")
		return
	}
	if err := h.db.WithContext(c.Request.Context()).Delete(&models.CashEntry{}, "id = ?", id).Error; err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal menghapus transaksi kas.")
		return
	}
	c.Status(http.StatusNoContent)
}

package handlers

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
)

type VerseHandler struct {
	verseService services.VerseService
}

func NewVerseHandler(verseService services.VerseService) *VerseHandler {
	return &VerseHandler{verseService: verseService}
}

func (h *VerseHandler) GetTodayVerse(c *gin.Context) {
	verse, err := h.verseService.GetTodayVerse()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "Gagal mengambil ayat hari ini")
		return
	}

	SuccessResponse(c, verse)
}

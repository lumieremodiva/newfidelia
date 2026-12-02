package handlers

import (
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/excelio"
	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// maxImportBytes caps an uploaded workbook (10 MB is far above any realistic master data).
const maxImportBytes = 10 << 20

const xlsxContentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

// ExcelHandler implements bulk import/export for master data (categories, services, products,
// members). Every import is an upsert keyed on the natural business key (name/SKU/code/phone)
// and validates the whole file before writing anything.
type ExcelHandler struct {
	catService  services.CategoryService
	srvService  services.ServiceService
	prodService services.ProductService
	custService services.CustomerService
}

func NewExcelHandler(
	catService services.CategoryService,
	srvService services.ServiceService,
	prodService services.ProductService,
	custService services.CustomerService,
) *ExcelHandler {
	return &ExcelHandler{
		catService:  catService,
		srvService:  srvService,
		prodService: prodService,
		custService: custService,
	}
}

// ImportRowError describes why one spreadsheet row was rejected.
type ImportRowError struct {
	Row     int    `json:"row"`
	Column  string `json:"column,omitempty"`
	Message string `json:"message"`
}

// ImportResult is returned by every import endpoint.
type ImportResult struct {
	Created int              `json:"created"`
	Updated int              `json:"updated"`
	Skipped int              `json:"skipped"`
	Errors  []ImportRowError `json:"errors"`
}

func (r *ImportResult) addError(row int, column, message string) {
	r.Errors = append(r.Errors, ImportRowError{Row: row, Column: column, Message: message})
}

// writeWorkbook streams the generated file as a download.
func writeWorkbook(c *gin.Context, baseName string, sheet excelio.Sheet) {
	buf, err := excelio.Build(sheet)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, "gagal membuat file Excel: "+err.Error())
		return
	}
	filename := fmt.Sprintf("%s-Fidelia-%s.xlsx", baseName, time.Now().Format("20060102"))
	c.Header("Content-Type", xlsxContentType)
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	c.Header("X-Content-Type-Options", "nosniff")
	c.Data(http.StatusOK, xlsxContentType, buf.Bytes())
}

// readWorkbook extracts the uploaded .xlsx from the multipart request.
func readWorkbook(c *gin.Context) (*excelio.Document, error) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxImportBytes)

	fileHeader, err := c.FormFile("file")
	if err != nil {
		return nil, errors.New("file Excel wajib diunggah pada field 'file'")
	}
	if !strings.HasSuffix(strings.ToLower(fileHeader.Filename), ".xlsx") {
		return nil, errors.New("format file harus .xlsx (Excel 2007 ke atas)")
	}
	if fileHeader.Size > maxImportBytes {
		return nil, fmt.Errorf("ukuran file melebihi %d MB", maxImportBytes>>20)
	}

	file, err := fileHeader.Open()
	if err != nil {
		return nil, errors.New("file tidak bisa dibaca")
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, maxImportBytes))
	if err != nil {
		return nil, errors.New("gagal membaca isi file")
	}

	doc, err := excelio.Parse(data)
	if err != nil {
		return nil, err
	}
	if len(doc.Rows) == 0 {
		return nil, errors.New("file tidak berisi data (hanya baris judul)")
	}
	return doc, nil
}

// requireColumns fails when the workbook does not carry the expected headers.
func requireColumns(doc *excelio.Document, required []string) error {
	present := make(map[string]bool, len(doc.Header))
	for _, h := range doc.Header {
		present[h] = true
	}
	var missing []string
	for _, col := range required {
		if !present[col] {
			missing = append(missing, col)
		}
	}
	if len(missing) > 0 {
		return fmt.Errorf("kolom wajib tidak ditemukan: %s. Unduh ulang template terbaru dari menu Export", strings.Join(missing, ", "))
	}
	return nil
}

// respondImport writes the result (400 when there are row errors and nothing was written).
func respondImport(c *gin.Context, result ImportResult, written int) {
	if len(result.Errors) > 0 {
		message := fmt.Sprintf("Import dibatalkan: %d baris bermasalah, tidak ada data yang disimpan.", len(result.Errors))
		if written > 0 {
			message = fmt.Sprintf("Import terhenti setelah %d baris tersimpan.", written)
		}
		c.JSON(http.StatusBadRequest, APIResponse{Success: false, Error: message, Data: result})
		return
	}
	if written == 0 {
		SuccessResponse(c, result, "Tidak ada data baru untuk diimpor")
		return
	}
	SuccessResponse(c, result, fmt.Sprintf("Import selesai: %d dibuat, %d diperbarui", result.Created, result.Updated))
}

// ============================================================================
// KATEGORI
// ============================================================================

func categoryColumns() []excelio.Column {
	return []excelio.Column{
		{Key: "name", Header: "Nama Kategori *", Width: 34, Note: "Nama unik. Baris dengan nama yang sama akan diperbarui."},
		{Key: "type", Header: "Tipe *", Width: 14, Enum: []string{"SERVICE", "PRODUCT", "BOTH"}, Note: "SERVICE = kategori layanan, PRODUCT = kategori produk, BOTH = keduanya."},
		{Key: "description", Header: "Deskripsi", Width: 46, Note: "Keterangan singkat (opsional)."},

		{Key: "active", Header: "Aktif", Width: 10, Enum: []string{"YA", "TIDAK"}, Note: "YA/TIDAK."},
	}
}

func (h *ExcelHandler) ExportCategories(c *gin.Context) {
	list, err := h.catService.GetAllCategories("")
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	rows := make([][]string, 0, len(list))
	for _, cat := range list {
		rows = append(rows, []string{
			cat.Name,
			cat.Type,
			cat.Description,
			boolToYaTidak(cat.IsActive),
		})
	}
	writeWorkbook(c, "Kategori", excelio.Sheet{
		Name:    "Kategori",
		Columns: categoryColumns(),
		Rows:    rows,
		Notes:   []string{"Sheet ini dipakai untuk import/export Kategori Layanan & Produk."},
	})
}

func (h *ExcelHandler) ImportCategories(c *gin.Context) {
	doc, err := readWorkbook(c)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	if err := requireColumns(doc, []string{"Nama Kategori *", "Tipe *"}); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	// Include soft-deleted rows: re-importing a name the admin deleted earlier must revive that
	// category, not create a second one with the same name.
	existing, err := h.catService.GetAllCategoriesIncludingDeleted()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	byName := make(map[string]models.Category, len(existing))
	for _, cat := range existing {
		byName[strings.ToLower(strings.TrimSpace(cat.Name))] = cat
	}

	type plan struct {
		row     int
		name    string
		catType string
		desc    string
		active  bool
		id      *uuid.UUID
		deleted bool
	}
	var plans []plan
	seen := make(map[string]bool)
	result := ImportResult{}

	for _, row := range doc.Rows {
		name := row.Get("Nama Kategori *")
		if name == "" {
			result.addError(row.Number, "Nama Kategori *", "wajib diisi")
			continue
		}
		key := strings.ToLower(name)
		if seen[key] {
			result.addError(row.Number, "Nama Kategori *", fmt.Sprintf("nama %q muncul lebih dari sekali di file", name))
			continue
		}
		seen[key] = true

		catType, err := excelio.NormaliseEnum(row.Get("Tipe *"), []string{"SERVICE", "PRODUCT", "BOTH"}, "SERVICE")
		if err != nil {
			result.addError(row.Number, "Tipe *", err.Error())
			continue
		}
		active, err := excelio.ParseBool(row.Get("Aktif"), true)
		if err != nil {
			result.addError(row.Number, "Aktif", err.Error())
			continue
		}
		p := plan{row: row.Number, name: name, catType: catType, desc: row.Get("Deskripsi"), active: active}
		if found, ok := byName[key]; ok {
			id := found.ID
			p.id = &id
			p.deleted = found.DeletedAt.Valid
		}
		plans = append(plans, p)
	}

	if len(result.Errors) > 0 {
		respondImport(c, result, 0)
		return
	}

	for _, p := range plans {
		if p.id == nil {
			created, err := h.catService.CreateCategory(services.CreateCategoryDTO{
				Name: p.name, Type: p.catType, Description: p.desc,
			})
			if err != nil {
				result.addError(p.row, "", err.Error())
				break
			}
			result.Created++
			if !p.active {
				inactive := false
				if _, err := h.catService.UpdateCategory(created.ID, services.UpdateCategoryDTO{IsActive: &inactive}); err != nil {
					result.addError(p.row, "Aktif", err.Error())
					break
				}
			}
			continue
		}

		if p.deleted {
			// The category exists but was soft-deleted: bring it back instead of duplicating it.
			if err := h.catService.RestoreCategory(*p.id); err != nil {
				result.addError(p.row, "", "gagal mengaktifkan kembali kategori: "+err.Error())
				break
			}
		}
		name, catType, desc := p.name, p.catType, p.desc
		if _, err := h.catService.UpdateCategory(*p.id, services.UpdateCategoryDTO{
			Name: &name, Type: &catType, Description: &desc, IsActive: &p.active,
		}); err != nil {
			result.addError(p.row, "", err.Error())
			break
		}
		result.Updated++
	}

	respondImport(c, result, result.Created+result.Updated)
}

// ============================================================================
// LAYANAN
// ============================================================================

func serviceColumns() []excelio.Column {
	return []excelio.Column{
		{Key: "name", Header: "Nama Layanan *", Width: 36, Note: "Nama layanan yang tampil di kasir."},
		{Key: "category", Header: "Kategori", Width: 26, Note: "Nama kategori layanan (lihat sheet Kategori). Harus sudah ada."},
		{Key: "duration", Header: "Durasi (menit)", Width: 14, Note: "Default 30 menit."},
		{Key: "price", Header: "Harga *", Width: 16, Note: "Rupiah bulat, contoh 150000."},
		{Key: "commission_type", Header: "Tipe Komisi", Width: 15, Enum: []string{"PERCENT", "FIXED"}, Note: "PERCENT = persen dari harga, FIXED = nominal rupiah."},
		{Key: "commission_value", Header: "Nilai Komisi", Width: 15, Note: "Contoh PERCENT: 20 berarti 20%. Contoh FIXED: 25000."},
		{Key: "active", Header: "Aktif", Width: 10, Enum: []string{"YA", "TIDAK"}, Note: "YA/TIDAK."},
	}
}

func (h *ExcelHandler) ExportServices(c *gin.Context) {
	list, err := h.srvService.GetAllServices("", false)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	categories, _ := h.catService.GetAllCategories("")
	catName := make(map[uuid.UUID]string, len(categories))
	for _, cat := range categories {
		catName[cat.ID] = cat.Name
	}

	rows := make([][]string, 0, len(list))
	for _, svc := range list {
		category := svc.Category
		if svc.CategoryID != nil {
			if name, ok := catName[*svc.CategoryID]; ok {
				category = name
			}
		}
		rows = append(rows, []string{
			svc.Name,
			category,
			fmt.Sprintf("%d", svc.DurationMinutes),
			formatRupiah(svc.Price),
			svc.CommissionType,
			formatRupiah(svc.CommissionValue),
			boolToYaTidak(svc.IsActive),
		})
	}
	writeWorkbook(c, "Layanan", excelio.Sheet{
		Name:    "Layanan",
		Columns: serviceColumns(),
		Rows:    rows,
		Notes:   []string{"Sheet ini dipakai untuk import/export katalog Layanan."},
	})
}

func (h *ExcelHandler) ImportServices(c *gin.Context) {
	doc, err := readWorkbook(c)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	if err := requireColumns(doc, []string{"Nama Layanan *", "Harga *"}); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	existing, err := h.srvService.GetAllServices("", false)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	byName := make(map[string]models.Service, len(existing))
	for _, svc := range existing {
		byName[strings.ToLower(strings.TrimSpace(svc.Name))] = svc
	}

	// Include soft-deleted categories so a previously deleted one is revived on use instead of
	// making the whole import fail with "category not found".
	categories, err := h.catService.GetAllCategoriesIncludingDeleted()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	catByName := make(map[string]models.Category, len(categories))
	for _, cat := range categories {
		catByName[strings.ToLower(strings.TrimSpace(cat.Name))] = cat
	}

	type plan struct {
		row        int
		name       string
		categoryID *uuid.UUID
		category   string
		duration   int
		price      float64
		commType   string
		commValue  float64
		active     bool
		id         *uuid.UUID
	}
	var plans []plan
	seen := make(map[string]bool)
	result := ImportResult{}

	for _, row := range doc.Rows {
		// Services are identified by NAME. The internal `code` column still exists in the
		// database (auto-generated, never shown), but it is not part of the Excel workflow: a
		// salon knows its services by name, and asking for a code was pure friction.
		name := row.Get("Nama Layanan *")
		if name == "" {
			result.addError(row.Number, "Nama Layanan *", "wajib diisi")
			continue
		}
		key := strings.ToLower(name)
		if seen[key] {
			result.addError(row.Number, "Nama Layanan *", fmt.Sprintf("%q muncul lebih dari sekali di file", name))
			continue
		}
		seen[key] = true

		price, err := excelio.ParseMoney(row.Get("Harga *"))
		if err != nil {
			result.addError(row.Number, "Harga *", err.Error())
			continue
		}
		if price < 0 {
			result.addError(row.Number, "Harga *", "harga tidak boleh negatif")
			continue
		}

		duration, err := excelio.ParseInt(row.Get("Durasi (menit)"))
		if err != nil {
			result.addError(row.Number, "Durasi (menit)", err.Error())
			continue
		}
		if duration <= 0 {
			duration = 30
		}

		commType, err := excelio.NormaliseEnum(row.Get("Tipe Komisi"), []string{"PERCENT", "FIXED"}, "PERCENT")
		if err != nil {
			result.addError(row.Number, "Tipe Komisi", err.Error())
			continue
		}
		commValue, err := excelio.ParseMoney(row.Get("Nilai Komisi"))
		if err != nil {
			result.addError(row.Number, "Nilai Komisi", err.Error())
			continue
		}
		if commValue < 0 {
			result.addError(row.Number, "Nilai Komisi", "nilai komisi tidak boleh negatif")
			continue
		}
		if commType == "PERCENT" && commValue > 100 {
			result.addError(row.Number, "Nilai Komisi", "komisi persen tidak boleh lebih dari 100")
			continue
		}

		active, err := excelio.ParseBool(row.Get("Aktif"), true)
		if err != nil {
			result.addError(row.Number, "Aktif", err.Error())
			continue
		}

		p := plan{
			row: row.Number, name: name, duration: duration,
			price: price, commType: commType, commValue: commValue, active: active,
		}
		if catName := row.Get("Kategori"); catName != "" {
			cat, ok := catByName[strings.ToLower(catName)]
			if !ok {
				result.addError(row.Number, "Kategori", fmt.Sprintf("kategori %q tidak ditemukan (buat dulu di sheet Kategori)", catName))
				continue
			}
			// A previously deleted category is revived when the file references it again.
			if cat.DeletedAt.Valid {
				if err := h.catService.RestoreCategory(cat.ID); err != nil {
					result.addError(row.Number, "Kategori", "gagal mengaktifkan kembali kategori: "+err.Error())
					continue
				}
			}
			id := cat.ID
			p.categoryID = &id
			p.category = cat.Name
		} else {
			p.category = "UMUM"
		}
		if found, ok := byName[strings.ToLower(name)]; ok {
			id := found.ID
			p.id = &id
		}
		plans = append(plans, p)
	}

	if len(result.Errors) > 0 {
		respondImport(c, result, 0)
		return
	}

	for _, p := range plans {
		if p.id == nil {
			svc := &models.Service{
				// Code is left empty: the service layer generates an internal one (SRV-xxxx).
				Name: p.name, CategoryID: p.categoryID, Category: p.category,
				DurationMinutes: p.duration, Price: p.price,
				CommissionType: p.commType, CommissionValue: p.commValue, IsActive: p.active,
			}
			if _, err := h.srvService.CreateService(svc); err != nil {
				result.addError(p.row, "", err.Error())
				break
			}
			result.Created++
			continue
		}

		current, err := h.srvService.GetServiceByID(*p.id)
		if err != nil {
			result.addError(p.row, "", "layanan tidak ditemukan")
			break
		}
		current.Name = p.name
		current.CategoryID = p.categoryID
		current.Category = p.category
		current.DurationMinutes = p.duration
		current.Price = p.price
		current.CommissionType = p.commType
		current.CommissionValue = p.commValue
		current.IsActive = p.active
		if _, err := h.srvService.UpdateService(current); err != nil {
			result.addError(p.row, "", err.Error())
			break
		}
		result.Updated++
	}

	respondImport(c, result, result.Created+result.Updated)
}

// ============================================================================
// PRODUK
// ============================================================================

const productCostColumn = 5

func productColumns() []excelio.Column {
	return []excelio.Column{
		{Key: "sku", Header: "SKU", Width: 18, Note: "OPSIONAL. Kosongkan agar dibuat otomatis (PRD-xxxx). Bila diisi, SKU dipakai sebagai kunci pembaruan; bila kosong, pembaruan dicocokkan berdasarkan Nama Produk."},
		{Key: "name", Header: "Nama Produk *", Width: 36, Note: "Nama produk."},
		{Key: "type", Header: "Tipe *", Width: 13, Enum: []string{"RETAIL", "BACKBAR"}, Note: "RETAIL = dijual ke pelanggan, BACKBAR = bahan baku internal (BOM)."},
		{Key: "category", Header: "Kategori", Width: 26, Note: "Nama kategori produk (lihat sheet Kategori)."},
		{Key: "unit", Header: "Satuan *", Width: 12, Note: "Contoh: pcs, botol, gram, ml."},
		{Key: "cost", Header: "Harga Beli", Width: 15, Note: "Rupiah bulat."},
		{Key: "price", Header: "Harga Jual *", Width: 15, Note: "Rupiah bulat."},
		{Key: "stock", Header: "Stok", Width: 12, Note: "Untuk produk baru = stok awal; untuk produk lama = penyesuaian (tercatat sebagai mutasi ADJUSTMENT)."},
		{Key: "min_stock", Header: "Min Stok", Width: 12, Note: "Peringatan stok minimum."},
		{Key: "active", Header: "Aktif", Width: 10, Enum: []string{"YA", "TIDAK"}, Note: "YA/TIDAK."},
	}
}

func (h *ExcelHandler) ExportProducts(c *gin.Context) {
	list, err := h.prodService.GetAllProducts("", false)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	categories, _ := h.catService.GetAllCategories("")
	catName := make(map[uuid.UUID]string, len(categories))
	for _, cat := range categories {
		catName[cat.ID] = cat.Name
	}

	showCost := canAccessProductCost(c)
	columns := productColumns()
	if !showCost {
		columns = append(columns[:productCostColumn], columns[productCostColumn+1:]...)
	}
	rows := make([][]string, 0, len(list))
	for _, prod := range list {
		category := ""
		if prod.CategoryID != nil {
			category = catName[*prod.CategoryID]
		}
		row := []string{
			prod.SKU,
			prod.Name,
			prod.Category,
			category,
			prod.Unit,
			formatRupiah(prod.CostPrice),
			formatRupiah(prod.SellPrice),
			fmt.Sprintf("%.2f", prod.StockQty),
			fmt.Sprintf("%.2f", prod.MinStockAlert),
			boolToYaTidak(prod.IsActive),
		}
		if !showCost {
			row = append(row[:productCostColumn], row[productCostColumn+1:]...)
		}
		rows = append(rows, row)
	}
	writeWorkbook(c, "Produk", excelio.Sheet{
		Name:    "Produk",
		Columns: columns,
		Rows:    rows,
		Notes:   []string{"Sheet ini dipakai untuk import/export katalog Produk & bahan baku."},
	})
}

func (h *ExcelHandler) ImportProducts(c *gin.Context) {
	doc, err := readWorkbook(c)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	if err := requireColumns(doc, []string{"Nama Produk *", "Tipe *", "Satuan *", "Harga Jual *"}); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	userID, _ := middleware.GetAuthUserID(c)
	showCost := canAccessProductCost(c)

	existing, err := h.prodService.GetAllProducts("", false)
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	bySKU := make(map[string]models.Product, len(existing))
	byName := make(map[string]models.Product, len(existing))
	for _, prod := range existing {
		bySKU[strings.ToLower(strings.TrimSpace(prod.SKU))] = prod
		byName[strings.ToLower(strings.TrimSpace(prod.Name))] = prod
	}

	// Include soft-deleted categories so a previously deleted one is revived on use instead of
	// making the whole import fail with "category not found".
	categories, err := h.catService.GetAllCategoriesIncludingDeleted()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	catByName := make(map[string]models.Category, len(categories))
	for _, cat := range categories {
		catByName[strings.ToLower(strings.TrimSpace(cat.Name))] = cat
	}

	type plan struct {
		row        int
		sku        string
		name       string
		prodType   string
		categoryID *uuid.UUID
		unit       string
		cost       float64
		isCostSet  bool
		price      float64
		stock      float64
		isStockSet bool
		minStock   float64
		active     bool
		id         *uuid.UUID
	}
	var plans []plan
	seen := make(map[string]bool)
	result := ImportResult{}

	for _, row := range doc.Rows {
		// SKU is optional (backbar items usually have none). Both the new header ("SKU") and the
		// previous one ("SKU *") are accepted so older files keep working.
		sku := firstNonEmpty(row.Get("SKU"), row.Get("SKU *"))
		name := row.Get("Nama Produk *")
		if name == "" {
			result.addError(row.Number, "Nama Produk *", "wajib diisi")
			continue
		}
		key := "name:" + strings.ToLower(name)
		if sku != "" {
			key = "sku:" + strings.ToLower(sku)
		}
		if seen[key] {
			result.addError(row.Number, "Nama Produk *", fmt.Sprintf("%q muncul lebih dari sekali di file", name))
			continue
		}
		seen[key] = true

		prodType, err := excelio.NormaliseEnum(row.Get("Tipe *"), []string{"RETAIL", "BACKBAR"}, "")
		if err != nil {
			result.addError(row.Number, "Tipe *", err.Error())
			continue
		}
		unit := row.Get("Satuan *")
		if unit == "" {
			result.addError(row.Number, "Satuan *", "wajib diisi")
			continue
		}

		price, err := excelio.ParseMoney(row.Get("Harga Jual *"))
		if err != nil {
			result.addError(row.Number, "Harga Jual *", err.Error())
			continue
		}
		if price < 0 {
			result.addError(row.Number, "Harga Jual *", "harga tidak boleh negatif")
			continue
		}
		cost := 0.0
		rawCost := row.Get("Harga Beli")
		isCostSet := showCost && rawCost != ""
		if isCostSet {
			cost, err = excelio.ParseMoney(rawCost)
			if err != nil || cost < 0 {
				result.addError(row.Number, "Harga Beli", "harga beli harus berupa nominal yang tidak negatif")
				continue
			}
		}

		stockRaw := row.Get("Stok")
		stock := 0.0
		isStockSet := stockRaw != ""
		if isStockSet {
			stock, err = excelio.ParseStockQuantity(stockRaw)
			if err != nil {
				result.addError(row.Number, "Stok", err.Error())
				continue
			}
		}

		minStock := 0.0
		if raw := row.Get("Min Stok"); raw != "" {
			minStock, err = excelio.ParseStockQuantity(raw)
			if err != nil {
				result.addError(row.Number, "Min Stok", err.Error())
				continue
			}
		}

		active, err := excelio.ParseBool(row.Get("Aktif"), true)
		if err != nil {
			result.addError(row.Number, "Aktif", err.Error())
			continue
		}

		p := plan{
			row: row.Number, sku: sku, name: name, prodType: prodType, unit: unit,
			cost: cost, isCostSet: isCostSet, price: price, stock: stock, isStockSet: isStockSet,
			minStock: minStock, active: active,
		}
		if catName := row.Get("Kategori"); catName != "" {
			cat, ok := catByName[strings.ToLower(catName)]
			if !ok {
				result.addError(row.Number, "Kategori", fmt.Sprintf("kategori %q tidak ditemukan (buat dulu di sheet Kategori)", catName))
				continue
			}
			// A previously deleted category is revived when the file references it again.
			if cat.DeletedAt.Valid {
				if err := h.catService.RestoreCategory(cat.ID); err != nil {
					result.addError(row.Number, "Kategori", "gagal mengaktifkan kembali kategori: "+err.Error())
					continue
				}
			}
			id := cat.ID
			p.categoryID = &id
		}
		if sku != "" {
			if found, ok := bySKU[strings.ToLower(sku)]; ok {
				id := found.ID
				p.id = &id
			}
		} else if found, ok := byName[strings.ToLower(name)]; ok {
			id := found.ID
			p.id = &id
		}
		plans = append(plans, p)
	}

	if len(result.Errors) > 0 {
		respondImport(c, result, 0)
		return
	}

	for _, p := range plans {
		if p.id == nil {
			active := p.active
			prod := &models.Product{
				SKU: p.sku, Name: p.name, Category: p.prodType, CategoryID: p.categoryID,
				Unit: p.unit, CostPrice: p.cost, SellPrice: p.price,
				MinStockAlert: p.minStock, IsActive: active,
			}
			initialStock := 0.0
			if p.isStockSet {
				initialStock = p.stock
			}
			if _, err := h.prodService.CreateProduct(prod, initialStock); err != nil {
				result.addError(p.row, "", err.Error())
				break
			}
			result.Created++
			continue
		}

		input := services.ProductUpdateInput{
			Name:          &p.name,
			Category:      &p.prodType,
			Unit:          &p.unit,
			SellPrice:     &p.price,
			MinStockAlert: &p.minStock,
			IsActive:      &p.active,
		}
		if p.sku != "" {
			// Only overwrite the (possibly auto-generated) SKU when the file provides one.
			input.SKU = &p.sku
		}
		if p.categoryID != nil {
			input.CategoryID = p.categoryID
		}
		if p.isCostSet {
			input.CostPrice = &p.cost
		}
		if p.isStockSet {
			input.StockQty = &p.stock
		}
		var uid *uuid.UUID
		if userID != uuid.Nil {
			uid = &userID
		}
		if _, err := h.prodService.UpdateProduct(*p.id, input, uid); err != nil {
			result.addError(p.row, "", err.Error())
			break
		}
		result.Updated++
	}

	respondImport(c, result, result.Created+result.Updated)
}

// ============================================================================
// MEMBERSHIP (DATA MEMBER / PELANGGAN)
// ============================================================================

func memberColumns() []excelio.Column {
	return []excelio.Column{
		{Key: "name", Header: "Nama Member *", Width: 30, Note: "Nama lengkap pelanggan."},
		{Key: "phone", Header: "No. Telepon *", Width: 18, Note: "Nomor unik pelanggan. Dipakai sebagai kunci pembaruan."},
		{Key: "email", Header: "Email", Width: 26, Note: "Opsional."},
		{Key: "tier", Header: "Tier", Width: 14, Note: "Nama tier yang sudah ada (Bronze/Silver/Gold/Platinum). Kosong = Bronze."},
		{Key: "deposit", Header: "Deposit", Width: 15, Note: "Hanya dipakai saat membuat member baru. Perubahan saldo setelahnya harus lewat menu Top-Up (agar ada jejak audit)."},
		{Key: "notes", Header: "Catatan", Width: 40, Note: "Formula warna, alergi, preferensi (opsional)."},
	}
}

func (h *ExcelHandler) ExportMembers(c *gin.Context) {
	list, err := h.custService.GetAllCustomers("")
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	rows := make([][]string, 0, len(list))
	for _, cust := range list {
		tier := ""
		if cust.MembershipTier != nil {
			tier = cust.MembershipTier.Name
		}
		rows = append(rows, []string{
			cust.Name,
			cust.Phone,
			cust.Email,
			tier,
			formatRupiah(cust.DepositBalance),
			cust.Notes,
		})
	}
	writeWorkbook(c, "Membership", excelio.Sheet{
		Name:    "Member",
		Columns: memberColumns(),
		Rows:    rows,
		Notes:   []string{"Sheet ini dipakai untuk import/export data Membership (member/pelanggan)."},
	})
}

func (h *ExcelHandler) ImportMembers(c *gin.Context) {
	doc, err := readWorkbook(c)
	if err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}
	if err := requireColumns(doc, []string{"Nama Member *", "No. Telepon *"}); err != nil {
		ErrorResponse(c, http.StatusBadRequest, err.Error())
		return
	}

	existing, err := h.custService.GetAllCustomers("")
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	byPhone := make(map[string]models.Customer, len(existing))
	for _, cust := range existing {
		byPhone[strings.ToLower(strings.TrimSpace(cust.Phone))] = cust
	}

	tiers, err := h.custService.GetAllTiers()
	if err != nil {
		ErrorResponse(c, http.StatusInternalServerError, err.Error())
		return
	}
	tierByName := make(map[string]models.MembershipTier, len(tiers))
	for _, tier := range tiers {
		tierByName[strings.ToLower(strings.TrimSpace(tier.Name))] = tier
	}

	type plan struct {
		row      int
		name     string
		phone    string
		email    string
		tierID   *uuid.UUID
		notes    string
		deposit  float64
		hasMoney bool
		id       *uuid.UUID
	}
	var plans []plan
	seen := make(map[string]bool)
	result := ImportResult{}

	for _, row := range doc.Rows {
		name := row.Get("Nama Member *")
		phone := row.Get("No. Telepon *")
		if name == "" {
			result.addError(row.Number, "Nama Member *", "wajib diisi")
			continue
		}
		if phone == "" {
			result.addError(row.Number, "No. Telepon *", "wajib diisi")
			continue
		}
		key := strings.ToLower(phone)
		if seen[key] {
			result.addError(row.Number, "No. Telepon *", fmt.Sprintf("nomor %q muncul lebih dari sekali di file", phone))
			continue
		}
		seen[key] = true

		p := plan{row: row.Number, name: name, phone: phone, email: row.Get("Email"), notes: row.Get("Catatan")}

		if tierName := row.Get("Tier"); tierName != "" {
			tier, ok := tierByName[strings.ToLower(tierName)]
			if !ok {
				result.addError(row.Number, "Tier", fmt.Sprintf("tier %q tidak ditemukan", tierName))
				continue
			}
			id := tier.ID
			p.tierID = &id
		}

		if raw := row.Get("Deposit"); raw != "" {
			deposit, err := excelio.ParseMoney(raw)
			if err != nil {
				result.addError(row.Number, "Deposit", err.Error())
				continue
			}
			if deposit < 0 {
				result.addError(row.Number, "Deposit", "deposit tidak boleh negatif")
				continue
			}
			p.deposit = deposit
			p.hasMoney = true
		}

		if found, ok := byPhone[key]; ok {
			id := found.ID
			p.id = &id
		}
		plans = append(plans, p)
	}

	if len(result.Errors) > 0 {
		respondImport(c, result, 0)
		return
	}

	for _, p := range plans {
		if p.id == nil {
			cust := &models.Customer{
				Name: p.name, Phone: p.phone, Email: p.email,
				MembershipTierID: p.tierID, Notes: p.notes,
				DepositBalance: p.deposit,
			}
			if _, err := h.custService.CreateCustomer(cust); err != nil {
				result.addError(p.row, "", err.Error())
				break
			}
			result.Created++
			continue
		}

		input := services.CustomerUpdateInput{Name: &p.name, Email: &p.email, Notes: &p.notes}
		if p.tierID != nil {
			input.MembershipTierID = p.tierID
		}
		if _, err := h.custService.UpdateCustomer(*p.id, input); err != nil {
			result.addError(p.row, "", err.Error())
			break
		}
		// The deposit is intentionally NOT overwritten on update: balances may only change
		// through the audited top-up endpoint.
		if p.hasMoney {
			result.Skipped++
		}
		result.Updated++
	}

	respondImport(c, result, result.Created+result.Updated)
}

// ============================================================================
// helpers
// ============================================================================

// firstNonEmpty returns the first non-blank value (accepts both old and new column headers).
func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func boolToYaTidak(value bool) string {
	if value {
		return "YA"
	}
	return "TIDAK"
}

// formatRupiah renders a whole-rupiah amount for the spreadsheet (plain digits, no separators,
// so Excel treats it as a number the user can edit directly).
func formatRupiah(value float64) string {
	return fmt.Sprintf("%.0f", value)
}

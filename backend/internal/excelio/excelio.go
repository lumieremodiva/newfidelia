// Package excelio builds and reads the simple Excel workbooks used by the bulk import/export
// features (categories, services, products, members).
//
// The format is intentionally plain: one header row, one data sheet, plus a "Petunjuk" sheet
// that explains every column and shows an example. Reading a workbook is tolerant with numbers
// typed by humans ("Rp 1.500.000", "1.500.000", "1500000,50") because these files are edited in
// Excel with Indonesian regional settings.
package excelio

import (
	"bytes"
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"

	"github.com/xuri/excelize/v2"
)

// Column describes one spreadsheet column.
type Column struct {
	Key    string   // internal key, also used in the header-to-value map
	Header string   // human readable header (Indonesian)
	Width  float64  // column width in characters
	Enum   []string // optional dropdown list (data validation)
	Note   string   // explanation shown in the "Petunjuk" sheet
}

// Sheet is a workbook to build.
type Sheet struct {
	Name    string
	Columns []Column
	Rows    [][]string
	Notes   []string // extra lines for the instruction sheet
}

// Document is a parsed workbook: the first sheet's header plus its data rows.
type Document struct {
	Header []string
	Rows   []Row
}

// Row is one data row with access by column key.
type Row struct {
	Number int // 1-based spreadsheet row number (header is 1)
	values map[string]string
}

// Get returns the trimmed value for a column key.
func (r Row) Get(key string) string {
	return strings.TrimSpace(r.values[key])
}

// IsEmpty reports whether every column in the row is blank (used to skip trailing rows).
func (r Row) IsEmpty() bool {
	for _, v := range r.values {
		if strings.TrimSpace(v) != "" {
			return false
		}
	}
	return true
}

var thousandsPattern = regexp.MustCompile(`^\d{1,3}(\.\d{3})+$`)

// Build produces an .xlsx file: a data sheet (styled header, frozen panes, autofilter, optional
// dropdowns) and a "Petunjuk" sheet describing every column.
func Build(sheet Sheet) (*bytes.Buffer, error) {
	f := excelize.NewFile()
	defer f.Close()

	dataSheet := "Data"
	if strings.TrimSpace(sheet.Name) != "" {
		dataSheet = sheet.Name
	}
	if err := f.SetSheetName("Sheet1", dataSheet); err != nil {
		return nil, fmt.Errorf("failed to name the data sheet: %w", err)
	}

	headerStyle, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Color: "FFFFFF"},
		Fill:      excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"4A0F2A"}},
		Alignment: &excelize.Alignment{Vertical: "center", Horizontal: "left"},
		Border:    []excelize.Border{{Type: "bottom", Color: "D9D9D9", Style: 1}},
	})
	if err != nil {
		return nil, err
	}

	for i, col := range sheet.Columns {
		cell, _ := excelize.CoordinatesToCellName(i+1, 1)
		if err := f.SetCellValue(dataSheet, cell, col.Header); err != nil {
			return nil, err
		}
		width := col.Width
		if width <= 0 {
			width = 22
		}
		colName, _ := excelize.ColumnNumberToName(i + 1)
		if err := f.SetColWidth(dataSheet, colName, colName, width); err != nil {
			return nil, err
		}
	}
	lastCol, _ := excelize.ColumnNumberToName(len(sheet.Columns))
	if err := f.SetCellStyle(dataSheet, "A1", lastCol+"1", headerStyle); err != nil {
		return nil, err
	}

	for r, row := range sheet.Rows {
		for c := 0; c < len(sheet.Columns) && c < len(row); c++ {
			cell, _ := excelize.CoordinatesToCellName(c+1, r+2)
			if err := f.SetCellStr(dataSheet, cell, row[c]); err != nil {
				return nil, err
			}
		}
	}

	lastRow := len(sheet.Rows) + 1
	if lastRow < 2 {
		lastRow = 2
	}
	_ = f.SetPanes(dataSheet, &excelize.Panes{Freeze: true, YSplit: 1, TopLeftCell: "A2", ActivePane: "bottomLeft"})
	_ = f.AutoFilter(dataSheet, fmt.Sprintf("A1:%s%d", lastCol, lastRow), nil)

	// Dropdowns make the enum columns self-documenting and prevent typos that would be
	// rejected on import.
	for i, col := range sheet.Columns {
		if len(col.Enum) == 0 {
			continue
		}
		colName, _ := excelize.ColumnNumberToName(i + 1)
		validation := excelize.NewDataValidation(true)
		validation.Sqref = fmt.Sprintf("%s2:%s1000", colName, colName)
		validation.SetDropList(col.Enum)
		_ = f.AddDataValidation(dataSheet, validation)
	}

	// Instruction sheet.
	if _, err := f.NewSheet("Petunjuk"); err != nil {
		return nil, err
	}
	noteFont, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true, Size: 12}})
	_ = f.SetCellValue("Petunjuk", "A1", "Cara memakai file ini")
	_ = f.SetCellStyle("Petunjuk", "A1", "A1", noteFont)
	lines := []string{
		"1. Isi atau ubah data pada sheet \"" + dataSheet + "\" (baris pertama JANGAN diubah).",
		"2. Simpan file, lalu unggah kembali lewat tombol Import di aplikasi.",
		"3. Kolom bertanda * wajib diisi.",
		"4. Angka uang ditulis tanpa titik pemisah ribuan yang membingungkan, contoh: 150000.",
		"5. Kolom bertanda (YA/TIDAK) memakai pilihan dropdown.",
	}
	lines = append(lines, sheet.Notes...)
	for i, line := range lines {
		_ = f.SetCellValue("Petunjuk", fmt.Sprintf("A%d", i+3), line)
	}

	for i, col := range sheet.Columns {
		row := i + 3 + len(lines) + 1
		if col.Note != "" {
			_ = f.SetCellValue("Petunjuk", fmt.Sprintf("A%d", row), "• "+col.Header+": "+col.Note)
		}
	}
	_ = f.SetColWidth("Petunjuk", "A", "A", 110)

	buf, err := f.WriteToBuffer()
	if err != nil {
		return nil, err
	}
	return buf, nil
}

// Parse reads the first sheet of an uploaded workbook into header + rows.
func Parse(data []byte) (*Document, error) {
	f, err := excelize.OpenReader(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("file bukan Excel yang valid (.xlsx): %w", err)
	}
	defer f.Close()

	sheetName := f.GetSheetName(0)
	if sheetName == "" {
		return nil, fmt.Errorf("file Excel tidak memiliki sheet data")
	}
	// RawCellValue: read the stored value, not the displayed one. A price cell formatted as
	// "#,##0" would otherwise arrive as "1,100,000" and could not be parsed reliably.
	raw, err := f.GetRows(sheetName, excelize.Options{RawCellValue: true})
	if err != nil {
		return nil, err
	}
	if len(raw) == 0 {
		return nil, fmt.Errorf("sheet \"%s\" kosong", sheetName)
	}

	header := make([]string, len(raw[0]))
	for i, h := range raw[0] {
		header[i] = strings.TrimSpace(strings.TrimPrefix(h, "\ufeff"))
	}

	doc := &Document{Header: header}
	for i := 1; i < len(raw); i++ {
		line := raw[i]
		values := make(map[string]string, len(header))
		for c := 0; c < len(header) && c < len(line); c++ {
			if header[c] == "" {
				continue
			}
			values[header[c]] = strings.TrimSpace(line[c])
		}
		row := Row{Number: i + 1, values: values}
		if row.IsEmpty() {
			continue
		}
		doc.Rows = append(doc.Rows, row)
	}
	return doc, nil
}

// ParseMoney accepts the formats a human types in Excel for rupiah amounts and rounds the result
// to whole rupiah (the application's monetary policy).
func ParseMoney(value string) (float64, error) {
	number, err := parseNumber(value)
	if err != nil {
		return 0, err
	}
	return roundRupiah(number), nil
}

// ParseStockQuantity reads a nonnegative quantity with the precision supported by inventory.
func ParseStockQuantity(value string) (float64, error) {
	number, err := parseNumber(value)
	if err != nil {
		return 0, err
	}
	if number < 0 || number > 9999999999999.99 {
		return 0, fmt.Errorf("jumlah stok di luar rentang yang diizinkan")
	}
	rounded := math.Round(number*100) / 100
	if rounded != number {
		return 0, fmt.Errorf("jumlah stok maksimal 2 desimal")
	}
	return rounded, nil
}

func parseNumber(value string) (float64, error) {
	raw := strings.TrimSpace(value)
	if raw == "" {
		return 0, nil
	}

	cleaned := strings.NewReplacer(
		"Rp", "", "rp", "", "IDR", "",
		" ", "", "\u00a0", "", "\u202f", "",
		"_", "",
	).Replace(raw)

	negative := false
	if strings.HasPrefix(cleaned, "(") && strings.HasSuffix(cleaned, ")") {
		negative = true
		cleaned = strings.Trim(cleaned, "()")
	}
	cleaned = strings.TrimPrefix(cleaned, "-")
	if strings.HasPrefix(raw, "-") {
		negative = true
	}

	// Normalise the thousand/decimal separators.
	//
	// Both conventions are accepted, and a file may mix them (people paste prices from other
	// systems):
	//   1,100,000      -> comma thousands            -> 1100000
	//   1.100.000      -> dot thousands              -> 1100000
	//   1,100,000.50   -> comma thousands + dot dec  -> 1100000.5
	//   1.100.000,50   -> dot thousands + comma dec  -> 1100000.5
	//   1500,50        -> comma decimal              -> 1500.5
	//   1500.50        -> dot decimal                -> 1500.5
	cleaned = normaliseNumberSeparators(cleaned)

	parsed, err := strconv.ParseFloat(cleaned, 64)
	if err != nil || math.IsNaN(parsed) || math.IsInf(parsed, 0) {
		return 0, fmt.Errorf("angka tidak valid: %q", value)
	}
	if negative {
		parsed = -parsed
	}
	return parsed, nil
}

var (
	commaThousandsPattern = regexp.MustCompile(`^\d{1,3}(,\d{3})+$`)
)

// normaliseNumberSeparators turns a human-formatted number into the plain "1234.56" form that
// strconv.ParseFloat understands. It decides which separator is the decimal one by looking at
// the rightmost separator, which is the only reliable rule when both are present.
func normaliseNumberSeparators(value string) string {
	hasComma := strings.Contains(value, ",")
	hasDot := strings.Contains(value, ".")

	switch {
	case hasComma && hasDot:
		// Mixed: the rightmost separator is the decimal separator.
		if strings.LastIndex(value, ",") > strings.LastIndex(value, ".") {
			// Dot thousands, comma decimal: 1.100.000,50
			value = strings.ReplaceAll(value, ".", "")
			return strings.Replace(value, ",", ".", 1)
		}
		// Comma thousands, dot decimal: 1,100,000.50
		return strings.ReplaceAll(value, ",", "")

	case hasComma:
		// "1,100,000" (thousands) vs "1500,50" (decimal comma).
		if commaThousandsPattern.MatchString(value) {
			return strings.ReplaceAll(value, ",", "")
		}
		return strings.Replace(value, ",", ".", 1)

	case hasDot:
		// "1.500.000" (thousands) vs "1500.50" (decimal dot).
		if thousandsPattern.MatchString(value) {
			return strings.ReplaceAll(value, ".", "")
		}
		return value
	}

	return value
}

// ParseInt parses an integer cell, tolerating both thousand separators ("1.200" / "1,200").
func ParseInt(value string) (int, error) {
	raw := strings.TrimSpace(value)
	if raw == "" {
		return 0, nil
	}
	// Reuse the money normaliser, then drop any decimal part ("1,200.0" -> 1200).
	normalised := normaliseNumberSeparators(raw)
	if idx := strings.Index(normalised, "."); idx >= 0 {
		normalised = normalised[:idx]
	}
	parsed, err := strconv.Atoi(strings.TrimSpace(normalised))
	if err != nil {
		return 0, fmt.Errorf("angka bulat tidak valid: %q", value)
	}
	return parsed, nil
}

// ParseBool accepts the Indonesian and English spellings of a yes/no column.
func ParseBool(value string, defaultValue bool) (bool, error) {
	switch strings.ToUpper(strings.TrimSpace(value)) {
	case "":
		return defaultValue, nil
	case "YA", "Y", "YES", "TRUE", "1", "AKTIF", "ACTIVE":
		return true, nil
	case "TIDAK", "T", "NO", "FALSE", "0", "NONAKTIF", "INACTIVE":
		return false, nil
	default:
		return defaultValue, fmt.Errorf("nilai YA/TIDAK tidak valid: %q", value)
	}
}

// NormaliseEnum upper-cases a cell and validates it against the allowed values.
func NormaliseEnum(value string, allowed []string, defaultValue string) (string, error) {
	candidate := strings.ToUpper(strings.TrimSpace(value))
	if candidate == "" {
		if defaultValue == "" {
			return "", fmt.Errorf("wajib diisi (pilihan: %s)", strings.Join(allowed, ", "))
		}
		return defaultValue, nil
	}
	for _, option := range allowed {
		if candidate == strings.ToUpper(option) {
			return candidate, nil
		}
	}
	return "", fmt.Errorf("nilai %q tidak dikenal (pilihan: %s)", value, strings.Join(allowed, ", "))
}

func roundRupiah(value float64) float64 {
	if value < 0 {
		return -roundRupiah(-value)
	}
	return float64(int64(value + 0.5))
}

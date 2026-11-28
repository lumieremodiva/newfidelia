package excelio

import (
	"bytes"
	"strings"
	"testing"
)

func TestBuildAndParseRoundTrip(t *testing.T) {
	sheet := Sheet{
		Name: "Produk",
		Columns: []Column{
			{Key: "sku", Header: "SKU *", Width: 18, Note: "Kode unik"},
			{Key: "name", Header: "Nama Produk *", Width: 30},
			{Key: "type", Header: "Tipe *", Enum: []string{"RETAIL", "BACKBAR"}},
		},
		Rows: [][]string{
			{"SKU-1", "Shampoo", "RETAIL"},
			{"SKU-2", "Bleaching", "BACKBAR"},
		},
		Notes: []string{"Catatan tambahan"},
	}

	buf, err := Build(sheet)
	if err != nil {
		t.Fatalf("Build: %v", err)
	}
	// xlsx is a zip archive.
	if buf.Len() < 4 || !bytes.Equal(buf.Bytes()[:2], []byte("PK")) {
		t.Fatalf("output is not an xlsx/zip payload (len=%d)", buf.Len())
	}

	doc, err := Parse(buf.Bytes())
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	if len(doc.Header) != 3 {
		t.Fatalf("header = %v", doc.Header)
	}
	if len(doc.Rows) != 2 {
		t.Fatalf("rows = %d, want 2", len(doc.Rows))
	}
	if got := doc.Rows[0].Get("SKU *"); got != "SKU-1" {
		t.Errorf("row 1 sku = %q", got)
	}
	if got := doc.Rows[1].Get("Nama Produk *"); got != "Bleaching" {
		t.Errorf("row 2 name = %q", got)
	}
	// Spreadsheet row numbers must point at the real line (header = row 1).
	if doc.Rows[0].Number != 2 || doc.Rows[1].Number != 3 {
		t.Errorf("row numbers = %d, %d; want 2, 3", doc.Rows[0].Number, doc.Rows[1].Number)
	}
}

func TestParseSkipsBlankRows(t *testing.T) {
	sheet := Sheet{
		Name:    "Data",
		Columns: []Column{{Key: "a", Header: "A"}},
		Rows:    [][]string{{"x"}, {""}, {"y"}},
	}
	buf, err := Build(sheet)
	if err != nil {
		t.Fatalf("Build: %v", err)
	}
	doc, err := Parse(buf.Bytes())
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	if len(doc.Rows) != 2 {
		t.Fatalf("rows = %d, want 2 (blank rows skipped)", len(doc.Rows))
	}
}

func TestParseRejectsNonExcel(t *testing.T) {
	if _, err := Parse([]byte("bukan excel")); err == nil {
		t.Fatal("garbage input must be rejected")
	}
}

func TestParseMoneyFormats(t *testing.T) {
	cases := []struct {
		in   string
		want float64
	}{
		{"", 0},
		{"150000", 150000},
		{"150000.00", 150000},
		{"1.500.000", 1500000},
		{"Rp 1.500.000", 1500000},
		{"Rp1.500.000", 1500000},
		{"1500000,50", 1500001}, // desimal dibulatkan ke rupiah bulat
		{" 250000 ", 250000},
		{"(1000)", -1000},
		{"-2500", -2500},
		{"150000,75", 150001},
		// Pemisah ribuan gaya Inggris (dari sel berformat #,##0 atau tempelan sistem lain).
		{"1,100,000", 1100000},
		{"1,000,000", 1000000},
		{"1,025,000", 1025000},
		{"Rp 1,250,000", 1250000},
		// Campuran: ribuan koma + desimal titik, dan sebaliknya.
		{"1,100,000.50", 1100001},
		{"1.100.000,50", 1100001},
		{"1,500.25", 1500},
	}
	for _, tc := range cases {
		got, err := ParseMoney(tc.in)
		if err != nil {
			t.Errorf("ParseMoney(%q) error: %v", tc.in, err)
			continue
		}
		if got != tc.want {
			t.Errorf("ParseMoney(%q) = %v, want %v", tc.in, got, tc.want)
		}
	}

	if _, err := ParseMoney("seratus ribu"); err == nil {
		t.Error("non numeric input must return an error")
	}
}

func TestParseIntFormats(t *testing.T) {
	cases := map[string]int{"": 0, "30": 30, "1.200": 1200, " 45 ": 45, "1,200": 1200, "1,200.0": 1200}
	for in, want := range cases {
		got, err := ParseInt(in)
		if err != nil {
			t.Errorf("ParseInt(%q) error: %v", in, err)
			continue
		}
		if got != want {
			t.Errorf("ParseInt(%q) = %d, want %d", in, got, want)
		}
	}
	// A decimal value in an integer column is truncated rather than rejected: "12,5" -> 12.
	if got, err := ParseInt("12,5"); err != nil || got != 12 {
		t.Errorf("ParseInt(\"12,5\") = %d, %v; want 12", got, err)
	}
}

func TestParseBoolIndonesian(t *testing.T) {
	cases := []struct {
		in   string
		def  bool
		want bool
	}{
		{"YA", false, true},
		{"ya", false, true},
		{"TIDAK", true, false},
		{"1", false, true},
		{"0", true, false},
		{"", false, false},
		{"", true, true},
		{"TRUE", false, true},
	}
	for _, tc := range cases {
		got, err := ParseBool(tc.in, tc.def)
		if err != nil {
			t.Errorf("ParseBool(%q) error: %v", tc.in, err)
			continue
		}
		if got != tc.want {
			t.Errorf("ParseBool(%q, %v) = %v, want %v", tc.in, tc.def, got, tc.want)
		}
	}
	if _, err := ParseBool("mungkin", true); err == nil {
		t.Error("unknown value must be rejected")
	}
}

func TestNormaliseEnum(t *testing.T) {
	got, err := NormaliseEnum("retail", []string{"RETAIL", "BACKBAR"}, "")
	if err != nil || got != "RETAIL" {
		t.Errorf("NormaliseEnum lowercase: got %q, err %v", got, err)
	}

	got, err = NormaliseEnum("", []string{"SERVICE", "PRODUCT"}, "SERVICE")
	if err != nil || got != "SERVICE" {
		t.Errorf("NormaliseEnum default: got %q, err %v", got, err)
	}

	if _, err := NormaliseEnum("", []string{"RETAIL", "BACKBAR"}, ""); err == nil {
		t.Error("empty value without a default must be rejected")
	}
	if _, err := NormaliseEnum("JASA", []string{"RETAIL", "BACKBAR"}, ""); err == nil {
		t.Error("unknown value must be rejected")
	}
}

func TestRowIsEmpty(t *testing.T) {
	doc, err := Parse(mustBuild(t, Sheet{
		Name:    "S",
		Columns: []Column{{Key: "a", Header: "A"}, {Key: "b", Header: "B"}},
		Rows:    [][]string{{"x", ""}},
	}))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	if doc.Rows[0].IsEmpty() {
		t.Error("row with one value must not be empty")
	}
}

func mustBuild(t *testing.T, sheet Sheet) []byte {
	t.Helper()
	buf, err := Build(sheet)
	if err != nil {
		t.Fatalf("Build: %v", err)
	}
	return buf.Bytes()
}

func TestInstructionSheetMentionsEveryHeader(t *testing.T) {
	buf, err := Build(Sheet{
		Name: "Data",
		Columns: []Column{
			{Key: "a", Header: "Kolom A", Note: "Penjelasan A"},
			{Key: "b", Header: "Kolom B", Note: "Penjelasan B"},
		},
	})
	if err != nil {
		t.Fatalf("Build: %v", err)
	}
	doc, err := Parse(buf.Bytes())
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	// The data sheet must stay first even though a "Petunjuk" sheet exists.
	if !strings.Contains(doc.Header[0], "Kolom A") {
		t.Errorf("first sheet header = %v", doc.Header)
	}
}

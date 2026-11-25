package timeutil

import (
	"testing"
	"time"
)

func TestDayRangeIncludesWholeFinalDay(t *testing.T) {
	start, end, ok := DayRange("2026-11-01", "2026-11-22")
	if !ok {
		t.Fatal("expected a valid range")
	}

	if got := start.Format("2006-01-02 15:04:05"); got != "2026-11-01 00:00:00" {
		t.Errorf("start = %s, want 2026-11-01 00:00:00", got)
	}
	// The end must be exclusive and point to the next midnight, otherwise every transaction
	// after 00:00 on the final day is dropped.
	if got := end.Format("2006-01-02 15:04:05"); got != "2026-11-23 00:00:00" {
		t.Errorf("end = %s, want 2026-11-23 00:00:00", got)
	}

	// A sale at 23:59:59 WIB on the final day must fall inside the range.
	lastMoment := time.Date(2026, 11, 22, 23, 59, 59, 0, Zone)
	if lastMoment.Before(start) || !lastMoment.Before(end) {
		t.Errorf("23:59:59 on the final day should be inside [start,end)")
	}
}

func TestDayRangeSingleDayIsWholeDay(t *testing.T) {
	start, end, ok := DayRange("2026-11-22", "2026-11-22")
	if !ok {
		t.Fatal("expected a valid single-day range")
	}
	if hours := end.Sub(start).Hours(); hours != 24 {
		t.Errorf("single day range covers %v hours, want 24", hours)
	}
}

func TestDayRangeRejectsInvalidInput(t *testing.T) {
	for _, tc := range []struct{ start, end string }{
		{"", ""},
		{"2026-13-45", "2026-11-22"},
		{"22/11/2026", "2026-11-22"},
		{"abc", "def"},
	} {
		if _, _, ok := DayRange(tc.start, tc.end); ok {
			t.Errorf("DayRange(%q, %q) should be rejected", tc.start, tc.end)
		}
	}
}

func TestTodayKeyFormat(t *testing.T) {
	key := TodayKey()
	parsed, err := time.Parse("2006-01-02", key)
	if err != nil {
		t.Fatalf("TodayKey() = %q is not a valid date: %v", key, err)
	}
	// WIB is UTC+7, so the business date can be ahead of UTC.
	if diff := time.Since(parsed); diff < -24*time.Hour || diff > 24*time.Hour {
		t.Errorf("TodayKey() = %q looks far from now (%v)", key, diff)
	}
}

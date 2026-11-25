// Package timeutil centralises the business time zone and the day-boundary helpers.
//
// Fidelia is a Jakarta salon: every business day, cutoff and report boundary is defined in
// WIB (UTC+7), regardless of the time zone the server or container happens to run in. Using
// time.Local made late-detection and daily reports depend on the container's TZ.
package timeutil

import "time"

// Zone is the business time zone (WIB, UTC+7). It is a fixed offset: Indonesia does not
// observe daylight saving time, so no tzdata lookup is required.
var Zone = time.FixedZone("WIB", 7*3600)

// Now returns the current instant in the business time zone.
func Now() time.Time {
	return time.Now().In(Zone)
}

// TodayKey returns the current business date as YYYY-MM-DD.
func TodayKey() string {
	return Now().Format("2006-01-02")
}

// DateKey formats an instant as a business-day key (YYYY-MM-DD).
func DateKey(t time.Time) string {
	return t.In(Zone).Format("2006-01-02")
}

// ParseDateKey parses a YYYY-MM-DD business date. It returns ok=false for anything else, so
// callers can fall back to "no filter" explicitly instead of comparing against a zero time.
func ParseDateKey(value string) (time.Time, bool) {
	if len(value) < 10 {
		return time.Time{}, false
	}
	parsed, err := time.ParseInLocation("2006-01-02", value[:10], Zone)
	if err != nil {
		return time.Time{}, false
	}
	return parsed, true
}

// DayRange converts an inclusive YYYY-MM-DD..YYYY-MM-DD filter into a half-open instant range
// [start, end). The exclusive end is what makes "to 2026-11-22" include the whole last day:
// comparing against midnight dropped every row after 00:00 of the final date.
func DayRange(startDate, endDate string) (time.Time, time.Time, bool) {
	start, okStart := ParseDateKey(startDate)
	end, okEnd := ParseDateKey(endDate)
	if !okStart || !okEnd {
		return time.Time{}, time.Time{}, false
	}
	return start, end.AddDate(0, 0, 1), true
}

// StartOfDay returns the first instant of the business day containing t.
func StartOfDay(t time.Time) time.Time {
	local := t.In(Zone)
	return time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, Zone)
}

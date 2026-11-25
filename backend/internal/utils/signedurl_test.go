package utils

import (
	"strings"
	"testing"
	"time"
)

const testPhotoSecret = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func TestSignAndVerifyPhotoURL(t *testing.T) {
	signed := SignPhotoURL(testPhotoSecret, "/uploads/attendances/att_clockin_abc123.jpg", 5*time.Minute)
	if signed == "" {
		t.Fatal("expected a signed URL")
	}
	if !strings.HasPrefix(signed, PhotoURLPath+"?") {
		t.Fatalf("signed URL %q does not use the photo route", signed)
	}
	// The stored directory prefix must not leak into the public URL.
	if strings.Contains(signed, "uploads") || strings.Contains(signed, "/attendances/") {
		t.Errorf("signed URL leaks the storage path: %s", signed)
	}

	query := parseQuery(t, signed)
	fileName, err := VerifyPhotoSignature(testPhotoSecret, query["f"], query["e"], query["s"])
	if err != nil {
		t.Fatalf("VerifyPhotoSignature: %v", err)
	}
	if fileName != "att_clockin_abc123.jpg" {
		t.Errorf("fileName = %q", fileName)
	}
}

func TestVerifyPhotoSignatureRejectsTampering(t *testing.T) {
	signed := SignPhotoURL(testPhotoSecret, "att_clockout_x.jpg", 5*time.Minute)
	query := parseQuery(t, signed)

	t.Run("wrong secret", func(t *testing.T) {
		if _, err := VerifyPhotoSignature(strings.Repeat("b", 64), query["f"], query["e"], query["s"]); err == nil {
			t.Error("a signature made with another secret must be rejected")
		}
	})

	t.Run("different file", func(t *testing.T) {
		if _, err := VerifyPhotoSignature(testPhotoSecret, "att_clockout_other.jpg", query["e"], query["s"]); err == nil {
			t.Error("signature must be bound to the file name")
		}
	})

	t.Run("extended expiry", func(t *testing.T) {
		if _, err := VerifyPhotoSignature(testPhotoSecret, query["f"], "9999999999", query["s"]); err == nil {
			t.Error("signature must be bound to the expiry")
		}
	})

	t.Run("expired link", func(t *testing.T) {
		old := SignPhotoURL(testPhotoSecret, "att_old.jpg", -time.Minute)
		q := parseQuery(t, old)
		if _, err := VerifyPhotoSignature(testPhotoSecret, q["f"], q["e"], q["s"]); err == nil {
			t.Error("an expired link must be rejected even with a valid signature")
		}
	})
}

func TestVerifyPhotoSignatureRejectsPathTraversal(t *testing.T) {
	// Even with a signature, a name containing a path separator must never be resolved.
	for _, name := range []string{"../secrets.env", "sub/dir.jpg", `..\windows.jpg`, "..", "."} {
		if _, err := VerifyPhotoSignature(testPhotoSecret, name, "9999999999", "deadbeef"); err == nil {
			t.Errorf("file name %q must be rejected", name)
		}
	}
}

func TestSignPhotoURLHandlesEmptyPath(t *testing.T) {
	if got := SignPhotoURL(testPhotoSecret, "", time.Minute); got != "" {
		t.Errorf("empty path should produce an empty URL, got %q", got)
	}
}

// parseQuery splits the query string of a signed URL into a map (test helper).
func parseQuery(t *testing.T, rawURL string) map[string]string {
	t.Helper()
	idx := strings.Index(rawURL, "?")
	if idx < 0 {
		t.Fatalf("no query string in %q", rawURL)
	}
	out := map[string]string{}
	for _, pair := range strings.Split(rawURL[idx+1:], "&") {
		kv := strings.SplitN(pair, "=", 2)
		if len(kv) != 2 {
			continue
		}
		out[unescape(t, kv[0])] = unescape(t, kv[1])
	}
	return out
}

func unescape(t *testing.T, value string) string {
	t.Helper()
	replacer := strings.NewReplacer("%2F", "/", "%2f", "/", "%3D", "=", "%3d", "=", "+", " ")
	return replacer.Replace(value)
}

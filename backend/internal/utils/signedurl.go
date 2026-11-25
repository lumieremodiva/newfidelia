package utils

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// PhotoURLPath is the public route that serves attendance photos.
const PhotoURLPath = "/api/v1/attendance/photo"

// SignPhotoURL turns a stored photo path (e.g. "/uploads/attendances/att_clockin_ab.jpg")
// into a short-lived signed URL.
//
// Why: `<img src>` cannot send an Authorization header, so the file endpoint cannot require a
// JWT. A signed URL keeps the asset private (only someone who received it from the API can
// load it) while still being browsable by the browser, and it expires.
func SignPhotoURL(secret, storedPath string, ttl time.Duration) string {
	storedPath = strings.TrimSpace(storedPath)
	if storedPath == "" {
		return ""
	}
	// Only the base name is needed: files live flat in the attendance directory.
	name := filepath.Base(storedPath)
	expiry := time.Now().Add(ttl).Unix()

	query := url.Values{}
	query.Set("f", name)
	query.Set("e", strconv.FormatInt(expiry, 10))
	query.Set("s", signPhoto(secret, name, expiry))

	return PhotoURLPath + "?" + query.Encode()
}

// signPhoto is the HMAC over (file name, expiry). It never includes a user identity, so the
// link can be shared with the person looking at the attendance screen, but it cannot be
// forged or replayed after it expires.
func signPhoto(secret, fileName string, expiry int64) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(fmt.Sprintf("%s|%d", fileName, expiry)))
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifyPhotoSignature validates a signed photo request. It returns the (safe) file name when
// the signature is valid and not expired.
func VerifyPhotoSignature(secret, fileName, expiryRaw, signature string) (string, error) {
	fileName = strings.TrimSpace(fileName)
	if fileName == "" || signature == "" || expiryRaw == "" {
		return "", fmt.Errorf("missing signature parameters")
	}

	// Reject anything that is not a plain file name: no slashes, no traversal, no empty name.
	clean := filepath.Base(fileName)
	if clean != fileName || clean == "." || clean == ".." || clean == string(filepath.Separator) {
		return "", fmt.Errorf("invalid file name")
	}
	if strings.ContainsAny(clean, `/\`) {
		return "", fmt.Errorf("invalid file name")
	}

	expiry, err := strconv.ParseInt(expiryRaw, 10, 64)
	if err != nil {
		return "", fmt.Errorf("invalid expiry")
	}
	if time.Now().Unix() > expiry {
		return "", fmt.Errorf("link has expired")
	}

	expected := signPhoto(secret, clean, expiry)
	if !hmac.Equal([]byte(expected), []byte(signature)) {
		return "", fmt.Errorf("invalid signature")
	}

	return clean, nil
}

package utils

import (
	crand "crypto/rand"
	"encoding/hex"
)

// RandomFileToken returns a 128-bit URL-safe random token (32 hex characters).
//
// Uploaded files must not be addressable by a predictable name: the old scheme
// (clockin_<employee-uuid>_<unix-seconds>.jpg) let anyone enumerate staff attendance photos
// without authentication. With a crypto-random token the URL is only knowable from the
// authenticated API response that contains it.
func RandomFileToken() string {
	b := make([]byte, 16)
	if _, err := crand.Read(b); err != nil {
		// crypto/rand failing is a fatal platform problem; never fall back to a weak source
		// here because the value is a security control.
		panic("crypto/rand unavailable: " + err.Error())
	}
	return hex.EncodeToString(b)
}

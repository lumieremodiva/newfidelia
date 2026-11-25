package utils

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

const testSecret = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func TestJWT_RoundTrip(t *testing.T) {
	userID := uuid.New()
	employeeID := uuid.New()

	token, err := GenerateJWT(testSecret, 1, userID, "admin", "admin@example.com", &employeeID, []string{"super_admin"}, []string{"*:*"})
	if err != nil {
		t.Fatalf("GenerateJWT: %v", err)
	}

	claims, err := ValidateJWT(testSecret, token)
	if err != nil {
		t.Fatalf("ValidateJWT: %v", err)
	}
	if claims.UserID != userID {
		t.Errorf("UserID = %v, want %v", claims.UserID, userID)
	}
	if claims.Username != "admin" {
		t.Errorf("Username = %q", claims.Username)
	}
	if claims.EmployeeID == nil || *claims.EmployeeID != employeeID {
		t.Errorf("EmployeeID = %v, want %v", claims.EmployeeID, employeeID)
	}
	if len(claims.Permissions) != 1 || claims.Permissions[0] != "*:*" {
		t.Errorf("Permissions = %v", claims.Permissions)
	}
}

func TestJWT_RejectsForeignSecret(t *testing.T) {
	token, err := GenerateJWT(testSecret, 1, uuid.New(), "admin", "a@b.c", nil, nil, nil)
	if err != nil {
		t.Fatalf("GenerateJWT: %v", err)
	}

	// The historical example secret must not validate a token signed with the real one.
	if _, err := ValidateJWT("super_secret_jwt_key_fidelia_pos_2026", token); err == nil {
		t.Fatal("a token signed with another secret must be rejected")
	}
}

func TestJWT_RejectsExpiredToken(t *testing.T) {
	// expHours = -1 produces an already-expired token.
	token, err := GenerateJWT(testSecret, -1, uuid.New(), "admin", "a@b.c", nil, nil, nil)
	if err != nil {
		t.Fatalf("GenerateJWT: %v", err)
	}
	time.Sleep(10 * time.Millisecond)
	if _, err := ValidateJWT(testSecret, token); err == nil {
		t.Fatal("an expired token must be rejected")
	}
}

func TestJWT_RejectsGarbage(t *testing.T) {
	for _, token := range []string{"", "abc", "a.b.c", "Bearer x.y.z"} {
		if _, err := ValidateJWT(testSecret, token); err == nil {
			t.Errorf("ValidateJWT(%q) should fail", token)
		}
	}
}

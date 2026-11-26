package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/fidelia/pos-backend/internal/config"

	"github.com/gin-gonic/gin"
)

const (
	loginMaxFailures   = 5
	loginFailureWindow = 15 * time.Minute
	loginBlockDuration = 15 * time.Minute
)

type loginAttemptKey struct {
	ip       string
	identity string
}

type loginAttempt struct {
	failures  int
	windowEnd time.Time
	blockedTo time.Time
}

// LoginRateLimiter throttles failed login attempts per IP+identifier pair.
// While blocked, login requests are rejected with 429 before touching the
// database; a successful login resets the counter. The identifier is stored
// in the context by the auth handler under "login_identifier".
func LoginRateLimiter(cfg *config.Config) gin.HandlerFunc {
	var (
		mu       sync.Mutex
		attempts = make(map[loginAttemptKey]*loginAttempt)
	)

	go func() {
		for range time.Tick(10 * time.Minute) {
			mu.Lock()
			now := time.Now()
			for k, a := range attempts {
				if now.After(a.windowEnd) && now.After(a.blockedTo) {
					delete(attempts, k)
				}
			}
			mu.Unlock()
		}
	}()

	key := func(c *gin.Context) loginAttemptKey {
		k := loginAttemptKey{ip: c.ClientIP()}
		if id, ok := c.Get("login_identifier"); ok {
			if s, ok := id.(string); ok {
				k.identity = s
			}
		}
		return k
	}

	return func(c *gin.Context) {
		k := key(c)

		mu.Lock()
		a := attempts[k]
		if a != nil && a.blockedTo.After(time.Now()) {
			mu.Unlock()
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"success": false,
				"message": "Terlalu banyak percobaan login. Coba lagi nanti.",
			})
			return
		}
		mu.Unlock()

		c.Next()

		if c.Request.Method != http.MethodPost || c.FullPath() != "/api/v1/auth/login" {
			return
		}

		mu.Lock()
		defer mu.Unlock()

		if c.Writer.Status() == http.StatusOK {
			delete(attempts, k)
			return
		}

		now := time.Now()
		a = attempts[k]
		if a == nil {
			a = &loginAttempt{}
			attempts[k] = a
		}
		if now.After(a.windowEnd) {
			a.failures = 0
			a.windowEnd = now.Add(loginFailureWindow)
		}
		a.failures++
		if a.failures >= loginMaxFailures {
			a.blockedTo = now.Add(loginBlockDuration)
		}
	}
}

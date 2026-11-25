package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/fidelia/pos-backend/internal/config"
	"github.com/fidelia/pos-backend/internal/database"
	"github.com/fidelia/pos-backend/internal/routes"
)

func main() {
	log.Println("==================================================")
	log.Println("     Starting FIDELIA POS Backend Server...       ")
	log.Println("==================================================")

	// 1. Load Configurations
	cfg := config.LoadConfig()

	// 2. Ensure Upload Directories
	if err := os.MkdirAll(cfg.UploadDir, 0755); err != nil {
		log.Fatalf("Failed to create upload directory: %v", err)
	}
	if err := os.MkdirAll(cfg.AttDir, 0755); err != nil {
		log.Fatalf("Failed to create attendance upload directory: %v", err)
	}

	// 3. Connect Database & Run Auto Migration & Seeders
	db, err := database.ConnectDB(cfg)
	if err != nil {
		log.Fatalf("Database initialization failed: %v", err)
	}

	// 4. Setup Routes & Middlewares
	router := routes.SetupRouter(db, cfg)

	// 5. Start HTTP Server
	serverAddr := fmt.Sprintf(":%s", cfg.AppPort)
	srv := &http.Server{
		Addr:         serverAddr,
		Handler:      router,
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	go func() {
		log.Printf("Server listening on port %s (URL: %s)", cfg.AppPort, cfg.AppURL)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server startup failed: %v", err)
		}
	}()

	// Graceful Shutdown: stop accepting new requests, let in-flight ones (a POS checkout, for
	// example) finish, then close the database pool. Previously the process just logged and
	// exited on SIGTERM, cutting active requests mid-transaction.
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	sig := <-quit
	log.Printf("Received signal %s, shutting down gracefully...", sig)

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		log.Printf("HTTP server shutdown error: %v", err)
	}

	if sqlDB, err := db.DB(); err == nil && sqlDB != nil {
		if err := sqlDB.Close(); err != nil {
			log.Printf("Database close error: %v", err)
		}
	}

	log.Println("Server stopped cleanly.")
}

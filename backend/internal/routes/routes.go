package routes

import (
	"net/http"

	"github.com/fidelia/pos-backend/internal/config"
	"github.com/fidelia/pos-backend/internal/handlers"
	"github.com/fidelia/pos-backend/internal/middleware"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/fidelia/pos-backend/internal/services"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func SetupRouter(db *gorm.DB, cfg *config.Config) *gin.Engine {
	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	r := gin.New()

	// Global Middlewares
	r.Use(middleware.LoggerMiddleware())
	r.Use(middleware.ErrorHandlerMiddleware())
	r.Use(middleware.CORSMiddleware(cfg))

	// Attendance photos are NOT served as static files any more: the API returns a short-lived
	// signed URL for each photo and GET /api/v1/attendance/photo verifies signature + expiry.
	// (`GET /uploads/...` now 404s, so photos cannot be enumerated or hot-linked.)

	// Health Check
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "healthy",
			"app":     cfg.AppName,
			"version": "1.0.0",
		})
	})

	// Repositories
	userRepo := repository.NewUserRepository(db)
	rbacRepo := repository.NewRBACRepository(db)
	positionRepo := repository.NewPositionRepository(db)
	empRepo := repository.NewEmployeeRepository(db)
	attRepo := repository.NewAttendanceRepository(db)
	custRepo := repository.NewCustomerRepository(db)
	prodRepo := repository.NewProductRepository(db)
	srvRepo := repository.NewServiceRepository(db)
	catRepo := repository.NewCategoryRepository(db)
	unitRepo := repository.NewUnitRepository(db)
	discRepo := repository.NewDiscountRepository(db)
	appRepo := repository.NewAppointmentRepository(db)
	txRepo := repository.NewTransactionRepository(db)
	commRepo := repository.NewCommissionRepository(db)
	payRepo := repository.NewPayrollRepository(db)
	pmRepo := repository.NewPaymentMethodRepository(db)
	chargeRepo := repository.NewAdditionalChargeRepository(db)

	// Services
	authService := services.NewAuthService(userRepo, cfg)
	rbacService := services.NewRBACService(rbacRepo, userRepo, empRepo)
	verseService := services.NewVerseService(db)
	positionService := services.NewPositionService(positionRepo, userRepo)
	empService := services.NewEmployeeService(empRepo)
	attService := services.NewAttendanceService(attRepo, empRepo, cfg)
	prodService := services.NewProductService(prodRepo)
	srvService := services.NewServiceService(srvRepo)
	catService := services.NewCategoryService(catRepo)
	unitService := services.NewUnitService(unitRepo)
	discService := services.NewDiscountService(discRepo, custRepo)
	posService := services.NewPOSService(txRepo, prodRepo, srvRepo, discRepo, custRepo, commRepo, chargeRepo, pmRepo, empRepo, discService)
	appService := services.NewAppointmentService(appRepo, srvRepo, custRepo, empRepo)
	custService := services.NewCustomerService(custRepo)
	payService := services.NewPayrollService(payRepo, empRepo, commRepo, txRepo, attRepo)
	commService := services.NewCommissionService(commRepo)
	pmService := services.NewPaymentMethodService(pmRepo)
	chargeService := services.NewAdditionalChargeService(chargeRepo)

	// Handlers
	authHandler := handlers.NewAuthHandler(authService)
	rbacHandler := handlers.NewRBACHandler(rbacService)
	verseHandler := handlers.NewVerseHandler(verseService)
	positionHandler := handlers.NewPositionHandler(positionService)
	empHandler := handlers.NewEmployeeHandler(empService)
	attHandler := handlers.NewAttendanceHandler(attService, cfg)
	custHandler := handlers.NewCustomerHandler(custService)
	prodHandler := handlers.NewProductHandler(prodService)
	srvHandler := handlers.NewServiceHandler(srvService)
	catHandler := handlers.NewCategoryHandler(catService)
	unitHandler := handlers.NewUnitHandler(unitService)
	discHandler := handlers.NewDiscountHandler(discService)
	posHandler := handlers.NewPOSHandler(posService)
	appHandler := handlers.NewAppointmentHandler(appService)
	payHandler := handlers.NewPayrollHandler(payService)
	commHandler := handlers.NewCommissionHandler(commService, db)
	pmHandler := handlers.NewPaymentMethodHandler(pmService)
	chargeHandler := handlers.NewAdditionalChargeHandler(chargeService)
	cashHandler := handlers.NewCashHandler(db)
	archiveHandler := handlers.NewTransactionArchiveHandler(db)
	excelHandler := handlers.NewExcelHandler(catService, srvService, prodService, custService)

	// API v1 Routes
	api := r.Group("/api/v1")
	{
		// Public-but-signed: validates an HMAC + expiry instead of a JWT, because an <img>
		// tag cannot send an Authorization header.
		api.GET("/attendance/photo", attHandler.ServePhoto)

		// 1. Auth Public
		authGroup := api.Group("/auth")
		{
			authGroup.POST("/login", middleware.LoginRateLimiter(cfg), authHandler.Login)
			authGroup.GET("/me", middleware.AuthMiddleware(userRepo, cfg), authHandler.GetMe)
		}

		// Public & Cached Verse of the Day
		api.GET("/verses/today", verseHandler.GetTodayVerse)

		// Authenticated Routes
		protected := api.Group("")
		protected.Use(middleware.AuthMiddleware(userRepo, cfg))
		{
			archive := protected.Group("/transaction-archive", middleware.RequireAnyPermission("report:view"))
			archive.GET("", archiveHandler.List)
			archive.GET("/:code", archiveHandler.Detail)
			protected.GET("/transaction-reports/current", middleware.RequireAnyPermission("report:view"), archiveHandler.Current)

			cash := protected.Group("/cash", middleware.RequireAnyPermission("cash:manage"))
			cash.GET("", cashHandler.Get)
			cash.PUT("/entries/:id", cashHandler.Save)
			cash.DELETE("/entries/:id", middleware.RequireAnyRole("manager"), cashHandler.Delete)

			// 2. RBAC & Roles
			roles := protected.Group("/roles")
			{
				roles.GET("", middleware.RequireAnyPermission("role:view", "rbac:manage"), rbacHandler.GetAllRoles)
				roles.POST("", middleware.RequireAnyPermission("role:create", "rbac:manage"), rbacHandler.CreateRole)
				roles.GET("/:id", middleware.RequireAnyPermission("role:view", "rbac:manage"), rbacHandler.GetRoleByID)
				roles.PUT("/:id", middleware.RequireAnyPermission("role:update", "rbac:manage"), rbacHandler.UpdateRole)
				roles.PUT("/:id/permissions", middleware.RequireAnyPermission("matrix:update", "rbac:manage"), rbacHandler.UpdateRolePermissions)
				roles.DELETE("/:id", middleware.RequireAnyPermission("role:delete", "rbac:manage"), rbacHandler.DeleteRole)
			}

			perms := protected.Group("/permissions")
			{
				perms.GET("", middleware.RequireAnyPermission("matrix:view", "role:view", "rbac:manage"), rbacHandler.GetAllPermissions)
			}

			// 3. User Management
			users := protected.Group("/users")
			{
				users.GET("", middleware.RequireAnyPermission("user:view", "user:manage"), rbacHandler.GetAllUsers)
				users.POST("", middleware.RequireAnyPermission("user:create", "user:manage"), rbacHandler.CreateUser)
				users.GET("/:id", middleware.RequireAnyPermission("user:view", "user:manage"), rbacHandler.GetUserByID)
				users.PUT("/:id", middleware.RequireAnyPermission("user:update", "user:manage"), rbacHandler.UpdateUser)
				users.DELETE("/:id", middleware.RequireAnyPermission("user:delete", "user:manage"), rbacHandler.DeleteUser)
			}

			// 4. Master Jabatan (Positions)
			positions := protected.Group("/positions")
			{
				positions.GET("", positionHandler.GetAllPositions) // Open for authenticated users for dropdown select
				positions.GET("/:id", positionHandler.GetPositionByID)
				positions.POST("", middleware.RequireAnyPermission("position:create", "position:manage", "rbac:manage"), positionHandler.CreatePosition)
				positions.PUT("/:id", middleware.RequireAnyPermission("position:update", "position:manage", "rbac:manage"), positionHandler.UpdatePosition)
				positions.DELETE("/:id", middleware.RequireAnyPermission("position:delete", "position:manage", "rbac:manage"), positionHandler.DeletePosition)
				positions.POST("/:id/staff", middleware.RequireAnyPermission("position:update", "user:update", "rbac:manage"), positionHandler.AddStaff)
				positions.DELETE("/:id/staff/:userId", middleware.RequireAnyPermission("position:update", "user:update", "rbac:manage"), positionHandler.RemoveStaff)
			}

			// 5. Employee Master & Day Offs
			employees := protected.Group("/employees")
			{
				employees.GET("/stylists", empHandler.GetStylists) // Available for cashier/booking
				employees.GET("", middleware.RequireAnyPermission("employee:view", "employee:manage"), empHandler.GetAllEmployees)
				employees.POST("", middleware.RequireAnyPermission("employee:create", "employee:manage"), empHandler.CreateEmployee)
				employees.GET("/:id", middleware.RequireAnyPermission("employee:view", "employee:manage"), empHandler.GetEmployeeByID)
				employees.PUT("/:id", middleware.RequireAnyPermission("employee:update", "employee:manage"), empHandler.UpdateEmployee)
				employees.DELETE("/:id", middleware.RequireAnyPermission("employee:delete", "employee:manage"), empHandler.DeleteEmployee)
			}

			dayOffs := protected.Group("/day-offs")
			{
				dayOffs.GET("", middleware.RequireAnyPermission("day_off:view", "day_off:manage", "attendance:view", "attendance:manage", "attendance:view_own", "attendance:clock"), empHandler.GetDayOffs)
				dayOffs.POST("", middleware.RequireAnyPermission("day_off:create", "day_off:manage"), empHandler.SetDayOff)
				dayOffs.DELETE("/:id", middleware.RequireAnyPermission("day_off:delete", "day_off:manage"), empHandler.DeleteDayOff)
			}

			// 6. Attendance
			attendance := protected.Group("/attendance")
			{
				attendance.GET("", middleware.RequireAnyPermission("attendance:view", "attendance:manage"), attHandler.GetAllAttendances)
				attendance.GET("/list", middleware.RequireAnyPermission("attendance:view", "attendance:manage"), attHandler.GetAllAttendances)
				attendance.POST("/clock-in", middleware.RequireAnyPermission("attendance:clock"), attHandler.ClockIn)
				attendance.POST("/clock-out", middleware.RequireAnyPermission("attendance:clock"), attHandler.ClockOut)
				attendance.GET("/my-history", middleware.RequireAnyPermission("attendance:view_own"), attHandler.GetMyHistory)
				attendance.GET("/daily", middleware.RequireAnyPermission("attendance:view", "attendance:manage"), attHandler.GetDailySummary)
			}

			// 7. CRM & Customers & Membership Tiers
			customers := protected.Group("/customers")
			{
				customers.GET("", middleware.RequireAnyPermission("customer:view", "pos:view", "pos:access"), custHandler.GetAllCustomers)
				customers.POST("", middleware.RequireAnyPermission("customer:create", "customer:manage"), custHandler.CreateCustomer)
				customers.GET("/:id", middleware.RequireAnyPermission("customer:view", "customer:manage", "pos:view", "pos:access"), custHandler.GetCustomerByID)
				customers.PUT("/:id", middleware.RequireAnyPermission("customer:update", "customer:manage"), custHandler.UpdateCustomer)
				customers.DELETE("/:id", middleware.RequireAnyPermission("customer:delete", "customer:manage"), custHandler.DeleteCustomer)
				customers.POST("/:id/topup", middleware.RequireAnyPermission("customer:update", "customer:manage"), custHandler.TopUpDeposit)
			}

			tiers := protected.Group("/membership-tiers")
			{
				tiers.GET("", middleware.RequireAnyPermission("membership:view", "membership:update", "pos:view", "pos:access", "customer:view"), custHandler.GetAllTiers)
				tiers.POST("", middleware.RequireAnyPermission("membership:update", "membership:manage"), custHandler.CreateTier)
				tiers.PUT("/:id", middleware.RequireAnyPermission("membership:update", "membership:manage"), custHandler.UpdateTier)
				tiers.PATCH("/:id/discount", middleware.RequireAnyPermission("membership:update", "membership:manage"), custHandler.UpdateTierDiscount)
			}

			// 8. Products & Inventory
			products := protected.Group("/products")
			{
				products.GET("", prodHandler.GetAllProducts)
				products.GET("/low-stock", middleware.RequireAnyPermission("inventory:view", "inventory:manage"), prodHandler.GetLowStock)
				products.GET("/:id", prodHandler.GetProductByID)
				products.POST("", middleware.RequireAnyPermission("product:create", "product:manage"), prodHandler.CreateProduct)
				products.PUT("/:id", middleware.RequireAnyPermission("product:update", "product:manage"), prodHandler.UpdateProduct)
				products.DELETE("/:id", middleware.RequireAnyPermission("product:delete", "product:manage"), prodHandler.DeleteProduct)
				products.DELETE("/all", middleware.RequireAnyPermission("product:delete", "product:manage"), prodHandler.DeleteAll)
			}

			inventory := protected.Group("/inventory")
			{
				inventory.POST("/restock", middleware.RequireAnyPermission("inventory:create", "inventory:manage"), prodHandler.Restock)
				inventory.POST("/opname", middleware.RequireAnyPermission("inventory:update", "inventory:manage"), prodHandler.StockOpname)
				inventory.GET("/movements", middleware.RequireAnyPermission("inventory:view", "inventory:manage"), prodHandler.GetMovements)
			}

			// 8b. Bulk Import / Export Excel (master data)
			// A dedicated /excel prefix keeps these static paths from colliding with the
			// "/:id" routes of the entity groups.
			excel := protected.Group("/excel")
			{
				excel.GET("/categories/export", middleware.RequireAnyPermission("category:view", "category:manage", "service:view", "service:manage"), excelHandler.ExportCategories)
				excel.POST("/categories/import", middleware.RequireAnyPermission("category:create", "category:update", "category:manage", "service:manage"), excelHandler.ImportCategories)

				excel.GET("/services/export", middleware.RequireAnyPermission("service:view", "service:manage"), excelHandler.ExportServices)
				excel.POST("/services/import", middleware.RequireAnyPermission("service:create", "service:update", "service:manage"), excelHandler.ImportServices)

				excel.GET("/products/export", middleware.RequireAnyPermission("product:view", "product:manage", "inventory:view"), excelHandler.ExportProducts)
				excel.POST("/products/import", middleware.RequireAnyPermission("product:create", "product:update", "product:manage", "inventory:manage"), excelHandler.ImportProducts)

				excel.GET("/members/export", middleware.RequireAnyPermission("customer:view", "customer:manage"), excelHandler.ExportMembers)
				excel.POST("/members/import", middleware.RequireAnyPermission("customer:create", "customer:update", "customer:manage"), excelHandler.ImportMembers)
			}

			// 9. Categories (Kategori Layanan & Produk)
			categories := protected.Group("/categories")
			{
				categories.GET("", catHandler.GetAll)
				categories.GET("/:id", catHandler.GetByID)
				categories.POST("", middleware.RequireAnyPermission("category:create", "service:create", "service:manage"), catHandler.Create)
				categories.PUT("/pos-tab-order", middleware.RequireAnyPermission("category:update", "service:update", "service:manage"), catHandler.ReorderPosTabs)
				categories.PUT("/:id", middleware.RequireAnyPermission("category:update", "service:update", "service:manage"), catHandler.Update)
				categories.DELETE("/:id", middleware.RequireAnyPermission("category:delete", "service:delete", "service:manage"), catHandler.Delete)
				categories.DELETE("/all", middleware.RequireAnyPermission("category:delete", "service:delete", "service:manage"), catHandler.DeleteAll)
				categories.POST("/bulk-delete", middleware.RequireAnyPermission("category:delete", "service:delete", "service:manage"), catHandler.DeleteSelected)
				categories.POST("/:id/items", middleware.RequireAnyPermission("category:update", "service:update", "service:manage"), catHandler.AddItem)
				categories.DELETE("/:id/items/:itemId", middleware.RequireAnyPermission("category:update", "service:update", "service:manage"), catHandler.RemoveItem)
			}

			// 9b. Units (Master Tolok Ukur / Satuan)
			units := protected.Group("/units")
			{
				units.GET("", unitHandler.GetAllUnits)
				units.GET("/:id", unitHandler.GetUnitByID)
				units.POST("", middleware.RequireAnyPermission("unit:create", "service:create", "service:manage"), unitHandler.CreateUnit)
				units.PUT("/:id", middleware.RequireAnyPermission("unit:update", "service:update", "service:manage"), unitHandler.UpdateUnit)
				units.DELETE("/:id", middleware.RequireAnyPermission("unit:delete", "service:delete", "service:manage"), unitHandler.DeleteUnit)
			}

			// 10. Services & BOM Recipes
			srvGroup := protected.Group("/services")
			{
				srvGroup.GET("", srvHandler.GetAllServices)
				srvGroup.GET("/:id", srvHandler.GetServiceByID)
				srvGroup.DELETE("/all", middleware.RequireAnyPermission("service:delete", "service:manage"), srvHandler.DeleteAll)
				srvGroup.POST("/bulk-delete", middleware.RequireAnyPermission("service:delete", "service:manage"), srvHandler.DeleteSelected)
				srvGroup.POST("", middleware.RequireAnyPermission("service:create", "service:manage"), srvHandler.CreateService)
				srvGroup.PUT("/:id", middleware.RequireAnyPermission("service:update", "service:manage"), srvHandler.UpdateService)
				srvGroup.DELETE("/:id", middleware.RequireAnyPermission("service:delete", "service:manage"), srvHandler.DeleteService)
				srvGroup.GET("/:id/recipes", middleware.RequireAnyPermission("recipe:view", "service:view"), srvHandler.GetRecipes)
				srvGroup.POST("/:id/recipes", middleware.RequireAnyPermission("recipe:update", "recipe:manage"), srvHandler.SetRecipes)
			}

			// 11. Dynamic Discount Rules
			discounts := protected.Group("/discounts")
			{
				discounts.GET("", discHandler.GetAllDiscounts)
				discounts.GET("/:id", discHandler.GetDiscountByID)
				discounts.POST("", middleware.RequireAnyPermission("discount:create", "discount:manage"), discHandler.CreateDiscount)
				discounts.PUT("/:id", middleware.RequireAnyPermission("discount:update", "discount:manage"), discHandler.UpdateDiscount)
				discounts.DELETE("/:id", middleware.RequireAnyPermission("discount:delete", "discount:manage"), discHandler.DeleteDiscount)
			}

			// 12. POS Kasir Single Payment
			pos := protected.Group("/pos")
			{
				pos.POST("/calculate", middleware.RequireAnyPermission("pos:view", "pos:access"), posHandler.Calculate)
				pos.POST("/checkout", middleware.RequireAnyPermission("pos:checkout"), posHandler.Checkout)
				pos.POST("/void/:id", middleware.RequireAnyPermission("pos:void"), posHandler.Void)
				pos.GET("/transactions", middleware.RequireAnyPermission("pos:history", "pos:view", "pos:access"), posHandler.ListTransactions)
				pos.GET("/transactions/:id", middleware.RequireAnyPermission("pos:history", "pos:view", "pos:access", "report:view"), posHandler.GetByID)
				pos.PUT("/transactions/:id", middleware.RequireAnyPermission("pos:void", "pos:manage"), posHandler.UpdateTransaction)
				pos.GET("/receipt/:id", middleware.RequireAnyPermission("pos:view", "pos:access"), posHandler.GetReceipt)
				pos.GET("/closing-summary", middleware.RequireAnyPermission("pos:history", "pos:view", "pos:access", "report:view"), posHandler.GetClosingSummary)
			}

			// 13. Appointments & Booking
			appointments := protected.Group("/appointments")
			{
				appointments.GET("/my-schedule", middleware.RequireAnyPermission("appointment:view_own"), appHandler.GetMySchedule)
				appointments.GET("", middleware.RequireAnyPermission("appointment:view", "appointment:manage"), appHandler.ListAppointments)
				appointments.POST("", middleware.RequireAnyPermission("appointment:create", "appointment:manage"), appHandler.CreateAppointment)
				appointments.GET("/:id", middleware.RequireAnyPermission("appointment:view", "appointment:manage", "appointment:view_own"), appHandler.GetAppointmentByID)
				appointments.PUT("/:id", middleware.RequireAnyPermission("appointment:update", "appointment:manage"), appHandler.UpdateAppointment)
				appointments.PATCH("/:id/status", middleware.RequireAnyPermission("appointment:update", "appointment:manage"), appHandler.UpdateStatus)
				appointments.DELETE("/:id", middleware.RequireAnyPermission("appointment:delete", "appointment:manage"), appHandler.DeleteAppointment)
			}

			// 14. Dynamic Payroll
			payroll := protected.Group("/payroll")
			{
				payroll.GET("/my-slips", middleware.RequireAnyPermission("payroll:view_own"), payHandler.GetMyPayslips)

				// Admin Payroll Management
				components := payroll.Group("/components")
				{
					components.GET("", middleware.RequireAnyPermission("payroll:view", "payroll:manage"), payHandler.GetAllComponents)
					components.POST("", middleware.RequireAnyPermission("payroll:update", "payroll:manage"), payHandler.CreateComponent)
					components.PUT("/:id", middleware.RequireAnyPermission("payroll:update", "payroll:manage"), payHandler.UpdateComponent)
					components.DELETE("/:id", middleware.RequireAnyPermission("payroll:update", "payroll:manage"), payHandler.DeleteComponent)
				}

				periods := payroll.Group("/periods")
				{
					periods.GET("", middleware.RequireAnyPermission("payroll:view", "payroll:manage"), payHandler.GetAllPeriods)
					periods.GET("/:id", middleware.RequireAnyPermission("payroll:view", "payroll:manage"), payHandler.GetPeriodByID)
					periods.DELETE("/:id", middleware.RequireAnyPermission("payroll:delete", "payroll:manage"), payHandler.DeletePeriod)
					periods.GET("/:id/records", middleware.RequireAnyPermission("payroll:view", "payroll:manage"), payHandler.GetPeriodRecords)
				}

				payroll.POST("/generate", middleware.RequireAnyPermission("payroll:create", "payroll:manage"), payHandler.GeneratePeriod)
				payroll.GET("/records/:id", middleware.RequireAnyPermission("payroll:view", "payroll:manage"), payHandler.GetRecordByID)
				payroll.PATCH("/records/:id/status", middleware.RequireAnyPermission("payroll:update", "payroll:manage"), payHandler.UpdateRecordStatus)
			}

			// 15. Stylist Commissions
			commissions := protected.Group("/commissions")
			{
				commissions.GET("/monthly-report", middleware.RequireAnyPermission("commission:view", "commission:manage"), commHandler.GetMonthlyReport)
				commissions.GET("/my-summary", middleware.RequireAnyPermission("commission:view_own"), commHandler.GetMySummary)
				commissions.GET("/my-history", middleware.RequireAnyPermission("commission:view_own"), commHandler.GetMyHistory)
				commissions.GET("/employee/:id", middleware.RequireAnyPermission("commission:view", "commission:manage"), commHandler.GetEmployeeCommissions)
			}

			// 16. Payment Methods Master Data
			paymentMethods := protected.Group("/payment-methods")
			{
				paymentMethods.GET("", middleware.RequireAnyPermission("payment_method:view", "payment_method:manage", "pos:view", "pos:access"), pmHandler.GetAll)
				paymentMethods.GET("/:id", middleware.RequireAnyPermission("payment_method:view", "payment_method:manage"), pmHandler.GetByID)
				paymentMethods.POST("", middleware.RequireAnyPermission("payment_method:manage"), pmHandler.Create)
				paymentMethods.PUT("/:id", middleware.RequireAnyPermission("payment_method:manage"), pmHandler.Update)
				paymentMethods.DELETE("/:id", middleware.RequireAnyPermission("payment_method:manage"), pmHandler.Delete)
				paymentMethods.PATCH("/:id/toggle", middleware.RequireAnyPermission("payment_method:manage"), pmHandler.ToggleActive)
			}

			// 17. Additional Charges & Taxes Master Data
			charges := protected.Group("/charges")
			{
				charges.GET("", middleware.RequireAnyPermission("charge:view", "charge:manage", "pos:view", "pos:access", "discount:view"), chargeHandler.GetAll)
				charges.GET("/:id", middleware.RequireAnyPermission("charge:view", "charge:manage"), chargeHandler.GetByID)
				charges.POST("", middleware.RequireAnyPermission("charge:manage", "discount:manage"), chargeHandler.Create)
				charges.PUT("/:id", middleware.RequireAnyPermission("charge:manage", "discount:manage"), chargeHandler.Update)
				charges.DELETE("/:id", middleware.RequireAnyPermission("charge:manage", "discount:manage"), chargeHandler.Delete)
				charges.PATCH("/:id/toggle", middleware.RequireAnyPermission("charge:manage", "discount:manage"), chargeHandler.ToggleActive)
			}
		}
	}

	return r
}

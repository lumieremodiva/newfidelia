-- ============================================================================
-- FIDELIA POS - INITIAL DATABASE SCHEMA MIGRATION
-- Compatible with PostgreSQL 14+
-- ============================================================================

-- EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. RBAC & USER MANAGEMENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    module VARCHAR(50) NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(50) UNIQUE NOT NULL,
    slug VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    is_system BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id UUID REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS employees (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nik VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    email VARCHAR(100),
    job_title VARCHAR(50) NOT NULL, -- e.g., 'Senior Stylist', 'Capster', 'Cashier', 'Manager'
    base_salary NUMERIC(15, 2) DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    joined_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID UNIQUE REFERENCES employees(id) ON DELETE SET NULL,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

-- ============================================================================
-- 2. ATTENDANCE & DAY OFF MANAGEMENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS employee_day_offs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    off_date DATE NOT NULL,
    reason VARCHAR(100) DEFAULT 'SCHEDULED_DAY_OFF', -- 'SCHEDULED_DAY_OFF', 'ANNUAL_LEAVE', 'SICK_LEAVE'
    approved_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_emp_off_date UNIQUE (employee_id, off_date)
);

CREATE TABLE IF NOT EXISTS attendances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    clock_in_at TIMESTAMP WITH TIME ZONE,
    clock_in_photo_url TEXT,
    clock_in_notes TEXT,
    clock_out_at TIMESTAMP WITH TIME ZONE,
    clock_out_photo_url TEXT,
    clock_out_notes TEXT,
    work_duration_minutes INTEGER DEFAULT 0,
    status VARCHAR(30) DEFAULT 'PRESENT', -- 'PRESENT', 'LATE', 'EARLY_LEAVE', 'OFF', 'ALPHA'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    -- Soft delete (gorm.DeletedField); required by the partial index below.
    deleted_at TIMESTAMP WITH TIME ZONE
);
-- Uniqueness only among live rows: after a record is soft-deleted the employee
-- must be able to clock in again the same day. (ensurePartialUniqueIndexes in
-- internal/database drops the legacy full constraint on existing databases.)
-- DROP INDEX cannot remove a CONSTRAINT-backed index, so use ALTER TABLE first.
ALTER TABLE attendances DROP CONSTRAINT IF EXISTS unique_emp_attendance_date;
DROP INDEX IF EXISTS unique_emp_attendance_date;
CREATE UNIQUE INDEX IF NOT EXISTS ux_attendance_employee_date_active
    ON attendances (employee_id, attendance_date)
    WHERE deleted_at IS NULL;

-- ============================================================================
-- 3. MEMBERSHIP & CUSTOMERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS membership_tiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(50) UNIQUE NOT NULL, -- Bronze, Silver, Gold, Platinum
    min_spend NUMERIC(15, 2) DEFAULT 0,
    discount_percentage NUMERIC(5, 2) DEFAULT 0,
    point_multiplier NUMERIC(5, 2) DEFAULT 1.0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    email VARCHAR(100),
    membership_tier_id UUID REFERENCES membership_tiers(id),
    deposit_balance NUMERIC(15, 2) DEFAULT 0,
    total_points INTEGER DEFAULT 0,
    total_spend NUMERIC(15, 2) DEFAULT 0,
    notes TEXT, -- Formula cat rambut, preferensi, alergi
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 4. PRODUCTS, SERVICES, & RECIPES (BOM)
-- ============================================================================
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sku VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL, -- 'RETAIL' (dijual langsung), 'BACKBAR' (bahan baku)
    unit VARCHAR(30) NOT NULL,     -- 'pcs', 'bottle', 'gram', 'ml'
    cost_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    sell_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    stock_qty NUMERIC(15, 2) NOT NULL DEFAULT 0,
    min_stock_alert NUMERIC(15, 2) DEFAULT 5,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS services (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL, -- 'HAIRCUT', 'COLORING', 'SPA', 'TREATMENT'
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    commission_type VARCHAR(20) DEFAULT 'PERCENT', -- 'PERCENT', 'FIXED'
    commission_value NUMERIC(15, 2) DEFAULT 0,    -- e.g., 20.00 (%) or 25000 (Rp)
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS service_recipes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity_used NUMERIC(10, 2) NOT NULL, -- e.g., 50.00 (gram/ml/pcs)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_service_ingredient UNIQUE (service_id, product_id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    movement_type VARCHAR(30) NOT NULL, -- 'PURCHASE_IN', 'SERVICE_USAGE_OUT', 'RETAIL_SALE_OUT', 'ADJUSTMENT', 'RETURN'
    reference_id UUID,                 -- ID transaksi / ID service
    quantity NUMERIC(15, 2) NOT NULL,  -- Positif (masuk) / Negatif (keluar)
    cost_at_time NUMERIC(15, 2) NOT NULL,
    remaining_stock NUMERIC(15, 2) NOT NULL,
    notes TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 5. DYNAMIC DISCOUNT ENGINE
-- ============================================================================
CREATE TABLE IF NOT EXISTS discount_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    scope VARCHAR(30) NOT NULL, -- 'ALL_ITEMS', 'SPECIFIC_ITEMS', 'TOTAL_BILL'
    discount_type VARCHAR(20) NOT NULL, -- 'PERCENT', 'FIXED_AMOUNT'
    discount_value NUMERIC(15, 2) NOT NULL,
    min_order_amount NUMERIC(15, 2) DEFAULT 0,
    max_discount_amount NUMERIC(15, 2), -- Cap maksimal diskon jika persentase
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    applicable_days VARCHAR(50), -- Comma-separated: '1,2,3,4,5' (Senin-Jumat)
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS discount_rule_items (
    discount_rule_id UUID REFERENCES discount_rules(id) ON DELETE CASCADE,
    item_type VARCHAR(20) NOT NULL, -- 'SERVICE', 'PRODUCT'
    item_id UUID NOT NULL,
    PRIMARY KEY (discount_rule_id, item_type, item_id)
);

CREATE TABLE IF NOT EXISTS discount_rule_tiers (
    discount_rule_id UUID REFERENCES discount_rules(id) ON DELETE CASCADE,
    membership_tier_id UUID REFERENCES membership_tiers(id) ON DELETE CASCADE,
    PRIMARY KEY (discount_rule_id, membership_tier_id)
);

-- ============================================================================
-- 6. APPOINTMENTS & BOOKING
-- ============================================================================
CREATE TABLE IF NOT EXISTS appointments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    stylist_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(30) DEFAULT 'PENDING', -- 'PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 7. POS TRANSACTIONS & COMMISSIONS (SINGLE PAYMENT)
-- ============================================================================
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_no VARCHAR(50) UNIQUE NOT NULL,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    cashier_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0,
    discount_total NUMERIC(15, 2) NOT NULL DEFAULT 0,
    discount_rule_id UUID REFERENCES discount_rules(id),
    tax_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    payment_method VARCHAR(30) NOT NULL, -- 'CASH', 'QRIS', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'DEPOSIT'
    payment_status VARCHAR(30) DEFAULT 'PAID', -- 'PAID', 'VOID', 'REFUNDED'
    cash_received NUMERIC(15, 2) DEFAULT 0,
    change_given NUMERIC(15, 2) DEFAULT 0,
    payment_reference VARCHAR(100), -- No approval EDC / Ref ID QRIS
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transaction_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    item_type VARCHAR(20) NOT NULL, -- 'SERVICE', 'PRODUCT'
    service_id UUID REFERENCES services(id),
    product_id UUID REFERENCES products(id),
    name VARCHAR(150) NOT NULL,
    base_price NUMERIC(15, 2) NOT NULL,
    discount_amount NUMERIC(15, 2) DEFAULT 0,
    final_price NUMERIC(15, 2) NOT NULL,
    qty INTEGER NOT NULL DEFAULT 1,
    subtotal NUMERIC(15, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS transaction_item_staff (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transaction_item_id UUID NOT NULL REFERENCES transaction_items(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    role_type VARCHAR(30) NOT NULL, -- 'PRIMARY_STYLIST', 'ASSISTANT'
    commission_split_percent NUMERIC(5, 2) NOT NULL DEFAULT 100.0, -- e.g., 70% stylist, 30% asisten
    commission_earned NUMERIC(15, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS commissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    transaction_item_id UUID NOT NULL REFERENCES transaction_items(id) ON DELETE CASCADE,
    amount NUMERIC(15, 2) NOT NULL,
    earned_date DATE NOT NULL,
    is_paid BOOLEAN DEFAULT FALSE,
    payroll_record_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 8. DYNAMIC PAYROLL & SALARY COMPONENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS payroll_components (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL, -- e.g., 'Tunjangan Makan', 'Kasbon / Hutang', 'Bonus Kerajinan'
    type VARCHAR(20) NOT NULL,  -- 'EARNING', 'DEDUCTION'
    is_recurring BOOLEAN DEFAULT FALSE,
    default_amount NUMERIC(15, 2) DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payroll_periods (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    period_name VARCHAR(100) NOT NULL, -- e.g., 'Gaji Periode Agustus 2026'
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_closed BOOLEAN DEFAULT FALSE,
    processed_at TIMESTAMP WITH TIME ZONE,
    processed_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payroll_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payroll_period_id UUID NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    base_salary NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_commission NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_earnings NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_deductions NUMERIC(15, 2) NOT NULL DEFAULT 0,
    net_salary NUMERIC(15, 2) NOT NULL DEFAULT 0, -- (Base + Commission + Earnings) - Deductions
    status VARCHAR(30) DEFAULT 'DRAFT',           -- 'DRAFT', 'APPROVED', 'PAID'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_emp_payroll_period UNIQUE (payroll_period_id, employee_id)
);

CREATE TABLE IF NOT EXISTS payroll_record_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payroll_record_id UUID NOT NULL REFERENCES payroll_records(id) ON DELETE CASCADE,
    component_id UUID REFERENCES payroll_components(id),
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL, -- 'EARNING', 'DEDUCTION'
    amount NUMERIC(15, 2) NOT NULL,
    notes TEXT
);

-- ============================================================================
-- INDEXES FOR PERFORMANCE OPTIMIZATION
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_attendances_emp_date ON attendances(employee_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice ON transactions(invoice_no);
CREATE INDEX IF NOT EXISTS idx_commissions_emp_date ON commissions(employee_id, earned_date);
CREATE INDEX IF NOT EXISTS idx_commissions_is_paid ON commissions(is_paid);
CREATE INDEX IF NOT EXISTS idx_appointments_stylist_time ON appointments(stylist_id, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_stock_movements_prod ON stock_movements(product_id);

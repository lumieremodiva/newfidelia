import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/layout/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

// Pages
import LoginPage from './pages/auth/LoginPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import POSCashierPage from './pages/pos/POSCashierPage';
import TransactionHistoryPage from './pages/pos/TransactionHistoryPage';
import TransactionDetailPage from './pages/pos/TransactionDetailPage';
import ClosingShiftPage from './pages/pos/ClosingShiftPage';
import TransactionReportPage from './pages/reports/TransactionReportPage';
import CommissionReportPage from './pages/reports/CommissionReportPage';
import ExpensesPage from './pages/expenses/ExpensesPage';
import AttendancePage from './pages/attendance/AttendancePage';
import StylistPortalPage from './pages/stylist/StylistPortalPage';
import ServicesPage from './pages/services/ServicesPage';
import CategoriesPage from './pages/services/CategoriesPage';
import ProductsPage from './pages/services/ProductsPage';
import UnitsPage from './pages/services/UnitsPage';
import InventoryPage from './pages/inventory/InventoryPage';
import DiscountsPage from './pages/discounts/DiscountsPage';
import PayrollPeriodsPage from './pages/payroll/PayrollPeriodsPage';
import PayrollSalaryStructurePage from './pages/payroll/PayrollSalaryStructurePage';
import PayrollComponentsPage from './pages/payroll/PayrollComponentsPage';
import PayrollFormulaBuilderPage from './pages/payroll/PayrollFormulaBuilderPage';
import MyPayslipsPage from './pages/payroll/MyPayslipsPage';
import { useAuth } from './hooks/useAuth';
import AppointmentsPage from './pages/appointments/AppointmentsPage';
import CustomersPage from './pages/customers/CustomersPage';
import PaymentMethodsPage from './pages/payments/PaymentMethodsPage';
import ChargesPage from './pages/charges/ChargesPage';

// User & Access Management Pages
import UsersPage from './pages/access/UsersPage';
import RolesPage from './pages/access/RolesPage';
import AccessMatrixPage from './pages/access/AccessMatrixPage';
import PositionsPage from './pages/access/PositionsPage';

const PayrollRouteWrapper: React.FC = () => {
  const { hasAnyPermission } = useAuth();
  // The admin payroll screens need the module-level view/create/update rights. A staff account
  // only holds payroll:view_own and must land on its own payslip list instead.
  if (hasAnyPermission(['payroll:view', 'payroll:create', 'payroll:update', 'payroll:manage'])) {
    return <PayrollPeriodsPage />;
  }
  return <MyPayslipsPage />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public Login Route */}
          <Route path="/login" element={<LoginPage />} />

          {/* Protected Routes Layout */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            
            <Route
              path="/pos"
              element={
                <ProtectedRoute requiredPermission={['pos:view', 'pos:checkout', 'pos:access']}>
                  <POSCashierPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/pos/history"
              element={
                <ProtectedRoute requiredPermission={['pos:history', 'pos:view', 'pos:access']}>
                  <TransactionHistoryPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/pos/history/:id"
              element={
                <ProtectedRoute requiredPermission={['pos:history', 'pos:view', 'pos:access', 'report:view']}>
                  <TransactionDetailPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/pos/closing"
              element={
                <ProtectedRoute
                  requiredPermission={['pos:history', 'pos:view', 'pos:access', 'report:view']}
                >
                  <ClosingShiftPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/laporan/omset"
              element={
                <ProtectedRoute requiredPermission="report:view">
                  <TransactionReportPage key="current" source="current" />
                </ProtectedRoute>
              }
            />

            <Route
              path="/laporan/2022-2026"
              element={
                <ProtectedRoute requiredPermission="report:view">
                  <TransactionReportPage key="pending" source="pending" />
                </ProtectedRoute>
              }
            />

            <Route
              path="/laporan/2014-2022"
              element={
                <ProtectedRoute requiredPermission="report:view">
                  <TransactionReportPage key="archive" source="archive" />
                </ProtectedRoute>
              }
            />
            <Route path="/laporan-2014-2022" element={<Navigate to="/laporan/2014-2022" replace />} />

            <Route
              path="/pengeluaran"
              element={
                <ProtectedRoute requiredPermission="cash:manage">
                  <ExpensesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/attendance"
              element={
                <ProtectedRoute
                  requiredPermission={[
                    'attendance:view',
                    'attendance:clock',
                    'attendance:view_own',
                    'attendance:manage',
                  ]}
                >
                  <AttendancePage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/komisi-saya"
              element={
                // "Komisi Saya": data pribadi tiap akun (komisi, absensi, slip gaji).
                // Admin boleh membuka, tetapi server hanya mengembalikan data milik akun
                // yang sedang login (tidak ada cara melihat data user lain).
                <ProtectedRoute
                  requiredPermission={['commission:view_own', 'attendance:view_own', 'attendance:clock', 'payroll:view_own']}
                >
                  <StylistPortalPage />
                </ProtectedRoute>
              }
            />
            {/* Redirect dari path lama supaya bookmark/link lama tetap jalan */}
            <Route path="/stylist-portal" element={<Navigate to="/komisi-saya" replace />} />

            <Route
              path="/appointments"
              element={
                <ProtectedRoute
                  requiredPermission={[
                    'appointment:view',
                    'appointment:view_own',
                    'appointment:create',
                    'appointment:manage',
                  ]}
                >
                  <AppointmentsPage />
                </ProtectedRoute>
              }
            />

            {/* Layanan & Produk Dropdown Routes */}
            <Route
              path="/services/categories"
              element={
                <ProtectedRoute requiredPermission={['service:view', 'unit:view', 'category:view']}>
                  <CategoriesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/services"
              element={
                <ProtectedRoute requiredPermission={['service:view', 'unit:view', 'category:view']}>
                  <ServicesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/services/list"
              element={
                <ProtectedRoute requiredPermission={['service:view', 'unit:view', 'category:view']}>
                  <ServicesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/services/products"
              element={
                <ProtectedRoute requiredPermission={['product:view', 'product:create', 'product:update', 'product:delete']}>
                  <ProductsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/products"
              element={
                <ProtectedRoute requiredPermission={['product:view', 'product:create', 'product:update', 'product:delete']}>
                  <ProductsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/services/units"
              element={
                <ProtectedRoute requiredPermission={['service:view', 'unit:view', 'category:view']}>
                  <UnitsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/units"
              element={
                <ProtectedRoute requiredPermission={['service:view', 'unit:view', 'category:view']}>
                  <UnitsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/inventory"
              element={
                <ProtectedRoute requiredPermission={['inventory:view', 'inventory:create', 'inventory:update']}>
                  <InventoryPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/discounts"
              element={
                <ProtectedRoute requiredPermission={['discount:view', 'discount:create', 'discount:update']}>
                  <DiscountsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/charges"
              element={
                <ProtectedRoute
                  requiredPermission={['charge:view', 'charge:manage', 'discount:view']}
                >
                  <ChargesPage />
                </ProtectedRoute>
              }
            />

            <Route path="/laporan-komisi" element={
              <ProtectedRoute requiredPermission={['commission:view', 'commission:manage']}>
                <CommissionReportPage key="monthly-commission" />
              </ProtectedRoute>
            } />

            <Route path="/laporan-komisi/:employeeId" element={
              <ProtectedRoute requiredPermission={['commission:view', 'commission:manage']}>
                <CommissionReportPage key="employee-commission" />
              </ProtectedRoute>
            } />

            {/* Payroll & Komisi Routes */}
            <Route
              path="/payroll"
              element={
                <ProtectedRoute>
                  <PayrollRouteWrapper />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payroll/my-slips"
              element={
                <ProtectedRoute>
                  <MyPayslipsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payroll/periods"
              element={
                <ProtectedRoute requiredPermission={['payroll:view', 'payroll:create', 'payroll:update', 'payroll:manage']}>
                  <PayrollPeriodsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payroll/structure"
              element={
                <ProtectedRoute requiredPermission={['payroll:view', 'payroll:create', 'payroll:update', 'payroll:manage']}>
                  <PayrollSalaryStructurePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payroll/components"
              element={
                <ProtectedRoute requiredPermission={['payroll:view', 'payroll:create', 'payroll:update', 'payroll:manage']}>
                  <PayrollComponentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payroll/formulas"
              element={
                <ProtectedRoute requiredPermission={['payroll:view', 'payroll:create', 'payroll:update', 'payroll:manage']}>
                  <PayrollFormulaBuilderPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/customers"
              element={
                <ProtectedRoute requiredPermission={['customer:view', 'customer:create', 'customer:update', 'customer:delete']}>
                  <CustomersPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/payment-methods"
              element={
                <ProtectedRoute
                  requiredPermission={[
                    'payment_method:view',
                    'payment_method:manage',
                    'pos:view',
                    'pos:access',
                  ]}
                >
                  <PaymentMethodsPage />
                </ProtectedRoute>
              }
            />

            {/* User & Access Management Dropdown Routes */}
            <Route
              path="/access/users"
              element={
                <ProtectedRoute requiredPermission={['user:view', 'user:create', 'user:update', 'user:delete']}>
                  <UsersPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/access/roles"
              element={
                <ProtectedRoute requiredPermission={['role:view', 'matrix:view', 'matrix:update', 'rbac:manage']}>
                  <RolesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/access/matrix"
              element={
                <ProtectedRoute requiredPermission={['role:view', 'matrix:view', 'matrix:update', 'rbac:manage']}>
                  <AccessMatrixPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/access/positions"
              element={
                <ProtectedRoute requiredPermission={['role:view', 'matrix:view', 'matrix:update', 'rbac:manage']}>
                  <PositionsPage />
                </ProtectedRoute>
              }
            />

            {/* Backwards Compatibility / Shortcuts */}
            <Route path="/rbac" element={<Navigate to="/access/users" replace />} />
            <Route path="/users" element={<Navigate to="/access/users" replace />} />
            <Route path="/roles" element={<Navigate to="/access/roles" replace />} />
            <Route path="/positions" element={<Navigate to="/access/positions" replace />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
};

export default App;

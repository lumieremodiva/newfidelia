import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { posService } from '../../services/posService';
import { attendanceService } from '../../services/attendanceService';
import { inventoryService } from '../../services/inventoryService';
import { appointmentService } from '../../services/appointmentService';
import { commissionService } from '../../services/payrollService';
import { rbacService } from '../../services/rbacService';
import { verseService } from '../../services/verseService';
import { SHOW_APPOINTMENTS } from '../../config/features';
import { useCartStore } from '../../store/useCartStore';
import {
  Transaction,
  Attendance,
  Product,
  Appointment,
  Commission,
  StylistCommissionSummary,
  Employee,
} from '../../types';
import {
  TrendingUp,
  CreditCard,
  UserCheck,
  AlertTriangle,
  Store,
  History,
  Calendar,
  ChevronRight,
  ArrowUpRight,
  Eye,
  DollarSign,
  Clock,
  Sparkles,
  Scissors,
  Filter,
  Printer,
  FileText,
  User,
  Coins,
  Receipt
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import ReceiptModal from '../../components/pos/ReceiptModal';
import { DateRangePicker, DateRange } from '../../components/ui/DateRangePicker';

type DatePreset = 'TODAY' | 'CUSTOM';

export const DashboardPage: React.FC = () => {
  const { user, hasPermission, hasAnyPermission } = useAuth();
  const navigate = useNavigate();

  // Management Permissions
  const canViewRevenue = hasPermission('report:view');
  const canViewTransactions = hasPermission('pos:history') || hasPermission('pos:view');
  const canViewStaffAttendance = hasPermission('attendance:view');
  const canViewInventoryAlerts = hasPermission('inventory:view') || hasPermission('product:view');
  const isManagement = canViewRevenue || canViewTransactions || canViewStaffAttendance || canViewInventoryAlerts;

  // Employee Permissions
  const canViewOwnAttendance = hasPermission('attendance:view_own') || hasPermission('attendance:clock');
  const canViewOwnCommission = hasPermission('commission:view_own');
  const canViewOwnAppointments = hasPermission('appointment:view_own');

  // Management Data states
  const { tabs } = useCartStore();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<Product[]>([]);

  // Employee Data states
  const [myAttendances, setMyAttendances] = useState<Attendance[]>([]);
  const [myAppointments, setMyAppointments] = useState<Appointment[]>([]);

  // Employee Commission Date Range state (defaults to today)
  const getTodayStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getTxDateStr = (dateStr?: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const [dateRange, setDateRange] = useState<DateRange>({
    startDate: getTodayStr(),
    endDate: getTodayStr(),
  });

  const [myCommissions, setMyCommissions] = useState<Commission[]>([]);
  const [myCommissionSummary, setMyCommissionSummary] = useState<StylistCommissionSummary | null>(null);
  const [isCommLoading, setIsCommLoading] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [dailyVerse, setDailyVerse] = useState<string>('');
  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');

  // Live Realtime Clock
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('id-ID', {
          timeZone: 'Asia/Jakarta',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }) + ' WIB'
      );
      setCurrentDate(
        now.toLocaleDateString('id-ID', {
          timeZone: 'Asia/Jakarta',
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      );
    };

    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Modal Struk & Detail Transaksi
  const [selectedTxForReceipt, setSelectedTxForReceipt] = useState<Transaction | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState<boolean>(false);
  const [selectedTxForDetail, setSelectedTxForDetail] = useState<Transaction | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);

  // Management Transaction Date Range (defaults to today)
  const [txDateRange, setTxDateRange] = useState<DateRange>({
    startDate: getTodayStr(),
    endDate: getTodayStr(),
  });

  // Fetch Employee commissions whenever dateRange changes
  useEffect(() => {
    if (!isManagement || canViewOwnCommission) {
      const fetchCommissions = async () => {
        setIsCommLoading(true);
        try {
          const [comms, summary] = await Promise.all([
            commissionService.getMyHistory(dateRange.startDate, dateRange.endDate),
            commissionService.getMySummary(dateRange.startDate, dateRange.endDate),
          ]);
          setMyCommissions(comms);
          setMyCommissionSummary(summary);
        } catch (err) {
          console.error('Failed to load employee commissions:', err);
        } finally {
          setIsCommLoading(false);
        }
      };
      fetchCommissions();
    }
  }, [dateRange, isManagement, canViewOwnCommission]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const promises: Promise<any>[] = [];

        // Fetch management data only if permitted
        if (canViewTransactions || canViewRevenue) {
          promises.push(
            posService.getTransactions().then(setTransactions).catch(() => setTransactions([]))
          );
        }
        if (canViewStaffAttendance || isManagement) {
          promises.push(
            attendanceService.getAllAttendances().then(setAttendances).catch(() => setAttendances([]))
          );
          promises.push(
            rbacService.getEmployees().then(setEmployees).catch(() => setEmployees([]))
          );
        }
        if (canViewInventoryAlerts) {
          promises.push(
            inventoryService
              .getProducts()
              .then((prodList) => setLowStockProducts(prodList.filter((p) => p.stock_qty <= p.min_stock_alert)))
              .catch(() => setLowStockProducts([]))
          );
        }

        // Fetch employee attendance & appointments
        if (!isManagement || canViewOwnAttendance) {
          promises.push(
            attendanceService.getMyHistory().then(setMyAttendances).catch(() => setMyAttendances([]))
          );
        }
        if (SHOW_APPOINTMENTS && (!isManagement || canViewOwnAppointments)) {
          promises.push(
            appointmentService.getMySchedule().then(setMyAppointments).catch(() => setMyAppointments([]))
          );
        }



        // Fetch Verse of the Day (1x per day, cached in database)
        promises.push(
          verseService.getTodayVerse().then(setDailyVerse).catch(() => {})
        );

        await Promise.all(promises);
      } catch (err) {
        console.error('Dashboard load error:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [
    canViewRevenue,
    canViewTransactions,
    canViewStaffAttendance,
    canViewInventoryAlerts,
    canViewOwnAttendance,
    canViewOwnAppointments,
    isManagement,
  ]);

  // Real-time Staff Status based on active POS tabs (assigned stylist/assistant not yet checked out)
  const staffStatusMap = useMemo(() => {
    const busyMap = new Map<string, { serviceName: string; customerName: string; tabName: string; roleType: string }>();

    tabs.forEach((tab) => {
      const customerLabel = tab.selectedCustomer?.name || tab.guestCustomer?.name || tab.name;
      tab.items.forEach((item) => {
        if (item.item_type === 'SERVICE' && item.staff_assignments) {
          item.staff_assignments.forEach((staff) => {
            if (staff.employee_id) {
              busyMap.set(staff.employee_id, {
                serviceName: item.name,
                customerName: customerLabel,
                tabName: tab.name,
                roleType: staff.role_type === 'PRIMARY_STYLIST' ? 'Stylist Utama' : 'Asisten',
              });
            }
          });
        }
      });
    });

    return busyMap;
  }, [tabs]);

  const employeeAvailabilityList = useMemo(() => {
    return employees
      .filter((emp) => emp.is_active)
      .map((emp) => {
        const busyInfo = staffStatusMap.get(emp.id);
        const attendance = attendances.find((a) => a.employee_id === emp.id);
        const isClockedIn = attendance && (attendance.status === 'PRESENT' || attendance.status === 'LATE');

        let status: 'BUSY' | 'AVAILABLE' | 'OFF' = 'OFF';
        if (busyInfo) {
          status = 'BUSY';
        } else if (isClockedIn) {
          status = 'AVAILABLE';
        } else {
          status = 'OFF';
        }

        return {
          employee: emp,
          status,
          busyInfo,
          attendance,
        };
      });
  }, [employees, staffStatusMap, attendances]);

  const availableCount = employeeAvailabilityList.filter((e) => e.status === 'AVAILABLE').length;
  const busyCount = employeeAvailabilityList.filter((e) => e.status === 'BUSY').length;
  const offCount = employeeAvailabilityList.filter((e) => e.status === 'OFF').length;

  // Check if selected transaction date range is today
  const isDateRangeToday = txDateRange.startDate === getTodayStr() && txDateRange.endDate === getTodayStr();

  // Filter management transactions based on txDateRange (default today)
  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (!tx.created_at) return true;
      const txDateStr = getTxDateStr(tx.created_at);
      return txDateStr >= txDateRange.startDate && txDateStr <= txDateRange.endDate;
    });
  }, [transactions, txDateRange]);

  // Brutto Periode Terpilih: Total penjualan kotor sebelum diskon apapun (Gross Sales)
  const periodBrutto = useMemo(() => {
    return filteredTransactions
      .filter((t) => t.payment_status === 'PAID')
      .reduce((sum, t) => {
        // Calculate raw gross price from items base_price if available, otherwise subtotal + discount
        if (t.items && t.items.length > 0) {
          const itemsGross = t.items.reduce((iSum, it) => iSum + (it.base_price * (it.qty || 1)), 0);
          return sum + itemsGross;
        }
        return sum + (t.subtotal + (t.discount_total || 0));
      }, 0);
  }, [filteredTransactions]);

  // Omzet / Netto Periode Terpilih: Total penerimaan bersih yang masuk ke salon setelah dikurangi deduction potongan payment method
  const periodNetto = useMemo(() => {
    return filteredTransactions
      .filter((t) => t.payment_status === 'PAID')
      .reduce((sum, t) => {
        const netAfterMdr = t.net_amount !== undefined && t.net_amount !== null 
          ? t.net_amount 
          : (t.total_amount - (t.charge_amount || 0));
        return sum + netAfterMdr;
      }, 0);
  }, [filteredTransactions]);

  const presentCount = attendances.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;

  const todayAttendance = myAttendances.find((a) => {
    const attDate = new Date(a.attendance_date).toDateString();
    const today = new Date().toDateString();
    return attDate === today;
  });

  const periodCommissionTotal = useMemo(() => {
    return myCommissions.reduce((sum, c) => sum + c.amount, 0);
  }, [myCommissions]);

  const periodUnpaidCommission = useMemo(() => {
    return myCommissions.filter((c) => !c.is_paid).reduce((sum, c) => sum + c.amount, 0);
  }, [myCommissions]);

  const periodPaidCommission = useMemo(() => {
    return myCommissions.filter((c) => c.is_paid).reduce((sum, c) => sum + c.amount, 0);
  }, [myCommissions]);

  const handleOpenReceipt = (tx: Transaction) => {
    setSelectedTxForReceipt(tx);
    setIsReceiptModalOpen(true);
  };

  const handleOpenDetail = (tx: Transaction) => {
    setSelectedTxForDetail(tx);
    setIsDetailModalOpen(true);
  };

  const getJakartaGreeting = (): string => {
    try {
      const formatter = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: 'numeric',
        hour12: false,
      });
      const hour = parseInt(formatter.format(new Date()), 10);
      if (hour >= 5 && hour < 11) {
        return 'Selamat Pagi';
      } else if (hour >= 11 && hour < 15) {
        return 'Selamat Siang';
      } else if (hour >= 15 && hour < 19) {
        return 'Selamat Petang';
      } else {
        return 'Selamat Malam';
      }
    } catch {
      return 'Selamat Datang';
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="relative flex flex-col items-start justify-between gap-5 overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-5 text-white shadow-xl sm:rounded-3xl sm:p-8 lg:flex-row lg:items-center lg:gap-6">
        <div className="space-y-3 relative z-10 flex-1 min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-md rounded-xl text-slate-200 text-xs font-medium border border-white/15">
            <Clock className="w-3.5 h-3.5 text-brand-300 shrink-0" />
            <span>{currentDate || 'Hari ini'}</span>
            <span className="text-white/40">•</span>
            <span className="font-mono font-bold text-white tracking-wide">{currentTime || '--:--:-- WIB'}</span>
          </div>

          <h1 className="break-words text-xl font-extrabold tracking-tight sm:text-3xl">
            {getJakartaGreeting()}, {user?.employee?.name || user?.username}!
          </h1>
          <p className="text-sm text-slate-300 italic leading-relaxed break-words pr-2">
            {dailyVerse
              ? `"${dailyVerse}"`
              : isManagement
              ? 'Sistem Fidelia POS siap digunakan. Pantau performa salon, transaksi kasir, dan operasional staf secara realtime.'
              : 'Pantau daftar layanan yang telah Anda kerjakan, komisi harian, jadwal janji temu, dan riwayat absensi Anda.'}
          </p>

        </div>

        <div className="relative z-10 flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
          {hasAnyPermission(['pos:view', 'pos:checkout', 'pos:access']) && (
            <Button
              variant="primary"
              size="lg"
              leftIcon={<Store className="w-5 h-5 shrink-0" />}
              onClick={() => navigate('/pos')}
              className="w-full whitespace-nowrap font-bold shadow-lg shadow-brand-600/30 sm:w-auto"
            >
              Buka POS Kasir
            </Button>
          )}

          {hasAnyPermission(['pos:history', 'pos:view', 'pos:access']) && (
            <Button
              variant="outline"
              size="lg"
              leftIcon={<History className="w-5 h-5 text-brand-400 shrink-0" />}
              onClick={() => navigate('/pos/history')}
              className="w-full whitespace-nowrap border-white/20 bg-white/10 text-white hover:bg-white/20 sm:w-auto"
            >
              History Transaksi
            </Button>
          )}

          {!isManagement && (
            <Button
              variant="primary"
              size="lg"
              leftIcon={<Sparkles className="w-5 h-5 shrink-0" />}
              onClick={() => navigate('/komisi-saya')}
              className="w-full whitespace-nowrap font-bold shadow-lg shadow-brand-600/30 sm:w-auto"
            >
              Portal Staf & Komisi
            </Button>
          )}
        </div>

        {/* Glow */}
        <div className="absolute right-0 top-0 w-80 h-80 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* KPI Metric Cards */}
      {isManagement ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Omzet (Netto) */}
          {canViewRevenue && (
            <Card className="p-5 flex items-center justify-between border-slate-200/80 hover:shadow-md transition-shadow">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  {isDateRangeToday ? 'Omzet Hari Ini' : 'Omzet Periode Terpilih'}
                </p>
                <h3 className="text-2xl font-black text-slate-900 font-mono mt-1">
                  Rp {periodNetto.toLocaleString('id-ID')}
                </h3>
                <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1">
                  <ArrowUpRight className="w-3.5 h-3.5" /> Penerimaan Bersih
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
                <TrendingUp className="w-6 h-6" />
              </div>
            </Card>
          )}

          {/* Brutto (Gross Sales) */}
          {canViewRevenue && (
            <Card className="p-5 flex items-center justify-between border-slate-200/80 hover:shadow-md transition-shadow">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  {isDateRangeToday ? 'Brutto Hari Ini' : 'Brutto Periode Terpilih'}
                </p>
                <h3 className="text-2xl font-black text-slate-900 font-mono mt-1">
                  Rp {periodBrutto.toLocaleString('id-ID')}
                </h3>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Sebelum diskon & potongan
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Coins className="w-6 h-6" />
              </div>
            </Card>
          )}

          {/* Staf Hadir Hari Ini (Only if canViewStaffAttendance) */}
          {canViewStaffAttendance && (
            <Card className="p-5 flex items-center justify-between border-slate-200/80 hover:shadow-md transition-shadow">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Staf Masuk (Clock-In)</p>
                <h3 className="text-2xl font-black text-slate-900 font-mono mt-1">
                  {presentCount} / {attendances.length}
                </h3>
                <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">
                  {attendances.filter((a) => a.status === 'PRESENT').length} Tepat Waktu
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <UserCheck className="w-6 h-6" />
              </div>
            </Card>
          )}

          {/* Peringatan Stok Rendah (Only if canViewInventoryAlerts) */}
          {canViewInventoryAlerts && (
            <Card className="p-5 flex items-center justify-between border-slate-200/80 hover:shadow-md transition-shadow">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Peringatan Stok</p>
                <h3 className="text-2xl font-black text-slate-900 font-mono mt-1">
                  {lowStockProducts.length} Item
                </h3>
                <span className="text-[11px] text-amber-600 font-semibold mt-1 block">
                  Bahan baku & ritel menipis
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
            </Card>
          )}
        </div>
      ) : (
        /* Employee Personalized KPI Cards */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Status Kehadiran Hari Ini */}
          <Card className="p-5 flex items-center justify-between border-slate-200/80 hover:shadow-md transition-shadow">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Kehadiran Hari Ini</p>
              <div className="flex items-center gap-2 mt-1.5">
                <Badge
                  variant={
                    todayAttendance?.status === 'PRESENT'
                      ? 'success'
                      : todayAttendance?.status === 'LATE'
                      ? 'warning'
                      : 'danger'
                  }
                  size="md"
                >
                  {todayAttendance?.status || 'Belum Clock-In'}
                </Badge>
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">
                {todayAttendance?.clock_in_at
                  ? `Masuk: ${new Date(todayAttendance.clock_in_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`
                  : 'Silakan lakukan Clock-In'}
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Clock className="w-6 h-6" />
            </div>
          </Card>

          {/* Layanan Selesai */}
          <Card className="p-5 flex items-center justify-between border-slate-200/80 hover:shadow-md transition-shadow">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Total Layanan {dateRange.startDate === getTodayStr() && dateRange.endDate === getTodayStr() ? 'Hari Ini' : ''}
              </p>
              <h3 className="text-2xl font-black text-slate-900 font-mono mt-1">
                {myCommissions.length} Layanan
              </h3>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Treatment dikerjakan
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center">
              <Scissors className="w-6 h-6" />
            </div>
          </Card>

          {/* Total Komisi */}
          <Card className="p-5 flex items-center justify-between border-slate-200/80 hover:shadow-md transition-shadow">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Total Komisi {dateRange.startDate === getTodayStr() && dateRange.endDate === getTodayStr() ? 'Hari Ini' : ''}
              </p>
              <h3 className="text-2xl font-black text-emerald-600 font-mono mt-1">
                Rp {periodCommissionTotal.toLocaleString('id-ID')}
              </h3>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Dari {myCommissions.length} layanan selesai
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <DollarSign className="w-6 h-6" />
            </div>
          </Card>

          {/* Janji Temu Hari Ini — disembunyikan lewat feature flag */}
          {SHOW_APPOINTMENTS && (
          <Card className="p-5 flex items-center justify-between border-slate-200/80 hover:shadow-md transition-shadow">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Janji Temu Saya</p>
              <h3 className="text-2xl font-black text-slate-900 font-mono mt-1">
                {myAppointments.length} Booking
              </h3>
              <span className="text-[11px] text-sky-600 font-semibold mt-1 block">
                {myAppointments.filter((a) => a.status === 'CONFIRMED' || a.status === 'PENDING').length} Aktif / Menunggu
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Calendar className="w-6 h-6" />
            </div>
          </Card>
          )}
        </div>
      )}

      {/* Main Grid: Management vs Employee views */}
      {isManagement ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Transactions (2 Columns) - Only if permitted */}
          {canViewTransactions ? (
            <Card className={canViewStaffAttendance ? 'lg:col-span-2 overflow-visible relative z-20' : 'lg:col-span-3 overflow-visible relative z-20'}>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-visible relative">
                <div>
                  <div className="flex items-center gap-2.5">
                    <CardTitle>Transaksi Kasir</CardTitle>
                    <Badge variant="default" size="sm" className="font-bold text-slate-700 bg-slate-100 border border-slate-200">
                      Total: {filteredTransactions.length} Transaksi
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Riwayat penjualan dan pembayaran kasir ({filteredTransactions.filter(t => t.payment_status === 'PAID').length} lunas)
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <DateRangePicker
                    value={txDateRange}
                    onChange={(newRange) => setTxDateRange(newRange)}
                    align="right"
                  />
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>No. Invoice</TableHead>
                      <TableHead>Pelanggan</TableHead>
                      <TableHead>Metode</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-6 text-slate-500 text-xs">
                          Memuat data transaksi...
                        </TableCell>
                      </TableRow>
                    ) : filteredTransactions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-6 text-slate-400 text-xs">
                          Belum ada transaksi pada rentang tanggal ini.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredTransactions.slice(0, 10).map((tx) => (
                        <TableRow key={tx.id}>
                          {/* No. Invoice */}
                          <TableCell>
                            <span className="font-mono text-xs font-bold text-slate-900 block">
                              {tx.invoice_no}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {tx.created_at
                                ? new Date(tx.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                                : ''}
                            </span>
                          </TableCell>

                          {/* Customer */}
                          <TableCell className="text-xs font-medium text-slate-800">
                            {tx.customer_name || 'Guest / Non-Member'}
                          </TableCell>

                          {/* Payment Method */}
                          <TableCell>
                            <Badge variant="default" size="sm" className="font-semibold">
                              {tx.payment_method}
                            </Badge>
                          </TableCell>

                          {/* Total Amount */}
                          <TableCell className="font-mono font-bold text-xs text-slate-900">
                            Rp {tx.total_amount.toLocaleString('id-ID')}
                          </TableCell>

                          {/* Status */}
                          <TableCell>
                            <Badge variant={tx.payment_status === 'PAID' ? 'success' : 'danger'} size="sm">
                              {tx.payment_status}
                            </Badge>
                          </TableCell>

                          {/* Aksi: Cetak & Detail */}
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Eye className="w-3.5 h-3.5 text-slate-600" />}
                                onClick={() => handleOpenDetail(tx)}
                                className="text-xs py-1 px-2.5 border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold"
                                title="Lihat Detail Transaksi & Staf"
                              >
                                Detail
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                leftIcon={<Printer className="w-3.5 h-3.5" />}
                                onClick={() => handleOpenReceipt(tx)}
                                className="text-xs py-1 px-2.5 font-semibold shadow-xs"
                                title="Cetak Struk Thermal"
                              >
                                Cetak
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}

          {/* Live Employee Availability Board (1 Column) */}
          {canViewStaffAttendance || isManagement ? (
            <Card className={!canViewTransactions ? 'lg:col-span-3' : ''}>
              <CardHeader className="flex items-center justify-between pb-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <UserCheck className="w-4 h-4 text-brand-600" />
                    <span>Karyawan Available Saat Ini</span>
                  </CardTitle>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    <span className="text-emerald-600 font-bold">{availableCount} Tersedia</span> •{' '}
                    <span className="text-amber-600 font-bold">{busyCount} Melayani</span> •{' '}
                    <span className="text-slate-400 font-semibold">{offCount} Off</span>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  rightIcon={<ChevronRight className="w-4 h-4" />}
                  onClick={() => navigate('/attendance')}
                  className="text-xs font-semibold text-brand-600 px-2"
                >
                  Absensi
                </Button>
              </CardHeader>
              <CardContent className="p-4 space-y-2.5">
                {employeeAvailabilityList.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">Belum ada data karyawan.</p>
                ) : (
                  employeeAvailabilityList.map(({ employee, status, busyInfo, attendance }) => (
                    <div
                      key={employee.id}
                      className={`p-3 rounded-xl border transition-all text-xs flex items-center justify-between gap-2.5 ${
                        status === 'AVAILABLE'
                          ? 'bg-emerald-50/50 border-emerald-200/80 hover:bg-emerald-50'
                          : status === 'BUSY'
                          ? 'bg-amber-50/70 border-amber-300/80 shadow-xs'
                          : 'bg-slate-50/70 border-slate-200/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <div
                            className={`w-8 h-8 rounded-full font-bold flex items-center justify-center text-xs ${
                              status === 'AVAILABLE'
                                ? 'bg-emerald-200 text-emerald-900'
                                : status === 'BUSY'
                                ? 'bg-amber-200 text-amber-900 ring-2 ring-amber-400/40'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {employee.name?.slice(0, 2).toUpperCase() || 'ST'}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                              status === 'AVAILABLE'
                                ? 'bg-emerald-500'
                                : status === 'BUSY'
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                            }`}
                          />
                        </div>

                        <div className="min-w-0">
                          <h5 className="font-bold text-slate-900 truncate text-xs">{employee.name}</h5>
                          {status === 'BUSY' && busyInfo ? (
                            <p className="text-[10px] text-amber-800 font-medium truncate">
                              Melayani: <span className="font-bold">{busyInfo.serviceName}</span> ({busyInfo.tabName})
                            </p>
                          ) : status === 'AVAILABLE' ? (
                            <p className="text-[10px] text-emerald-700 font-medium">
                              Standby di Salon • Siap Melayani
                            </p>
                          ) : (
                            <p className="text-[10px] text-slate-400">
                              {attendance?.status === 'OFF' ? 'Hari Libur (Day-Off)' : 'Belum Masuk Hari Ini'}
                            </p>
                          )}
                        </div>
                      </div>

                      <Badge
                        variant={
                          status === 'AVAILABLE'
                            ? 'success'
                            : status === 'BUSY'
                            ? 'warning'
                            : 'default'
                        }
                        size="sm"
                        className="shrink-0 font-bold"
                      >
                        {status === 'AVAILABLE'
                          ? 'Tersedia'
                          : status === 'BUSY'
                          ? 'Sedang Melayani'
                          : 'Belum Masuk'}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : (
        /* Employee Specific Content Grid */
        <div className="space-y-6">
          {/* Section: List Layanan dengan Date Range Picker Popover di Kanan */}
          <Card className="overflow-visible border-slate-200 shadow-sm relative z-20">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-visible relative">
              <div>
                <CardTitle>List Layanan</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daftar pengerjaan layanan salon dan rincian komisi staf
                </p>
              </div>

              {/* Single Range Picker Popup di Kanan */}
              <DateRangePicker
                value={dateRange}
                onChange={(newRange) => setDateRange(newRange)}
                align="right"
              />
            </CardHeader>

            {/* Table: Waktu/Tanggal, No Invoice, Layanan, Nama Pelanggan, Komisi */}
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu / Tanggal</TableHead>
                    <TableHead>No. Invoice</TableHead>
                    <TableHead>Layanan</TableHead>
                    <TableHead>Nama Pelanggan</TableHead>
                    <TableHead className="text-right">Komisi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isCommLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-slate-500 text-xs">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                          <span>Memuat list layanan...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : myCommissions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-slate-400 text-xs">
                        {dateRange.startDate === getTodayStr() && dateRange.endDate === getTodayStr()
                          ? 'Belum ada layanan yang diselesaikan hari ini.'
                          : 'Tidak ada layanan pada rentang tanggal yang dipilih.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    myCommissions.map((comm) => {
                      const serviceName =
                        comm.service_name ||
                        comm.transaction_item?.name ||
                        comm.transaction_item?.service?.name ||
                        'Layanan Salon';
                      const invoiceNo =
                        comm.invoice_no ||
                        comm.transaction_item?.transaction?.invoice_no ||
                        '-';
                      const customerName =
                        comm.customer_name ||
                        comm.transaction_item?.transaction?.customer_name ||
                        'Guest / Non-Member';
                      const createdDate = comm.created_at ? new Date(comm.created_at) : new Date(comm.earned_date);

                      return (
                        <TableRow key={comm.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* 1. Waktu / Tanggal */}
                          <TableCell className="text-xs text-slate-700 font-mono">
                            <span className="font-semibold block text-slate-900">
                              {createdDate.toLocaleDateString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {comm.created_at
                                ? createdDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
                                : comm.earned_date}
                            </span>
                          </TableCell>

                          {/* 2. No. Invoice */}
                          <TableCell>
                            <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                              {invoiceNo}
                            </span>
                          </TableCell>

                          {/* 3. Layanan */}
                          <TableCell className="text-xs font-bold text-slate-900">
                            {serviceName}
                          </TableCell>

                          {/* 4. Nama Pelanggan */}
                          <TableCell className="text-xs font-medium text-slate-700">
                            {customerName}
                          </TableCell>

                          {/* 5. Komisi */}
                          <TableCell className="font-mono font-bold text-sm text-emerald-600 text-right">
                            Rp {comm.amount.toLocaleString('id-ID')}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Grid: My Appointments & My Attendance */}
          <div className={SHOW_APPOINTMENTS ? 'grid grid-cols-1 lg:grid-cols-2 gap-6' : 'grid grid-cols-1 gap-6'}>
            {/* My Appointments Schedule — disembunyikan lewat feature flag */}
            {SHOW_APPOINTMENTS && (
            <Card>
              <CardHeader>
                <CardTitle>Jadwal Janji Temu Saya</CardTitle>
                <Button
                  size="sm"
                  variant="ghost"
                  rightIcon={<ChevronRight className="w-4 h-4" />}
                  onClick={() => navigate('/komisi-saya')}
                  className="text-xs font-semibold text-brand-600"
                >
                  Lihat Semua
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pelanggan</TableHead>
                      <TableHead>Layanan</TableHead>
                      <TableHead>Waktu</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center py-6 text-slate-500 text-xs">
                          Memuat jadwal booking Anda...
                        </TableCell>
                      </TableRow>
                    ) : myAppointments.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center py-6 text-slate-400 text-xs">
                          Belum ada janji temu terjadwal.
                        </TableCell>
                      </TableRow>
                    ) : (
                      myAppointments.slice(0, 5).map((app) => (
                        <TableRow key={app.id}>
                          <TableCell className="font-semibold text-xs text-slate-900">
                            {app.customer_name}
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            {app.service_name}
                          </TableCell>
                          <TableCell className="text-xs text-slate-600 font-mono">
                            {new Date(app.start_time).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                            })}{' '}
                            • {new Date(app.start_time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                app.status === 'COMPLETED'
                                  ? 'success'
                                  : app.status === 'CONFIRMED'
                                  ? 'brand'
                                  : app.status === 'CANCELLED'
                                  ? 'danger'
                                  : 'default'
                              }
                              size="sm"
                            >
                              {app.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            )}

            {/* My Attendance Logs */}
            <Card>
              <CardHeader>
                <CardTitle>Riwayat Absensi Terkini Saya</CardTitle>
                <Button
                  size="sm"
                  variant="ghost"
                  rightIcon={<ChevronRight className="w-4 h-4" />}
                  onClick={() => navigate('/attendance')}
                  className="text-xs font-semibold text-brand-600"
                >
                  Absensi Lengkap
                </Button>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                {myAttendances.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">Belum ada riwayat absensi.</p>
                ) : (
                  myAttendances.slice(0, 5).map((att) => (
                    <div
                      key={att.id}
                      className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 font-bold flex items-center justify-center text-xs border border-brand-100">
                          <Clock className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="font-bold text-slate-900">
                            {new Date(att.attendance_date).toLocaleDateString('id-ID', {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </h5>
                          <p className="text-[11px] text-slate-500">
                            Masuk: {att.clock_in_at ? new Date(att.clock_in_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'} • 
                            Pulang: {att.clock_out_at ? new Date(att.clock_out_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'}
                          </p>
                        </div>
                      </div>

                      <Badge
                        variant={
                          att.status === 'PRESENT'
                            ? 'success'
                            : att.status === 'LATE'
                            ? 'warning'
                            : att.status === 'OFF'
                            ? 'default'
                            : 'danger'
                        }
                        size="sm"
                      >
                        {att.status}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Modal Preview & Cetak Struk */}
      <ReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false);
          setSelectedTxForReceipt(null);
        }}
        transaction={selectedTxForReceipt}
      />

      {/* Modal Detail Transaksi (Layanan, Stylist/Staff, Kasir, Biaya & Total) */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setSelectedTxForDetail(null);
        }}
        title={
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <span className="text-base font-bold text-slate-900 block">Detail Transaksi Penjualan</span>
              <span className="text-xs font-mono text-slate-500 font-normal">
                {selectedTxForDetail?.invoice_no}
              </span>
            </div>
          </div>
        }
        size="lg"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={() => {
                if (selectedTxForDetail) {
                  const tx = selectedTxForDetail;
                  setIsDetailModalOpen(false);
                  handleOpenReceipt(tx);
                }
              }}
              className="text-xs font-semibold"
            >
              Cetak Struk Transaksi
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setIsDetailModalOpen(false);
                setSelectedTxForDetail(null);
              }}
              className="text-xs font-semibold"
            >
              Tutup
            </Button>
          </div>
        }
      >
        {selectedTxForDetail && (
          <div className="space-y-4 text-xs">
            {/* Metadata Card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Pelanggan</span>
                <p className="font-bold text-slate-900 text-xs mt-0.5">
                  {selectedTxForDetail.customer_name || 'Guest / Pelanggan Umum'}
                </p>
                {selectedTxForDetail.customer_phone && (
                  <p className="text-[10px] text-slate-500 font-mono">{selectedTxForDetail.customer_phone}</p>
                )}
              </div>

              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Kasir yang Memproses</span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <User className="w-3.5 h-3.5 text-brand-600" />
                  <p className="font-bold text-slate-900 text-xs">
                    {selectedTxForDetail.cashier_name || 'Kasir Fidelia'}
                  </p>
                </div>
              </div>

              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Waktu & Metode</span>
                <p className="font-bold text-slate-900 text-xs mt-0.5">
                  {selectedTxForDetail.payment_method}
                </p>
                <p className="text-[10px] text-slate-500">
                  {selectedTxForDetail.created_at
                    ? new Date(selectedTxForDetail.created_at).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '-'}
                </p>
              </div>
            </div>

            {/* List Layanan & Produk dengan Penugasan Staf */}
            <div>
              <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-brand-600" />
                <span>Rincian Layanan & Produk</span>
              </h4>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/80">
                      <TableHead className="text-xs">Item / Layanan</TableHead>
                      <TableHead className="text-xs">Stylist / Asisten</TableHead>
                      <TableHead className="text-xs text-center">Qty</TableHead>
                      <TableHead className="text-xs text-right">Harga Satuan</TableHead>
                      <TableHead className="text-xs text-right">Subtotal</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedTxForDetail.items && selectedTxForDetail.items.length > 0 ? (
                      selectedTxForDetail.items.map((item, idx) => (
                        <TableRow key={item.id || idx}>
                          <TableCell>
                            <div>
                              <span className="font-bold text-slate-900 text-xs block">{item.name}</span>
                              <Badge variant={item.item_type === 'SERVICE' ? 'brand' : 'default'} size="sm" className="mt-0.5 text-[9px]">
                                {item.item_type === 'SERVICE' ? 'Layanan Salon' : 'Produk Ritel'}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            {item.staff && item.staff.length > 0 ? (
                              <div className="space-y-1">
                                {item.staff.map((st: any, sIdx: number) => {
                                  const sName = st.employee_name || st.employee?.name || 'Stylist';
                                  const isPrimary = st.role_type === 'PRIMARY_STYLIST';
                                  return (
                                    <div key={sIdx} className="flex items-center gap-1.5 text-[11px]">
                                      <span className={`w-1.5 h-1.5 rounded-full ${isPrimary ? 'bg-brand-600' : 'bg-amber-500'}`} />
                                      <span className="font-medium text-slate-800">{sName}</span>
                                      <span className="text-[10px] text-slate-400">
                                        ({isPrimary ? 'Stylist Utama' : 'Asisten'})
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-slate-400 text-xs italic">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs">{item.qty}</TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            Rp {(item.base_price || 0).toLocaleString('id-ID')}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-xs text-slate-900">
                            Rp {(item.subtotal || 0).toLocaleString('id-ID')}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-4 text-slate-400">
                          Tidak ada rincian item transaksi.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Rincian Biaya, Diskon & Total Tagihan */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal Item:</span>
                <span className="font-mono font-semibold text-slate-900">
                  Rp {(selectedTxForDetail.subtotal || 0).toLocaleString('id-ID')}
                </span>
              </div>

              {selectedTxForDetail.discount_total > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Potongan Diskon / Promo:</span>
                  <span className="font-mono font-semibold">
                    -Rp {selectedTxForDetail.discount_total.toLocaleString('id-ID')}
                  </span>
                </div>
              )}

              {selectedTxForDetail.tax_amount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Pajak & Biaya Tambahan:</span>
                  <span className="font-mono font-semibold text-slate-900">
                    Rp {selectedTxForDetail.tax_amount.toLocaleString('id-ID')}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-baseline pt-2 border-t border-slate-200 text-slate-900">
                <span className="font-bold text-sm">TOTAL TAGIHAN:</span>
                <span className="text-base font-black text-brand-700 font-mono">
                  Rp {(selectedTxForDetail.total_amount || 0).toLocaleString('id-ID')}
                </span>
              </div>

              <div className="flex justify-between text-[11px] text-slate-500 pt-1">
                <span>Status Pembayaran:</span>
                <Badge variant={selectedTxForDetail.payment_status === 'PAID' ? 'success' : 'danger'} size="sm">
                  {selectedTxForDetail.payment_status === 'PAID' ? 'LUNAS (PAID)' : selectedTxForDetail.payment_status}
                </Badge>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default DashboardPage;

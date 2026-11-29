import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { commissionService, payrollService } from '../../services/payrollService';
import { attendanceService } from '../../services/attendanceService';
import { printArea } from '../../utils/print';
import { StylistCommissionSummary, PayrollRecord, Attendance } from '../../types';
import {
  DollarSign,
  Clock,
  FileText,
  CheckCircle,
  TrendingUp,
  ShieldCheck,
  Printer
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Tabs from '../../components/ui/Tabs';
import Modal from '../../components/ui/Modal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { DateRangePicker, DateRange } from '../../components/ui/DateRangePicker';

export const StylistPortalPage: React.FC = () => {
  const { user, hasAnyPermission, hasRole } = useAuth();

  // Admin boleh membuka halaman ini, tetapi tetap hanya melihat datanya sendiri.
  const isAdminRole =
    hasRole('super_admin') || hasRole('sysadmin') || hasRole('owner') || hasRole('manager');

  // Each tab is gated by its own "own data" permission, so a cashier (payroll + attendance
  // only) and a stylist (also commission) see the same page with the tabs they may open.
  const canSeeCommissions = hasAnyPermission(['commission:view_own']);
  const canSeeAttendance = hasAnyPermission(['attendance:view_own', 'attendance:clock']);
  const canSeePayslips = hasAnyPermission(['payroll:view_own']);

  const [activeTab, setActiveTab] = useState<string>('COMMISSIONS');

  const [commSummary, setCommSummary] = useState<StylistCommissionSummary | null>(null);
  const [paySlips, setPaySlips] = useState<PayrollRecord[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  // Error terakhir saat memuat data pribadi; ditampilkan sebagai banner agar
  // kegagalan (mis. akun tidak ter-link ke karyawan) tidak terlihat seperti
  // halaman kosong tanpa penjelasan.
  const [loadError, setLoadError] = useState<string | null>(null);

  // Date Range filter states
  const getTodayStr = () => new Date().toISOString().split('T')[0];
  // Default komisi = awal bulan ini s/d hari ini, supaya komisi yang sudah dikerjakan
  // tidak tampak kosong hanya karena transaksinya bukan hari ini.
  const getMonthStartStr = () => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${now.getFullYear()}-${month}-01`;
  };
  const [commDateRange, setCommDateRange] = useState<DateRange>({
    startDate: getMonthStartStr(),
    endDate: getTodayStr(),
  });
  const [attDateRange, setAttDateRange] = useState<DateRange>({
    startDate: getTodayStr(),
    endDate: getTodayStr(),
  });

  // Pay slip detail viewer modal
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);

  const formatDateDMY = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const cleanStr = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.split(' ')[0];
      const parts = cleanStr.split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return dateStr;
    }
  };

  const loadCommissionsWithRange = async (start: string, end: string) => {
    try {
      const [commData, commList] = await Promise.all([
        commissionService.getMySummary(start, end),
        commissionService.getMyHistory(start, end),
      ]);
      // The summary endpoint does not return a detail list; fill it from my-history
      // so the rincian table shows rows and can never hit undefined.map.
      setCommSummary({ ...commData, recent_commissions: commList });
      setLoadError(null);
    } catch (err: any) {
      console.error('Commission load error:', err);
      setLoadError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          'Gagal memuat data komisi pribadi.'
      );
    }
  };

  useEffect(() => {
    const loadPortalData = async () => {
      // Only request what this account is allowed to see: an unauthorized call would just
      // return 403 and clutter the console.
      const tasks: Promise<void>[] = [];

      if (canSeeCommissions) {
        tasks.push(
          Promise.all([
            commissionService.getMySummary(commDateRange.startDate, commDateRange.endDate),
            commissionService.getMyHistory(commDateRange.startDate, commDateRange.endDate),
          ])
            .then(([data, list]) => {
              // Fill the rincian table from my-history (summary has no detail list).
              setCommSummary({ ...data, recent_commissions: list });
              setLoadError(null);
            })
            .catch((err: any) => {
              console.error('Commission load error:', err);
              setLoadError(
                err?.response?.data?.message ||
                  err?.response?.data?.error ||
                  'Gagal memuat data komisi pribadi.'
              );
            })
        );
      }
      if (canSeePayslips) {
        tasks.push(
          payrollService
            .getMySlips()
            .then((slips) => {
              setPaySlips(slips);
              setLoadError(null);
            })
            .catch((err: any) => {
              console.error('Payslip load error:', err);
              setLoadError(
                err?.response?.data?.message ||
                  err?.response?.data?.error ||
                  'Gagal memuat slip gaji pribadi.'
              );
            })
        );
      }
      if (canSeeAttendance) {
        tasks.push(
          attendanceService
            .getMyHistory()
            .then((rows) => {
              setAttendances(rows);
              setLoadError(null);
            })
            .catch((err: any) => {
              console.error('Attendance load error:', err);
              setLoadError(
                err?.response?.data?.message ||
                  err?.response?.data?.error ||
                  'Gagal memuat data absensi pribadi.'
              );
            })
        );
      }

      await Promise.all(tasks);
      setIsLoading(false);
    };
    loadPortalData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tabs = useMemo(() => {
    const list: { id: string; label: string; icon: React.ReactNode }[] = [];
    if (canSeeCommissions) {
      list.push({ id: 'COMMISSIONS', label: 'Komisi', icon: <DollarSign className="w-4 h-4" /> });
    }
    if (canSeeAttendance) {
      list.push({ id: 'ATTENDANCE', label: 'Absensi', icon: <Clock className="w-4 h-4" /> });
    }
    if (canSeePayslips) {
      list.push({ id: 'PAYSLIPS', label: 'Slip Gaji', icon: <FileText className="w-4 h-4" /> });
    }
    return list;
  }, [canSeeCommissions, canSeeAttendance, canSeePayslips]);

  // Open the first tab the account is allowed to use.
  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs]);

  if (tabs.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-4">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Tidak Ada Data Pribadi</h2>
        <p className="text-sm text-slate-500 max-w-md mt-2">
          Akun ini tidak memiliki akses ke data komisi, absensi, maupun slip gaji pribadi. Halaman
          <strong> Komisi Saya</strong> selalu menampilkan data milik akun yang sedang login saja.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {loadError && (
        <div className="flex items-start gap-2 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-sm text-rose-900">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Gagal memuat data pribadi</p>
            <p className="mt-0.5">{loadError}</p>
            {loadError.includes('not linked to any employee') && (
              <p className="mt-1 text-xs text-rose-700">
                Akun ini belum terhubung ke data karyawan. Hubungi admin untuk menautkan akun ke data karyawan.
              </p>
            )}
          </div>
        </div>
      )}
      {/* Profile header */}
      <div className="bg-gradient-to-r from-slate-900 via-brand-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-brand-500/20">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-brand-500/20 text-brand-400 border border-brand-500/40 flex items-center justify-center font-black text-2xl shadow-lg">
            {user?.employee?.name ? user.employee.name.slice(0, 2).toUpperCase() : 'ST'}
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-300">
              Komisi Saya
            </span>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight">
                {user?.employee?.name || user?.full_name || user?.username}
              </h1>
              <Badge variant="brand" size="sm">
                <ShieldCheck className="w-3 h-3" /> Data Pribadi
              </Badge>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {user?.employee?.job_title || user?.job_title || 'Karyawan'} • NIK: {user?.employee?.nik || 'FID-EMP'}
            </p>
          </div>
        </div>

        <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {isAdminRole && (
        <div className="flex items-start gap-2 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Anda login sebagai <strong>administrator</strong>. Halaman ini bersifat pribadi per akun,
            jadi yang tampil hanya data milik akun Anda sendiri — bukan data komisi, absensi, atau slip
            gaji karyawan lain.
          </span>
        </div>
      )}

      {/* Tab 1: My Commissions */}
      {activeTab === 'COMMISSIONS' && commSummary && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-5 bg-white border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Komisi Siap Cair (Unpaid)</span>
              <h3 className="text-2xl font-black text-emerald-600 font-mono mt-1">
                Rp {commSummary.total_commission_unpaid.toLocaleString('id-ID')}
              </h3>
              <p className="text-[11px] text-slate-400 mt-1">Akan dibayarkan saat periode penggajian berikutnya</p>
            </Card>

            <Card className="p-5 bg-white border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Total Komisi Bulan Ini</span>
              <h3 className="text-2xl font-black text-slate-900 font-mono mt-1">
                Rp {commSummary.current_month_total.toLocaleString('id-ID')}
              </h3>
              <p className="text-[11px] text-slate-400 mt-1">Dari {commSummary.commissions_count} layanan yang dikerjakan</p>
            </Card>

            <Card className="p-5 bg-white border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Komisi Telah Dibayar</span>
              <h3 className="text-2xl font-black text-slate-600 font-mono mt-1">
                Rp {commSummary.total_commission_paid.toLocaleString('id-ID')}
              </h3>
              <p className="text-[11px] text-emerald-600 mt-1 font-semibold flex items-center gap-1">
                <CheckCircle className="w-3.5 h-3.5" /> Lunas di slip gaji sebelumnya
              </p>
            </Card>
          </div>

          {/* Detailed Commission Table */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle>Rincian Komisi Transaksi Layanan</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">Filter berdasarkan tanggal pengerjaan</p>
              </div>
              <DateRangePicker
                value={commDateRange}
                onChange={(r) => {
                  setCommDateRange(r);
                  loadCommissionsWithRange(r.startDate, r.endDate);
                }}
                align="right"
                placeholder="Pilih rentang komisi"
              />
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Layanan / Tindakan</TableHead>
                    <TableHead>Pelanggan</TableHead>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Nominal Komisi</TableHead>
                    <TableHead>Status Pembayaran</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(commSummary.recent_commissions ?? []).map((comm) => (
                    <TableRow key={comm.id}>
                      <TableCell className="font-mono text-xs font-bold text-slate-900">
                        {comm.invoice_no}
                      </TableCell>
                      <TableCell className="text-xs font-semibold">{comm.service_name}</TableCell>
                      <TableCell className="text-xs">{comm.customer_name}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {formatDateDMY(comm.earned_date)}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-xs text-emerald-600">
                        Rp {comm.amount.toLocaleString('id-ID')}
                      </TableCell>
                      <TableCell>
                        <Badge variant={comm.is_paid ? 'success' : 'warning'} size="sm">
                          {comm.is_paid ? 'PAID (LUNAS)' : 'PENDING'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 3: My Pay Slips */}
      {activeTab === 'PAYSLIPS' && (
        <Card>
          <CardHeader>
            <CardTitle>Daftar Slip Gaji Bulanan</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Periode Gaji</TableHead>
                  <TableHead>Gaji Pokok</TableHead>
                  <TableHead>Total Komisi</TableHead>
                  <TableHead>Tunjangan</TableHead>
                  <TableHead>Potongan</TableHead>
                  <TableHead>Gaji Bersih (Take Home Pay)</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paySlips.map((slip) => (
                  <TableRow key={slip.id}>
                    <TableCell className="font-bold text-xs text-slate-900">
                      {slip.payroll_period_name}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      Rp {slip.base_salary.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-emerald-600 font-semibold">
                      Rp {slip.total_commission.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      Rp {slip.total_earnings.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-rose-600">
                      -Rp {slip.total_deductions.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-black text-slate-900">
                      Rp {slip.net_salary.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<FileText className="w-3.5 h-3.5 text-brand-600" />}
                        onClick={() => setSelectedSlip(slip)}
                        className="text-xs"
                      >
                        Lihat Slip
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Tab 4: My Attendance */}
      {activeTab === 'ATTENDANCE' && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Riwayat Absensi Pribadi</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">Filter berdasarkan rentang tanggal kehadiran</p>
            </div>
            <DateRangePicker
              value={attDateRange}
              onChange={(r) => setAttDateRange(r)}
              align="right"
              placeholder="Pilih rentang tanggal"
            />
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Clock In</TableHead>
                  <TableHead>Clock Out</TableHead>
                  <TableHead>Durasi Kerja</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attendances
                  .filter((att) => {
                    if (!att.attendance_date) return true;
                    const clean = att.attendance_date.split('T')[0];
                    if (attDateRange.startDate && clean < attDateRange.startDate) return false;
                    if (attDateRange.endDate && clean > attDateRange.endDate) return false;
                    return true;
                  })
                  .map((att) => (
                  <TableRow key={att.id}>
                    <TableCell className="font-mono text-xs">{formatDateDMY(att.attendance_date)}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {att.clock_in_at
                        ? new Date(att.clock_in_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                        : '-'}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {att.clock_out_at
                        ? new Date(att.clock_out_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                        : '-'}
                    </TableCell>
                    <TableCell className="text-xs font-semibold">
                      {att.work_duration_minutes > 0 ? `${Math.floor(att.work_duration_minutes / 60)}j ${att.work_duration_minutes % 60}m` : '-'}
                    </TableCell>
                    <TableCell>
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
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Pay Slip Modal Viewer */}
      {selectedSlip && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedSlip(null)}
          title={`Slip Gaji: ${selectedSlip.payroll_period_name}`}
          size="md"
          footer={
            <>
              <Button variant="outline" onClick={() => setSelectedSlip(null)}>
                Tutup
              </Button>
              <Button variant="primary" leftIcon={<Printer className="w-4 h-4" />} onClick={() => printArea()}>
                Cetak Slip Gaji
              </Button>
            </>
          }
        >
          <div className="print-area space-y-4 p-2 font-sans text-xs">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div className="flex justify-between">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">{selectedSlip.employee_name}</h4>
                  <p className="text-slate-500">{selectedSlip.employee_job_title} • {selectedSlip.employee_nik}</p>
                </div>
                <Badge variant="success" size="sm">
                  {selectedSlip.status}
                </Badge>
              </div>
            </div>

            <div className="space-y-2 border-y border-slate-100 py-3">
              <div className="flex justify-between font-semibold">
                <span>Gaji Pokok:</span>
                <span className="font-mono">Rp {selectedSlip.base_salary.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between font-semibold text-emerald-600">
                <span>Total Komisi Layanan:</span>
                <span className="font-mono">+Rp {selectedSlip.total_commission.toLocaleString('id-ID')}</span>
              </div>
              {selectedSlip.items?.map((it, idx) => (
                <div
                  key={idx}
                  className={`flex justify-between ${it.type === 'EARNING' ? 'text-emerald-600' : 'text-rose-600'}`}
                >
                  <span>{it.name} {it.notes ? `(${it.notes})` : ''}:</span>
                  <span className="font-mono">
                    {it.type === 'EARNING' ? '+' : '-'}Rp {it.amount.toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-slate-900 text-white rounded-xl flex justify-between items-baseline">
              <span className="font-bold text-sm">GAJI BERSIH (TAKE HOME PAY):</span>
              <span className="font-mono font-black text-lg text-brand-400">
                Rp {selectedSlip.net_salary.toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default StylistPortalPage;

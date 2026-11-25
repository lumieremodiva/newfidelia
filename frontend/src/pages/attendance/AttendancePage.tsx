import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { attendanceService } from '../../services/attendanceService';
import { employeeService } from '../../services/employeeService';
import { Attendance, EmployeeDayOff, StylistSummary } from '../../types';
import { LiveCameraStream } from '../../components/attendance/LiveCameraStream';
import {
  Camera,
  Calendar,
  Clock,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Plus,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Input from '../../components/ui/Input';
import Tabs from '../../components/ui/Tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { DateRangePicker, DateRange } from '../../components/ui/DateRangePicker';
import { useToast } from '../../hooks/useToast';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';

export const AttendancePage: React.FC = () => {
  const { user, hasPermission, isStylist } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<string>('LIVE_CAMERA');
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [dayOffs, setDayOffs] = useState<EmployeeDayOff[]>([]);
  const [employees, setEmployees] = useState<StylistSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Selected Employee & Mode for Camera Clock-In/Out
  const [selectedEmpId, setSelectedEmpId] = useState<string>('');
  const [statusMode, setStatusMode] = useState<'CLOCK_IN' | 'CLOCK_OUT'>('CLOCK_IN');

  // Photo viewer modal
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  // Day-Off Modal
  const [isDayOffModalOpen, setIsDayOffModalOpen] = useState<boolean>(false);
  const [dayOffEmpId, setDayOffEmpId] = useState<string>('');
  const [dayOffDate, setDayOffDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [dayOffReason, setDayOffReason] = useState<'SCHEDULED_DAY_OFF' | 'ANNUAL_LEAVE' | 'SICK_LEAVE'>('SCHEDULED_DAY_OFF');
  const [isSaveDayOffConfirmOpen, setIsSaveDayOffConfirmOpen] = useState<boolean>(false);
  const [isSubmittingDayOff, setIsSubmittingDayOff] = useState<boolean>(false);

  // Attendance History Date Range Filter
  const [attDateRange, setAttDateRange] = useState<DateRange>(() => {
    const d = new Date();
    const today = d.toISOString().split('T')[0];
    return { startDate: today, endDate: today };
  });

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

  const loadAttendanceData = async () => {
    try {
      // Staff without attendance:view may not read the whole roster: fall back to their own
      // history so the page stays usable instead of showing a 403 error toast.
      const canViewAll = hasPermission('attendance:view');
      const [attList, offList, empList] = await Promise.all([
        canViewAll ? attendanceService.getAllAttendances() : attendanceService.getMyHistory(),
        attendanceService.getDayOffs(),
        employeeService.getStylists(),
      ]);
      setAttendances(attList);
      setDayOffs(offList);
      setEmployees(empList);

      // Default selected employee
      if (user?.employee_id) {
        setSelectedEmpId(user.employee_id);
      } else if (empList.length > 0) {
        setSelectedEmpId(empList[0].id);
      }
    } catch (err: any) {
      toast.error('Gagal Memuat Absensi', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAttendanceData();
  }, []);

  const canManageOthers = hasPermission('attendance:view');
  const selfEmployee = user?.employee_id
    ? employees.find((e) => e.id === user.employee_id) || {
        id: user.employee_id,
        name: user.full_name || user.username,
        job_title: user.job_title || '',
        is_active: true,
      }
    : null;
  // Staff without attendance:view may only clock themselves in; the backend enforces the same
  // rule, so the picker is hidden instead of offering a choice that would be ignored.
  const activeEmployee = canManageOthers
    ? employees.find((e) => e.id === selectedEmpId) || employees[0]
    : selfEmployee;

  const handleCreateDayOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dayOffEmpId) {
      toast.error('Pilih Karyawan', 'Silakan pilih karyawan yang akan dijadwalkan libur.');
      return;
    }
    setIsSaveDayOffConfirmOpen(true);
  };

  const executeSaveDayOff = async () => {
    setIsSubmittingDayOff(true);
    try {
      await attendanceService.createDayOff({
        employee_id: dayOffEmpId,
        off_date: dayOffDate,
        reason: dayOffReason,
      });
      toast.success('Jadwal Libur Disimpan!', 'Karyawan tidak akan tercatat Alpha pada tanggal tersebut.');
      setIsSaveDayOffConfirmOpen(false);
      setIsDayOffModalOpen(false);
      loadAttendanceData();
    } catch (err: any) {
      toast.error('Gagal Menjadwalkan Libur', err.message);
    } finally {
      setIsSubmittingDayOff(false);
    }
  };

  const tabs = [
    { id: 'LIVE_CAMERA', label: 'Absensi Kamera Langsung', icon: <Camera className="w-4 h-4" /> },
    { id: 'HISTORY', label: 'Riwayat Absensi Staf', icon: <Clock className="w-4 h-4" /> },
    { id: 'DAY_OFFS', label: 'Jadwal Libur (Day-Off)', icon: <Calendar className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Absensi Kamera & Roster Libur
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Verifikasi Kehadiran Hardware WebRTC • Watermark Otomatis Canvas API • Proteksi Anti-Titip Absen
          </p>
        </div>

        <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {/* Tab 1: Live Camera Stream */}
      {activeTab === 'LIVE_CAMERA' && (
        <div className="space-y-6">
          {/* Employee Selector Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 w-full sm:w-80">
              {canManageOthers ? (
                <>
                  <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                    Pilih Akun Karyawan:
                  </label>
                  <div className="flex-1">
                    <SearchableInfiniteSelect
                      placeholder="Pilih Karyawan"
                      searchPlaceholder="Cari nama karyawan..."
                      options={employees.map((emp) => ({
                        value: emp.id,
                        label: emp.name,
                        subLabel: emp.job_title,
                        badge: emp.job_title,
                        avatarText: emp.name.slice(0, 2).toUpperCase(),
                      }))}
                      value={selectedEmpId}
                      onChange={(val) => setSelectedEmpId(val || '')}
                      multiple={false}
                      clearable={false}
                      size="sm"
                    />
                  </div>
                </>
              ) : (
                <>
                  <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                    Absen Sebagai:
                  </label>
                  <span className="text-xs font-bold text-slate-900 bg-slate-100 border border-slate-200 rounded-lg px-3 py-1.5">
                    {activeEmployee?.name || user?.full_name || user?.username || '-'}
                  </span>
                </>
              )}
            </div>

            {/* Mode Switcher: Clock-In vs Clock-Out */}
            <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setStatusMode('CLOCK_IN')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  statusMode === 'CLOCK_IN'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Clock In (Masuk)
              </button>
              <button
                type="button"
                onClick={() => setStatusMode('CLOCK_OUT')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  statusMode === 'CLOCK_OUT'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Clock Out (Pulang)
              </button>
            </div>
          </div>

          {/* Live Camera Stream Engine */}
          {activeEmployee && (
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <LiveCameraStream
                selectedEmployee={activeEmployee}
                statusType={statusMode}
                onSuccess={() => {
                  loadAttendanceData();
                  setActiveTab('HISTORY');
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Attendance History */}
      {activeTab === 'HISTORY' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Log Kehadiran & Foto Watermark</h3>
              <p className="text-xs text-slate-500">Filter data presensi berdasarkan rentang tanggal</p>
            </div>
            <div className="flex items-center gap-2">
              <DateRangePicker
                value={attDateRange}
                onChange={(r) => setAttDateRange(r)}
                align="right"
                placeholder="Pilih rentang tanggal"
              />
              <Button size="sm" variant="outline" onClick={loadAttendanceData}>
                Segarkan Data
              </Button>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Karyawan</TableHead>
                <TableHead>Tanggal</TableHead>
                <TableHead>Jam Masuk (Clock In)</TableHead>
                <TableHead>Jam Pulang (Clock Out)</TableHead>
                <TableHead>Durasi Kerja</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Foto Watermark</TableHead>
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
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-xs">
                        {att.employee_name?.slice(0, 2).toUpperCase() || 'ST'}
                      </div>
                      <div>
                        <span className="font-bold text-xs text-slate-900">{att.employee_name}</span>
                        <p className="text-[10px] text-slate-500">{att.employee_job_title}</p>
                      </div>
                    </div>
                  </TableCell>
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
                  <TableCell>
                    {att.clock_in_photo_url ? (
                      <button
                        onClick={() => setPreviewPhotoUrl(att.clock_in_photo_url!)}
                        className="flex items-center gap-1 text-xs text-brand-600 font-semibold hover:underline"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Lihat Foto</span>
                      </button>
                    ) : (
                      <span className="text-slate-400 text-xs">-</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Tab 3: Day-Off Roster */}
      {activeTab === 'DAY_OFFS' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Manajemen Hari Libur (Roster Day-Off)</h3>
              <p className="text-xs text-slate-500">
                Karyawan yang dijadwalkan libur otomatis berstatus <code>OFF</code> dan tidak tercatat <code>ALPHA</code>.
              </p>
            </div>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setDayOffEmpId(employees[0]?.id || '');
                setIsDayOffModalOpen(true);
              }}
            >
              Tambah Jadwal Libur
            </Button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Karyawan</TableHead>
                  <TableHead>Tanggal Libur</TableHead>
                  <TableHead>Alasan Libur</TableHead>
                  <TableHead>Status Proteksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dayOffs.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-bold text-xs text-slate-900">{d.employee_name}</TableCell>
                    <TableCell className="font-mono text-xs">{d.off_date}</TableCell>
                    <TableCell>
                      <Badge variant="brand" size="sm">
                        {d.reason}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Bebas Alpha
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Watermarked Photo Preview Modal */}
      {previewPhotoUrl && (
        <Modal
          isOpen={true}
          onClose={() => setPreviewPhotoUrl(null)}
          title="Verifikasi Foto Absensi Ber-Watermark"
          size="lg"
        >
          <div className="flex flex-col items-center">
            <img
              src={previewPhotoUrl}
              alt="Watermarked Attendance Verification"
              className="max-h-[500px] w-auto rounded-xl object-contain shadow-lg"
            />
            <p className="text-xs text-slate-500 mt-3">
              Foto absensi diproduksi langsung dari WebRTC Canvas dengan stempel watermark permanen.
            </p>
          </div>
        </Modal>
      )}

      {/* Add Day-Off Modal */}
      <Modal
        isOpen={isDayOffModalOpen}
        onClose={() => setIsDayOffModalOpen(false)}
        title="Jadwalkan Hari Libur / Cuti"
        size="md"
        overflowVisible={true}
      >
        <form onSubmit={handleCreateDayOff} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Pilih Karyawan</label>
            <SearchableInfiniteSelect
              placeholder="Pilih Karyawan"
              searchPlaceholder="Cari nama karyawan..."
              options={employees.map((e) => ({
                value: e.id,
                label: `${e.name} — ${e.job_title}`,
                badge: e.job_title,
                avatarText: e.name.slice(0, 2).toUpperCase(),
              }))}
              value={dayOffEmpId}
              onChange={(val) => setDayOffEmpId(val || '')}
              multiple={false}
              clearable={false}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">Tanggal Libur *</label>
            <DateRangePicker
              value={{ startDate: dayOffDate, endDate: dayOffDate }}
              onChange={(r) => setDayOffDate(r.startDate)}
              align="left"
              placeholder="Pilih Tanggal Libur"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tipe / Alasan Libur</label>
            <SearchableInfiniteSelect
              options={[
                { value: 'SCHEDULED_DAY_OFF', label: 'Libur Terjadwal Mingguan (Day-Off)', badge: 'Day-Off' },
                { value: 'ANNUAL_LEAVE', label: 'Cuti Tahunan (Annual Leave)', badge: 'Cuti' },
                { value: 'SICK_LEAVE', label: 'Izin Sakit (Sick Leave)', badge: 'Sakit' },
              ]}
              value={dayOffReason}
              onChange={(val) => setDayOffReason((val || 'SCHEDULED_DAY_OFF') as any)}
              multiple={false}
              clearable={false}
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsDayOffModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Jadwal Libur
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Afirmasi Simpan Jadwal Libur */}
      <ConfirmModal
        isOpen={isSaveDayOffConfirmOpen}
        onClose={() => setIsSaveDayOffConfirmOpen(false)}
        onConfirm={executeSaveDayOff}
        title="Konfirmasi Jadwal Libur"
        message={`Apakah Anda yakin ingin menjadwalkan libur pada tanggal ${dayOffDate} (${dayOffReason}) untuk karyawan terpilih?`}
        confirmText="Ya, Jadwalkan Libur"
        isLoading={isSubmittingDayOff}
      />
    </div>
  );
};

export default AttendancePage;

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { payrollService } from '../../services/payrollService';
import { authService } from '../../services/authService';
import { PayrollRecord } from '../../types';
import {
  FileText,
  Printer,
  Download,
  ShieldCheck,
  Search,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';
import { printArea } from '../../utils/print';
import { generateEncryptedPayslipPdf } from '../../utils/payslipPdfGenerator';

export const MyPayslipsPage: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();

  // State for Password Lock Verification (Selalu terkunci setiap kali masuk halaman)
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  // Payslip Data States
  const [paySlips, setPaySlips] = useState<PayrollRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);
  const [isDownloading, setIsDownloading] = useState<string | null>(null);

  // Security notification state after download
  const [downloadSuccessInfo, setDownloadSuccessInfo] = useState<{
    isOpen: boolean;
    filename: string;
    passwordHint: string;
  }>({
    isOpen: false,
    filename: '',
    passwordHint: '',
  });

  // Otomatis kunci kembali saat unmount (beralih ke halaman lain)
  useEffect(() => {
    return () => {
      setIsUnlocked(false);
    };
  }, []);

  const loadSlips = async () => {
    setIsLoading(true);
    try {
      const slips = await payrollService.getMySlips();
      setPaySlips(slips);
    } catch (err) {
      console.error('Error loading my payslips:', err);
      toast.error('Gagal memuat riwayat slip gaji');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isUnlocked) {
      loadSlips();
    }
  }, [isUnlocked]);

  // Handle Password Verification Submit
  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput) {
      setAuthError('Silakan masukkan kata sandi akun Anda');
      return;
    }

    setIsVerifying(true);
    setAuthError('');

    try {
      const isValid = await authService.verifyPassword(
        passwordInput,
        user?.username || user?.email
      );

      if (isValid) {
        setIsUnlocked(true);
        setPasswordInput('');
        toast.success('Verifikasi kata sandi berhasil! Halaman gaji dibuka.');
      } else {
        setAuthError('Kata sandi salah. Silakan periksa kembali kata sandi Anda.');
      }
    } catch (err) {
      setAuthError('Terjadi kesalahan verifikasi. Silakan coba lagi.');
    } finally {
      setIsVerifying(false);
    }
  };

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

  // Get employee's birth date string
  const getEmployeeBirthDate = (): string => {
    if (user?.birth_date) return user.birth_date;
    const empAny = user?.employee as Record<string, any> | undefined;
    if (empAny?.birth_date) return empAny.birth_date;
    return '1995-08-15'; // default placeholder if profile not set
  };

  const handleDownloadEncryptedPdf = async (slip: PayrollRecord) => {
    setIsDownloading(slip.id);
    try {
      const bDate = getEmployeeBirthDate();
      const { blob, passwordUsed, filename } = await generateEncryptedPayslipPdf({
        slip,
        birthDate: bDate,
      });

      // Trigger browser download
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Open security reminder dialog
      setDownloadSuccessInfo({
        isOpen: true,
        filename,
        passwordHint: passwordUsed,
      });

      toast.success('PDF Slip Gaji berhasil diunduh (Terenkripsi)');
    } catch (err) {
      console.error('PDF generation error:', err);
      toast.error('Gagal membuat file PDF terenkripsi');
    } finally {
      setIsDownloading(null);
    }
  };

  const filteredSlips = paySlips.filter((slip) => {
    const matchSearch =
      slip.payroll_period_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      slip.employee_name?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = statusFilter === 'ALL' || slip.status === statusFilter;
    return matchSearch && matchStatus;
  });

  // -------------------------------------------------------------
  // VIEW 1: PASSWORD LOCK SCREEN (Jika belum verifikasi password)
  // -------------------------------------------------------------
  if (!isUnlocked) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200/80 p-8 sm:p-10 space-y-6 animate-in fade-in zoom-in-95 duration-200">
          {/* Lock Icon Header */}
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-brand-600 to-indigo-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-brand-600/30">
              <KeyRound className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Verifikasi Akses Slip Gaji
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
              Demi menjaga kerahasiaan nominal penghasilan Anda, silakan masukkan <strong>kata sandi akun</strong> Anda untuk membuka halaman slip gaji.
            </p>
          </div>

          {/* User Profile Pill */}
          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-600 text-white font-black text-xs flex items-center justify-center shrink-0">
              {user?.username?.slice(0, 2).toUpperCase() || 'ST'}
            </div>
            <div className="truncate">
              <p className="text-xs font-bold text-slate-900 truncate">
                {user?.full_name || user?.employee?.name || user?.username}
              </p>
              <p className="text-[10px] text-slate-500 truncate">
                {user?.roles?.[0]?.name || 'Karyawan'} • @{user?.username}
              </p>
            </div>
          </div>

          {/* Verification Form */}
          <form onSubmit={handleVerifyPassword} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Kata Sandi Akun <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Masukkan kata sandi..."
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  autoFocus
                  className="w-full pl-3.5 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-all text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {authError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs text-rose-700 animate-in fade-in duration-150">
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{authError}</span>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              disabled={isVerifying}
              leftIcon={isVerifying ? undefined : <Unlock className="w-4 h-4" />}
              className="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-xs font-bold shadow-md shadow-brand-600/20"
            >
              {isVerifying ? 'Memverifikasi...' : 'Buka Slip Gaji'}
            </Button>
          </form>

          {/* Privacy Note */}
          <div className="pt-2 border-t border-slate-100 text-center">
            <span className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Fidelia End-to-End Privacy Protection
            </span>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: UNLOCKED SLIP GAJI PAGE (Setelah Verifikasi Sukses)
  // -------------------------------------------------------------
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Banner Header */}
      <div className="bg-gradient-to-r from-slate-900 via-brand-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-brand-500/20">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-brand-500/20 text-brand-400 border border-brand-500/40 flex items-center justify-center font-black text-2xl shadow-lg shrink-0">
            <FileText className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight">
                Daftar Slip Gaji
              </h1>
              <Badge variant="brand" size="sm">
                <ShieldCheck className="w-3 h-3" /> Rekapitulasi Resmi
              </Badge>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Daftar rekapitulasi slip gaji bulanan yang telah diterbitkan oleh Administrator. Anda dapat mencetak atau mengunduh slip dalam format PDF terenkripsi kata sandi.
            </p>
          </div>
        </div>
      </div>

      {/* Security Note Alert Bar */}
      <div className="p-3.5 bg-brand-50/80 border border-brand-200/80 rounded-2xl flex items-center gap-3 text-xs text-brand-900">
        <div className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0 shadow-xs">
          <Lock className="w-4 h-4" />
        </div>
        <div className="flex-1">
          <p className="font-bold text-brand-950">Proteksi Keamanan PDF (Enkripsi Tanggal Lahir)</p>
          <p className="text-[11px] text-brand-700 mt-0.5">
            Setiap file PDF yang diunduh diproteksi dengan kata sandi format <strong>YYYYMMDD</strong> (8 digit tanggal lahir karyawan). Contoh: lahir 15 Agustus 1995 maka kata sandi adalah <span className="font-mono font-bold">19950815</span>.
          </p>
        </div>
      </div>

      {/* Main Table List Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle>Riwayat Slip Gaji Bulanan</CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik tombol Cetak untuk melihat/mencetak dokumen atau Download PDF untuk menyimpan dokumen berpassword.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari periode slip gaji..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white transition-all"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 cursor-pointer"
            >
              <option value="ALL">Semua Status</option>
              <option value="APPROVED">Disetujui (Approved)</option>
              <option value="PAID">Terbayar (Paid)</option>
              <option value="DRAFT">Draf (Draft)</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">Memuat riwayat slip gaji...</div>
          ) : filteredSlips.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-400">
                <FileText className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-700">Belum Ada Slip Gaji</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Admin belum mengenerate atau mempublikasikan slip gaji untuk akun Anda.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Periode Gaji</TableHead>
                  <TableHead>Gaji Pokok</TableHead>
                  <TableHead>Komisi Layanan</TableHead>
                  <TableHead>Tunjangan</TableHead>
                  <TableHead>Potongan</TableHead>
                  <TableHead>Gaji Bersih Diterima</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi Dokumen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSlips.map((slip) => (
                  <TableRow key={slip.id}>
                    <TableCell>
                      <div>
                        <span className="font-bold text-xs text-slate-900 block">
                          {slip.payroll_period_name}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Diterbitkan: {formatDateDMY(slip.created_at)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-800">
                      Rp {slip.base_salary.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-emerald-600 font-semibold">
                      +Rp {slip.total_commission.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-blue-600">
                      +Rp {slip.total_earnings.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-rose-600">
                      -Rp {slip.total_deductions.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-black text-slate-900">
                      Rp {slip.net_salary.toLocaleString('id-ID')}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          slip.status === 'APPROVED' || slip.status === 'PAID'
                            ? 'success'
                            : 'warning'
                        }
                        size="sm"
                      >
                        {slip.status === 'APPROVED' ? 'Disetujui' : slip.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* 1. Lihat & Cetak Slip */}
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Printer className="w-3.5 h-3.5 text-slate-700" />}
                          onClick={() => setSelectedSlip(slip)}
                          className="text-xs"
                          title="Lihat & Cetak"
                        >
                          Cetak
                        </Button>

                        {/* 2. Download PDF Terenkripsi */}
                        <Button
                          size="sm"
                          variant="primary"
                          leftIcon={<Download className="w-3.5 h-3.5 text-white" />}
                          onClick={() => handleDownloadEncryptedPdf(slip)}
                          disabled={isDownloading === slip.id}
                          className="text-xs bg-brand-600 hover:bg-brand-700"
                          title="Download PDF Berpassword (YYYYMMDD)"
                        >
                          {isDownloading === slip.id ? 'Membuat PDF...' : 'Download PDF'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Pay Slip Modal Viewer (Cetak View) */}
      {selectedSlip && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedSlip(null)}
          title={`Slip Gaji: ${selectedSlip.payroll_period_name}`}
          size="lg"
          footer={
            <div className="flex items-center justify-between w-full">
              <Button
                variant="outline"
                leftIcon={<Download className="w-4 h-4 text-brand-600" />}
                onClick={() => handleDownloadEncryptedPdf(selectedSlip)}
              >
                Download PDF Terenkripsi
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setSelectedSlip(null)}>
                  Tutup
                </Button>
                <Button
                  variant="primary"
                  leftIcon={<Printer className="w-4 h-4" />}
                  onClick={() => printArea()}
                >
                  Cetak Dokumen
                </Button>
              </div>
            </div>
          }
        >
          <div className="print-area space-y-4 p-2 font-sans text-xs">
            {/* Header Voucher */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-600">
                  FIDELIA SALON & BEAUTY
                </span>
                <h4 className="font-black text-slate-900 text-base">{selectedSlip.employee_name}</h4>
                <p className="text-slate-500 text-xs">
                  {selectedSlip.employee_job_title || 'Stylist'} • NIK: {selectedSlip.employee_nik || '-'}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 block uppercase">Periode Penggajian</span>
                <span className="font-bold text-xs text-slate-800">{selectedSlip.payroll_period_name}</span>
                <div className="mt-1">
                  <Badge variant="success" size="sm">
                    {selectedSlip.status}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Breakdown Rincian */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-3 bg-slate-100 font-bold text-slate-800 border-b border-slate-200">
                Rincian Pendapatan & Potongan
              </div>
              
              <div className="p-4 space-y-2.5">
                {/* 1. Gaji Pokok */}
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>1. Gaji Pokok (Base Salary):</span>
                  <span className="font-mono">Rp {selectedSlip.base_salary.toLocaleString('id-ID')}</span>
                </div>

                {/* 2. Komisi */}
                <div className="flex justify-between font-semibold text-emerald-600">
                  <span>2. Total Komisi Layanan (Services Commission):</span>
                  <span className="font-mono">+Rp {selectedSlip.total_commission.toLocaleString('id-ID')}</span>
                </div>

                {/* 3. Tunjangan & Komponen Dinamis */}
                {selectedSlip.items && selectedSlip.items.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <span className="font-bold text-slate-600 text-[11px] block uppercase">
                      Komponen Tambahan & Penyesuaian:
                    </span>
                    {selectedSlip.items.map((it, idx) => (
                      <div
                        key={idx}
                        className={`flex justify-between text-xs ${
                          it.type === 'EARNING' ? 'text-emerald-600 font-medium' : 'text-rose-600 font-medium'
                        }`}
                      >
                        <span>
                          {it.type === 'EARNING' ? '(+) ' : '(-) '} {it.name} {it.notes ? `(${it.notes})` : ''}
                        </span>
                        <span className="font-mono">
                          {it.type === 'EARNING' ? '+' : '-'}Rp {it.amount.toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Total Take-Home Pay Callout */}
            <div className="p-4 bg-slate-900 text-white rounded-2xl flex justify-between items-center shadow-md">
              <div>
                <span className="font-bold text-xs text-slate-400 block uppercase">TOTAL DITERIMA (TAKE-HOME PAY)</span>
                <span className="text-[11px] text-slate-300">Setelah penambahan komisi & pemotongan kasbon</span>
              </div>
              <span className="font-mono font-black text-xl text-emerald-400">
                Rp {selectedSlip.net_salary.toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        </Modal>
      )}

      {/* Download Success & Password Reminder Modal */}
      {downloadSuccessInfo.isOpen && (
        <Modal
          isOpen={true}
          onClose={() => setDownloadSuccessInfo({ ...downloadSuccessInfo, isOpen: false })}
          title="File PDF Terenkripsi Berhasil Diunduh"
          size="sm"
          footer={
            <Button
              variant="primary"
              onClick={() => setDownloadSuccessInfo({ ...downloadSuccessInfo, isOpen: false })}
              className="w-full"
            >
              Saya Mengerti
            </Button>
          }
        >
          <div className="space-y-3.5 p-2 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
              <Lock className="w-6 h-6" />
            </div>

            <h4 className="font-bold text-slate-900 text-sm">
              Dokumen Dilindungi Kata Sandi
            </h4>

            <p className="text-xs text-slate-600 leading-relaxed">
              File <span className="font-semibold text-slate-800">{downloadSuccessInfo.filename}</span> telah diunduh. Untuk membuka dokumen, masukkan kata sandi format <strong>YYYYMMDD</strong> (8 digit Tanggal Lahir Anda):
            </p>

            <div className="p-3 bg-slate-100 rounded-xl border border-slate-200">
              <span className="text-[11px] text-slate-500 block">Kata Sandi Buka PDF (Format Tanggal Lahir):</span>
              <span className="text-base font-black text-brand-600 font-mono tracking-wider">
                {downloadSuccessInfo.passwordHint}
              </span>
            </div>

            <p className="text-[11px] text-slate-400 italic">
              Catatan: Jangan bagikan kata sandi ini kepada pihak yang tidak berkepentingan demi menjaga kerahasiaan nominal gaji Anda.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default MyPayslipsPage;

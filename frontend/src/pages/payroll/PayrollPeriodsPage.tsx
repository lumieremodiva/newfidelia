import React, { useState, useEffect, useRef } from 'react';
import { payrollService } from '../../services/payrollService';
import {
  PayrollPeriod,
  PayrollRecord,
} from '../../types';
import {
  Play,
  FileText,
  Printer,
  Calendar,
  Search,
  Eye,
  CalendarRange,
  Users,
  Download,
  CheckSquare,
  Square,
  DollarSign,
  Trash2
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { DateRangePicker, DateRange } from '../../components/ui/DateRangePicker';
import { useToast } from '../../hooks/useToast';
import { useAuth } from '../../hooks/useAuth';
import { printArea } from '../../utils/print';

export const PayrollPeriodsPage: React.FC = () => {
  const toast = useToast();
  const { hasAnyPermission } = useAuth();
  const canDeletePeriods = hasAnyPermission(['payroll:delete', 'payroll:manage']);
  const [deletingPeriod, setDeletingPeriod] = useState<PayrollPeriod | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected period for viewing employee slips modal
  const [selectedPeriodForSlips, setSelectedPeriodForSlips] = useState<PayrollPeriod | null>(null);
  const [periodRecords, setPeriodRecords] = useState<PayrollRecord[]>([]);
  const [isRecordsLoading, setIsRecordsLoading] = useState<boolean>(false);

  // Checkbox state for multi-slip download/print
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);

  // Generate Payroll Modal State
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState<boolean>(false);
  const [periodName, setPeriodName] = useState<string>(() => {
    const d = new Date();
    return `Gaji Periode ${d.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}`;
  });

  // Date Range state for DateRangePicker in Modal (defaults to current month)
  const [dateRange, setDateRange] = useState<DateRange>(() => {
    const d = new Date();
    const start = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0];
    return { startDate: start, endDate: end };
  });

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isGenerateConfirmOpen, setIsGenerateConfirmOpen] = useState<boolean>(false);

  // Single employee slip detail modal
  const [viewSlip, setViewSlip] = useState<PayrollRecord | null>(null);

  // Batch Print Container State
  const [slipsToPrint, setSlipsToPrint] = useState<PayrollRecord[]>([]);
  const [isBatchPrintModalOpen, setIsBatchPrintModalOpen] = useState<boolean>(false);

  const deleteDraftPeriod = async () => {
    if (!deletingPeriod || !canDeletePeriods || isDeleting) return;
    setIsDeleting(true);
    try {
      await payrollService.deletePeriod(deletingPeriod.id);
      setPeriods(list => list.filter(period => period.id !== deletingPeriod.id));
      setDeletingPeriod(null);
      toast.success('Periode Penggajian Dihapus', deletingPeriod.period_name);
    } catch (error) {
      toast.error('Gagal Menghapus Periode', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setIsDeleting(false);
    }
  };

  const loadPayrollData = async () => {
    setIsLoading(true);
    try {
      const pList = await payrollService.getPeriods();
      setPeriods(pList || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Periode Penggajian', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPayrollData();
  }, []);

  const handleOpenSlipsModal = async (period: PayrollPeriod) => {
    setSelectedPeriodForSlips(period);
    setSelectedRecordIds([]);
    setIsRecordsLoading(true);
    try {
      const records = await payrollService.getPeriodRecords(period.id);
      setPeriodRecords(records || []);
    } catch (err: any) {
      toast.error('Gagal Memuat Data Slip Gaji', err.message);
    } finally {
      setIsRecordsLoading(false);
    }
  };

  const handleOpenGenerateModal = () => {
    const d = new Date();
    const start = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0];
    setDateRange({ startDate: start, endDate: end });
    setPeriodName(`Gaji Periode ${d.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}`);
    setIsGenerateModalOpen(true);
  };

  const handleDateRangeChange = (newRange: DateRange) => {
    setDateRange(newRange);
    try {
      if (newRange.startDate) {
        const dateObj = new Date(newRange.startDate);
        if (!isNaN(dateObj.getTime())) {
          const monthName = dateObj.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
          setPeriodName(`Gaji Periode ${monthName}`);
        }
      }
    } catch {
      // Ignore
    }
  };

  const handleFormSubmitGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!periodName.trim()) {
      toast.warning('Validasi Gagal', 'Nama periode wajib diisi.');
      return;
    }
    if (!dateRange.startDate || !dateRange.endDate) {
      toast.warning('Validasi Gagal', 'Rentang tanggal periode wajib dipilih.');
      return;
    }
    setIsGenerateConfirmOpen(true);
  };

  const executeGeneratePayroll = async () => {
    setIsGenerating(true);
    try {
      const created = await payrollService.generatePayroll(
        periodName.trim(),
        dateRange.startDate,
        dateRange.endDate
      );
      toast.success('Penggajian Berhasil Dibuat!', `Slip gaji untuk ${periodName} telah dihitung otomatis.`);
      setIsGenerateConfirmOpen(false);
      setIsGenerateModalOpen(false);
      await loadPayrollData();
      if (created) {
        handleOpenSlipsModal(created);
      }
    } catch (err: any) {
      toast.error('Gagal Generate Gaji', err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  // Format date to DD/MM/YYYY
  const formatDateDMY = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const cleanStr = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.split(' ')[0];
      const parts = cleanStr.split('-');
      if (parts.length === 3) {
        const y = parts[0];
        const m = parts[1].padStart(2, '0');
        const d = parts[2].padStart(2, '0');
        return `${d}/${m}/${y}`;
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

  // Checkbox handlers
  const handleToggleSelectAll = () => {
    if (selectedRecordIds.length === periodRecords.length) {
      setSelectedRecordIds([]);
    } else {
      setSelectedRecordIds(periodRecords.map((r) => r.id));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    if (selectedRecordIds.includes(id)) {
      setSelectedRecordIds((prev) => prev.filter((item) => item !== id));
    } else {
      setSelectedRecordIds((prev) => [...prev, id]);
    }
  };

  // Download / Print Handlers
  const handlePrintSingle = (record: PayrollRecord) => {
    setSlipsToPrint([record]);
    setIsBatchPrintModalOpen(true);
  };

  const handlePrintSelectedOrAll = () => {
    const targetSlips =
      selectedRecordIds.length > 0
        ? periodRecords.filter((r) => selectedRecordIds.includes(r.id))
        : periodRecords;

    if (targetSlips.length === 0) {
      toast.warning('Peringatan', 'Tidak ada slip gaji yang dipilih.');
      return;
    }

    setSlipsToPrint(targetSlips);
    setIsBatchPrintModalOpen(true);
  };

  const executeBrowserPrint = () => {
    printArea();
  };

  // Filter periods based on search
  const filteredPeriods = periods.filter((p) =>
    p.period_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.start_date.includes(searchQuery) ||
    p.end_date.includes(searchQuery)
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-xs font-bold border border-brand-200">
              Penggajian & Slip Gaji
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            Periode Penggajian & Slip Gaji
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Daftar periode penggajian staf dan penerbitan slip gaji resmi salon.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Play className="w-4 h-4" />}
          onClick={handleOpenGenerateModal}
          className="shadow-sm font-bold text-xs"
        >
          Generate Gaji Periode Baru
        </Button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama periode atau rentang tanggal..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium">
          Menampilkan <span className="font-bold text-slate-800">{filteredPeriods.length}</span> periode penggajian
        </div>
      </div>

      {/* Tabel Utama: Daftar Periode Penggajian */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="w-12 text-center font-bold">#</TableHead>
              <TableHead className="font-bold">Nama Periode</TableHead>
              <TableHead className="font-bold">Rentang Tanggal</TableHead>
              <TableHead className="text-center font-bold">Jumlah Staf</TableHead>
              <TableHead className="text-center font-bold w-36">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-slate-400 text-xs">
                  Memuat daftar periode penggajian...
                </TableCell>
              </TableRow>
            ) : filteredPeriods.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-slate-400 text-xs">
                  {searchQuery
                    ? 'Tidak ada periode yang cocok dengan pencarian.'
                    : 'Belum ada periode penggajian yang dibuat. Klik tombol "Generate Gaji Periode Baru" di atas.'}
                </TableCell>
              </TableRow>
            ) : (
              filteredPeriods.map((p, idx) => (
                <TableRow key={p.id} className="hover:bg-slate-50/80 transition-colors">
                  <TableCell className="text-center text-xs text-slate-500 font-mono">
                    {idx + 1}
                  </TableCell>
                  <TableCell>
                    <span className="font-bold text-slate-900">{p.period_name}</span>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-700">
                    {formatDateDMY(p.start_date)} - {formatDateDMY(p.end_date)}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant="default" size="sm">
                      {p.records_count || 0} Staf
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Eye className="w-3.5 h-3.5 text-brand-600" />}
                        onClick={() => handleOpenSlipsModal(p)}
                        className="text-xs py-1 px-3 font-semibold border-slate-200 hover:bg-slate-50"
                      >
                        Lihat Slip
                      </Button>
                      {canDeletePeriods && p.can_delete && (
                        <Button variant="ghost" size="icon" title="Hapus periode"
                          aria-label={'Hapus periode ' + p.period_name} className="text-rose-600"
                          onClick={() => setDeletingPeriod(p)}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal Generate Penggajian Periode Baru (Simple & Spacious XL) */}
      <Modal
        isOpen={isGenerateModalOpen}
        onClose={() => setIsGenerateModalOpen(false)}
        title="Generate Penggajian Periode Baru"
        size="xl"
        overflowVisible={true}
      >
        <form onSubmit={handleFormSubmitGenerate} className="space-y-6 py-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Kolom Kiri: Nama Periode */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Nama Periode Penggajian <span className="text-rose-500">*</span>
              </label>
              <Input
                value={periodName}
                onChange={(e) => setPeriodName(e.target.value)}
                placeholder="Contoh: Gaji Periode September 2026"
                required
              />
              <p className="text-[11px] text-slate-400">
                Nama periode otomatis terisi dan dapat Anda sesuaikan.
              </p>
            </div>

            {/* Kolom Kanan: Single Date Range Picker */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Rentang Tanggal Periode <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center">
                <DateRangePicker
                  value={dateRange}
                  onChange={handleDateRangeChange}
                  align="left"
                  placeholder="Pilih rentang tanggal penggajian"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Format: {formatDateDMY(dateRange.startDate)} - {formatDateDMY(dateRange.endDate)}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsGenerateModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              leftIcon={<Play className="w-4 h-4" />}
            >
              Hitung & Generate Gaji
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Daftar Slip Gaji Staf per Periode (dengan Download Individual & Batch Tick) */}
      <Modal
        isOpen={!!selectedPeriodForSlips}
        onClose={() => setSelectedPeriodForSlips(null)}
        title={`Daftar Slip Gaji: ${selectedPeriodForSlips?.period_name || ''}`}
        size="2xl"
      >
        {selectedPeriodForSlips && (
          <div className="space-y-4 py-1">
            {/* Header info dengan Total Beban Gaji yang ditampilkan khusus di Detail */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200 gap-3">
              <div>
                <p className="text-xs text-slate-500 font-medium">
                  Rentang Periode: <strong className="text-slate-900">{formatDateDMY(selectedPeriodForSlips.start_date)} - {formatDateDMY(selectedPeriodForSlips.end_date)}</strong>
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Total Staf Digaji: <strong className="text-slate-900">{periodRecords.length} Karyawan</strong>
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Total Beban Gaji</p>
                  <p className="text-lg font-mono font-black text-slate-900">
                    Rp {(selectedPeriodForSlips.total_payout || 0).toLocaleString('id-ID')}
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Printer className="w-3.5 h-3.5" />}
                  onClick={handlePrintSelectedOrAll}
                  className="font-bold text-xs"
                >
                  Download Slip Terpilih{selectedRecordIds.length > 0 ? ` (${selectedRecordIds.length})` : ''}
                </Button>
              </div>
            </div>

            {/* Selection status */}
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span>
                {selectedRecordIds.length > 0 ? (
                  <strong className="text-brand-600">{selectedRecordIds.length} dari {periodRecords.length} staf dipilih</strong>
                ) : (
                  'Centang staf pada tabel untuk mengunduh slip terpilih.'
                )}
              </span>
            </div>

            {/* Table with Checkbox */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="w-10 text-center">
                      <input
                        type="checkbox"
                        checked={periodRecords.length > 0 && selectedRecordIds.length === periodRecords.length}
                        onChange={handleToggleSelectAll}
                        className="w-4 h-4 rounded text-brand-600 border-slate-300 focus:ring-brand-500 cursor-pointer"
                        title="Pilih Semua Staf"
                      />
                    </TableHead>
                    <TableHead className="font-bold">Karyawan</TableHead>
                    <TableHead className="font-bold">Jabatan</TableHead>
                    <TableHead className="text-right font-bold">Gaji Pokok</TableHead>
                    <TableHead className="text-right font-bold text-emerald-700">Komisi POS</TableHead>
                    <TableHead className="text-right font-bold text-indigo-700">Tunjangan</TableHead>
                    <TableHead className="text-right font-bold text-rose-700">Potongan</TableHead>
                    <TableHead className="text-right font-bold text-slate-900">Take Home Pay</TableHead>
                    <TableHead className="text-center font-bold w-36">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isRecordsLoading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-8 text-slate-400 text-xs">
                        Memuat data slip staf...
                      </TableCell>
                    </TableRow>
                  ) : periodRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-8 text-slate-400 text-xs">
                        Tidak ada rekaman slip staf pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    periodRecords.map((r) => {
                      const isChecked = selectedRecordIds.includes(r.id);
                      return (
                        <TableRow
                          key={r.id}
                          className={`transition-colors ${
                            isChecked ? 'bg-brand-50/40 hover:bg-brand-50/60' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <TableCell className="text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleSelectOne(r.id)}
                              className="w-4 h-4 rounded text-brand-600 border-slate-300 focus:ring-brand-500 cursor-pointer"
                            />
                          </TableCell>
                          <TableCell>
                            <div className="font-bold text-slate-900">{r.employee_name}</div>
                            <div className="text-[11px] text-slate-400 font-mono">{r.employee_nik}</div>
                          </TableCell>
                          <TableCell>
                            <span className="text-xs text-slate-600 font-medium">{r.employee_job_title}</span>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-slate-700">
                            Rp {r.base_salary.toLocaleString('id-ID')}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-emerald-600 text-xs">
                            +Rp {r.total_commission.toLocaleString('id-ID')}
                          </TableCell>
                          <TableCell className="text-right font-mono text-indigo-600 text-xs">
                            +Rp {(r.total_earnings || 0).toLocaleString('id-ID')}
                          </TableCell>
                          <TableCell className="text-right font-mono text-rose-600 text-xs">
                            -Rp {(r.total_deductions || 0).toLocaleString('id-ID')}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-slate-900 text-xs">
                            Rp {r.net_salary.toLocaleString('id-ID')}
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* View Slip */}
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={<Eye className="w-3.5 h-3.5 text-brand-600" />}
                                onClick={() => setViewSlip(r)}
                                className="text-xs py-1 px-2 font-semibold border-slate-200 hover:bg-slate-50"
                                title="Lihat Rincian Slip"
                              >
                                Detail
                              </Button>
                              {/* Print Single Slip */}
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={<Download className="w-3.5 h-3.5 text-emerald-600" />}
                                onClick={() => handlePrintSingle(r)}
                                className="text-xs py-1 px-2 font-semibold border-slate-200 hover:bg-slate-50"
                                title="Download / Cetak Slip Ini"
                              >
                                Cetak
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="outline" onClick={() => setSelectedPeriodForSlips(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Slip Detail Modal (Single Preview) */}
      {viewSlip && (
        <Modal
          isOpen={true}
          onClose={() => setViewSlip(null)}
          title={`Slip Gaji: ${viewSlip.employee_name}`}
          size="md"
          footer={
            <>
              <Button variant="outline" onClick={() => setViewSlip(null)}>
                Tutup
              </Button>
              <Button
                variant="primary"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={() => {
                  handlePrintSingle(viewSlip);
                }}
              >
                Cetak / Download
              </Button>
            </>
          }
        >
          <div className="space-y-4 text-xs font-sans py-1">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900 text-base">{viewSlip.employee_name}</h4>
                <p className="text-slate-500 text-xs mt-0.5">
                  {viewSlip.employee_job_title} • NIK: {viewSlip.employee_nik}
                </p>
              </div>
              <Badge variant={viewSlip.status === 'PAID' ? 'success' : 'default'}>
                {viewSlip.status || 'DRAFT'}
              </Badge>
            </div>

            <div className="space-y-2.5 border-y border-slate-200 py-3 text-slate-700">
              <div className="flex justify-between font-semibold">
                <span>Gaji Pokok Dasar:</span>
                <span className="font-mono text-slate-900">Rp {viewSlip.base_salary.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between font-semibold text-emerald-700">
                <span>Total Komisi Pengerjaan (POS):</span>
                <span className="font-mono">+Rp {viewSlip.total_commission.toLocaleString('id-ID')}</span>
              </div>
              {viewSlip.items?.map((it, idx) => (
                <div
                  key={idx}
                  className={`flex justify-between ${it.type === 'EARNING' ? 'text-emerald-700' : 'text-rose-700'}`}
                >
                  <span>{it.name} {it.notes ? `(${it.notes})` : ''}:</span>
                  <span className="font-mono">
                    {it.type === 'EARNING' ? '+' : '-'}Rp {it.amount.toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-slate-900 text-white rounded-2xl flex justify-between items-baseline">
              <span className="font-bold text-sm text-slate-200">TOTAL GAJI BERSIH (THP):</span>
              <span className="font-mono font-black text-xl text-brand-400">
                Rp {viewSlip.net_salary.toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        </Modal>
      )}

      {/* Batch / Single Print Preview & Download Modal with Native Print Trigger */}
      {isBatchPrintModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsBatchPrintModalOpen(false)}
          title={`Download / Cetak Slip Gaji (${slipsToPrint.length} Karyawan)`}
          size="2xl"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsBatchPrintModalOpen(false)}>
                Tutup
              </Button>
              <Button
                variant="primary"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={executeBrowserPrint}
              >
                Cetak / Simpan PDF ({slipsToPrint.length} Slip)
              </Button>
            </>
          }
        >
          <div className="space-y-6 max-h-[70vh] overflow-y-auto p-2">
            <p className="text-xs text-slate-500">
              Pratinjau format slip gaji resmi. Klik tombol <strong>"Cetak / Simpan PDF"</strong> untuk mengunduh dokumen sebagai PDF atau mencetak ke printer.
            </p>

            {slipsToPrint.map((slip, index) => (
              <div
                key={slip.id || index}
                className="print-area bg-white p-6 rounded-2xl border-2 border-slate-300 text-slate-900 shadow-sm space-y-4 print:border-none print:shadow-none print:p-0 print:m-0 print:break-after-page"
              >
                {/* Header Slip */}
                <div className="flex justify-between items-start border-b pb-4 border-slate-200">
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">FIDELIA SALON</h2>
                    <p className="text-[11px] text-slate-500 uppercase tracking-widest font-semibold">
                      Slip Gaji Karyawan Resmi
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-slate-800">
                      {selectedPeriodForSlips?.period_name || 'Periode Penggajian'}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {selectedPeriodForSlips ? `${formatDateDMY(selectedPeriodForSlips.start_date)} - ${formatDateDMY(selectedPeriodForSlips.end_date)}` : ''}
                    </p>
                  </div>
                </div>

                {/* Info Karyawan */}
                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Nama Karyawan</span>
                    <span className="font-bold text-slate-900 text-sm">{slip.employee_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Jabatan / NIK</span>
                    <span className="font-bold text-slate-900">{slip.employee_job_title} ({slip.employee_nik})</span>
                  </div>
                </div>

                {/* Komponen Penghasilan & Potongan */}
                <div className="space-y-2 text-xs py-2">
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="font-medium text-slate-700">1. Gaji Pokok Dasar</span>
                    <span className="font-mono font-bold text-slate-900">
                      Rp {slip.base_salary.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 text-emerald-700">
                    <span className="font-medium">2. Komisi Pengerjaan Layanan (POS)</span>
                    <span className="font-mono font-bold">
                      +Rp {slip.total_commission.toLocaleString('id-ID')}
                    </span>
                  </div>
                  {slip.items?.map((item, itemIdx) => (
                    <div
                      key={itemIdx}
                      className={`flex justify-between py-1 border-b border-slate-100 ${
                        item.type === 'EARNING' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      <span className="font-medium">
                        • {item.name} {item.notes ? `(${item.notes})` : ''}
                      </span>
                      <span className="font-mono font-bold">
                        {item.type === 'EARNING' ? '+' : '-'}Rp {item.amount.toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Total Take Home Pay */}
                <div className="p-3.5 bg-slate-900 text-white rounded-xl flex justify-between items-center">
                  <span className="font-bold text-xs uppercase tracking-wider">Take Home Pay (Gaji Bersih)</span>
                  <span className="font-mono font-black text-lg text-emerald-400">
                    Rp {slip.net_salary.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}

      <ConfirmModal
        isOpen={!!deletingPeriod}
        onClose={() => { if (!isDeleting) setDeletingPeriod(null); }}
        onConfirm={deleteDraftPeriod}
        title="Hapus Periode Penggajian?"
        message={'Slip draf pada “' + (deletingPeriod?.period_name ?? '') +
          '” akan dihapus dari daftar. Komisi yang terkait dapat dimasukkan ke periode baru.'}
        variant="danger"
        isLoading={isDeleting}
      />

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={isGenerateConfirmOpen}
        onClose={() => setIsGenerateConfirmOpen(false)}
        onConfirm={executeGeneratePayroll}
        title="Konfirmasi Generate Penggajian"
        message={`Apakah Anda yakin ingin menghitung dan membuat rekap penggajian untuk "${periodName}" (${formatDateDMY(dateRange.startDate)} - ${formatDateDMY(dateRange.endDate)})?`}
        confirmText="Ya, Hitung & Generate"
        isLoading={isGenerating}
      />
    </div>
  );
};

export default PayrollPeriodsPage;

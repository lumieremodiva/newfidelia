import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { posService } from '../../services/posService';
import { ClosingSummaryResponse } from '../../types';
import { DateRangePicker, DateRange } from '../../components/ui/DateRangePicker';
import Button from '../../components/ui/Button';
import { printArea } from '../../utils/print';
import { Printer, RefreshCw, Wallet, CreditCard, Receipt, Percent, Landmark } from 'lucide-react';

const METHOD_LABELS: Record<string, string> = {
  CASH: 'Tunai (Cash)',
  QRIS: 'QRIS',
  DEBIT_CARD: 'Kartu Debit',
  CREDIT_CARD: 'Kartu Kredit',
  BANK_TRANSFER: 'Transfer Bank',
  DEPOSIT: 'Deposit Member',
};

const formatRupiah = (value?: number | null): string =>
  `Rp ${(value ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;

const todayKey = (): string => new Date().toISOString().slice(0, 10);

/**
 * Closing kasir / rekap shift.
 *
 * Shows exactly what the backend aggregates from PAID transactions (SUM() in SQL, not a float
 * loop) for the selected range, grouped by payment method, so the cash drawer can be
 * reconciled. Cashiers see their own drawer for the selected period (enforced server-side).
 */
export const ClosingShiftPage: React.FC = () => {
  const { hasAnyPermission, hasRole, isCashier } = useAuth();
  const toast = useToast();

  const today = todayKey();
  const [range, setRange] = useState<DateRange>({ startDate: today, endDate: today });
  const [summary, setSummary] = useState<ClosingSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const canSeeAllCashiers = hasRole('manager') || hasRole('super_admin') || hasRole('owner') || hasAnyPermission(['report:view']);

  const loadSummary = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await posService.getClosingSummary(range.startDate, range.endDate);
      setSummary(data);
    } catch (err: any) {
      setSummary(null);
      toast.error('Gagal Memuat Rekap Kasir', err?.message || 'Periksa koneksi ke server.');
    } finally {
      setIsLoading(false);
    }
  }, [range.startDate, range.endDate]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const breakdown = useMemo(
    () => Object.entries(summary?.payment_breakdown || {}).sort((a, b) => b[1] - a[1]),
    [summary]
  );

  const cards = [
    {
      label: 'Total Transaksi',
      value: `${summary?.total_sales_count ?? 0} transaksi`,
      icon: <Receipt className="w-5 h-5" />,
      accent: 'text-slate-900',
    },
    {
      label: 'Omzet (PAID)',
      value: formatRupiah(summary?.total_revenue),
      icon: <Wallet className="w-5 h-5" />,
      accent: 'text-emerald-700',
    },
    {
      label: 'Tunai di Laci',
      value: formatRupiah(summary?.total_cash),
      icon: <Landmark className="w-5 h-5" />,
      accent: 'text-brand-700',
    },
    {
      label: 'Non-Tunai',
      value: formatRupiah(summary?.total_non_cash),
      icon: <CreditCard className="w-5 h-5" />,
      accent: 'text-indigo-700',
    },
    {
      label: 'Total Diskon',
      value: formatRupiah(summary?.total_discount),
      icon: <Percent className="w-5 h-5" />,
      accent: 'text-rose-700',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Closing Kasir & Rekap Shift</h1>
          <p className="text-xs text-slate-500 mt-1">
            Rekonsiliasi laci kasir dari transaksi berstatus PAID
            {canSeeAllCashiers ? ' (semua kasir)' : (isCashier ? ' (shift Anda)' : ' (hanya shift Anda hari ini)')}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DateRangePicker value={range} onChange={(r) => setRange(r)} align="right" placeholder="Rentang tanggal" />
          <Button variant="outline" size="sm" leftIcon={<RefreshCw className="w-4 h-4" />} onClick={loadSummary} disabled={isLoading}>
            Segarkan
          </Button>
          <Button variant="primary" size="sm" leftIcon={<Printer className="w-4 h-4" />} onClick={() => printArea()} disabled={!summary}>
            Cetak
          </Button>
        </div>
      </div>

      {isLoading && !summary ? (
        <div className="h-64 flex items-center justify-center bg-white rounded-2xl border border-slate-200">
          <div className="flex flex-col items-center gap-3">
            <div className="w-9 h-9 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-slate-500">Memuat rekap kasir...</p>
          </div>
        </div>
      ) : (
        <div className="print-area space-y-6">
          <div className="hidden print:block">
            <h2 className="text-lg font-black">FIDELIA SALON — Rekap Kasir</h2>
            <p className="text-xs">
              Periode: {range.startDate} s/d {range.endDate}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {cards.map((card) => (
              <div key={card.label} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center gap-2 text-slate-400">
                  {card.icon}
                  <span className="text-[11px] font-bold uppercase tracking-wider">{card.label}</span>
                </div>
                <p className={`mt-2 text-lg font-black font-mono ${card.accent}`}>{card.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Rincian per Metode Pembayaran</h3>
              <p className="text-xs text-slate-500">Nominal bersih yang tercatat pada struk (sebelum potongan MDR).</p>
            </div>

            {breakdown.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada transaksi lunas pada rentang tanggal ini.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="text-left font-bold px-4 py-3">Metode</th>
                    <th className="text-right font-bold px-4 py-3">Nominal</th>
                    <th className="text-right font-bold px-4 py-3">Porsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {breakdown.map(([method, amount]) => {
                    const total = summary?.total_revenue || 0;
                    const share = total > 0 ? (amount / total) * 100 : 0;
                    return (
                      <tr key={method}>
                        <td className="px-4 py-3 font-semibold text-slate-800">{METHOD_LABELS[method] || method}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">{formatRupiah(amount)}</td>
                        <td className="px-4 py-3 text-right font-mono text-slate-500">{share.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50">
                  <tr>
                    <td className="px-4 py-3 font-black text-slate-900">Total</td>
                    <td className="px-4 py-3 text-right font-mono font-black text-slate-900">{formatRupiah(summary?.total_revenue)}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-500">100%</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
            <strong>Catatan rekonsiliasi:</strong> angka tunai di atas adalah nilai transaksi tunai yang
            tercatat. Uang fisik di laci = modal awal + total tunai − kembalian yang sudah diserahkan, dan
            tidak termasuk transaksi berstatus VOID (yang otomatis dikeluarkan dari rekap).
          </div>
        </div>
      )}
    </div>
  );
};

export default ClosingShiftPage;

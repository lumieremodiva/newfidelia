import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import apiClient from '../../services/api';
import { formatRupiah } from '../../utils/format';

type ReportTransaction = {
  id?: string;
  code: string;
  transaction_date: string;
  customer_name: string;
  therapists: string;
  status: string;
  discount: number;
  subtotal: number;
  amount_paid: number;
};

type ReportPage = {
  items: ReportTransaction[];
  total: number;
  paid_count: number;
  paid_total: number;
  page: number;
  page_size: number;
  years?: number[];
};

type ArchiveDetail = ReportTransaction & {
  items: { id: number; name: string; therapist: string; quantity: number; unit_price: number; subtotal: number }[];
};

const archiveYears = Array.from({ length: 9 }, (_, index) => 2022 - index);
const pendingYears = Array.from({ length: 5 }, (_, index) => 2026 - index);   // Tahun 2022-2026
const archiveStatuses: Record<string, string> = { Paid: 'Lunas', Input: 'Belum lunas', Cancel: 'Batal' };
const currentStatuses: Record<string, string> = { PAID: 'Lunas', VOID: 'Batal', REFUNDED: 'Dikembalikan' };
const titles = { current: 'Tahun 2027', pending: 'Tahun 2022-2026', archive: 'Tahun 2014-2022' };
const formatDate = (date: string) => date.split('-').reverse().join('/');
const formatCount = (count: number) => count.toLocaleString('id-ID');

export default function TransactionReportPage({ source }: { source: keyof typeof titles }) {
  const current = source === 'current';
  const pending = source === 'pending';
  const statusLabels = current ? currentStatuses : archiveStatuses;
  const [year, setYear] = useState(pending ? '2026' : '');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [report, setReport] = useState<ReportPage | null>(null);
  const years = current ? (report?.years ?? []) : (pending ? pendingYears : archiveYears);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [detail, setDetail] = useState<ArchiveDetail | null>(null);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setPhase('loading');
    const timeout = window.setTimeout(async () => {
      try {
        const url = current ? '/transaction-reports/current' : '/transaction-archive';
        const response = await apiClient.get<ReportPage>(url, {
          params: pending
            ? { year: year || '2026', status, search, page, source: 'kasir' }
            : { year, status, search, page, source: 'legacy' },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setReport(response.data);
          setPhase('ready');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(error instanceof Error ? error.message : 'Laporan gagal dimuat.');
          setPhase('error');
        }
      }
    }, 200);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [current, pending, year, status, search, page]);

  useEffect(() => {
    if (!selectedCode) return;
    const controller = new AbortController();
    apiClient.get<ArchiveDetail>(`/transaction-archive/${encodeURIComponent(selectedCode)}`, { signal: controller.signal })
      .then(response => {
        if (!controller.signal.aborted) setDetail(response.data);
      })
      .catch(error => {
        if (!controller.signal.aborted) setDetailError(error instanceof Error ? error.message : 'Detail gagal dimuat.');
      });
    return () => controller.abort();
  }, [selectedCode]);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">{titles[source]}</h1>
      {!pending && (
        <div className="grid items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Tahun</span>
            <select value={year} onChange={event => { setYear(event.target.value); setPage(1); }}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Semua tahun</option>
              {years.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Status</span>
            <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Semua status</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <Input label="Cari transaksi" placeholder="Kode atau nama pelanggan" value={search} maxLength={50}
            leftIcon={<Search className="h-4 w-4" />} onChange={event => { setSearch(event.target.value); setPage(1); }} />
        </div>
      )}

      {!pending && phase === 'loading' && <p role="status" className="text-sm text-slate-600">Memuat transaksi…</p>}
      {!pending && phase === 'error' && <p role="alert" className="text-sm text-rose-700">{error}</p>}

      {!pending && phase === 'ready' && report && (
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            ['Jumlah transaksi', formatCount(report.total)],
            ['Transaksi lunas', formatCount(report.paid_count)],
            ['Total pembayaran lunas', formatRupiah(report.paid_total)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
              <dt className="text-xs font-medium text-slate-500">{label}</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tanggal</TableHead>
              <TableHead>Kode transaksi</TableHead>
              <TableHead>Pelanggan</TableHead>
              <TableHead>Terapis</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Jumlah bayar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!pending && phase === 'ready' && report?.items.map(item => (
              <TableRow key={item.id ?? item.code}>
                <TableCell>{formatDate(item.transaction_date)}</TableCell>
                <TableCell>
                  {current && item.id ? (
                    <Link to={`/pos/history/${item.id}`} className="font-semibold text-brand-700 hover:underline">{item.code}</Link>
                  ) : (
                    <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => {
                      setDetail(null);
                      setDetailError('');
                      setSelectedCode(item.code);
                    }}>{item.code}</button>
                  )}
                </TableCell>
                <TableCell>{item.customer_name || '—'}</TableCell>
                <TableCell>{item.therapists || '—'}</TableCell>
                <TableCell>{statusLabels[item.status] ?? item.status}</TableCell>
                <TableCell className="text-right tabular-nums">{formatRupiah(item.amount_paid)}</TableCell>
              </TableRow>
            ))}
            {pending && <TableRow><TableCell colSpan={6}>Data transaksi 2022-2026 belum tersedia.</TableCell></TableRow>}
            {!pending && phase === 'ready' && report?.items.length === 0 &&
              <TableRow><TableCell colSpan={6}>Tidak ada transaksi yang cocok.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {!pending && phase === 'ready' && report && report.total > report.page_size && (
        <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
          <span>Halaman {formatCount(report.page)} dari {formatCount(Math.ceil(report.total / report.page_size))}</span>
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button>
          <Button size="sm" variant="outline" disabled={page * report.page_size >= report.total} onClick={() => setPage(page + 1)}>Berikutnya</Button>
        </div>
      )}

      <Modal isOpen={!!selectedCode} onClose={() => setSelectedCode(null)}
        title={`Transaksi ${selectedCode ?? ''}`} size="xl">
        {detailError && <p role="alert" className="text-sm text-rose-700">{detailError}</p>}
        {!detail && !detailError && <p role="status" className="text-sm text-slate-600">Memuat detail…</p>}
        {detail && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {formatDate(detail.transaction_date)} · {detail.customer_name || '—'} · {statusLabels[detail.status] ?? detail.status}
            </p>
            <Table>
              <TableHeader><TableRow>
                <TableHead>Item</TableHead><TableHead>Terapis</TableHead><TableHead>Qty</TableHead>
                <TableHead className="text-right">Harga</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {detail.items.map(item => <TableRow key={item.id}>
                  <TableCell>{item.name}</TableCell><TableCell>{item.therapist || '—'}</TableCell>
                  <TableCell>{item.quantity}</TableCell>
                  <TableCell className="text-right">{formatRupiah(item.unit_price)}</TableCell>
                  <TableCell className="text-right">{formatRupiah(item.subtotal)}</TableCell>
                </TableRow>)}
                {detail.items.length === 0 && <TableRow><TableCell colSpan={5}>Rincian item tidak tercatat.</TableCell></TableRow>}
              </TableBody>
            </Table>
            <dl className="ml-auto max-w-xs space-y-1 text-sm">
              <div className="flex justify-between gap-4"><dt>Total biaya</dt><dd>{formatRupiah(detail.subtotal)}</dd></div>
              <div className="flex justify-between gap-4"><dt>Diskon</dt><dd>{formatRupiah(detail.discount)}</dd></div>
              <div className="flex justify-between gap-4 font-bold"><dt>Jumlah bayar</dt><dd>{formatRupiah(detail.amount_paid)}</dd></div>
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
}

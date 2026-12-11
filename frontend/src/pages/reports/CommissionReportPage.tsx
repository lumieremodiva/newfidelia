import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Input from '../../components/ui/Input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import apiClient from '../../services/api';
import { formatRupiah } from '../../utils/format';

type EmployeeCommission = { employee_id: string; name: string; commission: number };

type CommissionDetail = {
  employee: EmployeeCommission;
  transactions: { transaction_id: string; date: string; code: string; customer_name: string; commission: number;
    services: { id: string; name: string; quantity: number }[] }[];
};

type CommissionReport = {
  employees: EmployeeCommission[];
  total_commission: number;
  unassigned_services: number;
};

export default function CommissionReportPage() {
  const { employeeId } = useParams();
  const [params, setParams] = useSearchParams();
  const month = params.get('month') ??
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' }).format(new Date());
  const monthQuery = '?month=' + encodeURIComponent(month);
  const [detail, setDetail] = useState<CommissionDetail | null>(null);
  const [report, setReport] = useState<CommissionReport | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!month) return;
    const controller = new AbortController();
    apiClient.get<CommissionReport | CommissionDetail>('/commissions/monthly-report', {
      params: { month, employee_id: employeeId },
      signal: controller.signal,
    })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if ('employee' in data) setDetail(data);
        else setReport(data);
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Laporan gagal dimuat.');
      });
    return () => controller.abort();
  }, [month, employeeId]);

  if (employeeId) {
    return (
      <div className="space-y-5">
        <Link to={'/laporan-komisi' + monthQuery} className="text-sm font-semibold text-brand-700 hover:underline">
          Kembali ke Laporan Komisi
        </Link>
        <h1 className="text-2xl font-bold text-slate-900">
          {detail ? 'Komisi ' + detail.employee.name : 'Detail Komisi Karyawan'}
        </h1>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {!detail && !error && <p role="status" className="text-sm text-slate-600">Memuat detail komisi…</p>}
        {detail && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {month} · Total komisi <strong>{formatRupiah(detail.employee.commission)}</strong>
            </p>
            <div className="rounded-xl border border-slate-200 bg-white">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Kode Transaksi</TableHead>
                  <TableHead>Pelanggan</TableHead>
                  <TableHead>Layanan yang Dikerjakan</TableHead>
                  <TableHead className="text-right">Komisi</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {detail.transactions.map(transaction => (
                    <TableRow key={transaction.transaction_id}>
                      <TableCell>{transaction.date.split('-').reverse().join('/')}</TableCell>
                      <TableCell>
                        <Link to={'/pos/history/' + transaction.transaction_id}
                          className="font-semibold text-brand-700 hover:underline">{transaction.code}</Link>
                      </TableCell>
                      <TableCell>{transaction.customer_name || '—'}</TableCell>
                      <TableCell>
                        <ul className="space-y-1">
                          {transaction.services.map(service => (
                            <li key={service.id}>{service.name}{service.quantity > 1 && ' ×' + service.quantity}</li>
                          ))}
                        </ul>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatRupiah(transaction.commission)}</TableCell>
                    </TableRow>
                  ))}
                  {detail.transactions.length === 0 && (
                    <TableRow><TableCell colSpan={5}>Belum ada komisi untuk bulan ini.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Laporan Komisi</h1>
          <p className="mt-1 text-sm text-slate-600">Komisi 10% dari nilai layanan lunas setelah diskon.</p>
        </div>
        <div className="w-full sm:w-52">
          <Input label="Bulan" type="month" value={month} onChange={event => {
            setReport(null);
            setError('');
            setParams({ month: event.target.value }, { replace: true });
          }} />
        </div>
      </div>

      {!month && <p className="text-sm text-slate-600">Pilih bulan laporan.</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {month && !report && !error && <p role="status" className="text-sm text-slate-600">Memuat laporan…</p>}
      {report && (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm font-medium text-slate-600">Total Komisi Bulan Ini</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{formatRupiah(report.total_commission)}</p>
          </div>
          {report.unassigned_services > 0 && (
            <p className="text-sm text-slate-600">
              {report.unassigned_services} item layanan tanpa catatan karyawan tidak masuk ke total.
            </p>
          )}
          <div className="rounded-xl border border-slate-200 bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Karyawan</TableHead>
                  <TableHead className="text-right">Total Komisi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.employees.map(employee => (
                  <TableRow key={employee.employee_id}>
                    <TableCell>
                      <Link to={'/laporan-komisi/' + employee.employee_id + monthQuery}
                        className="font-semibold text-brand-700 hover:underline">{employee.name}</Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(employee.commission)}</TableCell>
                  </TableRow>
                ))}
                {report.employees.length === 0 && <TableRow><TableCell colSpan={2}>Belum ada karyawan.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

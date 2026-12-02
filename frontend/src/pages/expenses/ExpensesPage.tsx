import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Trash2, Wallet } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { DateRangePicker, type DateRange } from '../../components/ui/DateRangePicker';
import { useAuth } from '../../hooks/useAuth';
import { cashService, type CashEntryInput, type CashSnapshot } from '../../services/cashService';
import { formatRupiah } from '../../utils/format';

const jakartaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short' });

export default function ExpensesPage() {
  const { hasRole, isSuperAdmin } = useAuth();
  const canManageCash = isSuperAdmin || hasRole('manager') || hasRole('sysadmin') || hasRole('owner');
  const [range, setRange] = useState<DateRange>(() => {
    const today = jakartaDate.format(new Date());
    return { startDate: today, endDate: today };
  });
  const [refresh, setRefresh] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CashSnapshot['entries'][number]>();
  const [deleteError, setDeleteError] = useState('');
  const [cash, setCash] = useState<CashSnapshot>();
  const [kind, setKind] = useState<CashEntryInput['kind']>('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef<{ id: string; input: CashEntryInput }>();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    cashService.get(range)
      .then(snapshot => {
        if (active) setCash(snapshot);
      })
      .catch(() => {
        if (active) setLoadError('Saldo dan transaksi kas gagal dimuat.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [range, refresh]);

  function reloadCash() {
    setLoading(true);
    setRefresh(value => value + 1);
  }

  async function deleteEntry() {
    if (!canManageCash || !deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await cashService.remove(deleteTarget.id);
      setDeleteTarget(undefined);
      setMessage('Transaksi kas dihapus dan saldo diperbarui.');
      reloadCash();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Transaksi kas gagal dihapus.');
    } finally {
      setDeleting(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || deleting || loading || loadError || (kind === 'deposit' && !canManageCash)) return;

    setMessage('');
    setSaveError('');
    const input = { kind, description: description.trim(), amount: Number(amount) };
    if (!input.description || !Number.isSafeInteger(input.amount) || input.amount < 1 || input.amount > 999999999999) {
      setSaveError('Isi keterangan dan nominal Rupiah bulat yang valid.');
      return;
    }

    setSaving(true);
    try {
      const previous = pending.current;
      if (!previous || previous.input.kind !== input.kind ||
          previous.input.description !== input.description || previous.input.amount !== input.amount) {
        pending.current = { id: crypto.randomUUID(), input };
      }
      await cashService.save(pending.current!.id, input);
      pending.current = undefined;
      setDescription('');
      setAmount('');
      setMessage(kind === 'deposit' ? 'Setoran kas tersimpan.' : 'Pengeluaran tersimpan.');
      reloadCash();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Transaksi kas gagal disimpan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Pengeluaran</h1>

      <section className="flex items-center gap-4 rounded-2xl bg-slate-900 p-5 text-white" aria-label="Saldo kas">
        <Wallet className="h-8 w-8 shrink-0 text-emerald-300" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-medium text-slate-200">Saldo Kas</h2>
          <p className="text-3xl font-bold tabular-nums" aria-live="polite">
            {cash && !loadError ? formatRupiah(cash.balance) : '–'}
          </p>
        </div>
      </section>

      {loadError && (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm text-rose-700">{loadError}</p>
          <Button variant="outline" onClick={reloadCash}>Muat ulang</Button>
        </div>
      )}

      <form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        {canManageCash && <div className="flex flex-wrap gap-2" role="group" aria-label="Jenis transaksi kas">
          <Button type="button" variant={kind === 'expense' ? 'primary' : 'outline'}
            aria-pressed={kind === 'expense'} disabled={saving} onClick={() => setKind('expense')}>
            Catat Pengeluaran
          </Button>
          <Button type="button" variant={kind === 'deposit' ? 'primary' : 'outline'}
            aria-pressed={kind === 'deposit'} disabled={saving} onClick={() => setKind('deposit')}>
            Tambah Saldo
          </Button>
        </div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Keterangan" value={description} onChange={e => setDescription(e.target.value)}
            placeholder={kind === 'expense' ? 'Contoh: Beli perlengkapan salon' : 'Contoh: Saldo awal'}
            required maxLength={200} disabled={saving} />
          <Input label="Nominal (Rp)" type="number" inputMode="numeric" min={1} max={999999999999}
            step={1} value={amount} onChange={e => setAmount(e.target.value)} required disabled={saving} />
        </div>
        {saveError && <p role="alert" className="text-sm text-rose-700">{saveError}</p>}
        {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
        <Button type="submit" isLoading={saving} disabled={loading || !!loadError}>
          {kind === 'expense' ? 'Simpan Pengeluaran' : 'Simpan Setoran'}
        </Button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white px-5 pt-5 pb-3">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Periode Transaksi</h2>
          <DateRangePicker value={range} onChange={value => {
            setLoading(true);
            setRange(value);
          }} placeholder="Rentang tanggal" />
        </div>
        <h2 className="mb-3 font-semibold text-slate-900">Transaksi Kas Terbaru</h2>
        {loading && <p className="pb-3 text-sm text-slate-500">Memuat transaksi kas…</p>}
        {!loading && !loadError && cash?.entries.length === 0 &&
          <p className="pb-3 text-sm text-slate-500">Tidak ada transaksi kas pada periode ini.</p>}
        {!loading && !loadError && !!cash?.entries.length && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-5 py-3">Tanggal</th>
                  <th scope="col" className="px-5 py-3">Keterangan</th>
                  <th scope="col" className="px-5 py-3">Jenis</th>
                  <th scope="col" className="px-5 py-3 text-right">Nominal</th>
                  {canManageCash && <th scope="col" className="px-5 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cash.entries.map(entry => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap px-5 py-3">
                      {new Date(entry.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' })}
                    </td>
                    <td className="break-words px-5 py-3">{entry.description}</td>
                    <td className="px-5 py-3">{entry.kind === 'deposit' ? 'Setoran' : 'Pengeluaran'}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums">
                      {formatRupiah(entry.kind === 'deposit' ? entry.amount : -entry.amount)}
                    </td>
                    {canManageCash && (
                      <td className="px-5 py-3 text-right">
                        <Button type="button" variant="ghost" size="icon" className="text-rose-700"
                          aria-label={`Hapus transaksi ${entry.description}`} title="Hapus transaksi"
                          disabled={saving || deleting} onClick={() => {
                            setDeleteError('');
                            setDeleteTarget(entry);
                          }}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        isOpen={!!deleteTarget && canManageCash}
        onClose={() => { if (!deleting) setDeleteTarget(undefined); }}
        onConfirm={deleteEntry}
        title="Hapus transaksi kas?"
        message={deleteError || `Catatan “${deleteTarget?.description ?? ''}” akan dihapus dan saldo kas dihitung ulang.`}
        variant="danger"
        isLoading={deleting}
      />
    </div>
  );
}

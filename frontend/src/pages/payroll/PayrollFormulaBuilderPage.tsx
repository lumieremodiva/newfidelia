import React, { useState, useEffect } from 'react';
import { payrollService } from '../../services/payrollService';
import {
  PayrollComponent,
  PayrollComponentType,
} from '../../types';
import {
  Calculator,
  Plus,
  TrendingUp,
  TrendingDown,
  Eye,
  Edit2,
  Trash2,
  Clock,
  Sparkles,
  Zap,
  Coffee,
  CalendarX,
  Code,
  CheckCircle2,
  XCircle,
  Play,
  BookOpen,
  Layers
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Badge from '../../components/ui/Badge';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table';
import { useToast } from '../../hooks/useToast';

// Daftar Variabel Dinamis Lengkap yang Didukung Engine
export const AVAILABLE_VARIABLES = [
  {
    tag: '{base_salary}',
    label: 'Gaji Pokok',
    description: 'Besaran gaji pokok dasar bulanan staf',
    sample: 3000000,
    category: 'Gaji',
  },
  {
    tag: '{days_in_month}',
    label: 'Hari Sebulan',
    description: 'Jumlah hari dalam periode (misal: 30 atau 31 hari)',
    sample: 30,
    category: 'Waktu',
  },
  {
    tag: '{total_present_days}',
    label: 'Hari Hadir',
    description: 'Jumlah hari staf hadir bekerja',
    sample: 24,
    category: 'Kehadiran',
  },
  {
    tag: '{total_late_days}',
    label: 'Hari Terlambat',
    description: 'Jumlah hari clock-in terlambat (di atas jam 09:30)',
    sample: 2,
    category: 'Keterlambatan',
  },
  {
    tag: '{total_late_minutes}',
    label: 'Menit Terlambat',
    description: 'Akumulasi total menit keterlambatan',
    sample: 45,
    category: 'Keterlambatan',
  },
  {
    tag: '{total_overtime_hours}',
    label: 'Jam Lembur',
    description: 'Jumlah jam lembur setelah jam 20:10 (durasi > 1 jam)',
    sample: 4,
    category: 'Lembur',
  },
  {
    tag: '{total_paid_leave_days}',
    label: 'Hari Cuti / Off',
    description: 'Jumlah hari libur resmi / Day-Off yang disetujui',
    sample: 4,
    category: 'Cuti',
  },
  {
    tag: '{total_holiday_attend_days}',
    label: 'Masuk Hari Libur',
    description: 'Jumlah hari masuk saat Hari Raya / Libur Nasional',
    sample: 1,
    category: 'Hari Libur',
  },
  {
    tag: '{total_weekend_alpha_days}',
    label: 'Alpha Akhir Pekan',
    description: 'Jumlah hari tidak masuk tanpa izin di hari Sabtu/Minggu',
    sample: 1,
    category: 'Absensi',
  },
  {
    tag: '{total_weekday_alpha_days}',
    label: 'Alpha Hari Biasa',
    description: 'Jumlah hari tidak masuk tanpa izin di hari Senin-Jumat',
    sample: 0,
    category: 'Absensi',
  },
  {
    tag: '{total_commission}',
    label: 'Total Komisi POS',
    description: 'Akumulasi komisi layanan kasir periode ini',
    sample: 450000,
    category: 'Komisi',
  },
];

export const QUICK_TEMPLATES = [
  {
    name: 'Denda Keterlambatan (>09:30)',
    formula: '{total_late_days} * 10000',
    type: 'DEDUCTION' as PayrollComponentType,
    description: 'Potongan Rp 10.000 per hari keterlambatan jika clock-in lewat 09:30',
    icon: Clock,
  },
  {
    name: 'Uang Lembur (>20:10 & >1 Jam)',
    formula: '{total_overtime_hours} * 10000',
    type: 'EARNING' as PayrollComponentType,
    description: 'Tambahan Rp 10.000 per jam lembur jika pulang setelah 20:10 dan durasi >1 jam',
    icon: Zap,
  },
  {
    name: 'Uang Makan Harian & Cuti Off',
    formula: '({total_present_days} + {total_paid_leave_days}) * 20000',
    type: 'EARNING' as PayrollComponentType,
    description: 'Uang makan Rp 20.000 per hari kerja hadir dan hari off berbayar',
    icon: Coffee,
  },
  {
    name: 'Bonus Uang Makan Hari Raya',
    formula: '{total_holiday_attend_days} * 20000',
    type: 'EARNING' as PayrollComponentType,
    description: 'Tambahan ekstra 1x uang makan (total 2x / double) jika masuk hari raya / libur nasional',
    icon: Sparkles,
  },
  {
    name: 'Denda Alpha Weekend (Sabtu/Minggu)',
    formula: '{total_weekend_alpha_days} * ({base_salary} / {days_in_month}) * 2',
    type: 'DEDUCTION' as PayrollComponentType,
    description: 'Potongan 2x upah harian untuk setiap ketidakhadiran tanpa izin di hari Sabtu atau Minggu',
    icon: CalendarX,
  },
];

export const PayrollFormulaBuilderPage: React.FC = () => {
  const toast = useToast();
  const [components, setComponents] = useState<PayrollComponent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Detail Modal State
  const [selectedCompDetail, setSelectedCompDetail] = useState<PayrollComponent | null>(null);

  // Create / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingComp, setEditingComp] = useState<PayrollComponent | null>(null);
  const [compName, setCompName] = useState<string>('');
  const [compType, setCompType] = useState<PayrollComponentType>('EARNING');
  const [formula, setFormula] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [isCompActive, setIsCompActive] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState<boolean>(false);

  // Simulator Test Result
  const [simulatedResult, setSimulatedResult] = useState<number | null>(null);

  // Playground custom sample values state
  const [customSamples, setCustomSamples] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    AVAILABLE_VARIABLES.forEach((v) => {
      initial[v.tag] = v.sample;
    });
    return initial;
  });

  // Delete State
  const [deletingComp, setDeletingComp] = useState<PayrollComponent | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const cList = await payrollService.getComponents();
      setComponents(cList || []);
      if (selectedCompDetail) {
        const updated = cList?.find((c) => c.id === selectedCompDetail.id);
        if (updated) setSelectedCompDetail(updated);
      }
    } catch (err: any) {
      toast.error('Gagal Memuat Data Komponen Gaji', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Run live formula simulation whenever formula or custom samples change
  useEffect(() => {
    if (!formula.trim()) {
      setSimulatedResult(null);
      return;
    }
    try {
      let evalStr = formula;
      AVAILABLE_VARIABLES.forEach((v) => {
        const sampleVal = customSamples[v.tag] !== undefined ? customSamples[v.tag] : v.sample;
        evalStr = evalStr.split(v.tag).join(String(sampleVal));
      });
      // Simple sanitized math evaluation for UI preview
      if (/^[0-9+\-*/().\s]+$/.test(evalStr)) {
        // eslint-disable-next-line no-eval
        const res = Function(`"use strict"; return (${evalStr})`)();
        if (typeof res === 'number' && !isNaN(res) && isFinite(res)) {
          setSimulatedResult(Math.round(res));
        } else {
          setSimulatedResult(null);
        }
      } else {
        setSimulatedResult(null);
      }
    } catch {
      setSimulatedResult(null);
    }
  }, [formula, customSamples]);

  const handleOpenAddModal = (template?: typeof QUICK_TEMPLATES[0]) => {
    setEditingComp(null);
    if (template) {
      setCompName(template.name);
      setCompType(template.type);
      setFormula(template.formula);
      setDescription(template.description);
    } else {
      setCompName('');
      setCompType('EARNING');
      setFormula('');
      setDescription('');
    }
    setIsCompActive(true);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (comp: PayrollComponent) => {
    setEditingComp(comp);
    setCompName(comp.name);
    setCompType(comp.type);
    setFormula(comp.formula || '');
    setDescription(comp.description || '');
    setIsCompActive(comp.is_active);
    setIsModalOpen(true);
  };

  const insertVariableIntoFormula = (tag: string) => {
    setFormula((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tag;
      return `${prev} ${tag}`;
    });
  };

  const handleSaveComponent = async () => {
    if (!compName.trim()) {
      toast.warning('Validasi Gagal', 'Nama komponen atau aturan rumus wajib diisi.');
      return;
    }

    if (!formula.trim()) {
      toast.warning('Validasi Gagal', 'Rumus formula wajib diisi.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingComp) {
        await payrollService.updateComponent(editingComp.id, {
          name: compName.trim(),
          type: compType,
          calculation_type: 'FORMULA',
          formula: formula.trim(),
          description: description.trim(),
          is_active: isCompActive,
        });
        toast.success('Berhasil', 'Formula komponen gaji berhasil diperbarui.');
      } else {
        await payrollService.createComponent({
          name: compName.trim(),
          type: compType,
          calculation_type: 'FORMULA',
          formula: formula.trim(),
          default_amount: 0,
          description: description.trim(),
          is_active: isCompActive,
        });
        toast.success('Berhasil', 'Formula komponen gaji baru berhasil disimpan.');
      }
      setIsModalOpen(false);
      setIsSaveConfirmOpen(false);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menyimpan', err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteComponent = async () => {
    if (!deletingComp) return;
    setIsDeleting(true);
    try {
      await payrollService.deleteComponent(deletingComp.id);
      toast.success('Berhasil', `Komponen "${deletingComp.name}" telah dihapus.`);
      setDeletingComp(null);
      loadData();
    } catch (err: any) {
      toast.error('Gagal Menghapus', err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter only components with formula or calculation_type === 'FORMULA'
  const formulaComponents = components.filter(
    (c) => c.calculation_type === 'FORMULA' || (c.formula && c.formula.trim().length > 0)
  );

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto animate-in fade-in duration-300">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-48 h-48 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-center gap-4 relative z-10">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-brand-500/30 shrink-0">
            <Calculator className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Formula & Rumus Dinamis Gaji
            </h1>
            <p className="text-slate-400 text-sm mt-0.5">
              Kelola dan rancang aturan perhitungan otomatis (Denda Jam Masuk, Lembur, Uang Makan, Libur Nasional, Alpha Weekend)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 relative z-10">
          <Button
            variant="primary"
            onClick={() => handleOpenAddModal()}
            className="flex items-center gap-2 shadow-lg shadow-brand-600/30"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Rumus Baru</span>
          </Button>
        </div>
      </div>

      {/* Quick Template Cards */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Template Kasus Khusus Siap Pakai
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {QUICK_TEMPLATES.map((tmpl, idx) => {
            const IconComponent = tmpl.icon;
            return (
              <div
                key={idx}
                className="bg-slate-900/90 border border-slate-800 hover:border-brand-500/50 rounded-xl p-4 transition-all duration-200 hover:shadow-lg hover:shadow-brand-500/5 flex flex-col justify-between group"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-brand-400 group-hover:bg-brand-500/20 transition-colors">
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <span className="font-semibold text-sm text-slate-200 group-hover:text-white">
                        {tmpl.name}
                      </span>
                    </div>
                    <Badge variant={tmpl.type === 'EARNING' ? 'success' : 'danger'}>
                      {tmpl.type === 'EARNING' ? '+ Tambahan' : '- Potongan'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {tmpl.description}
                  </p>
                  <div className="p-2 bg-slate-950/80 rounded-lg border border-slate-800/80 font-mono text-xs text-emerald-400 break-all">
                    {tmpl.formula}
                  </div>
                </div>

                <div className="pt-3 mt-2 border-t border-slate-800/60 flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenAddModal(tmpl)}
                    className="text-xs py-1 h-7 border-slate-700 hover:border-brand-500 hover:text-brand-300"
                  >
                    Gunakan Template Ini
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Variable Dictionary Section */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-brand-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Kamus Tag Variabel Dinamis
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Dihitung otomatis dari data presensi & gaji pokok staf
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {AVAILABLE_VARIABLES.map((v, i) => (
            <div
              key={i}
              className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 hover:border-slate-700 transition-colors space-y-1"
            >
              <div className="flex min-w-0 items-center justify-between gap-1">
                <span className="min-w-0 truncate font-mono text-xs font-bold text-brand-300 bg-brand-950/80 px-1.5 py-0.5 rounded border border-brand-800/50">
                  {v.tag}
                </span>
                <span className="text-[10px] text-slate-400 uppercase font-semibold bg-slate-800/60 px-1.5 py-0.2 rounded">
                  {v.category}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-200">{v.label}</p>
              <p className="text-[11px] text-slate-400 line-clamp-2">{v.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Formulas Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-bold text-white">
              Daftar Komponen Rumus Aktif ({formulaComponents.length})
            </h2>
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 text-center font-bold">#</TableHead>
              <TableHead className="font-bold">Nama Rumus</TableHead>
              <TableHead className="font-bold">Tipe Komponen</TableHead>
              <TableHead className="font-bold">Rumus Matematika (Formula)</TableHead>
              <TableHead className="font-bold">Keterangan Aturan</TableHead>
              <TableHead className="font-bold text-center">Status</TableHead>
              <TableHead className="font-bold text-center w-36">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-slate-500">
                  Memuat data rumus dinamis...
                </TableCell>
              </TableRow>
            ) : formulaComponents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-slate-500">
                  Belum ada rumus dinamis yang dibuat. Klik tombol "Buat Rumus Baru" atau pilih dari template di atas.
                </TableCell>
              </TableRow>
            ) : (
              formulaComponents.map((comp, idx) => (
                <TableRow key={comp.id} className="hover:bg-slate-800/40 transition-colors">
                  <TableCell className="text-center text-xs text-slate-500 font-mono">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="font-semibold text-slate-200">
                    {comp.name}
                  </TableCell>
                  <TableCell>
                    <Badge variant={comp.type === 'EARNING' ? 'success' : 'danger'}>
                      {comp.type === 'EARNING' ? (
                        <span className="flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" /> Pendapatan / Tambahan
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <TrendingDown className="w-3 h-3" /> Potongan / Denda
                        </span>
                      )}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="font-mono text-xs text-emerald-400 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800 inline-block max-w-md truncate">
                      {comp.formula || '-'}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-slate-400 max-w-xs truncate">
                    {comp.description || '-'}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant={comp.is_active ? 'success' : 'default'}>
                      {comp.is_active ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {/* 1. Detail Button (Far Left) */}
                      <button
                        title="Lihat Detail & Simulasi"
                        onClick={() => setSelectedCompDetail(comp)}
                        className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {/* 2. Edit Button (Middle) */}
                      <button
                        title="Edit Formula"
                        onClick={() => handleOpenEditModal(comp)}
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {/* 3. Delete Button (Far Right, Red) */}
                      <button
                        title="Hapus Rumus"
                        onClick={() => setDeletingComp(comp)}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal Buat / Edit Formula */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingComp ? 'Edit Formula Komponen Gaji' : 'Rancang Formula Gaji Baru'}
        size="xl"
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Nama Aturan / Komponen <span className="text-rose-400">*</span>
              </label>
              <Input
                placeholder="Contoh: Denda Terlambat > 09:30"
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Sifat Komponen <span className="text-rose-400">*</span>
              </label>
              <SearchableInfiniteSelect
                options={[
                  { label: 'Pendapatan / Tambahan (EARNING)', value: 'EARNING' },
                  { label: 'Potongan / Denda (DEDUCTION)', value: 'DEDUCTION' },
                ]}
                value={compType}
                onChange={(val) => setCompType(val as PayrollComponentType)}
              />
            </div>
          </div>

          {/* Formula Builder Editor with Interactive Chips */}
          <div className="space-y-3 bg-slate-950/80 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-brand-400 uppercase tracking-wider flex items-center gap-1.5">
                <Code className="w-4 h-4" /> Rumus Matematika (Formula Builder)
              </label>
              <span className="text-[11px] text-slate-400">
                Gunakan simbol standar: <code className="text-amber-400 font-bold">+ - * / ( )</code>
              </span>
            </div>

            {/* Clickable Variable Chips */}
            <div className="space-y-1.5">
              <span className="text-[11px] text-slate-400 font-medium">
                Klik tag di bawah untuk langsung menyisipkan ke rumus:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_VARIABLES.map((v) => (
                  <button
                    key={v.tag}
                    type="button"
                    onClick={() => insertVariableIntoFormula(v.tag)}
                    className="px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-800 hover:bg-brand-600 hover:text-white text-slate-200 border border-slate-700 hover:border-brand-500 transition-all flex items-center gap-1 shadow-sm active:scale-95"
                  >
                    <Plus className="w-3 h-3 text-brand-400 group-hover:text-white" />
                    <span>{v.tag}</span>
                    <span className="text-[10px] text-slate-400 font-sans">({v.label})</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Formula Text Area */}
            <div>
              <textarea
                rows={3}
                value={formula}
                onChange={(e) => setFormula(e.target.value)}
                placeholder="Contoh: {total_late_days} * 10000 atau {total_weekend_alpha_days} * ({base_salary} / {days_in_month}) * 2"
                className="w-full bg-slate-900 border border-slate-700 focus:border-brand-500 rounded-xl p-3 text-sm font-mono text-emerald-400 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>

            {/* Live Formula Simulation Preview */}
            <div className="p-3 bg-slate-900/90 rounded-lg border border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-slate-300 font-medium">
                  Hasil Simulasi Uji Rumus (Sample):
                </span>
              </div>
              {simulatedResult !== null ? (
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="font-mono font-bold text-sm text-emerald-400">
                    Rp {simulatedResult.toLocaleString('id-ID')}
                  </span>
                </div>
              ) : formula.trim() ? (
                <div className="flex items-center gap-2 text-rose-400">
                  <XCircle className="w-4 h-4" />
                  <span className="text-xs font-medium">Sintaks rumus belum lengkap/valid</span>
                </div>
              ) : (
                <span className="text-xs text-slate-500 italic">Masukkan rumus di atas</span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Keterangan Aturan / Catatan
            </label>
            <Input
              placeholder="Contoh: Berlaku untuk seluruh staf operasional jika clock-in terlambat"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <input
              type="checkbox"
              id="is_active_check"
              checked={isCompActive}
              onChange={(e) => setIsCompActive(e.target.checked)}
              className="w-4 h-4 text-brand-600 rounded bg-slate-800 border-slate-700 focus:ring-brand-500"
            />
            <label htmlFor="is_active_check" className="text-sm font-medium text-slate-200 cursor-pointer select-none">
              Aktifkan formula ini dalam proses otomatis hitung gaji bulanan
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
            <Button variant="ghost" onClick={() => setIsModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={() => setIsSaveConfirmOpen(true)}
              isLoading={isSaving}
            >
              Simpan Formula
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Detail & Simulasi Rumus */}
      <Modal
        isOpen={!!selectedCompDetail}
        onClose={() => setSelectedCompDetail(null)}
        title="Detail & Simulasi Rumus Gaji"
        size="lg"
      >
        {selectedCompDetail && (
          <div className="space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-white">{selectedCompDetail.name}</h3>
                <p className="text-xs text-slate-400">{selectedCompDetail.description || 'Tidak ada deskripsi'}</p>
              </div>
              <Badge variant={selectedCompDetail.type === 'EARNING' ? 'success' : 'danger'}>
                {selectedCompDetail.type === 'EARNING' ? '+ Tambahan / Pendapatan' : '- Potongan / Denda'}
              </Badge>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Formula Matematika yang Diterapkan
              </span>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-sm text-emerald-400 break-all">
                {selectedCompDetail.formula || '-'}
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Simulasi Perhitungan Interaktif
              </span>
              <div className="p-4 bg-slate-950/80 rounded-xl border border-slate-800 space-y-3">
                <p className="text-xs text-slate-400">
                  Ubah nilai variabel simulasi berikut untuk menguji hasil perhitungan:
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {AVAILABLE_VARIABLES.filter((v) =>
                    selectedCompDetail.formula?.includes(v.tag)
                  ).map((v) => (
                    <div key={v.tag} className="space-y-1">
                      <label className="text-xs text-slate-300 font-medium">
                        {v.label} ({v.tag})
                      </label>
                      <input
                        type="number"
                        value={customSamples[v.tag] !== undefined ? customSamples[v.tag] : v.sample}
                        onChange={(e) =>
                          setCustomSamples((prev) => ({
                            ...prev,
                            [v.tag]: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>

                {/* Calculate result for this detail */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Hasil Kalkulasi:</span>
                  <span className="font-mono font-bold text-base text-emerald-400">
                    {(() => {
                      try {
                        let str = selectedCompDetail.formula || '0';
                        AVAILABLE_VARIABLES.forEach((v) => {
                          const val =
                            customSamples[v.tag] !== undefined ? customSamples[v.tag] : v.sample;
                          str = str.split(v.tag).join(String(val));
                        });
                        if (/^[0-9+\-*/().\s]+$/.test(str)) {
                          const res = Function(`"use strict"; return (${str})`)();
                          return `Rp ${Math.round(res).toLocaleString('id-ID')}`;
                        }
                        return '-';
                      } catch {
                        return '-';
                      }
                    })()}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <Button variant="ghost" onClick={() => setSelectedCompDetail(null)}>
                Tutup
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const comp = selectedCompDetail;
                  setSelectedCompDetail(null);
                  handleOpenEditModal(comp);
                }}
              >
                Edit Rumus
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Simpan */}
      <ConfirmModal
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={handleSaveComponent}
        title="Simpan Aturan Formula?"
        message={`Apakah Anda yakin ingin menyimpan formula untuk "${compName}"? Formula ini akan diterapkan secara otomatis pada perhitungan gaji periode berikutnya.`}
        confirmText="Ya, Simpan Formula"
        cancelText="Periksa Kembali"
        variant="primary"
        isLoading={isSaving}
      />

      {/* Modal Konfirmasi Hapus */}
      <ConfirmModal
        isOpen={!!deletingComp}
        onClose={() => setDeletingComp(null)}
        onConfirm={handleDeleteComponent}
        title="Hapus Komponen Rumus"
        message={`Apakah Anda yakin ingin menghapus rumus "${deletingComp?.name}"? Komponen ini tidak akan lagi dihitung pada periode gaji berikutnya.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};

export default PayrollFormulaBuilderPage;

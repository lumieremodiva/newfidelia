import React, { useRef, useState } from 'react';
import { Download, Upload, FileSpreadsheet, AlertCircle, CheckCircle2 } from 'lucide-react';
import Button from './Button';
import Modal from './Modal';
import { useToast } from '../../hooks/useToast';
import {
  downloadExcel,
  uploadExcel,
  ExcelEntity,
  ImportResult,
} from '../../utils/excel';

interface ImportExportButtonsProps {
  entity: ExcelEntity;
  /** Import rights for this entity (export is available whenever the page itself is visible). */
  canImport?: boolean;
  /** Called after a successful import so the page can refresh its list. */
  onImported?: () => void | Promise<void>;
  className?: string;
}

/**
 * Reusable "Export / Import Excel" control for master-data pages.
 *
 * Export downloads the current dataset (usable as a template). Import upserts by the natural key
 * of each entity and reports per-row problems instead of failing silently.
 */
export const ImportExportButtons: React.FC<ImportExportButtonsProps> = ({
  entity,
  canImport = false,
  onImported,
  className = '',
}) => {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const filename = await downloadExcel(entity);
      toast.success('Export Berhasil', `File ${filename} diunduh.`);
    } catch (err: any) {
      toast.error('Export Gagal', err?.message || 'Tidak dapat mengunduh file.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset immediately so selecting the same file twice still fires onChange.
    event.target.value = '';
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      toast.error('Format Salah', 'File harus berformat .xlsx (Excel 2007 ke atas).');
      return;
    }

    setIsImporting(true);
    setResult(null);
    setFailure(null);
    try {
      const imported = await uploadExcel(entity, file);
      setResult(imported);
      if (imported.created + imported.updated > 0) {
        toast.success(
          'Import Berhasil',
          `${imported.created} data dibuat, ${imported.updated} diperbarui.`
        );
        await onImported?.();
      } else {
        toast.info('Tidak Ada Perubahan', 'File tidak berisi data baru.');
      }
    } catch (err: any) {
      const errResult: ImportResult | undefined = err?.result;
      if (errResult) {
        setResult(errResult);
        if (errResult.created + errResult.updated > 0) await onImported?.();
      } else {
        setFailure(err?.message || 'Import gagal.');
        toast.error('Import Gagal', err?.message || 'Periksa kembali file Anda.');
      }
    } finally {
      setIsImporting(false);
    }
  };

  const closeResult = () => {
    setResult(null);
    setFailure(null);
  };

  const errorRows = result?.errors || [];
  const savedRows = (result?.created ?? 0) + (result?.updated ?? 0);

  return (
    <div className={`flex items-center gap-2 shrink-0 ${className}`}>
      <Button
        variant="outline"
        size="sm"
        leftIcon={<Download className="w-4 h-4" />}
        onClick={handleExport}
        disabled={isExporting || isImporting}
        className="font-bold text-xs"
        title="Unduh data saat ini sebagai file Excel (bisa dipakai sebagai template)"
      >
        {isExporting ? 'Mengunduh...' : 'Export Excel'}
      </Button>

      {canImport && (
        <>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Upload className="w-4 h-4" />}
            onClick={() => fileInputRef.current?.click()}
            disabled={isExporting || isImporting}
            className="font-bold text-xs"
            title="Unggah file Excel untuk menambah / memperbarui data"
          >
            {isImporting ? 'Mengimpor...' : 'Import Excel'}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={handleFileSelected}
          />
        </>
      )}

      <Modal
        isOpen={result !== null || failure !== null}
        onClose={closeResult}
        title={errorRows.length > 0 || failure ? (savedRows > 0 ? 'Import Terhenti' : 'Import Dibatalkan') : 'Import Selesai'}
        size="md"
        footer={<Button variant="primary" onClick={closeResult}>Tutup</Button>}
      >
        {failure && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{failure}</span>
          </div>
        )}

        {result && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Dibuat</p>
                <p className="text-xl font-black text-emerald-800 font-mono">{result.created}</p>
              </div>
              <div className="p-3 bg-brand-50 border border-brand-200 rounded-xl">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Diperbarui</p>
                <p className="text-xl font-black text-brand-800 font-mono">{result.updated}</p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Baris Bermasalah</p>
                <p className="text-xl font-black text-slate-800 font-mono">{errorRows.length}</p>
              </div>
            </div>

            {errorRows.length === 0 ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <span>
                  Semua baris berhasil diproses.
                  {result.skipped > 0 && ` ${result.skipped} baris melewati kolom yang tidak boleh diubah lewat Excel (mis. Deposit).`}
                </span>
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-600">
                  {savedRows > 0
                    ? `${savedRows} baris sudah disimpan. Periksa hasilnya sebelum mengunggah ulang.`
                    : 'Tidak ada baris yang selesai diimpor. Perbaiki baris berikut lalu unggah ulang.'}
                </p>
                <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {errorRows.map((err, index) => (
                    <div key={`${err.row}-${index}`} className="p-3 text-xs flex items-start gap-2">
                      <span className="shrink-0 font-mono font-bold text-rose-600">Baris {err.row}</span>
                      {err.column && (
                        <span className="shrink-0 px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-semibold">
                          {err.column}
                        </span>
                      )}
                      <span className="text-slate-700">{err.message}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {!result && !failure && (
          <div className="text-sm text-slate-500 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5" /> Memproses file...
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ImportExportButtons;

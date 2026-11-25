import React, { useState, useEffect } from 'react';
import { useCamera } from '../../hooks/useCamera';
import { Camera, RefreshCw, CheckCircle2, AlertCircle, Sparkles, Clock, UserCheck } from 'lucide-react';
import Button from '../ui/Button';
import { Textarea } from '../ui/Input';
import { attendanceService } from '../../services/attendanceService';
import { useToast } from '../../hooks/useToast';
import { StylistSummary } from '../../types';

interface LiveCameraStreamProps {
  selectedEmployee: StylistSummary;
  statusType: 'CLOCK_IN' | 'CLOCK_OUT';
  onSuccess?: () => void;
}

export const LiveCameraStream: React.FC<LiveCameraStreamProps> = ({
  selectedEmployee,
  statusType,
  onSuccess
}) => {
  const {
    videoRef,
    canvasRef,
    isStreaming,
    error: cameraError,
    startCamera,
    stopCamera,
    switchCamera,
    captureWithWatermark,
    capturedImage,
    capturedBlob,
    clearCapture
  } = useCamera();

  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const toast = useToast();

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const handleCapture = async () => {
    try {
      await captureWithWatermark({
        employeeName: selectedEmployee.name,
        jobTitle: selectedEmployee.job_title,
        status: statusType,
        locationName: 'Fidelia Salon Main Branch'
      });
      toast.info('Foto Terambil & Watermark Tercetak', 'Silakan tinjau foto dan tekan tombol konfirmasi absensi.');
    } catch (err: any) {
      toast.error('Gagal Mengambil Foto', err.message || 'Pastikan stream kamera aktif.');
    }
  };

  const handleSubmitAttendance = async () => {
    if (!capturedBlob) {
      toast.error('Foto Wajib Diambil', 'Absensi Fidelia POS mewajibkan foto dari kamera langsung untuk verifikasi kehadiran.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (statusType === 'CLOCK_IN') {
        await attendanceService.clockIn({
          employee_id: selectedEmployee.id,
          photo_blob: capturedBlob,
          notes: notes
        });
        toast.success('Clock In Berhasil!', `Selamat bekerja, ${selectedEmployee.name}. Jam kehadiran telah dicatat.`);
      } else {
        await attendanceService.clockOut({
          employee_id: selectedEmployee.id,
          photo_blob: capturedBlob,
          notes: notes
        });
        toast.success('Clock Out Berhasil!', `Terima kasih atas kerja keras hari ini, ${selectedEmployee.name}.`);
      }

      clearCapture();
      setNotes('');
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast.error('Gagal Memproses Absensi', err.message || 'Terjadi kesalahan pada server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* Video / Snapshot Viewport */}
      <div className="w-full lg:w-3/5 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl relative flex flex-col items-center justify-center min-h-[380px]">
        {/* Hidden Canvas for Watermark Generation */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Live Video Stream */}
        {!capturedImage && (
          <div className="relative w-full h-full flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-auto max-h-[460px] object-cover"
            />

            {/* Stream HUD overlay */}
            <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1 bg-black/60 backdrop-blur-md rounded-full text-[11px] font-mono text-emerald-400 border border-emerald-500/30">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              LIVE WEBRTC HARDWARE STREAM
            </div>

            {/* Switch Camera Button */}
            <button
              onClick={switchCamera}
              className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black/80 text-white rounded-full backdrop-blur-md transition-colors"
              title="Ganti Kamera Depan/Belakang"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Face guideline frame */}
            <div className="absolute inset-10 border-2 border-dashed border-white/20 rounded-3xl pointer-events-none flex items-center justify-center">
              <span className="text-[11px] text-white/40 font-mono tracking-wider uppercase">
                Posisikan Wajah di Area Ini
              </span>
            </div>
          </div>
        )}

        {/* Watermarked Snapshot Preview */}
        {capturedImage && (
          <div className="relative w-full">
            <img
              src={capturedImage}
              alt="Watermarked Attendance Capture"
              className="w-full h-auto max-h-[460px] object-contain rounded-2xl"
            />
            <div className="absolute top-3 right-3 flex items-center gap-2">
              <button
                onClick={clearCapture}
                className="px-3 py-1.5 bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg backdrop-blur-md transition-colors flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Ambil Ulang Foto
              </button>
            </div>
          </div>
        )}

        {/* Camera Error Message */}
        {cameraError && !capturedImage && (
          <div className="p-8 text-center text-slate-300 max-w-md">
            <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
            <h4 className="font-bold text-white text-base">Kamera Tidak Dapat Diakses</h4>
            <p className="text-xs text-slate-400 mt-2">{cameraError}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={startCamera}
              className="mt-4 text-xs bg-slate-800 text-white border-slate-700"
            >
              Coba Hubungkan Kembali
            </Button>
          </div>
        )}
      </div>

      {/* Control & Verification Panel */}
      <div className="w-full lg:w-2/5 flex flex-col gap-4">
        {/* Employee Card */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-brand-100 text-brand-700 font-bold text-lg flex items-center justify-center shrink-0">
              {selectedEmployee.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 truncate">{selectedEmployee.name}</h3>
                <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <p className="text-xs text-slate-500">{selectedEmployee.job_title}</p>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Tipe Aksi Absensi:</span>
            <span
              className={`font-bold px-2.5 py-1 rounded-full text-xs ${
                statusType === 'CLOCK_IN'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {statusType === 'CLOCK_IN' ? '● CLOCK IN (MASUK)' : '● CLOCK OUT (PULANG)'}
            </span>
          </div>
        </div>

        {/* Security Rule Notice */}
        <div className="bg-slate-900 text-slate-300 p-4 rounded-xl text-xs space-y-2 border border-slate-800">
          <div className="flex items-center gap-2 text-brand-400 font-bold">
            <Sparkles className="w-4 h-4" />
            <span>Verifikasi Anti-Kecurangan:</span>
          </div>
          <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-400">
            <li>Unggah file foto dari galeri HP/laptop dinonaktifkan secara ketat.</li>
            <li>Stempel permanen otomatis: Nama, Tanggal, Jam WIB, dan Status kehadiran.</li>
            <li>Waktu kehadiran tercatat otomatis dari jam server presisi.</li>
          </ul>
        </div>

        {/* Notes Input */}
        <Textarea
          label="Catatan Kehadiran (Opsional)"
          placeholder="Contoh: Shift pagi persiapan salon, kondisi sehat..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
        />

        {/* Action Buttons */}
        {!capturedImage ? (
          <Button
            variant="primary"
            size="lg"
            leftIcon={<Camera className="w-5 h-5" />}
            onClick={handleCapture}
            disabled={!isStreaming}
            className="w-full shadow-lg shadow-brand-600/30"
          >
            Ambil Foto & Cetak Watermark
          </Button>
        ) : (
          <Button
            variant={statusType === 'CLOCK_IN' ? 'success' : 'primary'}
            size="lg"
            isLoading={isSubmitting}
            leftIcon={<CheckCircle2 className="w-5 h-5" />}
            onClick={handleSubmitAttendance}
            className="w-full shadow-lg"
          >
            {statusType === 'CLOCK_IN' ? 'Konfirmasi Clock In Sekarang' : 'Konfirmasi Clock Out Sekarang'}
          </Button>
        )}
      </div>
    </div>
  );
};

export default LiveCameraStream;

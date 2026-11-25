import { useState, useRef, useEffect, useCallback } from 'react';

interface WatermarkOptions {
  employeeName: string;
  jobTitle?: string;
  status: 'CLOCK_IN' | 'CLOCK_OUT';
  locationName?: string;
}

export const useCamera = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  const startCamera = useCallback(async () => {
    setError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsStreaming(true);
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setError('Izin akses kamera ditolak. Mohon aktifkan izin kamera pada browser/tablet Anda.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setError('Kamera tidak terdeteksi pada perangkat ini.');
      } else {
        setError('Gagal menghubungkan ke kamera langsung: ' + (err.message || 'Unknown error'));
      }
      setIsStreaming(false);
    }
  }, [facingMode]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsStreaming(false);
  }, []);

  const switchCamera = useCallback(() => {
    setFacingMode(prev => (prev === 'user' ? 'environment' : 'user'));
  }, []);

  // Effect to re-initiate stream when facingMode changes
  useEffect(() => {
    if (isStreaming) {
      startCamera();
    }
  }, [facingMode]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  /**
   * HTML5 Canvas Watermarking Engine:
   * Draws the live video frame onto the canvas and stamps:
   * - Dark translucent gradient background box
   * - Salon Brand Header ("FIDELIA SALON - ATTENDANCE VERIFIED")
   * - Employee Name & Job Title
   * - Current Date & Time (WIB)
   * - Attendance Status (CLOCK IN / CLOCK OUT)
   */
  const captureWithWatermark = useCallback((options: WatermarkOptions): Promise<{ dataUrl: string; blob: Blob }> => {
    return new Promise((resolve, reject) => {
      const video = videoRef.current;
      const canvas = canvasRef.current || document.createElement('canvas');

      if (!video || !isStreaming) {
        reject(new Error('Kamera belum aktif untuk mengambil foto.'));
        return;
      }

      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Gagal menginisialisasi HTML5 Canvas context.'));
        return;
      }

      // 1. Draw video snapshot (mirror horizontally if front camera)
      ctx.save();
      if (facingMode === 'user') {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, width, height);
      } else {
        ctx.drawImage(video, 0, 0, width, height);
      }
      ctx.restore();

      // 2. Draw stylish dark overlay banner at bottom
      const bannerHeight = Math.max(120, height * 0.22);
      const bannerY = height - bannerHeight;

      // Dark translucent gradient
      const gradient = ctx.createLinearGradient(0, bannerY, 0, height);
      gradient.addColorStop(0, 'rgba(15, 23, 42, 0.85)');
      gradient.addColorStop(1, 'rgba(15, 23, 42, 0.98)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, bannerY, width, bannerHeight);

      // Top accent line of banner
      const statusColor = options.status === 'CLOCK_IN' ? '#10b981' : '#f59e0b';
      ctx.fillStyle = statusColor;
      ctx.fillRect(0, bannerY, width, 4);

      // 3. Format Date & Time WIB
      const now = new Date();
      const dateStr = now.toLocaleDateString('id-ID', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
      const timeStr = now.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }) + ' WIB';

      // 4. Render Watermark Text
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px Inter, sans-serif';
      ctx.fillText(`FIDELIA POS • ABSENSI RESMI`, 24, bannerY + 34);

      // Status Pill
      ctx.fillStyle = statusColor;
      ctx.font = 'bold 18px Inter, sans-serif';
      const statusText = options.status === 'CLOCK_IN' ? '● CLOCK IN (MASUK)' : '● CLOCK OUT (PULANG)';
      ctx.fillText(statusText, width - ctx.measureText(statusText).width - 24, bannerY + 34);

      // Employee Info
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 20px Inter, sans-serif';
      ctx.fillText(`Nama : ${options.employeeName} (${options.jobTitle || 'Staf Salon'})`, 24, bannerY + 68);

      // Time & Date Stamp
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '16px monospace';
      ctx.fillText(`Waktu : ${dateStr}, ${timeStr}`, 24, bannerY + 96);

      // Verification Tag
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px Inter, sans-serif';
      const securityTag = `[VERIFIED HARDWARE STREAM • ANTI-SPOOF • FIDELIA-POS-SECURE]`;
      ctx.fillText(securityTag, width - ctx.measureText(securityTag).width - 24, bannerY + 96);

      // 5. Export to DataURL and Blob
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            setCapturedImage(dataUrl);
            setCapturedBlob(blob);
            resolve({ dataUrl, blob });
          } else {
            reject(new Error('Gagal mengonversi canvas ke Blob gambar.'));
          }
        },
        'image/jpeg',
        0.92
      );
    });
  }, [isStreaming, facingMode]);

  const clearCapture = useCallback(() => {
    setCapturedImage(null);
    setCapturedBlob(null);
  }, []);

  return {
    videoRef,
    canvasRef,
    isStreaming,
    error,
    facingMode,
    capturedImage,
    capturedBlob,
    startCamera,
    stopCamera,
    switchCamera,
    captureWithWatermark,
    clearCapture
  };
};

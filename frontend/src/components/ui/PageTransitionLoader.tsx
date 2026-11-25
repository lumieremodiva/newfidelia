import React from 'react';
import { Sparkles } from 'lucide-react';

interface PageTransitionLoaderProps {
  message?: string;
  subMessage?: string;
}

export const PageTransitionLoader: React.FC<PageTransitionLoaderProps> = ({
  message = 'Memuat Halaman...',
  subMessage = 'Menyiapkan data salon & antarmuka sistem...',
}) => {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/70 backdrop-blur-md transition-all duration-300 animate-in fade-in">
      <div className="relative flex flex-col items-center p-8 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl max-w-sm w-full mx-4 text-center">
        {/* Glow behind the icon */}
        <div className="absolute -top-10 w-24 h-24 bg-brand-500/30 rounded-full blur-2xl pointer-events-none" />

        {/* Animated Brand Logo Icon with Spinner */}
        <div className="relative mb-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 via-brand-500 to-purple-600 flex items-center justify-center shadow-lg shadow-brand-500/40 animate-pulse">
            <Sparkles className="w-8 h-8 text-white animate-spin" style={{ animationDuration: '3s' }} />
          </div>
          <div className="absolute -inset-1 rounded-2xl border-2 border-brand-400/40 animate-ping pointer-events-none" style={{ animationDuration: '2s' }} />
        </div>

        {/* Loading Text */}
        <h3 className="text-lg font-bold text-white tracking-tight flex items-center justify-center gap-1.5">
          {message}
        </h3>
        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
          {subMessage}
        </p>

        {/* Progress Bar Animation */}
        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-6">
          <div className="h-full bg-gradient-to-r from-brand-500 via-purple-500 to-brand-400 rounded-full animate-indeterminate" />
        </div>
      </div>
    </div>
  );
};

export default PageTransitionLoader;

import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { authService } from '../../services/authService';
import { useToast } from '../../hooks/useToast';
import { Lock, User, ArrowRight, AlertCircle, X, RefreshCw } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import PageTransitionLoader from '../../components/ui/PageTransitionLoader';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuth } = useAuthStore();
  const toast = useToast();

  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const [errorModal, setErrorModal] = useState<{ isOpen: boolean; title: string; message: string }>({
    isOpen: false,
    title: '',
    message: '',
  });

  const from = location.state?.from?.pathname || '/dashboard';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setErrorModal({
        isOpen: true,
        title: 'Data Belum Lengkap',
        message: 'Silakan masukkan username/email dan kata sandi Anda.',
      });
      return;
    }

    setIsLoading(true);
    try {
      const response = await authService.login({
        username_or_email: username.trim(),
        password: password,
      });

      setAuth(response.user, response.token);
      toast.success('Login Berhasil!', `Selamat datang kembali, ${response.user.employee?.name || response.user.username}.`);

      setIsTransitioning(true);

      // Brief transition delay for smoother UX
      setTimeout(() => {
        const userRoles = response.user?.roles || [];
        const isStylistOnly =
          userRoles.some((r) => r.slug === 'senior_stylist' || r.slug === 'junior_assistant') &&
          !userRoles.some((r) => r.slug === 'super_admin');

        if (from === '/dashboard' && isStylistOnly) {
          navigate('/komisi-saya', { replace: true });
        } else {
          navigate(from, { replace: true });
        }
      }, 500);
    } catch (err: any) {
      const errMsg = err.response?.data?.error || err.message || 'Username atau password yang Anda masukkan tidak sesuai.';
      setErrorModal({
        isOpen: true,
        title: 'Kredensial Tidak Sesuai',
        message: errMsg.includes('invalid credentials') || errMsg.includes('Username/Email') 
          ? 'Username atau kata sandi yang Anda masukkan salah. Pastikan huruf besar/kecil (case-sensitive) sudah benar dan coba lagi.'
          : errMsg,
      });
      toast.error('Gagal Masuk', errMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-slate-950 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      {/* Page Transition Loader when login is successful */}
      {isTransitioning && (
        <PageTransitionLoader
          message="Mengalihkan ke Dashboard..."
          subMessage="Memverifikasi hak akses & menyiapkan sesi..."
        />
      )}

      {/* Error Popup Modal */}
      {errorModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-rose-100 relative animate-in zoom-in-95 duration-200">
            {/* Close Icon */}
            <button
              type="button"
              onClick={() => setErrorModal({ ...errorModal, isOpen: false })}
              className="absolute top-5 right-5 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Error Icon & Title */}
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-4 shadow-lg shadow-rose-200/50">
                <AlertCircle className="w-9 h-9" />
              </div>

              <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">
                {errorModal.title}
              </h3>

              <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-xs">
                {errorModal.message}
              </p>

              {/* Action Buttons */}
              <div className="w-full mt-6 space-y-2">
                <Button
                  variant="primary"
                  size="lg"
                  leftIcon={<RefreshCw className="w-4 h-4" />}
                  onClick={() => setErrorModal({ ...errorModal, isOpen: false })}
                  className="w-full bg-rose-600 hover:bg-rose-700 focus:ring-rose-500 font-bold shadow-lg shadow-rose-600/30"
                >
                  Coba Masuk Lagi
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Glow Effects */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-brand-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/20 bg-white/95 p-5 shadow-2xl backdrop-blur-xl sm:rounded-3xl sm:p-8">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-600 to-brand-400 text-white font-black text-2xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-brand-600/30">
            F
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">FIDELIA POS</h1>
          <p className="text-xs text-slate-500 mt-1">Sistem Manajemen & Kasir Salon Terpadu</p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <Input
            label="Username / Email"
            placeholder="Masukkan username atau email..."
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            leftIcon={<User className="w-4 h-4" />}
            required
            autoFocus
          />

          <Input
            label="Kata Sandi"
            type="password"
            placeholder="Masukkan kata sandi..."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            rightIcon={<ArrowRight className="w-4 h-4" />}
            className="w-full font-bold shadow-lg shadow-brand-600/30 mt-2"
          >
            Login
          </Button>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;

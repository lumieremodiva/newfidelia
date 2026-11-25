import { useToastStore, ToastType } from '../store/useToastStore';

export const useToast = () => {
  const { addToast, removeToast, toasts } = useToastStore();

  const success = (title: string, message?: string, duration?: number) => {
    addToast({ title, message, type: 'success', duration });
  };

  const error = (title: string, message?: string, duration?: number) => {
    addToast({ title, message, type: 'error', duration });
  };

  const warning = (title: string, message?: string, duration?: number) => {
    addToast({ title, message, type: 'warning', duration });
  };

  const info = (title: string, message?: string, duration?: number) => {
    addToast({ title, message, type: 'info', duration });
  };

  return {
    toasts,
    addToast,
    removeToast,
    success,
    error,
    warning,
    info
  };
};

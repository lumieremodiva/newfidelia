import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

// Relative by default: nginx proxies /api/v1 in production and the Vite dev server proxies it
// during `npm run dev`. The old absolute http://localhost:8080 fallback pointed at the end
// user's own machine whenever the bundle was built without VITE_API_URL.
const BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

// Request interceptor to attach JWT Token
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = sessionStorage.getItem('fidelia_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle data envelope and 401 Unauthorized
apiClient.interceptors.response.use(
  (response) => {
    if (response.data && typeof response.data === 'object' && 'data' in response.data && 'success' in response.data) {
      return {
        ...response,
        data: response.data.data
      };
    }
    return response;
  },
  (error: AxiosError) => {
    // Surface the backend validation message instead of the generic
    // "Request failed with status code 400" so the cashier knows what to fix.
    const payload = error.response?.data as { error?: unknown } | undefined;
    if (payload && typeof payload === 'object' && typeof payload.error === 'string' && payload.error.trim() !== '') {
      error.message = payload.error;
    }

    if (error.response?.status === 401) {
      // Clear session and redirect to login if not already there
      sessionStorage.removeItem('fidelia_token');
      sessionStorage.removeItem('fidelia_user');
      localStorage.removeItem('fidelia_token');
      localStorage.removeItem('fidelia_user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;

/// <reference types="vite/client" />
import axios from 'axios';

const PUBLIC_PATHS = [
  '/login',
  '/register',
  '/signup',
  '/verify-email',
  '/verification-sent',
  '/reset-password',
];

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL, 
  withCredentials: true, 
});

// Interceptor de Resposta
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('@DevFlow:token');
      localStorage.removeItem('@DevFlow:user');
      delete api.defaults.headers.common['Authorization'];
      window.dispatchEvent(new Event('userLoggedOut'));

      const isPublicRoute = PUBLIC_PATHS.includes(window.location.pathname);
      if (!isPublicRoute) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
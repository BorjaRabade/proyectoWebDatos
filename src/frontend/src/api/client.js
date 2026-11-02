import axios from 'axios';

export const TOKEN_KEY = 'token';
export const AUTH_EXPIRED_EVENT = 'auth:expired';

// Rutas relativas: en desarrollo las reenvía Vite y en producción nginx (mismo origen, sin CORS)
const client = axios.create({ baseURL: import.meta.env.VITE_API_URL || '' });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Token caducado o inválido: se avisa a la app para cerrar la sesión
client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && localStorage.getItem(TOKEN_KEY)) {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  }
);

export const errorMessage = (error, fallback) => error.response?.data?.error || fallback;

export default client;

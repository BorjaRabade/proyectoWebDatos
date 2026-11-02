import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo Vite reenvía /api al API Gateway (mismo origen que en producción con nginx)
const proxyTarget = process.env.VITE_PROXY_TARGET || 'http://localhost:8080';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: '0.0.0.0',
    proxy: {
      '/api': { target: proxyTarget, changeOrigin: false, xfwd: true },
      '/api-docs': { target: proxyTarget, changeOrigin: true },
    },
    watch: {
      usePolling: true, // Obligatorio para HMR en Docker con Windows
    }
  }
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 2000,
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:18081',
      '/ws': { target: 'ws://127.0.0.1:18081', ws: true },
    },
  },
  optimizeDeps: {
    exclude: ['@ais/world'],
  },
});

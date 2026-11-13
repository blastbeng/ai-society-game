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
      // The dev UI can be pointed at another server (a scratch world, the build
      // host) without editing this file: AIS_API=http://127.0.0.1:18083.
      '/api': process.env.AIS_API ?? 'http://127.0.0.1:18081',
      '/ws': { target: (process.env.AIS_API ?? 'http://127.0.0.1:18081').replace(/^http/, 'ws'), ws: true },
    },
  },
  optimizeDeps: {
    exclude: ['@ais/world'],
  },
});

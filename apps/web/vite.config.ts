import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  define: {
    'process.env.VITE_API_BASE_URL': JSON.stringify(
      process.env.VITE_API_BASE_URL ?? 'http://localhost:8787/api/v1'
    ),
    'process.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(
      process.env.VITE_TURNSTILE_SITE_KEY ?? ''
    ),
  },
  build: {
    rollupOptions: {
      output: {
        assetFileNames: (info) =>
          info.name?.endsWith('.png') || info.name?.endsWith('.jpg') || info.name?.endsWith('.jpeg') || info.name?.endsWith('.webp') ? 'assets/images/[name][extname]' : 'assets/[name][extname]',
      },
    },
  },
});

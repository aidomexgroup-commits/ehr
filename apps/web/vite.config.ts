import path from 'node:path';
import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Serve the approved EHR logo as the favicon from the assets dir.
const logoPath = path.resolve('assets/EHR Housewave Logo.png');
const logoExists = fs.existsSync(logoPath);
const faviconFilename = logoExists ? 'assets/EHR Housewave Logo.png' : 'public/favicon.png';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve('src'),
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
  server: {
    fs: {
      // Allow the Vite dev server to serve project root assets (the approved logo).
      allow: [path.resolve('.')],
    },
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

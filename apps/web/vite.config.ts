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
  build: {
    rollupOptions: {
      output: {
        assetFileNames: (info) =>
          info.name?.endsWith('.png') || info.name?.endsWith('.jpg') || info.name?.endsWith('.jpeg') || info.name?.endsWith('.webp')
            ? 'assets/images/[name][extname]'
            : 'assets/[name][extname]',
      },
    },
  },
});

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/node_modules/lucide-react/')) {
            return 'vendor-ui';
          }
          if (
            id.includes('/node_modules/pdfjs-dist/') ||
            id.includes('/node_modules/jszip/') ||
            id.includes('/node_modules/exceljs/')
          ) {
            return 'doc-parsers';
          }
          if (id.includes('/src/data/germanDeepCurriculum') || id.includes('/src/data/alphabets_german')) {
            return 'lang-data-de';
          }
          if (id.includes('/src/data/fullTracksRomance')) {
            return 'lang-data-romance';
          }
          if (id.includes('/src/data/fullTracksGermanicSlavic')) {
            return 'lang-data-germanic-slavic';
          }
          if (id.includes('/src/data/fullTracksArabicJapanese')) {
            return 'lang-data-ar-ja';
          }
          if (id.includes('/src/data/fullTracksKoreanRussian')) {
            return 'lang-data-ko-ru';
          }
          if (id.includes('/src/data/fullTracksChinese')) {
            return 'lang-data-zh';
          }
          if (id.includes('/src/data/fullTracksPractice')) {
            return 'lang-data-practice';
          }
          return undefined;
        },
      },
    },
  },
});

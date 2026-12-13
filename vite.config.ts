import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

function getAllowedDevHosts(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1']);
  const candidates = [
    process.env.APP_URL,
    ...(process.env.ALLOWED_ORIGINS?.split(',') ?? []),
    ...(process.env.VITE_ALLOWED_HOSTS?.split(',') ?? []),
  ];
  for (const raw of candidates) {
    const val = raw?.trim();
    if (!val || val === '*') continue;
    try {
      const hostname = val.includes('://') ? new URL(val).hostname : val.split(':')[0];
      if (hostname) hosts.add(hostname.toLowerCase());
    } catch {
      // Ignore malformed host entries
    }
  }
  return Array.from(hosts);
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    host: process.env.VITE_DEV_HOST?.trim() || '127.0.0.1',
    port: 3000,
    allowedHosts: getAllowedDevHosts(),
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

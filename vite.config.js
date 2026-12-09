import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(`${(process.env.WORKERS_CI_COMMIT_SHA || 'lokal').slice(0, 7)} ${new Date().toISOString().slice(0, 16)}Z`) },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
});

import { defineConfig } from 'vite';

export default defineConfig({
  base: './',

  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/assets/reference/**'] },
  },

  optimizeDeps: { entries: ['index.html'] },

  build: {
    outDir: 'dist',
    target: 'es2022',
  },
});

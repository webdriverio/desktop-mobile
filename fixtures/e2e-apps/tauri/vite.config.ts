import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // Use relative paths for assets
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        splash: resolve(__dirname, 'splash.html'),
        transient: resolve(__dirname, 'transient.html'),
      },
    },
  },
  // Ensure workspace packages are resolved correctly
  resolve: {
    preserveSymlinks: false,
  },
});

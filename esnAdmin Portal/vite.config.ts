import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  optimizeDeps: {
    include: ['@reduxjs/toolkit', 'react-redux'],
    force: true,
    esbuildOptions: {
      target: 'es2020',
    },
  },
  define: {
    global: 'globalThis',
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          redux: ['@reduxjs/toolkit', 'react-redux'],
        },
      },
    },
  },
  esbuild: {
    target: 'es2020',
  },
  server: {
    port: 3001,
    open: true,
  },
  preview: {
    port: 4173,
  },
})

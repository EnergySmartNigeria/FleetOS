import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

const APP_BUILD_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'fleetos-admin-emit-version-json',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify(
            {
              buildId: APP_BUILD_ID,
              builtAt: new Date().toISOString(),
            },
            null,
            2,
          ),
        })
      },
    },
  ],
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
    __APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID),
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

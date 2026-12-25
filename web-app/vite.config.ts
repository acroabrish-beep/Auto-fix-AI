import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    // Dev-only: the campus API (server.ts) runs separately; production serves both from one origin.
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Keep one shared Three.js core chunk across workshop/campus scenes,
          // while leaving optional examples (e.g., RectAreaLight data) lazy.
          if (id.replace(/\\/g, '/').endsWith('/node_modules/three/build/three.module.js')) {
            return 'three-core';
          }
        },
      },
    },
  },
})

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
})

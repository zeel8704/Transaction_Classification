import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Proxy backend API calls to the local server (where functions/main.py runs).
    // Adjust hostname/port if your backend runs elsewhere.
    proxy: {
      '/groq-fallback': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/categorize': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/kpis': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/excel': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
})

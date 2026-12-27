import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const api = process.env.API_URL || 'http://127.0.0.1:4000';
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: { proxy: { '/api': api, '/renders': 'http://localhost:3000', '/uploads': api } },
});

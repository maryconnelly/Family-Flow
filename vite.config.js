import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Down to Safari 12 so the family iPad (stuck on iOS 12) can run the kids' chore chart.
  build: {
    target: ['safari12', 'chrome87', 'edge88', 'firefox78'],
    cssTarget: ['safari12', 'chrome87', 'edge88', 'firefox78'],
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
});

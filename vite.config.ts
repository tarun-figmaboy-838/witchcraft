import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Vite serves `public/` as-is (runtime assets only). Editable sources live in `design/`
// and are never imported by the app, so they stay out of the production bundle.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});

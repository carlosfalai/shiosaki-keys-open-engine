import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE || './',
  server: {
    port: 5177,
    host: '127.0.0.1',
  },
  preview: {
    port: 5177,
    host: '127.0.0.1',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});

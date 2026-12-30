import { defineConfig } from 'vite';

// 使用相对 base，便于在抖音小站/任意子路径下部署静态产物
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    cssTarget: ['chrome80', 'safari13'],
  },
  server: {
    host: true,
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: true,
    port: 4173,
  },
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
    reporters: ['default'],
  },
});

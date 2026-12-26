import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
const entry = fileURLToPath(new URL('./preview.html', import.meta.url));
const outDir = fileURLToPath(new URL('../../../dist/ui-slice-preview', import.meta.url));

/**
 * 独立预览构建（仅第一波切片 UI，不替换 App.tsx，也不注册正式 Service Worker）。
 * 运行：npx vite build --config src/ui/slice/vite.preview.config.ts
 * 产物：dist/ui-slice-preview/preview.html（相对资源路径，可由任意静态服务器托管）。
 */
export default defineConfig({
  root: here,
  base: './',
  plugins: [react()],
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    rollupOptions: {
      input: entry,
    },
  },
});

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
const entry = fileURLToPath(new URL('./preview.html', import.meta.url));
const outDir = fileURLToPath(new URL('../../../dist/ui-slice-preview', import.meta.url));
const workspaceRoot = fileURLToPath(new URL('../../../', import.meta.url));
const realAudioEntry = resolve(workspaceRoot, 'src', 'audio', 'slice', 'index.ts');
const audioRuntimeAlias = existsSync(realAudioEntry)
  ? realAudioEntry
  : fileURLToPath(new URL('./previewAudioFallback.ts', import.meta.url));

/**
 * 独立预览构建（仅第一波切片 UI，不替换 App.tsx，也不注册正式 Service Worker）。
 * 运行：npx vite build --config src/ui/slice/vite.preview.config.ts
 * 产物：dist/ui-slice-preview/preview.html（相对资源路径，可由任意静态服务器托管）。
 * 音频：若根仓库已合并音频模块（src/audio/slice/index.ts）则接入真实 useSliceAudio；
 * 否则回退到只读降级绑定（明确显示“音频引擎未接入”，不会播放任何声音）。
 * 公共资源始终取根仓库 public/，以便真实音频构建把 audio/slice-01 一并拷入产物。
 */
export default defineConfig({
  root: here,
  base: './',
  publicDir: resolve(workspaceRoot, 'public'),
  plugins: [react()],
  resolve: {
    alias: {
      '@slice-audio-runtime': audioRuntimeAlias,
    },
  },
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

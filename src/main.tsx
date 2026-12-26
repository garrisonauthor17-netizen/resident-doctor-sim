import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
import './assets/slice/tokens/slice01.css';
import './styles/base.css';
import './styles/slice.css';
import './styles/career-slice.css';
import './styles/art-integration.css';
import './styles/video-case.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('未找到应用挂载节点 #root。');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// 仅生产构建注册 Service Worker；开发模式不注册，避免缓存热更新产物。
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error: unknown) => {
      console.warn('[night-shift] Service Worker 注册失败，本次仍可在线使用。', error);
    });
  });
}

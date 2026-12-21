import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyTheme } from './utils/theme';
import { getToken } from './utils/auth';
import './assets/fonts/material-symbols-subset.css';
import './index.css';

// 为同源 /api/model/* 请求自动附加登录态 Bearer Token，配合后端强制鉴权
if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
    if (url.startsWith('/api/model/') || url.startsWith('/api/openmaic/')) {
      const token = getToken();
      if (token) {
        const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
        if (!headers.has('Authorization')) {
          headers.set('Authorization', `Bearer ${token}`);
        }
        return nativeFetch(input, { ...init, headers });
      }
    }
    return nativeFetch(input, init);
  };
}

// 版本更新后动态分包哈希变更或网络瞬断时，自动刷新一次拉取最新入口（15 秒内仅触发一次防止死循环）
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const key = 'examcraft_chunk_reload_ts';
      const lastTs = Number(sessionStorage.getItem(key) || '0');
      if (Date.now() - lastTs > 15000) {
        sessionStorage.setItem(key, String(Date.now()));
        event.preventDefault();
        window.location.reload();
      }
    } catch {}
  });
}

applyTheme();

// 注册轻量 App-Shell Service Worker（仅生产环境），支持添加到主屏幕独立启动
if (typeof window !== 'undefined' && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

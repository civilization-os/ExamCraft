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

applyTheme();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

import React from 'react';

/**
 * 全局轻量非阻塞通知事件总线，替代原生 alert() 以保持工作台心流。
 */
const TOAST_EVENT = 'examcraft-global-toast';

export function showAppToast({ type = 'info', title = '', message = '', duration = 3800 } = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(TOAST_EVENT, {
      detail: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        title,
        message,
        duration
      }
    })
  );
}

export function subscribeAppToast(handler) {
  if (typeof window === 'undefined') return () => {};
  const listener = (event) => {
    if (event?.detail) handler(event.detail);
  };
  window.addEventListener(TOAST_EVENT, listener);
  return () => window.removeEventListener(TOAST_EVENT, listener);
}

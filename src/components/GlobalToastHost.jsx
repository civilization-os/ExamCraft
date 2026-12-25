import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { subscribeAppToast } from '../utils/toast';

const TONE_MAP = {
  success: {
    container: 'bg-surface-container-lowest border-secondary/40 text-on-surface',
    iconWrap: 'bg-secondary/12 text-secondary',
    icon: 'check_circle'
  },
  warning: {
    container: 'bg-surface-container-lowest border-amber-500/40 text-on-surface',
    iconWrap: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    icon: 'warning'
  },
  error: {
    container: 'bg-surface-container-lowest border-error/40 text-on-surface',
    iconWrap: 'bg-error/12 text-error',
    icon: 'error'
  },
  achievement: {
    container: 'bg-gradient-to-r from-amber-50 via-surface-container-lowest to-emerald-50/70 dark:from-amber-950/60 dark:via-surface-container-lowest dark:to-emerald-950/40 border-amber-400/60 text-on-surface',
    iconWrap: 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
    icon: 'workspace_premium'
  },
  info: {
    container: 'bg-surface-container-lowest border-primary/30 text-on-surface',
    iconWrap: 'bg-primary/12 text-primary',
    icon: 'info'
  }
};

export default function GlobalToastHost() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    return subscribeAppToast((toast) => {
      setToasts((prev) => [...prev.slice(-2), toast]);
      const timeout = Math.max(1800, Number(toast.duration) || 3800);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== toast.id));
      }, timeout);
    });
  }, []);

  useEffect(() => {
    if (toasts.length === 0) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setToasts((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toasts.length]);

  const dismiss = (id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div
      className="pointer-events-none fixed top-16 right-4 z-[120] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const tone = TONE_MAP[toast.type] || TONE_MAP.info;
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: [0.05, 0.7, 0.1, 1] } }}
              exit={{ opacity: 0, y: -8, scale: 0.96, transition: { duration: 0.15, ease: [0.3, 0, 0.8, 0.15] } }}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 m3-surface-3 backdrop-blur-md ${tone.container}`}
            >
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone.iconWrap}`} aria-hidden="true">
                <span className="material-symbols-outlined text-[18px]">{tone.icon}</span>
              </span>
              <div className="min-w-0 flex-1 text-xs leading-relaxed">
                {toast.title && <p className="font-semibold text-[13px] text-on-surface">{toast.title}</p>}
                {toast.message && <p className="text-on-surface-variant">{toast.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="关闭通知"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/[0.07] hover:text-on-surface transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

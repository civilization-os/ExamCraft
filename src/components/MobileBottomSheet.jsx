import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';

/**
 * 移动端原生感底部抽屉 / 桌面端居中对话框统一容器
 * - < sm：从屏幕底部滑出的圆角抽屉，带拖拽条视觉与 iOS 安全区底部留白
 * - sm+：常规居中圆角弹窗
 */
export default function MobileBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  icon,
  headerRight = null,
  footer = null,
  maxWidthClass = 'sm:max-w-lg',
  maxHeightClass = 'max-h-[88dvh]',
  bodyClassName = 'px-4 sm:px-5 py-3.5',
  zIndexClass = 'z-[90]',
  closeLabel = '关闭',
  hideHeader = false,
  children
}) {
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      panelRef.current?.focus({ preventScroll: true });
    }, 30);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus({ preventScroll: true });
      }
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center sm:p-4`}
          role="dialog"
          aria-modal="true"
          aria-label={typeof title === 'string' ? title : closeLabel}
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
          />

          {/* Sheet / Modal panel */}
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.05, 0.7, 0.1, 1] } }}
            exit={{ opacity: 0, y: 32, transition: { duration: 0.18, ease: [0.3, 0, 0.8, 0.15] } }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${maxWidthClass} ${maxHeightClass} flex flex-col bg-surface-container-lowest text-on-surface rounded-t-[28px] sm:rounded-3xl border border-outline-variant/40 m3-surface-3 overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0 focus:outline-none`}
          >
            {/* Mobile drag handle visual indicator */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
              <div className="w-10 h-1 rounded-full bg-outline-variant/70" />
            </div>

            {!hideHeader && (
              <div className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-outline-variant/25 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  {icon && (
                    <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{icon}</span>
                    </div>
                  )}
                  <div className="min-w-0">
                    {title && (
                      <h3 className="text-[15px] sm:text-base font-bold text-on-surface truncate leading-tight">
                        {title}
                      </h3>
                    )}
                    {subtitle && (
                      <p className="text-[11px] text-on-surface-variant truncate mt-0.5">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {headerRight}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={closeLabel}
                    className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-on-surface/[0.07] active:scale-95 transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable Body */}
            <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}>
              {children}
            </div>

            {/* Optional Sticky Footer */}
            {footer && (
              <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-outline-variant/25 bg-surface-container-low/60">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

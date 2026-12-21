import React, { useState, useRef, useEffect, useCallback } from 'react';

const VIEW_SIZE = 240;
const OUTPUT_SIZE = 160;
const MAX_ZOOM = 3;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export default function AvatarCropModal({ imageSrc, onCancel, onConfirm }) {
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const imgRef = useRef(null);
  const dragRef = useRef(null);

  const baseScale = naturalSize.w > 0 && naturalSize.h > 0
    ? Math.max(VIEW_SIZE / naturalSize.w, VIEW_SIZE / naturalSize.h)
    : 1;
  const dispW = naturalSize.w * baseScale * zoom;
  const dispH = naturalSize.h * baseScale * zoom;
  const maxX = Math.max(0, (dispW - VIEW_SIZE) / 2);
  const maxY = Math.max(0, (dispH - VIEW_SIZE) / 2);

  const clampOffset = useCallback((x, y, z = zoom) => {
    const w = naturalSize.w * baseScale * z;
    const h = naturalSize.h * baseScale * z;
    const mx = Math.max(0, (w - VIEW_SIZE) / 2);
    const my = Math.max(0, (h - VIEW_SIZE) / 2);
    return { x: clamp(x, -mx, mx), y: clamp(y, -my, my) };
  }, [naturalSize.w, naturalSize.h, baseScale, zoom]);

  useEffect(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setErrorMsg('');
  }, [imageSrc]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [onCancel]);

  if (!imageSrc) return null;

  const handlePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleZoomChange = (nextZoom) => {
    const z = clamp(Number(nextZoom) || 1, 1, MAX_ZOOM);
    setZoom(z);
    setOffset((prev) => clampOffset(prev.x, prev.y, z));
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + delta);
  };

  const handleConfirm = () => {
    const img = imgRef.current;
    if (!img || !naturalSize.w || !naturalSize.h) return;
    setIsExporting(true);
    setErrorMsg('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('浏览器不支持头像裁剪');
      }
      const ratio = OUTPUT_SIZE / VIEW_SIZE;
      const drawW = dispW * ratio;
      const drawH = dispH * ratio;
      const drawX = OUTPUT_SIZE / 2 + offset.x * ratio - drawW / 2;
      const drawY = OUTPUT_SIZE / 2 + offset.y * ratio - drawH / 2;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      let dataUrl = canvas.toDataURL('image/webp', 0.86);
      if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 76_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      }
      if (dataUrl.length > 78_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.68);
      }
      if (dataUrl.length > 78_000) {
        throw new Error('压缩后体积仍过大，请换一张简洁的图片');
      }
      onConfirm?.(dataUrl);
    } catch (err) {
      setErrorMsg(err?.message || '裁剪失败，请重试');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="裁剪头像"
        className="w-full sm:max-w-[360px] rounded-t-[26px] sm:rounded-3xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-4 pb-3 border-b border-outline-variant/20 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-on-surface">调整头像位置</h4>
            <p className="text-[11px] text-on-surface-variant mt-0.5">拖动画面移动，滑动或滚轮缩放</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="取消裁剪"
            className="w-8 h-8 rounded-full hover:bg-surface-container text-on-surface-variant flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-5 flex flex-col items-center gap-4">
          {/* Circular Crop Viewport */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="relative overflow-hidden rounded-2xl bg-slate-900 select-none touch-none cursor-grab active:cursor-grabbing border border-outline-variant/30"
            style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="待裁剪头像预览"
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                setNaturalSize({
                  w: img.naturalWidth || img.width || 1,
                  h: img.naturalHeight || img.height || 1
                });
              }}
              className="absolute max-w-none pointer-events-none select-none"
              style={{
                width: naturalSize.w ? dispW : VIEW_SIZE,
                height: naturalSize.h ? dispH : VIEW_SIZE,
                left: '50%',
                top: '50%',
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`
              }}
            />
            {/* Circular cutout mask */}
            <div
              className="absolute inset-0 rounded-full pointer-events-none ring-2 ring-white/85"
              style={{ boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.56)' }}
              aria-hidden="true"
            />
          </div>

          {/* Zoom Controls */}
          <div className="w-full flex items-center gap-3 px-1">
            <span className="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0">zoom_out</span>
            <input
              type="range"
              min="1"
              max={MAX_ZOOM}
              step="0.02"
              value={zoom}
              onChange={(e) => handleZoomChange(e.target.value)}
              aria-label="缩放比例"
              className="flex-1 accent-primary cursor-pointer"
            />
            <span className="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0">zoom_in</span>
            <span className="text-[11px] font-mono tabular-nums text-on-surface-variant w-9 text-right">
              {zoom.toFixed(1)}x
            </span>
          </div>

          {errorMsg && (
            <div className="w-full px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-400">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-2.5 border-t border-outline-variant/15">
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="text-xs text-on-surface-variant hover:text-on-surface px-2.5 py-2 rounded-xl hover:bg-surface-container cursor-pointer whitespace-nowrap"
          >
            重置位置
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-10 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface-variant cursor-pointer whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="button"
              disabled={isExporting || !naturalSize.w}
              onClick={handleConfirm}
              className="h-10 px-5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isExporting ? '裁剪中…' : '确认裁剪'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

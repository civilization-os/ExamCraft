import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';

const COLORS = ['#10b981', '#f59e0b', '#3b82f6', '#8b5cf6', '#f43f5e', '#06b6d4', '#eab308'];

/**
 * 轻量无依赖的礼花爆点 / 礼花雨庆祝动效（纯 transform + opacity，尊重 prefers-reduced-motion）
 * - variant="burst"：固定视口层，从点击位置炸开 24 粒彩色纸屑与丝带（~0.9s）
 * - variant="shower"：完成一组时全屏顶部落下 58 粒彩带礼花雨（~2.6s）
 */
export default function CelebrationBurst({ triggerKey, origin = null, variant = 'burst' }) {
  const reducedMotion = useMemo(() => {
    try {
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    } catch {
      return false;
    }
  }, []);

  const particles = useMemo(() => {
    if (!triggerKey || reducedMotion) return [];
    const count = variant === 'shower' ? 58 : 24;
    let seed = Number(triggerKey) % 2147483647 || 1337;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    return Array.from({ length: count }, (_, i) => {
      const color = COLORS[i % COLORS.length];
      if (variant === 'shower') {
        return {
          id: i,
          color,
          left: `${4 + rand() * 92}%`,
          driftX: (rand() - 0.5) * 200,
          fallY: 520 + rand() * 340,
          rotate: (rand() - 0.5) * 720,
          delay: rand() * 0.45,
          duration: 1.8 + rand() * 1.0,
          w: 7 + rand() * 6,
          h: 8 + rand() * 10,
          round: rand() > 0.65
        };
      }
      const angle = (Math.PI * 2 * i) / count + (rand() - 0.5) * 0.28;
      const dist = 68 + rand() * 105;
      return {
        id: i,
        color,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist - 28,
        rotate: (rand() - 0.5) * 520,
        w: 6 + rand() * 6,
        h: 6 + rand() * 8,
        round: i % 3 === 0
      };
    });
  }, [triggerKey, variant, reducedMotion]);

  if (!triggerKey || reducedMotion || particles.length === 0 || typeof document === 'undefined') {
    return null;
  }

  if (variant === 'shower') {
    return createPortal(
      <div
        key={`shower-${triggerKey}`}
        className="pointer-events-none fixed inset-x-0 top-0 h-dvh overflow-hidden z-[130]"
        aria-hidden="true"
      >
        {particles.map((p) => (
          <motion.span
            key={p.id}
            initial={{ opacity: 1, y: -24, x: 0, rotate: 0, scale: 1 }}
            animate={{ opacity: [1, 1, 0], y: p.fallY, x: p.driftX, rotate: p.rotate, scale: [1, 1, 0.75] }}
            transition={{ duration: p.duration, delay: p.delay, ease: [0.16, 0.84, 0.44, 1] }}
            style={{
              position: 'absolute',
              left: p.left,
              top: 0,
              width: `${p.w}px`,
              height: `${p.h}px`,
              backgroundColor: p.color,
              borderRadius: p.round ? '9999px' : '2px',
              boxShadow: '0 1px 4px rgba(15,23,42,0.18)'
            }}
          />
        ))}
      </div>,
      document.body
    );
  }

  const cx = origin?.x ?? (typeof window !== 'undefined' ? window.innerWidth / 2 : 640);
  const cy = origin?.y ?? (typeof window !== 'undefined' ? window.innerHeight / 2 : 400);

  return createPortal(
    <div
      key={`burst-${triggerKey}`}
      className="pointer-events-none fixed z-[130]"
      style={{ left: `${cx}px`, top: `${cy}px` }}
      aria-hidden="true"
    >
      {particles.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 1, x: 0, y: 0, scale: 0.5, rotate: 0 }}
          animate={{ opacity: [1, 1, 0], x: p.x, y: p.y + 42, scale: [0.5, 1.25, 0.7], rotate: p.rotate }}
          transition={{ duration: 0.88, ease: [0.16, 0.84, 0.44, 1] }}
          style={{
            position: 'absolute',
            width: `${p.w}px`,
            height: `${p.h}px`,
            backgroundColor: p.color,
            borderRadius: p.round ? '9999px' : '2px',
            marginLeft: `-${p.w / 2}px`,
            marginTop: `-${p.h / 2}px`,
            boxShadow: '0 1px 3px rgba(15,23,42,0.16)'
          }}
        />
      ))}
    </div>,
    document.body
  );
}

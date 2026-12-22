import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import MathMarkdown from '../MathMarkdown';

export function inferLabPreset(book, topic) {
  if (topic?.labPreset) return topic.labPreset;
  // 若本小节已有 AI 按正文专属生成的 visualSpec，优先展示动态图解，绝不用通用静态 DEMO 覆盖
  if (topic?.visualSpec?.kind) return 'none';

  const subjectMeta = `${book?.subject || ''} ${book?.title || ''}`.toLowerCase();
  const titleText = `${topic?.title || ''}`.toLowerCase();
  const bodyText = `${topic?.definition || ''}`.toLowerCase();
  const combinedText = `${subjectMeta} ${titleText} ${bodyText}`;

  const isCsDomain = /数据结构|操作系统|组成原理|计算机网络|算法|线性表|顺序表|链表|二叉树|哈夫曼|最小生成树|拓扑排序|信号量|死锁|pcb|pv/.test(
    `${subjectMeta} ${titleText}`
  );
  const isMathDomain =
    !isCsDomain &&
    /数学|高数|数一|数二|数三|微积分|线代|线性代数|极限|导数|积分|矩阵|行列式/.test(
      `${subjectMeta} ${titleText}`
    );

  // 1. 静态交互实验室仅精准绑定到「唯一最核心的机制节」，绝不让同一张 DEMO 图在同一章多节反复出现
  if (/信号量|死锁|pv操作|p\/v|临界区/.test(titleText)) return 'os-mechanism';
  if (/特殊矩阵|稀疏矩阵|压缩存储/.test(titleText)) return 'none';
  if (/顺序表与链表的比较|顺序存储与链式存储|链表与顺序表/.test(titleText)) return 'ds-structure';
  if (/栈的概念|栈的基本|队列与双端|队列的基本|循环队列/.test(titleText)) return 'ds-stack-queue';
  if (/二叉树的遍历/.test(titleText)) return 'ds-tree';
  if (/图的遍历/.test(titleText)) return 'ds-graph';

  if (!isCsDomain) {
    if (/矩阵与变换|矩阵的乘法|特征值与特征向量|线性变换/.test(titleText)) {
      return 'matrix-transform';
    }
    if (/数列与函数极限|数列极限|函数极限|无穷小|ε-[nδ]|闭区间上连续/.test(titleText)) {
      return 'limit-epsilon';
    }
    if (/导数与微分概念|导数的概念|微分的定义/.test(titleText)) {
      return 'derivative-tangent';
    }
    if (/定积分概念|定积分的定义|黎曼和|微积分基本定理/.test(titleText)) {
      return 'integral-riemann';
    }
    if (/曲线运动|抛体|速度与加速度矢量/.test(titleText)) {
      return 'vector-motion';
    }
  }

  // 2. 正文兜底同样严格隔离，避免在 AI 尚未生成完前把通用静态图贴到所有小节上
  if (isCsDomain) {
    if (/信号量|pv原语|临界区互斥/.test(combinedText)) return 'os-mechanism';
    return 'none';
  }

  if (isMathDomain) {
    if (/(?:函数|数列)极限|ε-[nδ]|闭区间上连续/.test(bodyText)) return 'limit-epsilon';
    if (/切线斜率|可导必连续/.test(bodyText)) return 'derivative-tangent';
    if (/黎曼和|微积分基本定理/.test(bodyText)) return 'integral-riemann';
  }

  return 'none';
}

function LimitEpsilonFigure() {
  const [epsilon, setEpsilon] = useState(0.24);
  const thresholdN = Math.ceil(1 / epsilon);
  const points = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => {
        const n = idx + 1;
        const val = 1 + (n % 2 === 0 ? 1 : -1) / n;
        const inside = Math.abs(val - 1) < epsilon;
        return { n, val, inside };
      }),
    [epsilon]
  );

  const w = 560;
  const h = 200;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const xScale = (n) => padL + ((n - 1) / 23) * (w - padL - padR);
  const yScale = (y) => padT + ((2.15 - y) / 2.3) * (h - padT - padB);

  const bandTop = yScale(1 + epsilon);
  const bandBottom = yScale(1 - epsilon);
  const limitY = yScale(1);
  const thresholdX = thresholdN <= 24 ? xScale(thresholdN + 0.45) : w - padR;

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-3 sm:p-4">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
          <rect
            x={padL}
            y={bandTop}
            width={w - padL - padR}
            height={Math.max(2, bandBottom - bandTop)}
            fill="rgba(16, 185, 129, 0.14)"
          />
          <line x1={padL} y1={bandTop} x2={w - padR} y2={bandTop} stroke="#10b981" strokeDasharray="4 3" strokeWidth="1" />
          <line x1={padL} y1={bandBottom} x2={w - padR} y2={bandBottom} stroke="#10b981" strokeDasharray="4 3" strokeWidth="1" />
          <line x1={padL} y1={limitY} x2={w - padR} y2={limitY} stroke="#6366f1" strokeWidth="1.5" />
          <text x={10} y={limitY + 4} className="fill-indigo-600 dark:fill-indigo-400 text-[11px] font-mono">a=1</text>

          {thresholdN <= 24 && (
            <>
              <line x1={thresholdX} y1={padT} x2={thresholdX} y2={h - padB} stroke="#f59e0b" strokeDasharray="5 3" strokeWidth="1.5" />
              <text x={Math.min(thresholdX + 4, w - 58)} y={padT + 12} className="fill-amber-600 dark:fill-amber-400 text-[11px] font-mono font-bold">
                N={thresholdN}
              </text>
            </>
          )}

          <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#94a3b8" strokeWidth="1" />
          <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#94a3b8" strokeWidth="1" />

          {points.map((pt) => {
            const cx = xScale(pt.n);
            const cy = yScale(pt.val);
            const afterN = pt.n > thresholdN;
            return (
              <g key={pt.n}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={afterN ? 4.2 : 4}
                  className={
                    afterN
                      ? 'fill-emerald-500 stroke-white dark:stroke-slate-900'
                      : pt.inside
                      ? 'fill-sky-500 stroke-white dark:stroke-slate-900'
                      : 'fill-amber-500 stroke-white dark:stroke-slate-900'
                  }
                  strokeWidth="1.2"
                />
                {pt.n % 4 === 0 && (
                  <text x={cx - 5} y={h - 10} className="fill-slate-400 text-[10px] font-mono">
                    {pt.n}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
          <MathMarkdown content={'图 · $x_n = 1 + \\frac{(-1)^n}{n}$ 的 $\\varepsilon-N$ 收敛示意图：误差带'} />
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">±{epsilon.toFixed(2)}</span>
          <span>对应阈值</span>
          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">N = {thresholdN}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[11px] text-slate-500">ε = {epsilon.toFixed(2)}</span>
          <input
            type="range"
            min="0.06"
            max="0.50"
            step="0.02"
            value={epsilon}
            onChange={(e) => setEpsilon(Number(e.target.value))}
            className="w-28 accent-primary cursor-pointer"
            aria-label="调整极限精度 epsilon"
          />
        </div>
      </figcaption>
    </figure>
  );
}

function DerivativeTangentFigure() {
  const [deltaX, setDeltaX] = useState(1.3);
  const x0 = 1.2;
  const f = (x) => 0.35 * x * x + 0.4;
  const df = (x) => 0.7 * x;

  const y0 = f(x0);
  const x1 = x0 + deltaX;
  const y1 = f(x1);
  const secantSlope = (y1 - y0) / deltaX;
  const tangentSlope = df(x0);
  const dyLinear = tangentSlope * deltaX;
  const dyReal = y1 - y0;

  const w = 560;
  const h = 200;
  const toX = (x) => 55 + (x / 3.4) * (w - 85);
  const toY = (y) => h - 26 - (y / 4.8) * (h - 46);

  const curvePath = Array.from({ length: 40 }, (_, i) => {
    const x = (i / 39) * 3.2;
    return `${i === 0 ? 'M' : 'L'} ${toX(x).toFixed(1)} ${toY(f(x)).toFixed(1)}`;
  }).join(' ');

  const tanLeftY = y0 + tangentSlope * (0 - x0);
  const tanRightY = y0 + tangentSlope * (3.2 - x0);
  const secLeftY = y0 + secantSlope * (0 - x0);
  const secRightY = y0 + secantSlope * (3.2 - x0);

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-3 sm:p-4">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
          <line x1={45} y1={h - 26} x2={w - 20} y2={h - 26} stroke="#94a3b8" strokeWidth="1" />
          <line x1={55} y1={14} x2={55} y2={h - 18} stroke="#94a3b8" strokeWidth="1" />
          <path d={curvePath} fill="none" stroke="#334155" strokeWidth="2.4" className="dark:stroke-slate-300" />
          <line x1={toX(0)} y1={toY(tanLeftY)} x2={toX(3.2)} y2={toY(tanRightY)} stroke="#ef4444" strokeWidth="1.6" strokeDasharray="5 3" />
          <line x1={toX(0)} y1={toY(secLeftY)} x2={toX(3.2)} y2={toY(secRightY)} stroke="#3b82f6" strokeWidth="2" />
          <line x1={toX(x0)} y1={toY(y0)} x2={toX(x1)} y2={toY(y0)} stroke="#10b981" strokeDasharray="3 2" strokeWidth="1.4" />
          <line x1={toX(x1)} y1={toY(y0)} x2={toX(x1)} y2={toY(y1)} stroke="#f59e0b" strokeDasharray="3 2" strokeWidth="1.4" />
          <circle cx={toX(x0)} cy={toY(y0)} r="4.8" fill="#ef4444" stroke="#fcfbf7" strokeWidth="1.5" />
          <circle cx={toX(x1)} cy={toY(y1)} r="4.8" fill="#3b82f6" stroke="#fcfbf7" strokeWidth="1.5" />
          <text
            x={toX(x0)}
            y={toY(y0) - 11}
            textAnchor="middle"
            style={{ paintOrder: 'stroke', stroke: '#fcfbf7', strokeWidth: 4, strokeLinejoin: 'round' }}
            className="fill-rose-600 dark:fill-rose-400 text-[11px] font-mono font-semibold"
          >
            x₀
          </text>
          <text
            x={toX(x1) - 16}
            y={Math.max(16, toY(y1) - 13)}
            textAnchor="middle"
            style={{ paintOrder: 'stroke', stroke: '#fcfbf7', strokeWidth: 4, strokeLinejoin: 'round' }}
            className="fill-blue-600 dark:fill-blue-400 text-[11px] font-mono font-semibold"
          >
            x₀+Δx
          </text>
        </svg>
      </div>
      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="text-slate-600 dark:text-slate-400 font-mono">
          图 · 割线逼近切线：割线斜率 {secantSlope.toFixed(3)} · 切线导数 {tangentSlope.toFixed(3)} · 线性误差 {Math.abs(dyReal - dyLinear).toFixed(3)}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[11px] text-slate-500">Δx = {deltaX.toFixed(2)}</span>
          <input
            type="range"
            min="0.15"
            max="1.90"
            step="0.05"
            value={deltaX}
            onChange={(e) => setDeltaX(Number(e.target.value))}
            className="w-28 accent-primary cursor-pointer"
            aria-label="调整增量 delta x"
          />
        </div>
      </figcaption>
    </figure>
  );
}

function IntegralRiemannFigure() {
  const [segments, setSegments] = useState(8);
  const f = (x) => 0.35 * x * x + 0.55;
  const exactArea = 0.35 * (27 / 3) + 0.55 * 3;
  const dx = 3 / segments;

  const rects = useMemo(
    () =>
      Array.from({ length: segments }, (_, i) => {
        const x = i * dx;
        const heightVal = f(x + dx * 0.5);
        return { x, dx, heightVal };
      }),
    [segments, dx]
  );

  const approxSum = rects.reduce((sum, r) => sum + r.heightVal * r.dx, 0);
  const w = 560;
  const h = 200;
  const toX = (x) => 48 + (x / 3.2) * (w - 75);
  const toY = (y) => h - 26 - (y / 4.1) * (h - 44);
  const curvePath = Array.from({ length: 40 }, (_, i) => {
    const x = (i / 39) * 3.05;
    return `${i === 0 ? 'M' : 'L'} ${toX(x).toFixed(1)} ${toY(f(x)).toFixed(1)}`;
  }).join(' ');

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-3 sm:p-4">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
          {rects.map((r, idx) => {
            const x1 = toX(r.x);
            const x2 = toX(r.x + r.dx);
            const topY = toY(r.heightVal);
            const baseY = toY(0);
            return (
              <rect
                key={idx}
                x={x1}
                y={topY}
                width={Math.max(1, x2 - x1 - 1)}
                height={Math.max(1, baseY - topY)}
                fill="rgba(99, 102, 241, 0.22)"
                stroke="#6366f1"
                strokeWidth="1"
              />
            );
          })}
          <path d={curvePath} fill="none" stroke="#ef4444" strokeWidth="2.3" />
          <line x1={40} y1={toY(0)} x2={w - 20} y2={toY(0)} stroke="#94a3b8" strokeWidth="1" />
          <line x1={toX(0)} y1={14} x2={toX(0)} y2={h - 18} stroke="#94a3b8" strokeWidth="1" />
        </svg>
      </div>
      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="text-slate-600 dark:text-slate-400 font-mono">
          图 · 黎曼和逼近面积：近似和 {approxSum.toFixed(4)} · 精确值 {exactArea.toFixed(4)} · 误差 {Math.abs(exactArea - approxSum).toFixed(4)}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[11px] text-slate-500">n = {segments}</span>
          <input
            type="range"
            min="2"
            max="36"
            step="1"
            value={segments}
            onChange={(e) => setSegments(Number(e.target.value))}
            className="w-28 accent-primary cursor-pointer"
            aria-label="调整黎曼和分割份数"
          />
        </div>
      </figcaption>
    </figure>
  );
}

function MatrixTransformFigure() {
  const [preset, setPreset] = useState('general');
  const presets = {
    general: { label: '普通向量 (1,0)', v: [1, 0], out: [2, 1], desc: '变换后方向发生偏转' },
    eigen1: { label: '特征向量 v₁=(1,1)', v: [1, 1], out: [3, 3], desc: '方向不变，仅按 λ₁=3 拉伸' },
    eigen2: { label: '特征向量 v₂=(1,-1)', v: [1, -1], out: [1, -1], desc: '方向不变，λ₂=1 保持原长' }
  };
  const current = presets[preset];
  const cx = 260;
  const cy = 105;
  const scale = 32;

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-3">
        <svg viewBox="0 0 520 200" className="w-full h-auto">
          <defs>
            <marker id="arrow-in" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#3b82f6" /></marker>
            <marker id="arrow-out" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#ef4444" /></marker>
          </defs>
          <line x1={30} y1={cy} x2={490} y2={cy} stroke="#cbd5e1" strokeWidth="1" />
          <line x1={cx} y1={14} x2={cx} y2={186} stroke="#cbd5e1" strokeWidth="1" />
          <line x1={cx} y1={cy} x2={cx + current.out[0] * scale} y2={cy - current.out[1] * scale} stroke="#ef4444" strokeWidth="3" markerEnd="url(#arrow-out)" />
          <line x1={cx} y1={cy} x2={cx + current.v[0] * scale} y2={cy - current.v[1] * scale} stroke="#3b82f6" strokeWidth="3" markerEnd="url(#arrow-in)" />
          <text x={cx + current.v[0] * scale + 8} y={cy - current.v[1] * scale + 12} className="fill-blue-600 text-xs font-mono font-bold">v</text>
          <text x={cx + current.out[0] * scale + 8} y={cy - current.out[1] * scale - 6} className="fill-rose-600 text-xs font-mono font-bold">Av=({current.out[0]},{current.out[1]})</text>
        </svg>
      </div>
      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="text-slate-600 dark:text-slate-400">
          <MathMarkdown content={`图 · 矩阵 $A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$ 作用效果：${current.desc}`} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(presets).map(([key, item]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                preset === key
                  ? 'bg-primary text-white'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </figcaption>
    </figure>
  );
}

function DsStructureFigure() {
  const [inserted, setInserted] = useState(false);
  const baseItems = [12, 25, 38, 46];
  const arrayDisplay = inserted ? [12, 99, 25, 38, 46] : [12, 25, 38, 46, null];

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-4 space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="font-semibold text-slate-700 dark:text-slate-200">顺序表（连续内存）</span>
            <span className={inserted ? 'text-amber-600 font-semibold' : 'text-slate-400'}>
              {inserted ? '后续元素逐一右移 · O(n)' : '支持下标随机定位 · O(1)'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {arrayDisplay.map((val, idx) => (
              <motion.div
                key={`${idx}-${val}`}
                layout
                className={`w-12 h-9 rounded-lg border flex items-center justify-center font-mono text-xs font-bold ${
                  inserted && idx === 1
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : inserted && idx >= 2
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-800 dark:text-amber-200'
                    : val === null
                    ? 'border-dashed border-slate-300 text-slate-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                {val === null ? '空' : val}
              </motion.div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="font-semibold text-slate-700 dark:text-slate-200">单链表（离散节点 + 指针）</span>
            <span className={inserted ? 'text-emerald-600 font-semibold' : 'text-slate-400'}>
              {inserted ? '仅修改 2 处指针 · O(1)' : '按指针顺序遍历'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(inserted ? [12, 99, 25, 38, 46] : baseItems).map((val, idx, arr) => (
              <React.Fragment key={val}>
                <motion.div
                  layout
                  initial={inserted && val === 99 ? { scale: 0.75, y: -8 } : false}
                  animate={{ scale: 1, y: 0 }}
                  className={`px-3 h-9 rounded-lg border flex items-center gap-1.5 font-mono text-xs font-bold ${
                    val === 99
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-sky-50 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800 text-sky-900 dark:text-sky-200'
                  }`}
                >
                  <span>{val}</span>
                  <span className="text-[10px] opacity-60">next</span>
                </motion.div>
                {idx < arr.length - 1 && (
                  <span className={`font-mono text-sm ${inserted && (idx === 0 || idx === 1) ? 'text-emerald-600 font-bold' : 'text-slate-400'}`}>
                    →
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-400">图 · 下标 1 处插入元素 99 的内存操作对比</span>
        <button
          type="button"
          onClick={() => setInserted((prev) => !prev)}
          className="px-3 py-1 rounded-md bg-primary text-white text-[11px] font-medium hover:bg-primary/90 transition-colors"
        >
          {inserted ? '复位' : '演示插入 99'}
        </button>
      </figcaption>
    </figure>
  );
}

function DsStackQueueFigure({ defaultMode = 'stack' }) {
  const [mode, setMode] = useState(defaultMode);
  const [items, setItems] = useState([12, 25, 38]);
  const [nextVal, setNextVal] = useState(46);

  const handlePush = () => {
    if (items.length >= 6) return;
    setItems((prev) => [...prev, nextVal]);
    setNextVal((v) => v + 11);
  };

  const handlePop = () => {
    if (items.length === 0) return;
    setItems((prev) => (mode === 'stack' ? prev.slice(0, -1) : prev.slice(1)));
  };

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
            {[
              { id: 'stack', label: '栈 · LIFO（后进先出）' },
              { id: 'queue', label: '队列 · FIFO（先进先出）' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  mode === tab.id
                    ? 'bg-white dark:bg-slate-700 text-primary shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            {mode === 'stack' ? `top = ${items.length - 1}` : `front = 0, rear = ${items.length}`}
          </span>
        </div>

        <div className="min-h-[76px] rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 p-3 flex items-center gap-2 overflow-x-auto">
          {items.length === 0 ? (
            <span className="text-xs text-slate-400 font-mono mx-auto">当前结构为空（Empty）</span>
          ) : (
            items.map((val, idx) => {
              const isOutTarget = mode === 'stack' ? idx === items.length - 1 : idx === 0;
              const isInTarget = idx === items.length - 1;
              return (
                <motion.div
                  key={`${idx}-${val}`}
                  layout
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={`relative px-3.5 h-10 rounded-lg border flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                    isOutTarget
                      ? 'bg-primary text-white border-primary'
                      : isInTarget
                      ? 'bg-primary/10 border-primary/40 text-primary'
                      : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <span>{val}</span>
                  {mode === 'stack' && idx === items.length - 1 && (
                    <span className="ml-1.5 text-[9px] opacity-85">top</span>
                  )}
                  {mode === 'queue' && idx === 0 && (
                    <span className="ml-1.5 text-[9px] opacity-85">front</span>
                  )}
                </motion.div>
              );
            })
          )}
        </div>
      </div>

      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-400">
          {mode === 'stack'
            ? '图 · 栈仅允许在栈顶（top）进行 Push / Pop，时间复杂度 O(1)'
            : '图 · 队列仅允许队尾（rear）入队、队头（front）出队，时间复杂度 O(1)'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={items.length >= 6}
            onClick={handlePush}
            className="px-2.5 py-1 rounded-md bg-primary text-white text-[11px] font-medium hover:bg-primary/90 disabled:opacity-40"
          >
            {mode === 'stack' ? `入栈 (${nextVal})` : `入队 (${nextVal})`}
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handlePop}
            className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium hover:border-primary/40 disabled:opacity-40"
          >
            {mode === 'stack' ? '出栈' : '出队'}
          </button>
        </div>
      </figcaption>
    </figure>
  );
}

function DsTreeFigure() {
  const [orderType, setOrderType] = useState('pre');
  const [step, setStep] = useState(7);

  const nodes = {
    A: { x: 260, y: 34, children: ['B', 'C'] },
    B: { x: 155, y: 96, children: ['D', 'E'] },
    C: { x: 365, y: 96, children: ['F', 'G'] },
    D: { x: 100, y: 158, children: [] },
    E: { x: 210, y: 158, children: [] },
    F: { x: 310, y: 158, children: [] },
    G: { x: 420, y: 158, children: [] }
  };

  const orders = {
    pre: { label: '先序 (根→左→右)', seq: ['A', 'B', 'D', 'E', 'C', 'F', 'G'] },
    in: { label: '中序 (左→根→右)', seq: ['D', 'B', 'E', 'A', 'F', 'C', 'G'] },
    post: { label: '后序 (左→右→根)', seq: ['D', 'E', 'B', 'F', 'G', 'C', 'A'] },
    level: { label: '层序 (按层遍历)', seq: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }
  };

  const currentOrder = orders[orderType];
  const visitedSet = new Set(currentOrder.seq.slice(0, step));
  const activeNode = currentOrder.seq[step - 1] || null;

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-3 sm:p-4 space-y-2.5">
        <svg viewBox="0 0 520 190" className="w-full h-auto">
          {Object.entries(nodes).map(([id, n]) =>
            n.children.map((cid) => (
              <line
                key={`${id}-${cid}`}
                x1={n.x}
                y1={n.y}
                x2={nodes[cid].x}
                y2={nodes[cid].y}
                stroke={visitedSet.has(id) && visitedSet.has(cid) ? '#6366f1' : '#cbd5e1'}
                strokeWidth={visitedSet.has(id) && visitedSet.has(cid) ? '2' : '1.5'}
              />
            ))
          )}
          {Object.entries(nodes).map(([id, n]) => {
            const isActive = id === activeNode;
            const isVisited = visitedSet.has(id);
            const visitIdx = currentOrder.seq.indexOf(id) + 1;
            return (
              <g key={id}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r="17"
                  className={
                    isActive
                      ? 'fill-primary stroke-primary'
                      : isVisited
                      ? 'fill-indigo-50 dark:fill-indigo-950 stroke-indigo-500'
                      : 'fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600'
                  }
                  strokeWidth="2"
                />
                <text
                  x={n.x}
                  y={n.y + 4}
                  textAnchor="middle"
                  className={`text-xs font-mono font-bold ${
                    isActive ? 'fill-white' : isVisited ? 'fill-indigo-700 dark:fill-indigo-300' : 'fill-slate-700 dark:fill-slate-200'
                  }`}
                >
                  {id}
                </text>
                {isVisited && (
                  <text x={n.x + 20} y={n.y - 10} className="fill-primary text-[10px] font-mono font-bold">
                    #{visitIdx}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 text-xs font-mono text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-1.5">
          <span className="text-slate-400">访问序列：</span>
          {currentOrder.seq.slice(0, step).map((ch, idx) => (
            <React.Fragment key={ch}>
              {idx > 0 && <span className="text-slate-300 dark:text-slate-700">→</span>}
              <span className={ch === activeNode ? 'font-bold text-primary' : ''}>{ch}</span>
            </React.Fragment>
          ))}
        </div>
      </div>

      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap gap-1">
          {Object.entries(orders).map(([key, info]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setOrderType(key);
                setStep(1);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                orderType === key
                  ? 'bg-primary text-white'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {info.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStep((s) => (s >= 7 ? 1 : s + 1))}
            className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-primary/40"
          >
            {step >= 7 ? '从头单步' : `下一步 (${step}/7)`}
          </button>
          <button
            type="button"
            onClick={() => setStep(7)}
            className="px-2 py-1 text-[11px] text-primary hover:underline"
          >
            全部
          </button>
        </div>
      </figcaption>
    </figure>
  );
}

function DsGraphFigure() {
  const [algo, setAlgo] = useState('bfs');
  const [step, setStep] = useState(5);

  const vertices = {
    V0: { x: 105, y: 100 },
    V1: { x: 225, y: 42 },
    V2: { x: 225, y: 158 },
    V3: { x: 375, y: 48 },
    V4: { x: 375, y: 152 }
  };
  const edges = [
    ['V0', 'V1', 2],
    ['V0', 'V2', 4],
    ['V1', 'V2', 1],
    ['V1', 'V3', 5],
    ['V2', 'V4', 3],
    ['V3', 'V4', 2]
  ];
  const traversals = {
    bfs: { label: 'BFS 广度优先（队列）', seq: ['V0', 'V1', 'V2', 'V3', 'V4'] },
    dfs: { label: 'DFS 深度优先（递归栈）', seq: ['V0', 'V1', 'V2', 'V4', 'V3'] }
  };

  const current = traversals[algo];
  const visited = new Set(current.seq.slice(0, step));
  const activeV = current.seq[step - 1];

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-3 sm:p-4 space-y-2.5">
        <svg viewBox="0 0 490 196" className="w-full h-auto">
          {edges.map(([u, v, w]) => {
            const bothVisited = visited.has(u) && visited.has(v);
            const mx = (vertices[u].x + vertices[v].x) / 2;
            const my = (vertices[u].y + vertices[v].y) / 2;
            return (
              <g key={`${u}-${v}`}>
                <line
                  x1={vertices[u].x}
                  y1={vertices[u].y}
                  x2={vertices[v].x}
                  y2={vertices[v].y}
                  stroke={bothVisited ? '#6366f1' : '#cbd5e1'}
                  strokeWidth={bothVisited ? '2.2' : '1.5'}
                />
                <circle cx={mx} cy={my} r="9" className="fill-white dark:fill-slate-900" />
                <text x={mx} y={my + 3.5} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
                  {w}
                </text>
              </g>
            );
          })}
          {Object.entries(vertices).map(([id, pt]) => {
            const isActive = id === activeV;
            const isVisited = visited.has(id);
            const idx = current.seq.indexOf(id) + 1;
            return (
              <g key={id}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="19"
                  className={
                    isActive
                      ? 'fill-primary stroke-primary'
                      : isVisited
                      ? 'fill-indigo-50 dark:fill-indigo-950 stroke-indigo-500'
                      : 'fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600'
                  }
                  strokeWidth="2"
                />
                <text
                  x={pt.x}
                  y={pt.y + 4}
                  textAnchor="middle"
                  className={`text-xs font-mono font-bold ${
                    isActive ? 'fill-white' : isVisited ? 'fill-indigo-700 dark:fill-indigo-300' : 'fill-slate-700 dark:fill-slate-200'
                  }`}
                >
                  {id}
                </text>
                {isVisited && (
                  <text x={pt.x + 22} y={pt.y - 12} className="fill-primary text-[10px] font-mono font-bold">
                    #{idx}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 text-xs font-mono text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-1.5">
          <span className="text-slate-400">遍历路径：</span>
          {current.seq.slice(0, step).map((v, idx) => (
            <React.Fragment key={v}>
              {idx > 0 && <span className="text-slate-300 dark:text-slate-700">→</span>}
              <span className={v === activeV ? 'font-bold text-primary' : ''}>{v}</span>
            </React.Fragment>
          ))}
        </div>
      </div>

      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(traversals).map(([key, info]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setAlgo(key);
                setStep(1);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                algo === key
                  ? 'bg-primary text-white'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {info.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setStep((s) => (s >= 5 ? 1 : s + 1))}
          className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-primary/40"
        >
          {step >= 5 ? '重播路径' : `下一步 (${step}/5)`}
        </button>
      </figcaption>
    </figure>
  );
}

function OsMechanismFigure() {
  const [semValue, setSemValue] = useState(1);
  const [running, setRunning] = useState(['P1']);
  const [blocked, setBlocked] = useState([]);
  const [nextPid, setNextPid] = useState(2);

  const handleWaitP = () => {
    const pid = `P${nextPid}`;
    setNextPid((p) => p + 1);
    const nextVal = semValue - 1;
    setSemValue(nextVal);
    if (nextVal < 0) setBlocked((prev) => [...prev, pid]);
    else setRunning((prev) => [...prev, pid]);
  };

  const handleSignalV = () => {
    const nextVal = semValue + 1;
    setSemValue(nextVal);
    if (blocked.length > 0) {
      const [woken, ...rest] = blocked;
      setBlocked(rest);
      setRunning((prev) => [...prev, woken]);
    } else if (running.length > 0) {
      setRunning((prev) => prev.slice(1));
    }
  };

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
          <div className="text-slate-400 mb-1">信号量计数 S</div>
          <div className={`font-mono text-2xl font-bold ${semValue < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{semValue}</div>
          <div className="text-[11px] text-slate-500 mt-1">{semValue >= 0 ? `可用资源 ${semValue}` : `阻塞等待 ${Math.abs(semValue)}`}</div>
        </div>
        <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50">
          <div className="font-semibold text-emerald-800 dark:text-emerald-300 mb-1.5">临界区运行</div>
          <div className="flex flex-wrap gap-1.5">
            {running.length > 0 ? running.map((p) => (
              <span key={p} className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono font-bold">{p}</span>
            )) : <span className="text-slate-400">空闲</span>}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50">
          <div className="font-semibold text-amber-800 dark:text-amber-300 mb-1.5">阻塞队列</div>
          <div className="flex flex-wrap gap-1.5">
            {blocked.length > 0 ? blocked.map((p) => (
              <span key={p} className="px-2 py-0.5 rounded bg-amber-500 text-white font-mono font-bold">{p}</span>
            )) : <span className="text-slate-400">空</span>}
          </div>
        </div>
      </div>
      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-400">
          <MathMarkdown content={'图 · 信号量 $P/V$ 原语与阻塞队列状态流转'} />
        </span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleWaitP} className="px-2.5 py-1 rounded-md bg-amber-600 text-white font-mono text-[11px] font-semibold hover:bg-amber-700">wait(P)</button>
          <button type="button" onClick={handleSignalV} className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-mono text-[11px] font-semibold hover:bg-emerald-700">signal(V)</button>
        </div>
      </figcaption>
    </figure>
  );
}

function VectorMotionFigure() {
  const [timeT, setTimeT] = useState(0.9);
  const cx = 260;
  const cy = 105;
  const rx = 136 * Math.cos(timeT);
  const ry = -68 * Math.sin(timeT);
  const vx = -52 * Math.sin(timeT);
  const vy = -36 * Math.cos(timeT);
  const ax = -36 * Math.cos(timeT);
  const ay = 22 * Math.sin(timeT);
  const px = cx + rx;
  const py = cy + ry;

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-3">
        <svg viewBox="0 0 520 200" className="w-full h-auto">
          <defs>
            <marker id="vec-r" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#3b82f6" /></marker>
            <marker id="vec-v" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#10b981" /></marker>
            <marker id="vec-a" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#f59e0b" /></marker>
          </defs>
          <ellipse cx={cx} cy={cy} rx="136" ry="68" fill="none" stroke="#cbd5e1" strokeDasharray="4 3" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r="3.5" fill="#64748b" />
          <line x1={cx} y1={cy} x2={px} y2={py} stroke="#3b82f6" strokeWidth="2" markerEnd="url(#vec-r)" />
          <line x1={px} y1={py} x2={px + vx} y2={py + vy} stroke="#10b981" strokeWidth="2.4" markerEnd="url(#vec-v)" />
          <line x1={px} y1={py} x2={px + ax} y2={py + ay} stroke="#f59e0b" strokeWidth="2.1" markerEnd="url(#vec-a)" />
          <circle cx={px} cy={py} r="5" fill="#1e293b" className="dark:fill-white" />
          <text x={px + vx + 5} y={py + vy} className="fill-emerald-600 text-xs font-mono font-bold">v</text>
          <text x={px + ax + 5} y={py + ay + 10} className="fill-amber-600 text-xs font-mono font-bold">a</text>
        </svg>
      </div>
      <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="text-slate-600 dark:text-slate-400">
          <MathMarkdown content={'图 · 曲线运动中的位矢 $\\vec{r}$、切向速度 $\\vec{v}$ 与加速度 $\\vec{a}$'} />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[11px] text-slate-500">t = {timeT.toFixed(2)}s</span>
          <input
            type="range"
            min="0"
            max="6.28"
            step="0.08"
            value={timeT}
            onChange={(e) => setTimeT(Number(e.target.value))}
            className="w-28 accent-primary cursor-pointer"
            aria-label="调整运动时间 t"
          />
        </div>
      </figcaption>
    </figure>
  );
}

/**
 * AI 动态按节生成专属图解渲染器（sequence / compare / flow / graph）
 * 当小节无需内置通用组件时，直接渲染该节专属结构图，真正实现「一节一图」
 */
function DynamicTopicDiagram({ spec }) {
  if (!spec || typeof spec !== 'object') return null;
  const { kind, caption, items = [], edges = [], leftTitle, leftPoints = [], rightTitle, rightPoints = [] } = spec;

  if (kind === 'compare' && (leftTitle || rightTitle || leftPoints.length > 0 || rightPoints.length > 0)) {
    return (
      <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 items-stretch gap-3">
          <div className="h-full rounded-xl bg-primary/[0.04] dark:bg-primary/10 border border-primary/15 dark:border-primary/25 p-3.5 space-y-2">
            <div className="text-xs font-bold text-primary">
              <MathMarkdown content={leftTitle || '方案 A'} />
            </div>
            <ul className="space-y-1.5 text-xs leading-6 text-slate-700 dark:text-slate-200 list-disc pl-4">
              {leftPoints.map((pt, i) => (
                <li key={i}><MathMarkdown content={pt} /></li>
              ))}
            </ul>
          </div>
          <div className="h-full rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/75 dark:border-rose-900/45 p-3.5 space-y-2">
            <div className="text-xs font-bold text-rose-700 dark:text-rose-400">
              <MathMarkdown content={rightTitle || '方案 B'} />
            </div>
            <ul className="space-y-1.5 text-xs leading-6 text-slate-700 dark:text-slate-200 list-disc pl-4">
              {rightPoints.map((pt, i) => (
                <li key={i}><MathMarkdown content={pt} /></li>
              ))}
            </ul>
          </div>
        </div>
        {caption && (
          <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <MathMarkdown content={`图 · ${caption}`} />
          </figcaption>
        )}
      </figure>
    );
  }

  if (kind === 'graph' && items.length >= 2) {
    const count = Math.min(items.length, 8);
    const cx = 290;
    const cy = 126;
    const rx = 196;
    const ry = 82;
    const coords = items.slice(0, count).map((label, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
      return {
        label,
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle)
      };
    });
    const safeEdges = edges.length > 0
      ? edges.filter(([u, v]) => u >= 0 && v >= 0 && u < count && v < count)
      : coords.slice(0, -1).map((_, idx) => [idx, idx + 1]);

    return (
      <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
        <div className="p-3 sm:p-4">
          <svg viewBox="0 0 580 252" className="w-full h-auto">
            <defs>
              <marker id="dyn-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
                <path d="M0,0 L0,6 L6,3 z" fill="#6366f1" />
              </marker>
            </defs>
            {safeEdges.map(([u, v], idx) => {
              const p1 = coords[u];
              const p2 = coords[v];
              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const len = Math.hypot(dx, dy) || 1;
              const pad = Math.min(34, len * 0.24);
              return (
                <line
                  key={`${u}-${v}-${idx}`}
                  x1={p1.x + (dx / len) * pad}
                  y1={p1.y + (dy / len) * pad}
                  x2={p2.x - (dx / len) * pad}
                  y2={p2.y - (dy / len) * pad}
                  stroke="#818cf8"
                  strokeWidth="1.8"
                  markerEnd="url(#dyn-arrow)"
                />
              );
            })}
            {coords.map((node, idx) => (
              <foreignObject
                key={idx}
                x={node.x - 68}
                y={node.y - 23}
                width="136"
                height="46"
              >
                <div
                  xmlns="http://www.w3.org/1999/xhtml"
                  title={String(node.label)}
                  className="w-full h-full rounded-lg bg-indigo-50/95 dark:bg-indigo-950/90 border border-indigo-400/80 dark:border-indigo-700 px-2 py-1 flex items-center justify-center text-center text-[11px] leading-tight text-slate-800 dark:text-slate-100 shadow-2xs overflow-hidden"
                >
                  <MathMarkdown
                    content={String(node.label)}
                    className="[&_.katex]:text-[11px] line-clamp-2"
                  />
                </div>
              </foreignObject>
            ))}
          </svg>
        </div>
        {caption && (
          <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <MathMarkdown content={`图 · ${caption}`} />
          </figcaption>
        )}
      </figure>
    );
  }

  if (items.length === 0) return null;

  return (
    <figure className="rounded-xl drafting-plate-surface border border-amber-900/12 dark:border-slate-700/80 shadow-2xs overflow-hidden">
      <div className="p-4 flex flex-wrap items-center gap-2">
        {items.map((item, idx) => (
          <React.Fragment key={idx}>
            <div className="px-3 py-2 rounded-lg bg-primary/[0.04] dark:bg-primary/10 border border-primary/20 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              {kind === 'flow' && (
                <span className="font-mono text-[10px] font-bold text-primary">
                  {String(idx + 1).padStart(2, '0')}
                </span>
              )}
              <MathMarkdown content={item} />
            </div>
            {idx < items.length - 1 && (
              <span className="text-primary/60 font-mono text-sm" aria-hidden="true">
                {kind === 'sequence' ? '⇄' : '→'}
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
      {caption && (
        <figcaption className="px-4 py-2.5 bg-[#f7f3ea]/95 dark:bg-slate-900/95 border-t border-amber-900/10 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          <MathMarkdown content={`图 · ${caption}`} />
        </figcaption>
      )}
    </figure>
  );
}

/**
 * 教材嵌入式交互插图（优先按精确匹配的交互实验渲染，否则渲染 AI 为本节定制的 visualSpec 图解）
 */
export function ConceptVisualFigure({ book, topic }) {
  const labPreset = inferLabPreset(book, topic);
  switch (labPreset) {
    case 'limit-epsilon':
      return <LimitEpsilonFigure />;
    case 'derivative-tangent':
      return <DerivativeTangentFigure />;
    case 'integral-riemann':
      return <IntegralRiemannFigure />;
    case 'matrix-transform':
      return <MatrixTransformFigure />;
    case 'ds-structure':
      return <DsStructureFigure />;
    case 'ds-stack-queue': {
      const t = String(topic?.title || '');
      const defaultMode = /队列/.test(t) && !/栈/.test(t) ? 'queue' : 'stack';
      return <DsStackQueueFigure key={topic?.id || defaultMode} defaultMode={defaultMode} />;
    }
    case 'ds-tree':
      return <DsTreeFigure key={topic?.id || 'ds-tree'} />;
    case 'ds-graph':
      return <DsGraphFigure key={topic?.id || 'ds-graph'} />;
    case 'os-mechanism':
      return <OsMechanismFigure />;
    case 'vector-motion':
      return <VectorMotionFigure />;
    default:
      return topic?.visualSpec ? <DynamicTopicDiagram spec={topic.visualSpec} /> : null;
  }
}

/**
 * 克制分步推导视图
 */
export function ConceptDerivationStepper({ topic }) {
  const steps = Array.isArray(topic?.derivationSteps) && topic.derivationSteps.length > 0
    ? topic.derivationSteps
    : [];

  const [revealedCount, setRevealedCount] = useState(1);

  useEffect(() => {
    setRevealedCount(1);
  }, [topic?.id]);

  if (steps.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono tracking-wider text-amber-800/70 dark:text-slate-400 uppercase">
            Derivation
          </span>
          <h2 className="text-[17px] sm:text-[18px] font-bold tracking-tight text-slate-900 dark:text-white">
            推导脉络
          </h2>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mr-1">
            {Math.min(revealedCount, steps.length)} / {steps.length} 步
          </span>
          {revealedCount < steps.length && (
            <button
              type="button"
              onClick={() => setRevealedCount(steps.length)}
              className="px-2.5 py-1 rounded-lg bg-surface-container-lowest/80 dark:bg-slate-800 border border-amber-900/12 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-primary transition-colors cursor-pointer"
            >
              展开全部
            </button>
          )}
          {revealedCount > 1 && (
            <button
              type="button"
              onClick={() => setRevealedCount(1)}
              className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 px-2 py-1 rounded-lg hover:bg-amber-900/5 transition-colors cursor-pointer"
            >
              收起
            </button>
          )}
          {revealedCount < steps.length && (
            <button
              type="button"
              onClick={() => setRevealedCount((prev) => Math.min(steps.length, prev + 1))}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-primary text-white font-semibold hover:bg-primary-hover transition-colors cursor-pointer shadow-2xs"
            >
              <span>推演下一步</span>
            </button>
          )}
        </div>
      </div>

      {/* Editorial Vertical Timeline (no heavy outer box!) */}
      <ol className="relative pl-3 space-y-3 before:content-[''] before:absolute before:left-[18px] before:top-3 before:bottom-3 before:w-px before:bg-primary/25">
        <AnimatePresence initial={false}>
          {steps.slice(0, revealedCount).map((step, idx) => {
            const isLatest = idx === revealedCount - 1;
            return (
              <motion.li
                key={`${step.title}-${idx}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className="relative flex items-start gap-3.5 pl-1"
              >
                <span className={`relative z-10 w-6 h-6 rounded-full text-[11px] font-mono font-bold flex items-center justify-center shrink-0 mt-2 transition-colors ${
                  isLatest
                    ? 'bg-primary text-white shadow-sm ring-4 ring-primary/15'
                    : 'bg-[#fcfaf3] dark:bg-slate-800 border border-primary/35 text-primary dark:text-indigo-300'
                }`}>
                  {idx + 1}
                </span>
                <div className={`min-w-0 flex-1 rounded-xl px-4 py-3 border space-y-1 transition-colors ${
                  isLatest
                    ? 'bg-primary/[0.04] dark:bg-primary/[0.09] border-primary/25'
                    : 'bg-transparent border-transparent'
                }`}>
                  <div className="text-[14px] font-bold text-slate-900 dark:text-white">
                    {step.title}
                  </div>
                  <div className="text-[14px] leading-7 text-slate-700 dark:text-slate-300">
                    <MathMarkdown content={step.detail} />
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </section>
  );
}

export default ConceptVisualFigure;

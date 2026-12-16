import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import MathMarkdown from '../MathMarkdown';

export function inferLabPreset(book, topic) {
  if (topic?.labPreset) return topic.labPreset;

  const subjectMeta = `${book?.subject || ''} ${book?.title || ''}`.toLowerCase();
  const titleText = `${topic?.title || ''}`.toLowerCase();
  const bodyText = `${topic?.definition || ''}`.toLowerCase();
  const combinedText = `${subjectMeta} ${titleText} ${bodyText}`;

  const isCsDomain = /数据结构|操作系统|组成原理|计算机网络|算法|线性表|顺序表|链表|信号量|死锁|pcb|pv/.test(
    `${subjectMeta} ${titleText}`
  );
  const isMathDomain =
    !isCsDomain &&
    /数学|高数|数一|数二|数三|微积分|线代|线性代数|极限|导数|积分|矩阵|行列式/.test(
      `${subjectMeta} ${titleText}`
    );

  // 1. 优先按小节标题精确匹配，避免正文偶发词（如“地址连续”“面积”）导致跨学科串图
  if (/进程|线程|信号量|死锁|pv|pcb|调度|页面置换/.test(titleText)) return 'os-mechanism';
  if (/顺序表|链表|线性表|栈|队列|二叉树|哈夫曼树|图的遍历|图论|最短路径|最小生成树|拓扑排序|排序算法|查找/.test(titleText)) {
    return 'ds-structure';
  }
  if (/矩阵|行列式|特征值|特征向量|线性变换|向量组|二次型/.test(titleText)) {
    return 'matrix-transform';
  }
  if (!isCsDomain) {
    if (/极限|收敛|无穷小|ε-[nδ]|连续函数|闭区间上连续|函数的连续|间断/.test(titleText)) {
      return 'limit-epsilon';
    }
    if (/导数|微分(?!方程)|切线|中值定理|罗尔|拉格朗日|泰勒/.test(titleText)) {
      return 'derivative-tangent';
    }
    if (/定积分|不定积分|黎曼|微积分基本|曲边梯形/.test(titleText)) {
      return 'integral-riemann';
    }
    if (/矢量|运动|速度|加速度|电磁|力学|受力/.test(titleText)) {
      return 'vector-motion';
    }
  }

  // 2. 标题未命中时才回退正文，并严格隔离「连续存储 / 连续分配」与数学连续性
  if (isCsDomain || /顺序表|单链表|双链表|循环链表|时间复杂度/.test(bodyText)) {
    if (/信号量|死锁|pv|pcb|临界区|进程同步|进程互斥/.test(combinedText)) return 'os-mechanism';
    if (/顺序表|链表|线性表|栈|队列|二叉树|排序|查找/.test(combinedText)) return 'ds-structure';
    return 'none';
  }

  if (isMathDomain) {
    if (/(?:函数|数列)极限|无穷小量|ε-[nδ]|间断点|闭区间上连续/.test(bodyText)) return 'limit-epsilon';
    if (/导数|可导|切线斜率|微分(?!方程)/.test(bodyText)) return 'derivative-tangent';
    if (/定积分|黎曼和|微积分基本定理/.test(bodyText)) return 'integral-riemann';
    if (/矩阵|行列式|特征值|线性变换/.test(bodyText)) return 'matrix-transform';
  }

  if (/质点|牛顿|抛体|速度矢量|加速度|电场|磁场/.test(combinedText)) return 'vector-motion';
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
    <figure className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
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
      <figcaption className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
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
    <figure className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
      <div className="p-3 sm:p-4">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
          <line x1={45} y1={h - 26} x2={w - 20} y2={h - 26} stroke="#94a3b8" strokeWidth="1" />
          <line x1={55} y1={14} x2={55} y2={h - 18} stroke="#94a3b8" strokeWidth="1" />
          <path d={curvePath} fill="none" stroke="#334155" strokeWidth="2.4" className="dark:stroke-slate-300" />
          <line x1={toX(0)} y1={toY(tanLeftY)} x2={toX(3.2)} y2={toY(tanRightY)} stroke="#ef4444" strokeWidth="1.6" strokeDasharray="5 3" />
          <line x1={toX(0)} y1={toY(secLeftY)} x2={toX(3.2)} y2={toY(secRightY)} stroke="#3b82f6" strokeWidth="2" />
          <line x1={toX(x0)} y1={toY(y0)} x2={toX(x1)} y2={toY(y0)} stroke="#10b981" strokeDasharray="3 2" strokeWidth="1.4" />
          <line x1={toX(x1)} y1={toY(y0)} x2={toX(x1)} y2={toY(y1)} stroke="#f59e0b" strokeDasharray="3 2" strokeWidth="1.4" />
          <circle cx={toX(x0)} cy={toY(y0)} r="4.8" fill="#ef4444" />
          <circle cx={toX(x1)} cy={toY(y1)} r="4.8" fill="#3b82f6" />
          <text x={toX(x0) - 8} y={toY(y0) - 9} className="fill-rose-600 dark:fill-rose-400 text-[11px] font-mono">x₀</text>
          <text x={toX(x1) + 6} y={toY(y1) - 6} className="fill-blue-600 dark:fill-blue-400 text-[11px] font-mono">x₀+Δx</text>
        </svg>
      </div>
      <figcaption className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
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
    <figure className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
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
      <figcaption className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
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
    <figure className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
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
      <figcaption className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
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
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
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
    <figure className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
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
      <figcaption className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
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
    <figure className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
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
      <figcaption className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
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
    <figure className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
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
      <figcaption className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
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
 * 教材嵌入式交互插图（根据当前小节概念自动呈现，无多余营销标题）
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
    case 'os-mechanism':
      return <OsMechanismFigure />;
    case 'vector-motion':
      return <VectorMotionFigure />;
    default:
      return null;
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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[18px] sm:text-[19px] font-bold tracking-tight text-slate-900 dark:text-white">推导思路</h2>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono text-slate-400">
            {Math.min(revealedCount, steps.length)} / {steps.length}
          </span>
          {revealedCount > 1 && (
            <button
              type="button"
              onClick={() => setRevealedCount(1)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1"
            >
              重置
            </button>
          )}
          <button
            type="button"
            disabled={revealedCount >= steps.length}
            onClick={() => setRevealedCount((prev) => Math.min(steps.length, prev + 1))}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-primary text-white font-medium hover:bg-primary/90 disabled:opacity-35 transition-opacity"
          >
            <span>{revealedCount >= steps.length ? '已全部展开' : '下一步'}</span>
          </button>
        </div>
      </div>

      <ol className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
        <AnimatePresence initial={false}>
          {steps.slice(0, revealedCount).map((step, idx) => (
            <motion.li
              key={`${step.title}-${idx}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className="px-5 py-4 flex items-start gap-3.5"
            >
              <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <div className="min-w-0 space-y-1 flex-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {step.title}
                </div>
                <div className="text-[14.5px] leading-7 text-slate-700 dark:text-slate-300">
                  <MathMarkdown content={step.detail} />
                </div>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </div>
  );
}

export default ConceptVisualFigure;

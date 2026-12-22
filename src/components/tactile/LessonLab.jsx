import React, { useState } from 'react';
import MathMarkdown from '../MathMarkdown';

function Gaussian() {
  const [step, set] = useState(0);
  const steps = [
    ['原方程组', '1&2&5\\\\2&3&8'],
    ['第二行减去第一行的两倍', '1&2&5\\\\0&-1&-2'],
    ['第二行乘以 −1', '1&2&5\\\\0&1&2'],
    ['第一行减去第二行的两倍，得到 x = 1，y = 2', '1&0&1\\\\0&1&2'],
  ];
  return (
    <>
      <strong>消元实验 · {step + 1} / 4</strong>
      <MathMarkdown
        content={'$$\\left[\\begin{array}{cc|c}' + steps[step][1] + '\\end{array}\\right]$$'}
      />
      <p>{steps[step][0]}</p>
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          disabled={!step}
          onClick={() => set(step - 1)}
          className="h-8 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-medium text-on-surface-variant disabled:opacity-40 cursor-pointer"
        >
          上一步
        </button>
        <button
          type="button"
          onClick={() => set((step + 1) % 4)}
          className="h-8 px-3.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold cursor-pointer"
        >
          {step === 3 ? '重新推演' : '下一步'}
        </button>
      </div>
    </>
  );
}
function FunctionPlot() {
  const [kind, set] = useState('平方');
  const [h, shift] = useState(0);
  const [a, scale] = useState(1);
  const [x, move] = useState(1);
  const functions = { 平方: (t) => t * t, 绝对值: Math.abs, 正弦: Math.sin, 立方: (t) => t * t * t };
  const f = (t) => a * functions[kind](t - h);
  const points = Array.from({ length: 401 }, (_, i) => [i - 200, -40 * f(i / 40 - 5)].join(',')).join(
    ' ',
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <strong className="text-xs font-bold text-slate-800 dark:text-slate-100">函数变换</strong>
        {Object.keys(functions).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => set(k)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              kind === k
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest dark:bg-slate-800 border-outline-variant/30 text-slate-600 dark:text-slate-300 hover:bg-surface-container'
            }`}
          >
            {k}
          </button>
        ))}
      </div>
      <svg
        viewBox="-204 -108 408 216"
        className="w-full max-w-xl mx-auto"
        role="img"
        aria-label="函数曲线与当前取值"
      >
        {Array.from({ length: 11 }, (_, i) => (
          <path
            key={i}
            d={'M' + (i - 5) * 40 + ' -108v216 M-204 ' + (i - 5) * 40 + 'h408'}
            stroke="currentColor"
            opacity={i === 5 ? 0.65 : 0.09}
          />
        ))}
        <polyline points={points} fill="none" stroke="#4796c6" strokeWidth="2" />
        <path
          d={'M' + 40 * x + ' 0V' + -40 * f(x) + 'H0'}
          stroke="currentColor"
          strokeDasharray="3 3"
          fill="none"
        />
        <circle cx={40 * x} cy={-40 * f(x)} r="4" fill="#ce8c30" />
      </svg>
      <p>
        y = a · f(x − h)　当 x = {x}，y ≈ {f(x).toFixed(3)} {Math.abs(f(x)) > 2.7 ? '（超出图窗）' : ''}
      </p>
      <div className="grid sm:grid-cols-3 gap-3">
        {[
          ['平移 h', h, shift],
          ['伸缩 a', a, scale],
          ['取值 x', x, move],
        ].map(([label, v, fn]) => (
          <label key={label}>
            {label}　{v}
            <input
              className="block w-full"
              aria-label={label}
              type="range"
              min="-3"
              max="3"
              step=".1"
              value={v}
              onChange={(e) => fn(+e.target.value)}
            />
          </label>
        ))}
      </div>
      <details>
        <summary>试试看 · 怎样让抛物线开口朝下并右移 2 个单位？</summary>选择平方，设置 a &lt; 0，h =
        2。顶点在 (2, 0)。
      </details>
    </>
  );
}
export default function LessonLab({ topic, fallback }) {
  const lab = /消元|线性方程组|初等行变换/.test(topic.title) ? (
    <Gaussian />
  ) : /函数概念|函数的?性质|函数图|初等函数|函数变换/.test(topic.title) ? (
    <FunctionPlot />
  ) : null;
  return lab ? (
    <section className="space-y-3 border border-amber-900/12 dark:border-slate-700/70 bg-surface-container-lowest/70 dark:bg-slate-800/40 rounded-2xl p-4 sm:p-5 text-xs text-slate-700 dark:text-slate-200">
      {lab}
      {(topic.visualSpec?.kind || topic.labPreset) && (
        <details>
          <summary>查看原讲义图解</summary>
          {fallback}
        </details>
      )}
    </section>
  ) : (
    fallback
  );
}

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import MathMarkdown from '../MathMarkdown';
import { showAppToast } from '../../utils/toast';
import { sections, results, learningPath, lessonPlan } from '../../utils/lessonLearning';
import './lesson.css';

const defaults = { mode: '标准', size: 16, leading: 1.9, width: 840, paper: '随系统' };
export function useReading() {
  const [prefs, set] = useState(() => {
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem('examcraft.reader')) };
    } catch {
      return defaults;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('examcraft.reader', JSON.stringify(prefs));
    } catch {}
  }, [prefs]);
  return [prefs, (delta) => set((prev) => ({ ...prev, ...delta }))];
}
function lines(value) {
  if (Array.isArray(value)) return value.map(lines).join('\n\n');
  if (value && typeof value === 'object')
    return Object.entries(value)
      .map(([k, v]) => (k === 'answerIndex' ? '答案 ' + String.fromCharCode(65 + v) : lines(v)))
      .join('\n\n');
  return String(value ?? '');
}
export function LessonTools({
  prefs,
  change,
  topic,
  book,
  chapter,
  preview,
  generate,
  adopt,
  close,
  busy,
  focus,
  toggleFocus,
  navigate,
  jump,
  save,
  patch,
}) {
  const [panel, set] = useState('');
  const [scope, select] = useState('整节');
  const records = [...results(topic), ...results(chapter)].sort((a, b) => b.at - a.at);
  const path = panel === '学习路径' ? learningPath(book.chapters).slice(0, 5) : [];
  return (
    <div className="lesson-tools space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center p-0.5 rounded-xl bg-amber-900/6 dark:bg-slate-800/80 border border-amber-900/10 dark:border-slate-700/70">
          {['速览', '标准', '精读'].map((mode) => {
            const active = mode === prefs.mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => change({ mode })}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-primary shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            ['排版', 'text_format'],
            ['修订', 'auto_fix_high'],
            ['学习路径', 'route']
          ].map(([name, icon]) => {
            const active = name === panel;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                onClick={() => set(panel === name ? '' : name)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary/10 border-primary/35 text-primary font-semibold'
                    : 'bg-surface-container-lowest/70 dark:bg-slate-800/60 border-amber-900/12 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{icon}</span>
                <span>{name}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={focus}
            onClick={toggleFocus}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              focus
                ? 'bg-primary text-on-primary border-primary font-semibold'
                : 'bg-surface-container-lowest/70 dark:bg-slate-800/60 border-amber-900/12 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{focus ? 'fullscreen_exit' : 'center_focus_strong'}</span>
            <span>{focus ? '退出专注' : '专注'}</span>
          </button>
        </div>
      </div>

      {panel === '排版' && (
        <div className="p-3 rounded-2xl bg-amber-900/[0.04] dark:bg-slate-800/60 border border-amber-900/10 dark:border-slate-700/70 flex flex-wrap items-center gap-3 text-xs">
          {[
            ['size', '字号', [14, 16, 18, 20, 22]],
            ['leading', '行距', [1.6, 1.9, 2.2]],
            ['width', '页宽', [720, 840, 980, 1120]],
            ['paper', '纸张', ['随系统', '白纸', '米黄', '护眼绿', '夜读']],
          ].map(([k, title, opts]) => (
            <label key={k} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
              <span>{title}</span>
              <select
                value={prefs[k]}
                onChange={(e) =>
                  change({ [k]: k === 'paper' ? e.target.value : Number(e.target.value) })
                }
                className="h-7 px-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
              >
                {opts.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <button
            type="button"
            onClick={() => change(defaults)}
            className="ml-auto px-2.5 py-1 rounded-lg hover:bg-amber-900/10 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs cursor-pointer"
          >
            恢复默认
          </button>
        </div>
      )}

      {panel === '修订' && (
        <div className="p-3 rounded-2xl bg-amber-900/[0.04] dark:bg-slate-800/60 border border-amber-900/10 dark:border-slate-700/70 flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary font-semibold">
            {lessonPlan(topic.title, book.subject).kind}课
          </span>
          <select
            aria-label="重写范围"
            value={scope}
            onChange={(e) => select(e.target.value)}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            {['整节', ...Object.keys(sections)].map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => generate(scope)}
            className="h-8 px-3 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-semibold cursor-pointer disabled:opacity-50 transition-colors"
          >
            {busy ? '正在生成…' : '生成预览'}
          </button>
          {(topic.lessonVersions || []).map((v, i) => (
            <button
              key={i}
              type="button"
              onClick={() => generate('整节', v.data)}
              className="h-8 px-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-900/12 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-primary/40 cursor-pointer"
            >
              对比 {new Date(v.at).toLocaleString()} 修订前
            </button>
          ))}
        </div>
      )}

      {panel === '学习路径' && (
        <div className="p-3.5 rounded-2xl bg-amber-900/[0.04] dark:bg-slate-800/60 border border-amber-900/10 dark:border-slate-700/70 space-y-2.5 text-xs">
          <div className="font-bold text-slate-800 dark:text-slate-100">建议顺序 · 依据最近练习与掌握标记</div>
          <div className="space-y-1">
            {path.map((x) => (
              <button
                key={x.c + '-' + x.i}
                type="button"
                onClick={() => navigate(x.c, x.i)}
                className="w-full px-2.5 py-1.5 rounded-xl hover:bg-white/80 dark:hover:bg-slate-700/70 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100 truncate">{x.title}</span>
                <span className="text-[11px] text-amber-700 dark:text-amber-300 shrink-0">{x.reason}</span>
              </button>
            ))}
          </div>
          <div className="pt-2 border-t border-amber-900/10 dark:border-slate-700/70 space-y-2">
            <div className="font-bold text-slate-800 dark:text-slate-100">本节练习与章测</div>
            {!records.length && <p className="text-slate-500 dark:text-slate-400">尚无记录，先从本节自测开始。</p>}
            {records.map((r, i) => (
              <details key={i} className="rounded-xl bg-white/75 dark:bg-slate-900/60 border border-amber-900/10 dark:border-slate-700/60 px-3 py-1.5">
                <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
                  <span>{r.source} · <strong className="font-mono text-primary">{r.score}%</strong>　{r.label}</span>
                  <span className="text-[10.5px] font-mono text-slate-400">{new Date(r.at).toLocaleDateString()}</span>
                </summary>
                <div className="pt-2 space-y-2">
                  {r.sceneId && (
                    <button
                      type="button"
                      onClick={() => jump(r.sceneId, r.label)}
                      className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-semibold cursor-pointer"
                    >
                      返回课堂复习
                    </button>
                  )}
                  {r.missed?.map((q, j) => (
                    <div key={j} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5 border border-outline-variant/20">
                      <MathMarkdown content={q.question + '\n\n' + q.explanation} />
                      <MathMarkdown
                        content={
                          '作答 · ' +
                          (q.response || q.options?.[q.picked] || '未作答') +
                          '　参考 · ' +
                          (q.solution || q.options?.[q.answerIndex] || '查看解析')
                        }
                      />
                      <button
                        type="button"
                        onClick={() => save(q)}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-300 font-semibold cursor-pointer"
                      >
                        收入错题手账
                      </button>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      )}

      {topic.clips?.length > 0 && (
        <details className="rounded-xl bg-amber-500/[0.06] border border-amber-500/20 px-3 py-1.5 text-xs">
          <summary className="cursor-pointer font-semibold text-amber-800 dark:text-amber-300">本节批注 · {topic.clips.length}</summary>
          <div className="space-y-2 pt-2">
            {topic.clips.map((a, i) => (
              <div key={i} className="border-l-2 border-amber-500 pl-3 space-y-1">
                <MathMarkdown content={a.text} />
                {a.note && <p className="text-slate-600 dark:text-slate-300 italic">{a.note}</p>}
                <div className="flex items-center gap-2 pt-0.5">
                  <button type="button" onClick={() => jumpQuote(a)} className="text-primary hover:underline cursor-pointer">定位原文</button>
                  <button type="button" onClick={() => patch((t) => ({ clips: t.clips.filter((_, n) => n !== i) }))} className="text-rose-500 hover:underline cursor-pointer">移除</button>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      {preview &&
        createPortal(
          <dialog
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onCancel={close}
            className="m-auto w-[94vw] max-w-5xl max-h-[85dvh] rounded-3xl p-0 bg-surface-container-lowest border border-outline-variant/40 text-on-surface shadow-2xl backdrop:bg-slate-950/55 overflow-hidden"
          >
            <div className="sticky top-0 bg-surface-container-lowest/95 backdrop-blur-md px-5 py-3.5 border-b border-outline-variant/25 flex items-center justify-between gap-3 z-10">
              <strong className="text-sm font-bold flex-1 truncate">
                {preview.scope} · 当前 / {preview.old ? '历史版本' : '新版本'}
              </strong>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={close}
                  className="h-9 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface-variant cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={adopt}
                  className="h-9 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold cursor-pointer"
                >
                  {preview.old ? '恢复此版' : '采用修订'}
                </button>
              </div>
            </div>
            <div className="p-5 overflow-y-auto max-h-[calc(85dvh-64px)] space-y-5">
              {Object.entries(sections)
                .filter(([name]) => preview.scope === '整节' || preview.scope === name)
                .map(([name, keys]) => (
                  <section key={name} className="space-y-2">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-wider">{name}</h3>
                    <div className="grid sm:grid-cols-2 gap-4">
                      {[topic, preview.data].map((data, i) => (
                        <div className="min-w-0 overflow-auto rounded-2xl border border-outline-variant/30 bg-surface-container-low/60 p-4" key={i}>
                          <div className="text-[10.5px] font-mono text-outline mb-2">{i === 0 ? '当前版本' : (preview.old ? '历史版本' : '新生成版本')}</div>
                          <MathMarkdown content={keys.map((k) => lines(data[k])).join('\n\n')} />
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
            </div>
          </dialog>,
          document.body,
        )}
    </div>
  );
}
function locate(a) {
  const root = document.querySelector('.lesson-body');
  if (!root) return;
  const range = document.createRange();
  if (a.tex) {
    const el = [...root.querySelectorAll('.katex')].find(
      (el) => el.querySelector('annotation')?.textContent === a.tex,
    );
    if (!el) return;
    range.selectNodeContents(el);
    return range;
  }
  const needle = a.raw || a.text;
  const text = root.textContent;
  const offset = text.startsWith(needle, a.offset) ? a.offset : text.indexOf(needle);
  if (offset < 0) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node,
    start = 0,
    found = false;
  while ((node = walk.nextNode())) {
    const end = start + node.length;
    if (!found && end > offset) {
      range.setStart(node, offset - start);
      found = true;
    }
    if (end >= offset + needle.length) {
      range.setEnd(node, offset + needle.length - start);
      return range;
    }
    start = end;
  }
}
function jumpQuote(a) {
  const range = locate(a);
  if (range?.getClientRects().length) {
    range.startContainer.parentElement.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } else {
    showAppToast({
      type: 'info',
      title: '未能直接定位原文',
      message: '原文可能已变化或已折叠，请切换至「精读」模式查看。'
    });
  }
}
export function useClips(topic, mode) {
  useEffect(() => {
    const timer = setTimeout(() => {
      const ranges = (topic?.clips || []).map(locate).filter(Boolean);
      if (window.CSS?.highlights) CSS.highlights.set('book-ink', new Highlight(...ranges));
      else ranges.forEach((range) => range.startContainer.parentElement.classList.add('ink-mark'));
    }, 300);
    return () => {
      clearTimeout(timer);
      window.CSS?.highlights?.delete('book-ink');
      document
        .querySelectorAll('.lesson-body .ink-mark')
        .forEach((el) => el.classList.remove('ink-mark'));
    };
  }, [topic?.clips, topic?.id, topic?.lessonVersions, mode]);
}
export function SelectionBar({ selection, close, ask, annotate, notes }) {
  const [note, set] = useState('');
  const [editing, edit] = useState(false);
  const [copied, copy] = useState(false);
  const { text, tex } = selection;
  return createPortal(
    <div className="fixed z-[110] bottom-6 left-1/2 -translate-x-1/2 w-max max-w-[94vw] bg-surface-container-lowest/95 backdrop-blur-md text-on-surface shadow-2xl rounded-2xl border border-outline-variant/40 p-2.5 sm:p-3 space-y-2">
      {tex && (
        <div className="text-xl sm:text-2xl max-h-[30vh] overflow-auto px-2 py-1 rounded-xl bg-surface-container-low/70">
          <MathMarkdown content={text} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(tex || text);
              copy(true);
              showAppToast({ type: 'success', title: tex ? '已复制 LaTeX 公式' : '已复制选中内容' });
            } catch {
              showAppToast({ type: 'warning', title: '复制失败', message: '当前浏览器禁止访问剪贴板，请手动选中复制。' });
            }
          }}
          className="px-2.5 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/18 text-primary font-semibold cursor-pointer"
        >
          {copied ? '已复制' : tex ? '复制 LaTeX' : '复制'}
        </button>
        {['解释', '证明', '举例', '出一道题'].map((x) => (
          <button
            type="button"
            key={x}
            onClick={() => {
              ask(x + '：' + text);
              close();
            }}
            className="px-2.5 py-1.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface font-medium cursor-pointer"
          >
            {x}
          </button>
        ))}
        <button type="button" onClick={() => ask()} className="px-2.5 py-1.5 rounded-xl hover:bg-surface-container text-on-surface-variant font-medium cursor-pointer">追问</button>
        <button
          type="button"
          onClick={() => {
            annotate('');
            close();
            showAppToast({ type: 'success', title: '已高亮本段原文' });
          }}
          className="px-2.5 py-1.5 rounded-xl hover:bg-amber-500/12 text-amber-700 dark:text-amber-300 font-medium cursor-pointer"
        >
          高亮
        </button>
        <button type="button" onClick={() => edit(!editing)} className="px-2.5 py-1.5 rounded-xl hover:bg-surface-container text-on-surface-variant font-medium cursor-pointer">批注</button>
        <button
          type="button"
          onClick={() => {
            notes();
            close();
          }}
          className="px-2.5 py-1.5 rounded-xl hover:bg-surface-container text-on-surface-variant font-medium cursor-pointer"
        >
          摘录
        </button>
        <button
          type="button"
          aria-label="关闭"
          onClick={close}
          className="w-7 h-7 rounded-xl hover:bg-surface-container text-outline flex items-center justify-center cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">close</span>
        </button>
      </div>
      {editing && (
        <div className="flex items-center gap-2 pt-1.5 border-t border-outline-variant/25">
          <input
            autoFocus
            className="flex-1 h-8 px-2.5 rounded-xl bg-surface-container-low border border-outline-variant/35 text-xs text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="写下你的理解…"
            value={note}
            onChange={(e) => set(e.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              annotate(note);
              close();
              showAppToast({ type: 'success', title: '已添加批注' });
            }}
            className="h-8 px-3 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            保存
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
const levels = ['基础', '应用', '挑战'];
const letter = (i) => String.fromCharCode(65 + i);
export function Practice({ topic, record, save, generate, busy }) {
  const [index, select] = useState(0);
  const [attempts, setAttempts] = useState({});
  const questions = topic.practice || [];
  const q = questions[index];
  const { picked, done, hint } = attempts[index] || {};
  const update = (delta) => setAttempts((prev) => ({ ...prev, [index]: { ...prev[index], ...delta } }));
  const completed = questions.filter((_, i) => attempts[i]?.done).length;
  const next = questions.findIndex((_, i) => !attempts[i]?.done);
  const correct = picked === q?.answerIndex;
  function submit() {
    if (done || picked == null) return;
    update({ done: true, hint: false });
    record({
      source: levels[index],
      label: q.question.slice(0, 40),
      score: correct ? 100 : 0,
      missed: correct ? [] : [{ ...q, picked }],
    });
  }
  return (
    <section className="practice" aria-label="分层练习">
      <div className="practice-heading">
        <h2>分层练习</h2>
        {q ? (
          <div className="practice-progress">
            已完成 {completed} / {questions.length}
            <span aria-hidden="true">
              {questions.map((_, i) => (
                <i key={i} data-filled={!!attempts[i]?.done} />
              ))}
            </span>
          </div>
        ) : (
          <button className="practice-main" disabled={busy} onClick={() => generate('练习')}>
            {busy ? '生成中…' : '生成练习预览'}
          </button>
        )}
      </div>
      {q && (
        <>
          <div className="practice-levels" role="group" aria-label="选择难度">
            {questions.map((item, i) => {
              const a = attempts[i];
              return (
                <button key={i} aria-pressed={index === i} onClick={() => select(i)}>
                  <span className="practice-index">0{i + 1}</span>
                  {levels[i]}
                  {a?.done && (
                    <span
                      className="material-symbols-outlined"
                      aria-label={a.picked === item.answerIndex ? '正确' : '待复习'}
                    >
                      {a.picked === item.answerIndex ? 'check_circle' : 'error'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="practice-question" key={index}>
            <MathMarkdown content={q.question} />
            <div className="practice-options" role="group" aria-label="单选题">
              {q.options.map((v, j) => {
                const state = done
                  ? j === q.answerIndex
                    ? 'correct'
                    : j === picked
                      ? 'wrong'
                      : 'idle'
                  : picked === j
                    ? 'selected'
                    : 'idle';
                return (
                  <button
                    type="button"
                    key={j}
                    className="practice-choice"
                    data-state={state}
                    aria-pressed={picked === j}
                    disabled={done}
                    onClick={() => update({ picked: j })}
                  >
                    <span className="practice-letter">{letter(j)}</span>
                    <MathMarkdown content={v} />
                    {state !== 'idle' && (
                      <span className="material-symbols-outlined">
                        {state === 'wrong' ? 'close' : 'check'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {done && (
              <div
                className="practice-feedback"
                role="status"
                data-state={correct ? 'correct' : 'wrong'}
              >
                <strong>
                  {correct ? '回答正确' : '再看一下这道题'} · 正确答案 {letter(q.answerIndex)}
                </strong>
                <MathMarkdown content={q.explanation} />
              </div>
            )}
            {hint && !done && (
              <div className="practice-hint">
                <MathMarkdown content={q.hint} />
              </div>
            )}
            <div className="practice-actions">
              {!done && q.hint && (
                <button aria-expanded={!!hint} onClick={() => update({ hint: !hint })}>
                  <span className="material-symbols-outlined">lightbulb</span>
                  {hint ? '收起提示' : '查看提示'}
                </button>
              )}
              {done && (
                <button onClick={() => update({ picked: null, done: false, hint: false })}>
                  再练一次
                </button>
              )}
              {done && !correct && <button onClick={() => save({ ...q, picked })}>收入错题手账</button>}
              {!done ? (
                <button className="practice-main" disabled={picked == null} onClick={submit}>
                  确认答案
                </button>
              ) : next >= 0 ? (
                <button className="practice-main" onClick={() => select(next)}>
                  下一题<span className="material-symbols-outlined">arrow_forward</span>
                </button>
              ) : (
                <span className="ml-auto">本组已完成</span>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

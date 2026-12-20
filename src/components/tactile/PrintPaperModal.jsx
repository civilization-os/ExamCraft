import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import MathMarkdown from '../MathMarkdown';
import SelectMenu from '../SelectMenu';
import { inferPaperSubject } from '../../utils/paperSubject';
import { isPseudoPassage } from '../../utils/questionTypes';

export default function PrintPaperModal({
  isOpen,
  paper,
  onClose
}) {
  const [columns, setColumns] = useState(1); // 1 | 2
  const [showSealLine, setShowSealLine] = useState(true);
  const [answerMode, setAnswerMode] = useState('separate'); // 'separate' | 'none' | 'inline'
  const [subjectiveSpace, setSubjectiveSpace] = useState('standard'); // 'compact' | 'standard' | 'spacious'

  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.classList.add('examcraft-printing-a4');
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('examcraft-printing-a4');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !paper) return null;

  const questions = Array.isArray(paper.questions) ? paper.questions : [];
  const subject = inferPaperSubject(paper);
  const totalScore = paper.totalScore || questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
  const duration = paper.duration || 120;

  const getBlankHeightClass = (type = '') => {
    if (/选择|判断/.test(type)) return '';
    if (subjectiveSpace === 'compact') return /填空/.test(type) ? 'h-4' : 'h-14';
    if (subjectiveSpace === 'spacious') return /填空/.test(type) ? 'h-8' : 'h-36';
    return /填空/.test(type) ? 'h-5' : 'h-24';
  };

  let lastPassage = '';

  return createPortal(
    <div
      className="examcraft-a4-print-portal fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 flex flex-col items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      {/* Screen-only Print Controls Bar */}
      <div className="no-print sticky top-0 z-20 w-full max-w-[960px] mb-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl border border-outline-variant/40 shadow-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[19px]">print</span>
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-on-surface truncate">标准 A4 试卷打印与 PDF 导出</h2>
            <p className="text-[11px] text-on-surface-variant truncate">所见即所得矢量排版 · 点击打印后在目标打印机选择「另存为 PDF」</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Column toggle */}
          <div className="inline-flex rounded-lg bg-surface-container-low p-0.5 border border-outline-variant/30">
            <button
              type="button"
              onClick={() => setColumns(1)}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${columns === 1 ? 'bg-white dark:bg-slate-800 text-primary shadow-2xs' : 'text-on-surface-variant'}`}
            >
              A4 单栏
            </button>
            <button
              type="button"
              onClick={() => setColumns(2)}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${columns === 2 ? 'bg-white dark:bg-slate-800 text-primary shadow-2xs' : 'text-on-surface-variant'}`}
            >
              A4 双栏
            </button>
          </div>

          {/* Seal line toggle */}
          <button
            type="button"
            onClick={() => setShowSealLine((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border font-medium cursor-pointer ${
              showSealLine
                ? 'bg-primary/10 text-primary border-primary/30'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant/30'
            }`}
          >
            {showSealLine ? '✓ 密封线' : '无密封线'}
          </button>

          {/* Answer placement */}
          <SelectMenu
            ariaLabel="答案排版方式"
            value={answerMode}
            onChange={setAnswerMode}
            options={[
              { value: 'separate', label: '答案分离至末页（推荐）' },
              { value: 'none', label: '仅印纯试卷（不含答案）' },
              { value: 'inline', label: '每题下方紧跟答案' }
            ]}
            buttonClassName="inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-low text-on-surface font-medium cursor-pointer hover:border-primary/50"
          />

          {/* Subjective space */}
          <SelectMenu
            ariaLabel="解答题留白空间"
            value={subjectiveSpace}
            onChange={setSubjectiveSpace}
            options={[
              { value: 'compact', label: '留白：紧凑省纸' },
              { value: 'standard', label: '留白：标准作答区' },
              { value: 'spacious', label: '留白：宽裕演算区' }
            ]}
            buttonClassName="inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-low text-on-surface font-medium cursor-pointer hover:border-primary/50"
          />

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-semibold shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
            <span>打印 / 导出 PDF</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container cursor-pointer"
            aria-label="关闭打印预览"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      </div>

      {/* Actual A4 Sheet Container */}
      <div className="examcraft-a4-paper w-full max-w-[820px] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 p-6 sm:p-10">
        <div className={`relative ${showSealLine ? 'pl-10 sm:pl-12' : ''}`}>
          {/* Left Binding Seal Gutter */}
          {showSealLine && (
            <div className="absolute left-0 top-0 bottom-0 w-8 border-r border-dashed border-slate-400 flex flex-col items-center justify-around py-8 select-none text-[10px] text-slate-500 font-serif">
              <span className="writing-vertical-rl tracking-widest">姓名：____________</span>
              <span className="writing-vertical-rl tracking-widest text-rose-700 font-semibold">密 封 线 内 不 要 答 题</span>
              <span className="writing-vertical-rl tracking-widest">准考证号：__________</span>
            </div>
          )}

          {/* Exam Paper Header */}
          <div className="text-center border-b-2 border-slate-900 pb-4 mb-6">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-slate-500 mb-1">
              EXAMCRAFT STANDARD EXAMINATION PAPER · {subject}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
              {paper.title || '未命名试卷'}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-slate-700 font-medium">
              <span>科目：{subject}</span>
              <span>满分：{totalScore} 分</span>
              <span>考试时长：{duration} 分钟</span>
              <span>题数：共 {questions.length} 题</span>
            </div>
          </div>

          {/* Question Body */}
          <div className={columns === 2 ? 'md:columns-2 gap-7 space-y-5' : 'space-y-5'}>
            {questions.map((q, idx) => {
              const showPassage = q.passage && !isPseudoPassage(q.passage) && q.passage !== lastPassage;
              if (showPassage) lastPassage = q.passage;
              const blankHeight = getBlankHeightClass(q.type || '');

              return (
                <div key={q.id || idx} className="a4-question-block break-inside-avoid inline-block w-full space-y-2 pb-3 align-top">
                  {showPassage && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs leading-relaxed text-slate-800 mb-2">
                      <div className="font-bold text-slate-700 mb-1">阅读材料：</div>
                      <MathMarkdown content={q.passage} />
                    </div>
                  )}

                  <div className="flex items-start gap-1.5 text-[13.5px] leading-relaxed text-slate-900">
                    <span className="font-bold font-mono shrink-0">{q.num || idx + 1}.</span>
                    <div className="min-w-0 flex-1">
                      <span className="inline-block mr-1.5 px-1.5 py-0.2 rounded bg-slate-100 border border-slate-300 text-[10px] font-mono text-slate-700 align-middle">
                        {q.type || '试题'} · {q.score ?? 0}分
                      </span>
                      <MathMarkdown content={q.prompt || q.stem || q.question || ''} className="inline text-slate-900" />
                    </div>
                  </div>

                  {q.mathExpression && (
                    <div className="pl-5 text-sm text-slate-900">
                      <MathMarkdown content={q.mathExpression.startsWith('$') ? q.mathExpression : `$$${q.mathExpression}$$`} />
                    </div>
                  )}

                  {Array.isArray(q.options) && q.options.length > 0 && (
                    <div className={`pl-5 grid ${columns === 2 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'} gap-x-4 gap-y-1 text-[13px] text-slate-800`}>
                      {q.options.map((opt, optIdx) => (
                        <div key={opt.key || optIdx} className="flex items-start gap-1.5">
                          <span className="font-bold font-mono shrink-0">{opt.key}.</span>
                          <MathMarkdown content={opt.text || opt.content || ''} className="min-w-0" />
                        </div>
                      ))}
                    </div>
                  )}

                  {blankHeight && (
                    <div className={`ml-5 border-b border-dashed border-slate-300 ${blankHeight}`} />
                  )}

                  {answerMode === 'inline' && (q.standardAnswer || q.analysis) && (
                    <div className="ml-5 mt-1.5 p-2.5 rounded bg-emerald-50/70 border border-emerald-200 text-xs text-slate-800 space-y-1">
                      {q.standardAnswer && (
                        <div>
                          <strong className="text-emerald-800">参考答案：</strong>
                          <MathMarkdown content={String(q.standardAnswer)} className="inline" />
                        </div>
                      )}
                      {q.analysis && (
                        <div>
                          <strong className="text-slate-700">解析：</strong>
                          <MathMarkdown content={String(q.analysis)} className="inline" />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Separate Answer & Analysis Page at End */}
          {answerMode === 'separate' && questions.some((q) => q.standardAnswer || q.analysis) && (
            <div className="a4-page-break-before mt-10 pt-6 border-t-2 border-slate-900">
              <div className="text-center mb-5">
                <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-500">
                  ANSWER KEY & STEP-BY-STEP SOLUTIONS
                </span>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                  {/^《.*》$/.test(String(paper.title || '').trim())
                    ? String(paper.title).trim()
                    : `《${paper.title || '未命名试卷'}》`} 参考答案与详细解析
                </h2>
              </div>

              <div className="space-y-3 text-xs leading-relaxed text-slate-800">
                {questions.map((q, idx) => (
                  <div key={`ans_${q.id || idx}`} className="a4-question-block p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className="font-mono">第 {q.num || idx + 1} 题</span>
                      <span className="text-slate-500 font-normal">({q.type || '试题'} · {q.score ?? 0}分)</span>
                    </div>
                    {q.standardAnswer && (
                      <div>
                        <span className="font-semibold text-emerald-800">标准答案：</span>
                        <MathMarkdown content={String(q.standardAnswer)} className="inline font-semibold text-emerald-900" />
                      </div>
                    )}
                    {q.analysis && (
                      <div>
                        <span className="font-semibold text-slate-700">解析点拨：</span>
                        <MathMarkdown content={String(q.analysis)} className="inline" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

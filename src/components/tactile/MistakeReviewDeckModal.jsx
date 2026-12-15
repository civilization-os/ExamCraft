import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import MathMarkdown from '../MathMarkdown';
import { EBBINGHAUS_STAGES, getMistakeStageInfo } from '../../utils/mistakeEbbinghaus';
import { playCardFlipSound, playStampSound } from '../../utils/tactileSound';

export default function MistakeReviewDeckModal({
  isOpen,
  queue = [],
  boxCounts = { 1: 0, 2: 0, 3: 0, 4: 0 },
  onRateItem,
  onClose,
  onGenerateVariant
}) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [sessionDoneCount, setSessionDoneCount] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [sessionQueue, setSessionQueue] = useState([]);

  useEffect(() => {
    if (isOpen) {
      setSessionQueue(queue);
      setCurrentIdx(0);
      setIsFlipped(false);
      setShowHint(false);
      setSessionDoneCount(0);
      setIsFinished(queue.length === 0);
    }
  }, [isOpen, queue]);

  const currentItem = sessionQueue[currentIdx] || null;

  const handleFlip = () => {
    if (!currentItem || isFinished) return;
    playCardFlipSound();
    setIsFlipped((prev) => !prev);
  };

  const handleRate = async (level) => {
    if (!currentItem || isFinished) return;
    const pitchMap = { 1: 120, 2: 155, 3: 195, 4: 245 };
    playStampSound(pitchMap[level] || 165);
    await onRateItem?.(currentItem.id, level);
    setSessionDoneCount((prev) => prev + 1);
    setIsFlipped(false);
    setShowHint(false);

    if (currentIdx + 1 >= sessionQueue.length) {
      setIsFinished(true);
    } else {
      setCurrentIdx((prev) => prev + 1);
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
        return;
      }
      if (isFinished || !currentItem) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleFlip();
        return;
      }
      if (isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleRate(Number(e.key));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isFlipped, isFinished, currentItem, currentIdx]);

  const stageInfo = currentItem ? getMistakeStageInfo(currentItem) : null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="mistake-review-deck-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose?.();
          }}
        >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="艾宾浩斯错题重做台"
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          className="w-full max-w-3xl bg-[#f7f2e7] dark:bg-slate-900 rounded-2xl shadow-2xl border border-amber-900/20 dark:border-slate-700 overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Top Wood/Brass Leitner Box Telemetry Header */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-amber-900/15 dark:border-slate-700 bg-white/70 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-900/10 dark:bg-amber-400/15 text-amber-900 dark:text-amber-200 flex items-center justify-center">
                <span className="material-symbols-outlined text-[19px]">style</span>
              </span>
              <div>
                <h2 className="font-headline-sm text-[16px] font-bold text-on-surface">
                  艾宾浩斯活页错题重做台
                </h2>
                <p className="font-label-mono text-[11px] text-on-surface-variant">
                  {isFinished
                    ? `本轮已完成 ${sessionDoneCount} 题复盘`
                    : `第 ${currentIdx + 1} / ${sessionQueue.length} 题 · 快捷键: Space 翻页 / 1-4 评级`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden md:flex items-center gap-1.5">
                {EBBINGHAUS_STAGES.map((st) => (
                  <span
                    key={st.level}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-label-mono font-semibold ${st.badgeClass}`}
                    title={st.boxTitle}
                  >
                    {st.shortLabel}: {boxCounts[st.level] || 0}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-outline hover:text-on-surface hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="关闭重做台"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
          </div>

          {/* Main 3D Flip Card Stage */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 flex flex-col justify-center">
            {isFinished ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                className="looseleaf-paper-surface rounded-2xl border border-amber-900/20 dark:border-slate-700 p-8 text-center shadow-lg max-w-lg mx-auto"
              >
                <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto mb-4 border-2 border-emerald-500/40">
                  <span className="material-symbols-outlined text-[34px]">verified</span>
                </div>
                <h3 className="font-headline-sm text-xl font-bold text-on-surface">
                  今日艾宾浩斯错题队列已清空！
                </h3>
                <p className="text-body-sm text-on-surface-variant mt-2 leading-relaxed">
                  本轮共完成 <strong className="text-primary">{sessionDoneCount}</strong> 道错题间隔重做，每道题已自动推入对应的 1天 / 3天 / 7天 / 14天抗遗忘周期。
                </p>
                <div className="mt-6 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-label-md font-semibold shadow-sm cursor-pointer"
                  >
                    返回错题活页本
                  </button>
                </div>
              </motion.div>
            ) : currentItem ? (
              <div className="perspective-1200 w-full">
                <motion.div
                  animate={{ rotateY: isFlipped ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                  className="relative preserve-3d w-full min-h-[380px]"
                >
                  {/* FRONT FACE: Blind Retest */}
                  <div
                    className={`looseleaf-paper-surface rounded-2xl border border-amber-900/20 dark:border-slate-700 shadow-xl p-5 sm:p-7 pl-14 sm:pl-16 backface-hidden flex flex-col justify-between gap-5 ${
                      isFlipped ? 'pointer-events-none' : ''
                    }`}
                  >
                    {/* Punched Binder Holes */}
                    <div className="absolute left-3 top-6 bottom-6 flex flex-col justify-between pointer-events-none" aria-hidden="true">
                      {[0, 1, 2, 3, 4].map((hole) => (
                        <span
                          key={hole}
                          className="w-3.5 h-3.5 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-400/50 shadow-inner"
                        />
                      ))}
                    </div>

                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-900/10 dark:border-slate-700/70">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-primary-fixed text-primary font-label-mono text-xs font-bold">
                            {currentItem.num || `#${currentIdx + 1}`}
                          </span>
                          <span className="text-xs font-medium text-on-surface-variant">
                            {currentItem.type || '试题'} · {currentItem.score || 0} 分
                          </span>
                          {stageInfo && (
                            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-label-mono font-semibold ${stageInfo.stageMeta.badgeClass}`}>
                              {stageInfo.stageMeta.boxTitle}
                            </span>
                          )}
                        </div>
                        <span className="font-label-mono text-[11px] text-on-surface-variant">
                          来自：{currentItem.source || '错题本'}
                        </span>
                      </div>

                      <div className="text-[16px] leading-relaxed text-on-surface">
                        <MathMarkdown content={currentItem.fullPrompt || currentItem.title} />
                      </div>

                      {currentItem.formula && !currentItem.fullPrompt?.includes(currentItem.formula.trim()) && (
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/5 rounded-lg text-primary border border-primary/20 text-sm">
                          <MathMarkdown content={currentItem.formula.startsWith('$') ? currentItem.formula : `$${currentItem.formula}$`} />
                        </div>
                      )}

                      {currentItem.weakPoint && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setShowHint((v) => !v)}
                            className="inline-flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">lightbulb</span>
                            <span>{showHint ? '收起考点提示' : '需要一点点提示？查看考察方向'}</span>
                          </button>
                          {showHint && (
                            <p className="mt-1.5 text-xs px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 border border-amber-300/50">
                              考点方向：#{currentItem.weakPoint}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-amber-900/10 dark:border-slate-700/70 flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-xs text-on-surface-variant">
                        先在草稿纸独立推演一遍，再翻面核对答案
                      </span>
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={handleFlip}
                        className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-label-md font-semibold shadow-md flex items-center gap-2 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">flip</span>
                        <span>翻开背面核对解析 (Space)</span>
                      </motion.button>
                    </div>
                  </div>

                  {/* BACK FACE: Red-Pen Answer & Ebbinghaus Stamp Rating */}
                  <div
                    style={{ transform: 'rotateY(180deg)' }}
                    className={`absolute inset-0 looseleaf-paper-surface rounded-2xl border border-amber-900/20 dark:border-slate-700 shadow-xl p-5 sm:p-7 pl-14 sm:pl-16 backface-hidden flex flex-col justify-between gap-4 overflow-y-auto ${
                      !isFlipped ? 'pointer-events-none' : ''
                    }`}
                  >
                    <div className="absolute left-3 top-6 bottom-6 flex flex-col justify-between pointer-events-none" aria-hidden="true">
                      {[0, 1, 2, 3, 4].map((hole) => (
                        <span
                          key={hole}
                          className="w-3.5 h-3.5 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-400/50 shadow-inner"
                        />
                      ))}
                    </div>

                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-amber-900/10 dark:border-slate-700/70">
                        <span className="px-2.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 font-label-mono text-xs font-bold">
                          红笔核对与错因点拨
                        </span>
                        <div className="flex items-center gap-2">
                          {onGenerateVariant && (
                            <button
                              type="button"
                              onClick={() => onGenerateVariant(currentItem)}
                              className="text-xs px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-medium cursor-pointer flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-[14px]">psychology_alt</span>
                              衍生变式
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleFlip}
                            className="text-xs px-2.5 py-1 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface cursor-pointer"
                          >
                            翻回题面
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-white/75 dark:bg-slate-800/75 border border-amber-900/15 dark:border-slate-700 text-xs">
                        <div>
                          <span className="font-bold text-rose-700 dark:text-rose-300 block mb-1">当时错解 / 作答</span>
                          <div className="font-mono text-on-surface break-words">
                            {currentItem.userWrongAnswer || '未填写'}
                          </div>
                        </div>
                        <div className="sm:border-l sm:border-slate-200 dark:sm:border-slate-700 sm:pl-3">
                          <span className="font-bold text-emerald-700 dark:text-emerald-300 block mb-1">标准答案</span>
                          <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300 break-words">
                            <MathMarkdown content={currentItem.standardAnswer || '详见下方解析'} />
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-amber-50/75 dark:bg-slate-800/60 border border-amber-700/20 dark:border-slate-700 text-sm leading-relaxed text-on-surface">
                        <div className="text-xs font-bold text-primary mb-1 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px]">psychology</span>
                          AI 名师诊断与解析
                        </div>
                        <MathMarkdown content={currentItem.aiInsight || currentItem.errorReason || '请对照标准解题步骤自核知识盲区。'} />
                      </div>
                    </div>

                    {/* 4-Level Ebbinghaus Stamp Buttons */}
                    <div className="pt-2 border-t border-amber-900/10 dark:border-slate-700/70">
                      <p className="text-[11px] font-label-mono text-on-surface-variant mb-2">
                        根据刚才重做掌握程度盖章评级（自动安排下次复习时间）：
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {EBBINGHAUS_STAGES.map((st) => (
                          <motion.button
                            key={st.level}
                            type="button"
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => handleRate(st.level)}
                            className={`p-2.5 rounded-xl border-2 text-left transition-colors cursor-pointer bg-white/85 dark:bg-slate-800/90 hover:bg-white dark:hover:bg-slate-800 ${st.stampColor}`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs">{st.shortLabel}</span>
                              <kbd className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[10px]">
                                {st.level}
                              </kbd>
                            </div>
                            <p className="text-[11px] opacity-80 mt-0.5 line-clamp-1">{st.title}</p>
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            ) : null}
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );
}

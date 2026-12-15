import React from 'react';
import { motion } from 'motion/react';
import { playPaperSlideSound } from '../../utils/tactileSound';

export default function KraftPaperEnvelopeCard({
  paper,
  subjectLabel,
  subjectBadgeStyle,
  paperMetrics,
  paperSubs = [],
  isSelected = false,
  isEditingNote = false,
  noteText = '',
  onChangeNoteText,
  onStartEditNote,
  onSaveNote,
  onCancelEditNote,
  onToggleStar,
  onEditSubject,
  onExtractAndStart,
  onPreviewPaper,
  onViewReport,
  onViewSubmission,
  onOpenHistory,
  renderMoreMenu
}) {
  const [isHovered, setIsHovered] = React.useState(false);

  const isSealed = paper.status === '已封卷';
  const isExamining = paper.status === '考试中';
  const hasAttempts = paperSubs.length > 0;
  const realHighest = hasAttempts ? Math.max(...paperSubs.map((s) => s.score)) : null;
  const realAttempts = hasAttempts ? paperSubs.length : 0;
  const latestSub = hasAttempts ? paperSubs[0] : null;
  const identifiedFlaws = hasAttempts
    ? (latestSub?.questions?.filter((q) => !q.isCorrect).length || 0)
    : 0;

  return (
    <motion.article
      data-paper-id={paper.id}
      layout
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => setIsHovered(false)}
      animate={{
        y: isSelected ? -4 : 0
      }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      className={`group relative perspective-1200 rounded-2xl transition-shadow ${
        isSelected
          ? 'ring-2 ring-amber-600 dark:ring-amber-400 shadow-xl'
          : 'shadow-md hover:shadow-xl'
      }`}
    >
      {/* Envelope Back & Peeking Exam Paper Sheet */}
      <div className="relative rounded-2xl kraft-envelope-surface border border-amber-900/25 dark:border-amber-200/20 overflow-visible">
        {/* Peeking White Printed Exam Sheet inside the envelope */}
        <motion.div
          animate={{
            y: isHovered || isSelected ? -14 : isExamining ? -7 : -2,
            rotateZ: isHovered ? -0.6 : 0
          }}
          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          className="mx-4 mt-2 rounded-t-lg bg-[#fffdf8] dark:bg-slate-900 border border-amber-900/15 dark:border-slate-700 px-3.5 py-2 shadow-sm flex items-center justify-between gap-2 pointer-events-none"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1.5 h-4 rounded-full bg-red-700/75 dark:bg-red-400/75 shrink-0" />
            <span className="font-label-mono text-[10px] tracking-widest uppercase text-amber-900/70 dark:text-amber-300/80 truncate">
              EXAM PAPER · {paper.totalScore} PTS · {paper.questionCount} Qs
            </span>
          </div>
          <span className="font-label-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
            {paper.duration} min
          </span>
        </motion.div>

        {/* Folded 3D Kraft Envelope Flap */}
        <motion.div
          animate={{
            rotateX: isHovered || isSelected ? -26 : 0
          }}
          transition={{ type: 'spring', stiffness: 280, damping: 22 }}
          style={{ transformOrigin: 'top center' }}
          className="relative z-10 kraft-flap-surface border-y border-amber-900/20 dark:border-amber-200/15 px-4 py-2.5 flex items-center justify-between gap-2 shadow-xs"
        >
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/10 dark:bg-amber-200/10 font-label-mono text-[11px] text-amber-950 dark:text-amber-200 font-semibold">
              <span className="material-symbols-outlined text-[13px]">
                {paper.sourceType === 'clone' ? 'picture_as_pdf' : 'neurology'}
              </span>
              {paper.source}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEditSubject?.(paper);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-medium transition-transform hover:scale-105 cursor-pointer shadow-2xs ${subjectBadgeStyle}`}
              title="点击修改此试卷的科目分类"
            >
              <span className="material-symbols-outlined text-[13px]">school</span>
              <span>{subjectLabel}</span>
              <span className="material-symbols-outlined text-[11px] opacity-60">edit</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isSealed ? (
              <span
                className="wax-seal-badge inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-red-50 tracking-wide"
                title="已封卷密封"
              >
                <span className="material-symbols-outlined text-[13px]">lock</span>
                已封卷
              </span>
            ) : isExamining ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-700 text-emerald-50 text-[11px] font-semibold shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                作答中
              </span>
            ) : (
              <span className="font-label-mono text-[11px] text-amber-950/65 dark:text-amber-200/70">
                {paper.date}
              </span>
            )}

            <button
              type="button"
              onClick={() => onToggleStar?.(paper.id)}
              aria-label={paper.starred ? `取消星标《${paper.title}》` : `星标《${paper.title}》`}
              aria-pressed={Boolean(paper.starred)}
              className="p-1 rounded-lg hover:bg-amber-950/10 dark:hover:bg-amber-200/10 transition-colors cursor-pointer"
              title={paper.starred ? '取消星标' : '星标试卷'}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  paper.starred ? 'text-amber-600 dark:text-amber-400 material-symbols-fill' : 'text-amber-900/40 dark:text-amber-200/35'
                }`}
                aria-hidden="true"
              >
                star
              </span>
            </button>
          </div>
        </motion.div>

        {/* Envelope Front Body */}
        <div className="p-4 sm:p-5 flex flex-col gap-3.5 relative">
          {/* Printed Red Archive Stamp Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-headline-sm text-[17px] leading-snug text-amber-950 dark:text-amber-50 group-hover:text-primary transition-colors font-bold">
                {paper.title}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-amber-950/75 dark:text-amber-100/70 font-label-mono text-[12px] mt-1.5">
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] opacity-70">format_list_numbered</span>
                  {paper.questionCount} 题
                </span>
                <span>·</span>
                <span>满分 {paper.totalScore} 分</span>
                <span>·</span>
                <span>{paper.duration} 分钟</span>
                <span>·</span>
                <span className="text-red-800 dark:text-rose-300 font-semibold">
                  {paperMetrics.stars} {paperMetrics.difficultyLabel}
                </span>
              </div>
            </div>

            {/* String-and-Button Envelope Clasp Visual */}
            <div
              className="hidden sm:flex w-8 h-8 rounded-full border-2 border-amber-900/30 dark:border-amber-200/30 bg-[#e2c69b] dark:bg-[#3f3326] items-center justify-center shadow-inner shrink-0"
              aria-hidden="true"
              title="牛皮纸档案绕线扣"
            >
              <div className="w-2.5 h-2.5 rounded-full bg-amber-950/50 dark:bg-amber-200/60" />
            </div>
          </div>

          {/* Tags */}
          {Array.isArray(paper.tags) && paper.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {paper.tags.map((t) => (
                <span
                  key={t}
                  className="px-2 py-0.5 rounded bg-amber-950/8 dark:bg-amber-200/10 text-amber-950/85 dark:text-amber-100/85 border border-amber-900/15 dark:border-amber-200/15 font-label-mono text-[11px]"
                >
                  {t}
                </span>
              ))}
            </div>
          )}

          {/* Pinned Sticky Note for Paper Note */}
          {isEditingNote ? (
            <div className="bg-[#fef9c3] dark:bg-amber-950/50 rounded-lg p-2.5 flex items-start gap-2 border border-amber-500/40 shadow-sm">
              <span className="material-symbols-outlined text-[16px] text-amber-800 dark:text-amber-300 mt-1" aria-hidden="true">sticky_note_2</span>
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <input
                  type="text"
                  aria-label="编辑复习备忘"
                  value={noteText}
                  onChange={(e) => onChangeNoteText?.(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onSaveNote?.(paper.id);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      onCancelEditNote?.();
                    }
                  }}
                  className="w-full px-2 py-1 bg-white/80 dark:bg-slate-900/80 rounded text-body-sm border border-amber-600/40 focus:outline-none focus:ring-2 focus:ring-amber-600/40"
                  autoFocus
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={onCancelEditNote}
                    className="px-2.5 py-1 text-label-sm text-amber-950/75 dark:text-amber-200 hover:bg-black/5 rounded cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveNote?.(paper.id)}
                    className="px-2.5 py-1 text-label-sm bg-amber-800 text-white rounded font-medium cursor-pointer"
                  >
                    贴上便签
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onStartEditNote?.(paper)}
              className="w-full text-left bg-[#fef9c3]/85 dark:bg-amber-950/35 hover:bg-[#fef08a]/90 dark:hover:bg-amber-950/55 rounded-lg px-3 py-2 flex items-center gap-2 group/note cursor-pointer transition-colors border border-amber-700/20 dark:border-amber-400/20 shadow-2xs"
            >
              <span className="material-symbols-outlined text-[15px] text-amber-800 dark:text-amber-300 shrink-0" aria-hidden="true">sticky_note_2</span>
              <span className="flex-1 min-w-0 text-[12px] text-amber-950 dark:text-amber-100 truncate">
                {paper.note || '贴一张复习便签：点击记录易错点或考场策略...'}
              </span>
              <span className="font-label-mono text-[10px] text-amber-800/75 dark:text-amber-300/75 opacity-0 group-hover/note:opacity-100 group-focus-visible/note:opacity-100 transition-opacity shrink-0">
                编辑便签
              </span>
            </button>
          )}

          {/* Archive Telemetry Strip */}
          {realAttempts > 0 ? (
            <div className="grid grid-cols-3 gap-2 bg-white/65 dark:bg-slate-900/60 p-2.5 rounded-lg border border-amber-900/15 dark:border-amber-200/15">
              <div className="flex flex-col">
                <span className="font-label-mono text-[10px] text-amber-950/65 dark:text-amber-200/65">历史最高分</span>
                <span className="font-label-mono text-label-md text-secondary font-bold">
                  {realHighest} <span className="text-[11px] font-normal opacity-75">/ {paper.totalScore}</span>
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-label-mono text-[10px] text-amber-950/65 dark:text-amber-200/65">作答次数</span>
                <span className="font-label-mono text-label-md text-on-surface font-semibold">{realAttempts} 次</span>
                <button
                  type="button"
                  onClick={() => onOpenHistory?.(paper, paperSubs)}
                  className="text-primary hover:underline text-[11px] text-left cursor-pointer font-medium mt-0.5"
                >
                  回看记录 &gt;
                </button>
              </div>
              <div className="flex flex-col">
                <span className="font-label-mono text-[10px] text-amber-950/65 dark:text-amber-200/65">待攻克</span>
                <span className="font-label-mono text-label-md text-tertiary font-bold">{identifiedFlaws} 题</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between bg-white/55 dark:bg-slate-900/55 px-3 py-2 rounded-lg border border-amber-900/15 dark:border-amber-200/15 text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-amber-950/80 dark:text-amber-100/80">
                <span className={`w-2 h-2 rounded-full ${isSealed ? 'bg-red-600' : isExamining ? 'bg-emerald-600' : 'bg-amber-600'}`} />
                档案状态：{isSealed ? '已封卷 · 封盘暂停' : isExamining ? '已开封 · 作答中' : (paper.status || '密封待拆封')}
              </span>
              <span className="font-label-mono text-amber-950/65 dark:text-amber-200/65">
                {paper.secondsLeft !== undefined ? `剩余 ~${Math.ceil(paper.secondsLeft / 60)}m` : `预计 ~${paperMetrics.estimatedMinutes}m`}
              </span>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-2 border-t border-amber-900/15 dark:border-amber-200/15 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  playPaperSlideSound();
                  onExtractAndStart?.(paper);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-lg font-label-sm text-label-sm shadow-sm cursor-pointer font-semibold transition-colors ${
                  isSealed
                    ? 'bg-red-700 hover:bg-red-800 text-white'
                    : isExamining
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    : 'bg-primary-container hover:bg-primary text-on-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">
                  {isSealed ? 'lock_open' : isExamining ? 'play_arrow' : 'drafts'}
                </span>
                <span>{isSealed ? '启封并抽出试卷' : isExamining ? '继续作答' : '拆封抽出开考'}</span>
              </motion.button>

              {latestSub && (
                <button
                  type="button"
                  onClick={() => onViewSubmission?.(latestSub)}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-white/80 dark:bg-slate-900/75 hover:bg-white text-secondary font-label-sm text-label-sm border border-secondary/30 cursor-pointer font-semibold shadow-2xs"
                >
                  <span className="material-symbols-outlined text-[15px]">analytics</span>
                  <span>复盘 ({latestSub.score}分)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onPreviewPaper?.(paper)}
                className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-white/75 dark:bg-slate-900/65 hover:bg-white text-on-surface font-label-sm text-label-sm border border-amber-900/15 dark:border-amber-200/15 cursor-pointer"
              >
                <span>总览</span>
              </button>

              <button
                type="button"
                onClick={() => onViewReport?.(paper, latestSub)}
                className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-white/75 dark:bg-slate-900/65 hover:bg-white text-on-surface font-label-sm text-label-sm border border-amber-900/15 dark:border-amber-200/15 cursor-pointer"
              >
                <span>报告</span>
              </button>
            </div>

            {renderMoreMenu?.(paper, paperSubs)}
          </div>
        </div>
      </div>
    </motion.article>
  );
}

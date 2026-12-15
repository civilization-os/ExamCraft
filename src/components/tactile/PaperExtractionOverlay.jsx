import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { inferPaperSubject } from '../../utils/paperSubject';

/**
 * 拆封牛皮纸试卷袋、抽出白色考卷的物理过渡遮罩
 */
export default function PaperExtractionOverlay({ extractingPaper }) {
  return (
    <AnimatePresence>
      {extractingPaper && (
        <motion.div
          key={extractingPaper.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
          aria-live="polite"
        >
          <div className="relative w-full max-w-md perspective-1200 flex flex-col items-center">
            {/* Extracted White Exam Sheet sliding upward */}
            <motion.div
              initial={{ y: 70, scale: 0.92, opacity: 0 }}
              animate={{ y: -24, scale: 1.03, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              className="w-[88%] rounded-t-xl bg-[#fffdf8] dark:bg-slate-900 border border-amber-900/20 dark:border-slate-700 p-5 shadow-2xl relative z-10"
            >
              <div className="flex items-center justify-between border-b border-dashed border-slate-300 dark:border-slate-700 pb-2 mb-3">
                <span className="font-label-mono text-[10px] tracking-widest text-red-700 dark:text-rose-400 font-bold uppercase">
                  EXAMCRAFT SEALED PAPER · {inferPaperSubject(extractingPaper)}
                </span>
                <span className="font-label-mono text-[11px] text-slate-500">
                  {extractingPaper.totalScore || 100} 分 / {extractingPaper.duration || 120} 分钟
                </span>
              </div>
              <h3 className="font-headline-sm text-lg font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                {extractingPaper.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                正在铺开试卷并准备专注模式考场...
              </p>
            </motion.div>

            {/* Kraft Envelope Base underneath */}
            <motion.div
              initial={{ y: 12, opacity: 0.9 }}
              animate={{ y: 24, opacity: 1 }}
              className="w-full h-24 rounded-b-2xl kraft-envelope-surface border border-amber-900/30 shadow-xl -mt-4 relative z-20 flex items-center justify-center"
            >
              <span className="font-label-mono text-xs text-amber-950/75 dark:text-amber-200/80 tracking-wider">
                已启封 · 正在进入考场
              </span>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

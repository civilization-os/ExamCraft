import React from 'react';
import { motion } from 'motion/react';
import { BOOK_COVER_THEMES } from '../../data/subjectBooks';
import { playCardFlipSound } from '../../utils/tactileSound';

/**
 * 书架上的单本 3D 精装科目书本卡片
 */
export default function SubjectBookShelfCard({ book, onOpen, onEdit, onDelete }) {
  const theme = BOOK_COVER_THEMES[book.theme] || BOOK_COVER_THEMES.indigo;
  const chapterCount = Array.isArray(book.chapters) ? book.chapters.length : 0;
  const bookmarkLabel = book.bookmark?.label || '';
  const lastReadLabel = book.lastRead?.label || '';
  const hasExplicitBookmark = Boolean(bookmarkLabel);
  const progressBadgeText = hasExplicitBookmark
    ? `书签 ${bookmarkLabel}`
    : lastReadLabel
      ? `续读 ${lastReadLabel}`
      : '';

  return (
    <motion.div
      layout
      className="group relative perspective-1200 flex flex-col items-center select-none"
    >
      <motion.div
        role="button"
        tabIndex={0}
        onClick={() => {
          playCardFlipSound();
          onOpen?.(book);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            playCardFlipSound();
            onOpen?.(book);
          }
        }}
        whileHover={{ y: -12, rotateY: -10, rotateZ: -0.8, scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 320, damping: 22 }}
        style={{ transformOrigin: 'bottom left' }}
        className="relative preserve-3d w-[144px] sm:w-[180px] h-[206px] sm:h-[246px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-r-xl"
        aria-label={`翻开《${book.title}》`}
      >
        {/* Cream Page Block Thickness (Right & Bottom edges) */}
        <div
          className="absolute inset-0 translate-x-[6px] translate-y-[5px] rounded-r-lg rounded-l-sm bg-[#f5efe0] dark:bg-slate-300 border border-amber-900/20 shadow-md pointer-events-none"
          style={{
            backgroundImage: 'repeating-linear-gradient(90deg, rgba(140,100,60,0.12) 0px, rgba(140,100,60,0.12) 1px, transparent 1px, transparent 3px)'
          }}
          aria-hidden="true"
        />

        {/* Hardcover Front Face */}
        <div
          className={`relative z-10 w-full h-full rounded-r-xl rounded-l-sm bg-gradient-to-br ${theme.coverClass} border border-white/15 shadow-[4px_10px_22px_rgba(15,23,42,0.34)] flex overflow-hidden`}
        >
          {/* Subtle Bookcloth Texture Highlight */}
          <div
            className="absolute inset-0 pointer-events-none opacity-25 mix-blend-overlay"
            style={{
              backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 3px)'
            }}
            aria-hidden="true"
          />
          {/* Left Spine Ridge + Binding Groove */}
          <div className={`w-3.5 sm:w-4 shrink-0 ${theme.spineClass} border-r border-white/15 flex flex-col justify-between py-4 items-center shadow-inner relative z-10`}>
            <span className="w-full h-[2px] bg-amber-300/45" />
            <span className="w-full h-[2px] bg-amber-300/45" />
          </div>

          {/* Inner Cover Frame */}
          <div className="flex-1 p-2.5 sm:p-3.5 flex flex-col justify-between relative text-white">
            {/* Subtle Gold Embossed Border */}
            <div className="absolute inset-2 rounded-md border border-amber-200/25 pointer-events-none" aria-hidden="true" />

            {/* Top Subject Tag & Chapter Count */}
            <div className="relative z-10 flex items-center justify-start sm:justify-between gap-1.5 pr-8 sm:pr-0">
              <span className={`px-1.5 py-0.5 rounded bg-black/25 border border-white/15 font-label-mono text-[10px] font-bold ${theme.accentText} shrink-0`}>
                {book.subject}
              </span>
              <span className="text-[10px] font-mono text-white/75 shrink-0">
                {chapterCount} 章
              </span>
            </div>

            {/* Center Gold-Foil Title & Subtitle */}
            <div className="relative z-10 my-auto space-y-1 sm:space-y-1.5 text-left px-0.5">
              <div className="w-5 sm:w-6 h-[2px] bg-amber-300/60 rounded-full" />
              <h3 className="font-headline-sm text-[13px] sm:text-[15px] leading-snug font-bold text-white drop-shadow-xs line-clamp-3">
                {book.title}
              </h3>
              {book.subtitle && (
                <p className="text-[10px] sm:text-[11px] leading-snug text-white/75 line-clamp-2">
                  {book.subtitle}
                </p>
              )}
            </div>

            {/* Bottom Edition Plate */}
            <div className="relative z-10 pt-2 border-t border-white/15 flex items-center justify-between gap-1 text-[10px] text-white/75">
              {progressBadgeText ? (
                <span className="inline-flex items-center gap-0.5 truncate font-mono text-amber-200" title={hasExplicitBookmark ? `书签：${book.bookmark?.topicTitle || bookmarkLabel}` : `上次阅读：${book.lastRead?.topicTitle || lastReadLabel}`}>
                  <span className={`material-symbols-outlined text-[12px] ${hasExplicitBookmark ? 'material-symbols-fill' : ''}`} aria-hidden="true">
                    {hasExplicitBookmark ? 'bookmark' : 'history'}
                  </span>
                  <span className="truncate">{progressBadgeText}</span>
                </span>
              ) : (
                <span className="truncate font-mono">{book.edition || '科目精讲'}</span>
              )}
              <span className="material-symbols-outlined text-[14px] text-amber-200 opacity-80 group-hover:translate-x-0.5 transition-transform shrink-0">
                auto_stories
              </span>
            </div>
          </div>
        </div>

        {/* Silk Ribbon Bookmark extending below book */}
        <div
          className={`absolute -bottom-3 right-6 w-3.5 ${hasExplicitBookmark ? 'h-8 ring-1 ring-amber-200/70' : 'h-6'} ${theme.ribbonClass} rounded-b-sm shadow-sm z-0 group-hover:h-9 transition-all`}
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)' }}
          aria-hidden="true"
        />
      </motion.div>

      {/* Contact Shadow Resting on Wooden Shelf */}
      <div
        className="w-[126px] sm:w-[158px] h-2.5 mt-1 rounded-full bg-amber-950/25 dark:bg-black/50 blur-[3px] group-hover:scale-x-90 group-hover:opacity-60 transition-all pointer-events-none"
        aria-hidden="true"
      />

      {/* Edit & Delete Quick Actions on Hover */}
      {(onEdit || onDelete) && (
        <div className="absolute -top-3 -right-2 sm:-top-2 z-20 flex items-center gap-1 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          {onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(book);
              }}
              className="w-6 h-6 rounded-full bg-surface-container-lowest border border-outline-variant/50 text-slate-600 hover:text-primary shadow-sm flex items-center justify-center cursor-pointer"
              title={`调整《${book.title}》所属科目或书名`}
              aria-label={`编辑《${book.title}》`}
            >
              <span className="material-symbols-outlined text-[13px]">edit</span>
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(book);
              }}
              className="w-6 h-6 rounded-full bg-surface-container-lowest border border-outline-variant/50 text-outline hover:text-error shadow-sm flex items-center justify-center cursor-pointer"
              title={`移出《${book.title}》`}
              aria-label={`移出《${book.title}》`}
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}

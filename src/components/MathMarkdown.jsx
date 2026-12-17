import React from 'react';
import katex from 'katex';

/**
 * MathMarkdown Component
 * Robust LaTeX & Markdown renderer with placeholder-based extraction:
 * - Block formulas ($$...$$)
 * - Standalone matrices (\\begin{pmatrix} ... \\end{pmatrix}, etc.)
 * - Inline math ($...$)
 * - Callouts (::: info ... :::)
 * - Bold (**text**), inline code (`code`), links, clean typography
 */
export default function MathMarkdown({ content, className = '', highlightWords = [], autoMath = false }) {
  if (!content) return null;

  const renderContent = (rawText) => {
    let str = String(rawText);

    if (autoMath && !/\$|\\\[|\\\(/.test(str)) {
      const trimmed = str.trim();
      const hasTexCommand = /\\(?:frac|dfrac|tfrac|sqrt|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|ln|log|exp|pi|theta|alpha|beta|gamma|lambda|mu|sigma|omega|Delta|Sigma|int|iint|oint|sum|prod|lim|infty|partial|nabla|cdot|times|div|pm|mp|le|leq|ge|geq|ne|neq|approx|equiv|in|notin|subset|cup|cap|vec|hat|bar|overline|underline|mathrm|mathbf|text|left|right)\b/.test(trimmed);
      if (hasTexCommand) {
        if (!/[\u4e00-\u9fa5]/.test(trimmed)) {
          str = `$${trimmed}$`;
        } else {
          str = str.replace(/([^\u4e00-\u9fa5，。；：、（）！？\n]*\\[A-Za-z]+[^\u4e00-\u9fa5，。；：、（）！？\n]*)/g, (seg) => {
            const inner = seg.trim();
            return inner ? ` $${inner}$ ` : seg;
          });
        }
      }
    }

    const mathBlocks = [];
    const mathInlines = [];

    // 1. Extract existing display math: $$...$$
    str = str.replace(/\$\$([\s\S]*?)\$\$/g, (match, math) => {
      const idx = mathBlocks.length;
      mathBlocks.push(math.trim());
      return `@@@DISPLAY_MATH_${idx}@@@`;
    });

    // AI providers commonly use standard TeX delimiters instead of Markdown dollars.
    str = str.replace(/\\\[([\s\S]*?)\\\]/g, (match, math) => {
      const idx = mathBlocks.length;
      mathBlocks.push(math.trim());
      return `@@@DISPLAY_MATH_${idx}@@@`;
    });

    // 2. Extract inline math BEFORE bare environment fallback so $A = \begin{pmatrix}...\end{pmatrix}$ stays intact
    str = str.replace(/\$([^\$\n]+?)\$/g, (match, math) => {
      const idx = mathInlines.length;
      mathInlines.push(math.trim());
      return `@@@INLINE_MATH_${idx}@@@`;
    });

    str = str.replace(/\\\(([^\n]*?)\\\)/g, (match, math) => {
      const idx = mathInlines.length;
      mathInlines.push(math.trim());
      return `@@@INLINE_MATH_${idx}@@@`;
    });

    // 3. Any standalone matrix/aligned/cases environment that was NOT inside $$...$$ or $...$
    str = str.replace(/\\begin\{(pmatrix|bmatrix|vmatrix|Vmatrix|matrix|aligned|cases)\}([\s\S]*?)\\end\{\1\}/g, (match) => {
      const idx = mathBlocks.length;
      mathBlocks.push(match.trim());
      return `@@@DISPLAY_MATH_${idx}@@@`;
    });

    // 3.5 Escape all raw HTML in non-math text BEFORE Markdown-to-HTML conversion to prevent XSS
    const escapeHtml = (input) =>
      String(input ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    str = escapeHtml(str);

    // 4. Callout blocks ::: info :bulb:Title ... :::
    str = str.replace(/:::\s*([a-zA-Z0-9_-]+)\s*([^\n]*)\n([\s\S]*?):::/g, (match, type, title, body) => {
      return `<div class="my-3 p-3.5 rounded-xl bg-surface-container-high border border-primary/20 text-body-sm shadow-xs">
        <div class="font-semibold text-primary mb-1 flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[17px]">info</span>
          <span>${title.replace(/:[a-zA-Z0-9_-]+:/g, '').trim() || '知识点深度讲解'}</span>
        </div>
        <div class="text-on-surface-variant leading-relaxed">${body.trim()}</div>
      </div>`;
    });

    // 5. Bold: **text**
    str = str.replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold text-on-surface">$1</strong>');

    // 5.5 Headings (# / ## / ### / ####), Horizontal Rules (---), Blockquotes (&gt;)
    str = str.replace(/(?:^|\n)---+[ \t]*(?=\n|$)/g, '\n<hr class="my-3 border-amber-900/12 dark:border-slate-700"/>');
    str = str.replace(/(?:^|\n)####[ \t]+([^\n]+)/g, '\n<h4 class="text-xs font-bold text-slate-900 dark:text-slate-100 mt-2.5 mb-1">$1</h4>');
    str = str.replace(/(?:^|\n)###[ \t]+([^\n]+)/g, '\n<h3 class="text-[13.5px] font-bold text-slate-900 dark:text-white mt-3 mb-1">$1</h3>');
    str = str.replace(/(?:^|\n)##[ \t]+([^\n]+)/g, '\n<h2 class="text-[15px] font-bold text-slate-950 dark:text-white mt-3.5 mb-1.5 pb-1 border-b border-amber-900/10 dark:border-slate-700">$1</h2>');
    str = str.replace(/(?:^|\n)#[ \t]+([^\n]+)/g, '\n<h1 class="text-base font-bold text-slate-950 dark:text-white mt-3 mb-1.5">$1</h1>');
    str = str.replace(/(?:^|\n)((?:&gt;[ \t]?[^\n]*(?:\n|$))+)/g, (match, block) => {
      const inner = block
        .trimEnd()
        .split('\n')
        .map((line) => line.replace(/^&gt;[ \t]?/, '').trim())
        .join('<br/>');
      const leadingBreak = match.startsWith('\n') ? '\n' : '';
      return `${leadingBreak}<blockquote class="my-2 pl-3 py-1 border-l-2 border-primary/50 bg-primary/[0.04] dark:bg-primary/10 rounded-r-md text-slate-700 dark:text-slate-200">${inner}</blockquote>`;
    });

    // 6. Inline code: `code`
    str = str.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-surface-container-high font-mono text-xs text-primary font-medium">$1</code>');

    // 7. Links: [text](url) — strictly allow only http(s) or relative paths
    str = str.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, text, url) => {
      const safeUrl = String(url || '').trim().replace(/&amp;/g, '&');
      if (!/^(https?:\/\/|\/)/i.test(safeUrl)) return text;
      return `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="text-primary hover:underline font-medium">${text}</a>`;
    });

    // 7.5 Unordered Markdown lists (- item or * item at line start)
    str = str.replace(/(?:^|\n)((?:[ \t]*[-*]\s+[^\n]+(?:\n|$))+)/g, (match, block) => {
      const items = block
        .trimEnd()
        .split('\n')
        .map((line) => line.replace(/^[ \t]*[-*]\s+/, '').trim())
        .filter(Boolean)
        .map((item) => `<li class="leading-7">${item}</li>`)
        .join('');
      const leadingBreak = match.startsWith('\n') ? '\n' : '';
      return `${leadingBreak}<ul class="list-disc pl-5 space-y-2 my-2.5">${items}</ul>`;
    });

    // 8. Line breaks & paragraph spacing
    str = str.replace(/\n\n/g, '<div class="h-2"></div>');
    str = str.replace(/\n/g, '<br/>');
    str = str.replace(/(?:<div class="h-2"><\/div>|<br\/>)+\s*(<(?:ul|h[1-4]|blockquote|hr)[\s>])/g, '$1');
    str = str.replace(/(<\/(?:ul|h[1-4]|blockquote)>|<hr[^>]*\/>)\s*(?:<div class="h-2"><\/div>|<br\/>)+/g, '$1');

    // 8.1 Highlight vocabulary words if provided (only on text nodes outside HTML tags and math placeholders)
    if (Array.isArray(highlightWords) && highlightWords.length > 0) {
      const validWords = highlightWords
        .map((w) => (typeof w === 'string' ? w : w?.word))
        .filter((w) => typeof w === 'string' && w.trim().length >= 2)
        .map((w) => w.trim().toLowerCase());

      if (validWords.length > 0) {
        const sortedWords = [...new Set(validWords)].sort((a, b) => b.length - a.length);
        const escaped = sortedWords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        const vocabPattern = `\\b(?:${escaped.join('|')})\\b`;
        const safeRegex = new RegExp(`(<[^>]+>|@@@(?:DISPLAY|INLINE)_MATH_\\d+@@@)|(${vocabPattern})`, 'gi');
        str = str.replace(safeRegex, (full, protectedSeg, wordSeg) => {
          if (protectedSeg) return protectedSeg;
          return `<mark class="exam-vocab-highlight" data-vocab="${wordSeg}">${wordSeg}</mark>`;
        });
      }
    }

    // 9. Restore display math with KaTeX
    str = str.replace(/@@@DISPLAY_MATH_(\d+)@@@/g, (match, idx) => {
      const math = mathBlocks[Number(idx)];
      try {
        const rendered = katex.renderToString(math, {
          displayMode: true,
          throwOnError: false,
          trust: false
        });
        return `<div class="my-3 overflow-x-auto text-center py-1.5 font-serif">${rendered}</div>`;
      } catch (e) {
        return `<div class="text-error font-mono text-sm py-1">[公式渲染异常: ${escapeHtml(e.message)}]</div>`;
      }
    });

    // 10. Restore inline math with KaTeX
    str = str.replace(/@@@INLINE_MATH_(\d+)@@@/g, (match, idx) => {
      const math = mathInlines[Number(idx)];
      try {
        return katex.renderToString(math, {
          displayMode: false,
          throwOnError: false,
          trust: false
        });
      } catch (e) {
        return `<span class="text-error font-mono text-xs">[公式异常]</span>`;
      }
    });

    return str;
  };

  return (
    <div
      className={`math-markdown leading-relaxed ${className}`}
      dangerouslySetInnerHTML={{ __html: renderContent(content) }}
    />
  );
}

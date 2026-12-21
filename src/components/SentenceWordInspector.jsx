import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authFetch, getToken } from '../utils/auth';
import MobileBottomSheet from './MobileBottomSheet';

// 模块级查询缓存：同一句话里的同一单词不重复消耗 Token
const LOOKUP_CACHE = new Map();

function cleanLookupWord(raw) {
  return String(raw || '')
    .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')
    .replace(/'s$/i, '')
    .trim();
}

function tokenizeSentence(sentence) {
  const str = String(sentence || '');
  // 将英文单词（含内部连字符/撇号）与空白/标点拆分为独立 token
  const parts = str.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/g);
  return parts.map((text, idx) => {
    const isWord = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(text);
    const cleaned = isWord ? cleanLookupWord(text) : '';
    return { id: idx, text, isWord: isWord && cleaned.length >= 2, lookupKey: cleaned.toLowerCase() };
  });
}

async function fetchWordLookup(word, sentence) {
  const cacheKey = `${word.toLowerCase()}::${String(sentence || '').slice(0, 120)}`;
  if (LOOKUP_CACHE.has(cacheKey)) {
    return LOOKUP_CACHE.get(cacheKey);
  }
  const req = getToken()
    ? authFetch('/api/model/lookup-word', {
        method: 'POST',
        body: { word, sentence }
      })
    : fetch('/api/model/lookup-word', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word, sentence })
      });
  const res = await req;
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload?.success || !payload?.data) {
    throw new Error(payload?.error || '查词失败，请稍后重试');
  }
  const result = { ...payload.data, fallback: Boolean(payload.fallback) };
  if (!result.fallback) {
    LOOKUP_CACHE.set(cacheKey, result);
  }
  return result;
}

/**
 * 例句交互式点词/悬停查词组件
 * - 桌面端：鼠标停留任意单词 3 秒（带底部微进度条）后自动凸显并弹出小窗卡片；也可直接点击立即弹出
 * - 移动端：点击任意单词立即弹出 MobileBottomSheet 查词卡片
 * - 支持一键播放英/美发音、查看通用含义 + 句内含义、一键加入「临时生词箱」
 */
export default function SentenceWordInspector({
  sentence,
  highlightWord = '',
  source = '',
  translation = '',
  existingWords = [],
  onPlayWord,
  onAddToInbox,
  dwellMs = 3000
}) {
  const tokens = useMemo(() => tokenizeSentence(sentence), [sentence]);
  const targetLower = String(highlightWord || '').trim().toLowerCase();

  const [hoveredId, setHoveredId] = useState(null);
  const [armedTokenId, setArmedTokenId] = useState(null); // 移动端二段点击确认：第一次点亮，第二次点同一个词才查词
  const [activeToken, setActiveToken] = useState(null); // { id, text, lookupKey, rect }
  const [lookupState, setLookupState] = useState({ loading: false, data: null, error: '' });
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const dwellTimerRef = useRef(null);
  const popoverRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const clearDwellTimer = useCallback(() => {
    if (dwellTimerRef.current) {
      clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearDwellTimer(), [clearDwellTimer]);

  // 切句时自动收起弹窗与预选中态
  useEffect(() => {
    clearDwellTimer();
    setHoveredId(null);
    setArmedTokenId(null);
    setActiveToken(null);
    setLookupState({ loading: false, data: null, error: '' });
  }, [sentence, clearDwellTimer]);

  // 移动端点击句子外部区域时，取消预选中（视为误触）
  useEffect(() => {
    if (!isMobile || armedTokenId === null || activeToken) return undefined;
    const onPointerDown = (e) => {
      if (containerRef.current?.contains(e.target) && e.target?.dataset?.wordToken) return;
      setArmedTokenId(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isMobile, armedTokenId, activeToken]);

  const openLookupForToken = useCallback((token, el) => {
    if (!token?.isWord) return;
    clearDwellTimer();
    setArmedTokenId(null);
    const rect = el?.getBoundingClientRect ? el.getBoundingClientRect() : null;
    setActiveToken({
      id: token.id,
      text: token.text,
      lookupKey: token.lookupKey,
      rect: rect
        ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width }
        : null
    });
    setLookupState({ loading: true, data: null, error: '' });
    fetchWordLookup(token.lookupKey, sentence)
      .then((data) => {
        setLookupState({ loading: false, data, error: '' });
      })
      .catch((err) => {
        setLookupState({ loading: false, data: null, error: err?.message || '查词失败' });
      });
  }, [sentence, clearDwellTimer]);

  // 点击弹窗外部或按 Esc 关闭桌面悬浮小窗
  useEffect(() => {
    if (!activeToken || isMobile) return undefined;
    const onPointerDown = (e) => {
      if (popoverRef.current?.contains(e.target)) return;
      if (containerRef.current?.contains(e.target) && e.target?.dataset?.wordToken) return;
      setActiveToken(null);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setActiveToken(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [activeToken, isMobile]);

  const activeWordStatus = useMemo(() => {
    if (!activeToken) return null;
    const lower = activeToken.lookupKey;
    const found = (existingWords || []).find((w) => String(w?.word || '').toLowerCase() === lower);
    if (!found) return 'new';
    return found.tags?.includes('inbox_temp') ? 'inbox' : 'saved';
  }, [activeToken, existingWords]);

  const handleAddClick = () => {
    if (!activeToken) return;
    const d = lookupState.data || {};
    const primaryMeaning = Array.isArray(d.items) && d.items.length > 0
      ? d.items.map((it) => `${it.pos} ${it.meaning}`).join('；')
      : (d.definition || '临时收藏生词，待整理');
    onAddToInbox?.({
      word: d.word || activeToken.lookupKey,
      phoneticUk: d.phoneticUk || `/${activeToken.lookupKey}/`,
      phoneticUs: d.phoneticUs || `/${activeToken.lookupKey}/`,
      pos: d.pos || '生词',
      definition: d.inContextMeaning
        ? `${primaryMeaning}\n【句内】${d.inContextMeaning}`
        : primaryMeaning,
      examSource: source ? `例句摘录 · ${source}` : '例句摘录',
      examFrequency: d.examFrequency || 3,
      tags: ['inbox_temp', 'ebbinghaus_due'],
      contextSlice: {
        source: source || '真题例句语境',
        difficulty: 3,
        sentence,
        highlightWord: activeToken.text,
        translation: translation || ''
      },
      morphologyMnemonic: {
        title: '构词与联想记忆',
        analysis: d.mnemonic || '可后续整理或交由 AI 补充词根助记。'
      },
      synonymsComparison: {
        title: '真题常见搭配',
        items: d.collocation ? [d.collocation] : ['可在临时生词箱中移入正式词单']
      }
    });
  };

  // 计算桌面端小窗位置（避免超出视口左右/底部边界）
  const desktopPopoverStyle = useMemo(() => {
    if (isMobile || !activeToken?.rect) return {};
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const cardW = 320;
    const estH = 260;
    const left = Math.min(Math.max(12, activeToken.rect.left - 16), vw - cardW - 12);
    const showAbove = activeToken.rect.bottom + estH + 14 > vh && activeToken.rect.top > estH + 20;
    const top = showAbove
      ? Math.max(12, activeToken.rect.top - estH - 10)
      : Math.min(vh - estH - 12, activeToken.rect.bottom + 8);
    return { left: `${left}px`, top: `${top}px`, width: `${cardW}px` };
  }, [activeToken, isMobile]);

  const cardBody = activeToken && (
    <div className="space-y-3">
      {/* Header word + pronouncers */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-serif font-black text-xl text-on-surface">{lookupState.data?.word || activeToken.lookupKey}</span>
        {lookupState.data?.phoneticUk && (
          <button
            type="button"
            onClick={() => onPlayWord?.(lookupState.data?.word || activeToken.lookupKey, 'uk', `pop-uk-${activeToken.lookupKey}`)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-container-low hover:bg-primary/10 border border-outline-variant/35 text-[11px] font-mono text-on-surface-variant hover:text-primary cursor-pointer"
            title="播放英式发音"
          >
            <span>英 {lookupState.data.phoneticUk}</span>
            <span className="material-symbols-outlined text-[13px]">volume_up</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onPlayWord?.(lookupState.data?.word || activeToken.lookupKey, 'us', `pop-us-${activeToken.lookupKey}`)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-container-low hover:bg-primary/10 border border-outline-variant/35 text-[11px] font-mono text-on-surface-variant hover:text-primary cursor-pointer"
          title="播放美式发音"
        >
          <span>{lookupState.data?.phoneticUs ? `美 ${lookupState.data.phoneticUs}` : '发音'}</span>
          <span className="material-symbols-outlined text-[13px]">volume_up</span>
        </button>
      </div>

      {/* Lookup Body */}
      {lookupState.loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-on-surface-variant">
          <span className="material-symbols-outlined text-[16px] animate-spin text-primary">progress_activity</span>
          <span>正在结合当前例句查询释义…</span>
        </div>
      ) : lookupState.error ? (
        <div className="p-2.5 rounded-xl bg-error/10 text-error text-xs">{lookupState.error}</div>
      ) : lookupState.data ? (
        <div className="space-y-2.5 text-xs leading-relaxed">
          {/* 句内含义（优先突出） */}
          {lookupState.data.inContextMeaning && (
            <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-400/35 text-amber-950 dark:text-amber-100">
              <div className="text-[10px] font-bold tracking-wider text-amber-700 dark:text-amber-300 mb-0.5">
                句内含义
              </div>
              <p className="font-medium">{lookupState.data.inContextMeaning}</p>
            </div>
          )}

          {/* 通用词典释义 */}
          <div className="space-y-1">
            <div className="text-[10px] font-bold tracking-wider text-outline">通用含义</div>
            {Array.isArray(lookupState.data.items) && lookupState.data.items.length > 0 ? (
              <ul className="space-y-1 text-on-surface">
                {lookupState.data.items.map((it, idx) => (
                  <li key={idx} className="flex items-baseline gap-1.5">
                    <span className="px-1.5 py-0.2 rounded bg-primary/10 text-primary text-[10px] font-mono italic shrink-0">
                      {it.pos}
                    </span>
                    <span>{it.meaning}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-on-surface">{lookupState.data.definition}</p>
            )}
          </div>

          {(lookupState.data.mnemonic || lookupState.data.collocation) && (
            <div className="pt-2 border-t border-outline-variant/25 space-y-1 text-[11px] text-on-surface-variant">
              {lookupState.data.collocation && (
                <p><strong className="text-on-surface">搭配：</strong>{lookupState.data.collocation}</p>
              )}
              {lookupState.data.mnemonic && (
                <p><strong className="text-on-surface">助记：</strong>{lookupState.data.mnemonic}</p>
              )}
            </div>
          )}
        </div>
      ) : null}

      {/* Add to Temporary Inbox Button */}
      <div className="pt-2 border-t border-outline-variant/25 flex items-center justify-between gap-2">
        {activeWordStatus === 'inbox' ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <span className="material-symbols-outlined text-[16px]">check_circle</span>
            <span>已在「临时生词箱」</span>
          </span>
        ) : activeWordStatus === 'saved' ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
            <span className="material-symbols-outlined text-[16px]">bookmark_added</span>
            <span>已在词库中</span>
          </span>
        ) : (
          <button
            type="button"
            disabled={lookupState.loading}
            onClick={handleAddClick}
            className="flex-1 h-9 px-3 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>加入临时生词箱</span>
          </button>
        )}
        <span className="text-[10px] text-outline shrink-0">待整理 / 可随时移除</span>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <p className="text-sm sm:text-base leading-relaxed text-on-surface font-serif select-text">
        "
        {tokens.map((tok) => {
          if (!tok.isWord) {
            return <React.Fragment key={tok.id}>{tok.text}</React.Fragment>;
          }
          const isTarget = targetLower && tok.lookupKey === targetLower;
          // 当前卡片正在背诵的目标词本身不做悬停/点击查词，避免剧透或多余交互
          if (isTarget) {
            return (
              <mark
                key={tok.id}
                className="bg-amber-200/90 text-amber-950 px-1 py-0.5 rounded font-semibold not-italic"
              >
                {tok.text}
              </mark>
            );
          }
          const isActive = activeToken?.id === tok.id;
          const isArmed = isMobile && armedTokenId === tok.id && !isActive;
          const isHovered = hoveredId === tok.id;
          return (
            <span
              key={tok.id}
              data-word-token="1"
              role="button"
              tabIndex={0}
              onMouseEnter={(e) => {
                if (isMobile) return;
                clearDwellTimer();
                setHoveredId(tok.id);
                const el = e.currentTarget;
                dwellTimerRef.current = setTimeout(() => {
                  openLookupForToken(tok, el);
                }, dwellMs);
              }}
              onMouseLeave={() => {
                if (isMobile) return;
                clearDwellTimer();
                setHoveredId((prev) => (prev === tok.id ? null : prev));
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (isMobile) {
                  // 手机端二段点击：第一次点亮预选，再次点同一个词才发起查词，点别处视为误触
                  if (armedTokenId !== tok.id) {
                    setArmedTokenId(tok.id);
                    return;
                  }
                }
                openLookupForToken(tok, e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openLookupForToken(tok, e.currentTarget);
                }
              }}
              title={isMobile ? '点一次选中，再点一次查词' : '悬停 3 秒或点击查词'}
              className={`relative inline-block rounded px-0.5 -mx-0.5 transition-all cursor-pointer ${
                isActive
                  ? 'bg-primary text-on-primary shadow-sm scale-[1.03] font-semibold'
                  : isArmed
                    ? 'bg-primary/20 text-primary ring-1 ring-primary/45 font-semibold'
                    : isHovered
                      ? 'bg-primary/12 text-primary'
                      : 'hover:bg-primary/10'
              }`}
            >
              {tok.text}
              {isHovered && !isActive && !isMobile && (
                <span
                  aria-hidden="true"
                  className="ec-dwell-underline absolute left-0 bottom-0 h-[2px] bg-primary rounded-full pointer-events-none"
                  style={{ animationDuration: `${dwellMs}ms` }}
                />
              )}
            </span>
          );
        })}
        "
      </p>

      <p className="mt-1.5 text-[10px] text-on-surface-variant/75 flex items-center gap-1 select-none">
        <span className="material-symbols-outlined text-[12px]" aria-hidden="true">tips_and_updates</span>
        <span className="hidden sm:inline">悬停句子中其他单词 3 秒（或点击）即可查词并加入「临时生词箱」</span>
        <span className="sm:hidden">
          {armedTokenId !== null
            ? `已选中「${tokens.find((t) => t.id === armedTokenId)?.text || ''}」，再次点击查词（点别处取消）`
            : '点一次选中生词，再点一次查词并加入「临时生词箱」'}
        </span>
      </p>

      {/* Desktop floating dictionary card */}
      {activeToken && !isMobile && (
        <div
          ref={popoverRef}
          style={desktopPopoverStyle}
          className="fixed z-[85] rounded-2xl bg-surface-container-lowest border border-outline-variant/45 shadow-2xl p-4 animate-in fade-in zoom-in-95 duration-150"
        >
          <button
            type="button"
            onClick={() => setActiveToken(null)}
            aria-label="关闭查词小窗"
            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-lg hover:bg-surface-container text-on-surface-variant flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
          <div className="pr-6">{cardBody}</div>
        </div>
      )}

      {/* Mobile bottom sheet dictionary card */}
      {isMobile && (
        <MobileBottomSheet
          open={Boolean(activeToken)}
          onClose={() => setActiveToken(null)}
          title={activeToken ? `查词 · ${activeToken.text}` : '查词'}
          subtitle="结合当前真题例句语境"
          icon="translate"
          zIndexClass="z-[95]"
        >
          {cardBody}
        </MobileBottomSheet>
      )}
    </div>
  );
}

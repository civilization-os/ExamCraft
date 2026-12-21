import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import MathMarkdown from '../components/MathMarkdown';
import MobileBottomSheet from '../components/MobileBottomSheet';
import MistakeReviewDeckModal from '../components/tactile/MistakeReviewDeckModal';
import OpenMaicClassroomCard, {
  buildMistakeOpenMaicPrompt,
  buildMistakeVideoKey
} from '../components/tactile/OpenMaicClassroomCard';
import { useNotebookStore } from '../stores/useNotebookStore';
import {
  EBBINGHAUS_STAGES,
  applyEbbinghausRating,
  getLeitnerBoxSummary,
  getMistakeStageInfo,
  getTodayDateStr,
  isMistakeDue
} from '../utils/mistakeEbbinghaus';
import { playStampSound } from '../utils/tactileSound';
import { showAppToast } from '../utils/toast';

const DEFAULT_COLLECTIONS = [{
  id: 'col-default',
  title: '默认错题集',
  active: true,
  code: 'COL-DEFAULT',
  updated: '',
  priority: '通用复习',
  desc: '收录您复盘时保存的错题与精选题。',
  icon: 'folder_open'
}];

export default function MistakeNotebookView({ onStartExamWithMistakes }) {
  const [collections, setCollections] = useState(() => {
    try {
      const raw = localStorage.getItem('examcraft_notebook_data');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.collections && parsed.collections.length > 0) {
          return parsed.collections;
        }
      }
    } catch {}
    return DEFAULT_COLLECTIONS;
  });

  const [activeColId, setActiveColId] = useState(() => {
    try {
      const raw = localStorage.getItem('examcraft_notebook_data');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.collections && parsed.collections.length > 0) {
          return parsed.collections[0].id;
        }
      }
    } catch {}
    return DEFAULT_COLLECTIONS[0].id;
  });

  const reviewStats = useNotebookStore((s) => s.reviewStats);
  const [activeCategory, setActiveCategory] = useState('all');
  const [activeEbbinghausBox, setActiveEbbinghausBox] = useState(null); // null | 1 | 2 | 3 | 4
  const [reviewDeckState, setReviewDeckState] = useState({ open: false, queue: [] });

  const [mistakes, setMistakes] = useState(() => {
    try {
      const raw = localStorage.getItem('examcraft_notebook_data');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.items)) {
          // Strictly purge legacy mock mistake items
          return parsed.items
            .filter((i) => i && i.id !== 'm-1' && i.id !== 'm-2' && i.id !== 'm-3')
            .map((item) => item.isCorrect == null && !item.gradingStatus ? { ...item, isCorrect: false } : item);
        }
      }
    } catch {}
    return [];
  });

  // Dynamically count mistakes per collection
  const getCollectionCount = (colId) => {
    const fallbackColId = collections[0]?.id || DEFAULT_COLLECTIONS[0].id;
    return mistakes.filter((m) => m.collectionId === colId || (!m.collectionId && colId === fallbackColId)).length;
  };

  // Keep localStorage & store synced when collections or mistakes change
  React.useEffect(() => {
    try {
      const payload = { collections, items: mistakes };
      localStorage.setItem('examcraft_notebook_data', JSON.stringify(payload));
      useNotebookStore.getState().setNotebook(payload);
      window.dispatchEvent(new CustomEvent('examcraft-notebook-updated', { detail: payload }));
    } catch (e) {
      console.warn('Notebook sync error:', e);
    }
  }, [collections, mistakes]);

  const todayStr = getTodayDateStr();
  const leitnerSummary = useMemo(() => getLeitnerBoxSummary(mistakes, todayStr), [mistakes, todayStr]);

  const handleRateMistake = async (itemId, ratingLevel) => {
    const updatedItem = applyEbbinghausRating(
      mistakes.find((m) => m.id === itemId) || { id: itemId },
      ratingLevel,
      todayStr
    );
    const nextMistakes = mistakes.map((m) => (m.id === itemId ? updatedItem : m));
    setMistakes(nextMistakes);
    await useNotebookStore.getState().rateMistakeReview(itemId, ratingLevel, false);
    const stageMeta = EBBINGHAUS_STAGES.find((s) => s.level === ratingLevel);
    showAppToast({
      type: ratingLevel >= 3 ? 'success' : 'info',
      title: `已盖章：${stageMeta?.shortLabel || '已记录'}`,
      message: `下次将于 ${updatedItem.nextReviewAt} 自动推送重做。`,
      duration: 2400
    });
  };

  const handleToggleStarMistake = (itemId) => {
    setMistakes((prev) => prev.map((m) => (m.id === itemId ? { ...m, starred: !m.starred } : m)));
  };

  const handleOpenReviewDeck = (customQueue = null) => {
    const queue = Array.isArray(customQueue) ? customQueue : leitnerSummary.dueItems;
    if (queue.length === 0) {
      showAppToast({ type: 'success', title: '今日待重做队列已清空', message: '所有错题都已完成本轮间隔复习，太棒了！' });
      return;
    }
    setReviewDeckState({ open: true, queue });
  };

  // Modal States
  const [isNewFolderModalOpen, setIsNewFolderModalOpen] = useState(false);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // AI Mistake Import State
  const [isImportMistakeModalOpen, setIsImportMistakeModalOpen] = useState(false);
  const [mistakeRawText, setMistakeRawText] = useState('');
  const [isAiParsingMistake, setIsAiParsingMistake] = useState(false);

  // AI Variant Generation State
  const [variantModal, setVariantModal] = useState(null); // { item, loading, data, error }
  const [openVideoMap, setOpenVideoMap] = useState({});
  const [openMaicBindings, setOpenMaicBindings] = useState({});

  useEffect(() => {
    let cancelled = false;
    fetch('/api/openmaic/bindings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!cancelled && payload?.success && payload?.bindings) {
          setOpenMaicBindings(payload.bindings);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const activeCol = (collections || []).find((c) => c.id === activeColId) || (collections && collections[0]) || {
    id: 'col-default',
    title: '综合考点易错集',
    code: 'MATH-COLLECTION',
    count: mistakes.length,
    updated: '刚刚',
    priority: '重点关注',
    desc: '收录历次模考与练习中的核心题目与错因深度归因。'
  };

  const handleAiImportMistake = async () => {
    if (!mistakeRawText.trim()) return;
    setIsAiParsingMistake(true);
    try {
      const res = await fetch('/api/model/ai-import-mistake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawContent: mistakeRawText,
          folderTitle: activeCol?.title || '专项题集'
        })
      });
      const data = await res.json();
      if (data.success && data.mistake) {
        setMistakes((prev) => [{ ...data.mistake, isCorrect: false }, ...prev]);
        setCollections((prev) =>
          prev.map((c) =>
            c.id === activeColId ? { ...c, count: (c.count || 0) + 1 } : c
          )
        );
        setIsImportMistakeModalOpen(false);
        setMistakeRawText('');
        showAppToast({ type: 'success', title: '错题归因录入成功', message: `已自动解析并存入「${activeCol?.title || '专项题集'}」。` });
      } else {
        showAppToast({ type: 'error', title: 'AI 错题解析失败', message: data.error || '请检查系统设置中的 API Key 配置。' });
      }
    } catch (err) {
      showAppToast({ type: 'error', title: 'AI 错题解析异常', message: err.message });
    } finally {
      setIsAiParsingMistake(false);
    }
  };

  useEffect(() => {
    if (!variantModal && !isImportMistakeModalOpen && !isNewFolderModalOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (variantModal) setVariantModal(null);
      else if (isImportMistakeModalOpen) setIsImportMistakeModalOpen(false);
      else if (isNewFolderModalOpen) setIsNewFolderModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [variantModal, isImportMistakeModalOpen, isNewFolderModalOpen]);

  const handleCreateFolder = () => {
    if (!newFolderName.trim()) return;
    const newFolder = {
      id: 'col-' + Date.now(),
      title: newFolderName,
      count: 0,
      active: false,
      icon: 'folder',
      desc: '用户自拟专项考点集'
    };
    setCollections((prev) => [...prev, newFolder]);
    setActiveColId(newFolder.id);
    setNewFolderName('');
    setIsNewFolderModalOpen(false);
  };

  const handleExportPDF = () => {
    window.print();
  };

  const handleGenerateVariant = async (item) => {
    setVariantModal({ item, loading: true, data: null, error: null });
    try {
      const res = await fetch('/api/model/variant-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionTitle: item.title,
          formula: item.formula,
          weakPoint: item.weakPoint,
          errorReason: item.errorReason
        })
      });
      const data = await res.json();
      if (data.success && data.data) {
        setVariantModal({ item, loading: false, data: data.data, error: null });
      } else {
        setVariantModal({
          item,
          loading: false,
          data: null,
          error: data.error || 'AI 变式题生成失败，请确认已配置可用模型后重试。'
        });
      }
    } catch (err) {
      setVariantModal({
        item,
        loading: false,
        data: null,
        error: err.message
      });
    }
  };

  return (
    <div className="flex min-w-0 flex-col w-full pb-16">
      {/* Top Ambient Glow Line */}
      <div className="h-0.5 w-full bg-gradient-to-r from-primary-container via-surface-tint to-secondary"></div>

      {/* Workbench Main Container */}
      <div className="w-full min-w-0 px-3 sm:px-margin-desktop py-3.5 sm:py-space-xl flex flex-col lg:flex-row gap-3 sm:gap-space-xl">
        {/* MOBILE (< lg) Compact Horizontal Filter Chips + Bottom Sheet Trigger */}
        <div className="lg:hidden flex items-center gap-2 -mx-0.5">
          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
            {[
              { id: 'all', label: '全部', count: mistakes.length },
              { id: 'ebbinghaus_due', label: '待重做', count: leitnerSummary.dueCount },
              { id: 'mistakes', label: '错题', count: mistakes.filter((m) => m.isCorrect === false).length },
              { id: 'fav', label: '收藏', count: mistakes.filter((m) => m.starred).length },
              { id: 'mastered', label: '已斩', count: leitnerSummary.masteredCount }
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setActiveCategory(chip.id);
                  if (chip.id === 'ebbinghaus_due' || chip.id === 'mistakes' || chip.id === 'mastered') {
                    setActiveEbbinghausBox(null);
                  }
                }}
                className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  activeCategory === chip.id
                    ? 'bg-primary text-on-primary border-primary shadow-2xs'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/35'
                }`}
              >
                <span>{chip.label}</span>
                <span className={`font-mono text-[10px] ${activeCategory === chip.id ? 'opacity-90' : 'text-outline'}`}>
                  {chip.count}
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setIsMobileFilterOpen(true)}
            className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-container-lowest border border-outline-variant/45 text-xs font-semibold text-on-surface shadow-2xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">folder_open</span>
            <span>题集</span>
          </button>
        </div>

        {/* MOBILE Bottom Sheet for Folders & Actions */}
        <MobileBottomSheet
          open={isMobileFilterOpen}
          onClose={() => setIsMobileFilterOpen(false)}
          title="题集与分类筛选"
          subtitle={`共 ${collections.length} 个题集 · ${mistakes.length} 道收录题目`}
          icon="collections_bookmark"
          footer={
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsMobileFilterOpen(false);
                  setIsNewFolderModalOpen(true);
                }}
                className="h-10 rounded-xl bg-surface-container text-on-surface text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>新建题集</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMobileFilterOpen(false);
                  setIsImportMistakeModalOpen(true);
                }}
                className="h-10 rounded-xl bg-primary text-on-primary text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                <span>AI 导入错题</span>
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-on-surface-variant tracking-wider px-1">快速筛选</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'all', label: '全部题目', icon: 'dataset', count: mistakes.length },
                  { id: 'ebbinghaus_due', label: '今日待重做', icon: 'alarm_on', count: leitnerSummary.dueCount },
                  { id: 'mistakes', label: '重点错题', icon: 'warning', count: mistakes.filter((m) => m.isCorrect === false).length },
                  { id: 'mastered', label: '已彻底斩题', icon: 'verified', count: leitnerSummary.masteredCount },
                  { id: 'fav', label: '高频收藏', icon: 'bookmark', count: mistakes.filter((m) => m.starred).length },
                  { id: 'ai', label: 'AI 变式推荐', icon: 'psychology', count: mistakes.filter((m) => m.isVariant).length }
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat.id);
                      setIsMobileFilterOpen(false);
                    }}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium border cursor-pointer ${
                      activeCategory === cat.id
                        ? 'bg-primary/10 text-primary border-primary/30 font-semibold'
                        : 'bg-surface-container-low text-on-surface border-outline-variant/25'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="material-symbols-outlined text-[16px]">{cat.icon}</span>
                      <span className="truncate">{cat.label}</span>
                    </span>
                    <span className="font-mono text-[11px] opacity-80">{cat.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-on-surface-variant tracking-wider px-1">我的题集文件夹</div>
              <div className="space-y-1.5">
                {collections.map((col) => {
                  const isActive = activeColId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        setActiveColId(col.id);
                        setActiveCategory('all');
                        setIsMobileFilterOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs border cursor-pointer ${
                        isActive
                          ? 'bg-primary/10 text-primary border-primary/30 font-semibold'
                          : 'bg-surface-container-low text-on-surface border-outline-variant/25'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-[18px]">{col.icon || 'folder'}</span>
                        <span className="truncate">{col.title}</span>
                      </span>
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-surface-container-lowest border border-outline-variant/25">
                        {getCollectionCount(col.id)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </MobileBottomSheet>

        {/* LEFT SIDEBAR: Question Bank Navigation (Desktop lg+) */}
        <aside className="hidden lg:flex w-full lg:w-[280px] flex-shrink-0 flex-col gap-space-lg">
          {/* Primary Classification Hub */}
          <div className="min-w-0 bg-surface-container-lowest p-3 sm:p-space-md rounded-xl shadow-sm border border-outline-variant/30 flex flex-col gap-space-xs">
            <div className="flex items-center justify-between px-space-xs pb-space-xs">
              <span className="font-label-mono text-label-mono text-on-surface-variant tracking-wider uppercase">
                题库体系分类
              </span>
              <span className="w-2 h-2 rounded-full bg-secondary"></span>
            </div>

            {/* Quick Filters */}
            <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`w-full flex items-center justify-between px-space-md py-space-sm rounded-lg transition-colors cursor-pointer ${
                  activeCategory === 'all'
                    ? 'bg-surface-container text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <span className="flex items-center gap-space-sm font-label-md text-label-md">
                  <span className="material-symbols-outlined text-[18px]">dataset</span>
                  全部题目
                </span>
                <span className="font-label-mono text-label-mono px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">
                  {mistakes.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveCategory('ebbinghaus_due');
                  setActiveEbbinghausBox(null);
                }}
                className={`w-full flex items-center justify-between px-space-md py-space-sm rounded-lg transition-colors cursor-pointer ${
                  activeCategory === 'ebbinghaus_due'
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-semibold border border-amber-400/40'
                    : 'text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                }`}
              >
                <span className="flex items-center gap-space-sm font-label-md text-label-md font-semibold">
                  <span className="material-symbols-outlined text-[18px] text-amber-700 dark:text-amber-300">alarm_on</span>
                  艾宾浩斯今日待重做
                </span>
                <span className="font-label-mono text-label-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-900 dark:text-amber-200 font-bold">
                  {leitnerSummary.dueCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveCategory('mistakes');
                  setActiveEbbinghausBox(null);
                }}
                className={`w-full flex items-center justify-between px-space-md py-space-sm rounded-lg transition-colors cursor-pointer ${
                  activeCategory === 'mistakes'
                    ? 'bg-error-container/50 text-tertiary font-semibold'
                    : 'text-tertiary-container hover:bg-error-container/30'
                }`}
              >
                <span className="flex items-center gap-space-sm font-label-md text-label-md font-semibold text-tertiary">
                  <span className="material-symbols-outlined text-[18px] text-tertiary">warning</span>
                  错题本 (重点复盘)
                </span>
                <span className="font-label-mono text-label-mono px-1.5 py-0.5 rounded bg-tertiary/10 text-tertiary font-bold">
                  {mistakes.filter((m) => m.isCorrect === false).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveCategory('mastered');
                  setActiveEbbinghausBox(null);
                }}
                className={`w-full flex items-center justify-between px-space-md py-space-sm rounded-lg transition-colors cursor-pointer ${
                  activeCategory === 'mastered'
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <span className="flex items-center gap-space-sm font-label-md text-label-md">
                  <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400">verified</span>
                  已彻底斩题
                </span>
                <span className="font-label-mono text-label-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                  {leitnerSummary.masteredCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCategory('fav')}
                className={`w-full flex items-center justify-between px-space-md py-space-sm rounded-lg transition-colors cursor-pointer ${
                  activeCategory === 'fav'
                    ? 'bg-surface-container text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <span className="flex items-center gap-space-sm font-label-md text-label-md">
                  <span className="material-symbols-outlined text-[18px] text-secondary">bookmark</span>
                  高频收藏
                </span>
                <span className="font-label-mono text-label-mono px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">
                  {mistakes.filter((m) => m.starred).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCategory('ai')}
                className={`w-full flex items-center justify-between px-space-md py-space-sm rounded-lg transition-colors cursor-pointer ${
                  activeCategory === 'ai'
                    ? 'bg-primary-fixed text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <span className="flex items-center gap-space-sm font-label-md text-label-md">
                  <span className="material-symbols-outlined text-[18px] text-primary">psychology</span>
                  AI 举一反三推荐
                </span>
                <span className="font-label-mono text-label-mono px-1.5 py-0.5 rounded bg-primary-fixed text-primary font-semibold">
                  {mistakes.filter((m) => m.isVariant).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCategory('draft')}
                className={`w-full flex items-center justify-between px-space-md py-space-sm rounded-lg transition-colors cursor-pointer ${
                  activeCategory === 'draft'
                    ? 'bg-surface-container text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <span className="flex items-center gap-space-sm font-label-md text-label-md">
                  <span className="material-symbols-outlined text-[18px]">draw</span>
                  草稿与手写收录
                </span>
                <span className="font-label-mono text-label-mono px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">
                  {mistakes.filter((m) => m.hasHandwriting || (m.userWrongAnswer && m.userWrongAnswer.length > 0)).length}
                </span>
              </button>
            </nav>
          </div>

          {/* Custom Folder Tree */}
          <div className="min-w-0 max-h-[30vh] overflow-y-auto lg:max-h-none bg-surface-container-lowest p-3 sm:p-space-md rounded-xl shadow-sm border border-outline-variant/30 flex flex-col gap-space-sm">
            <div className="flex items-center justify-between px-space-xs">
              <span className="font-label-mono text-label-mono text-on-surface-variant tracking-wider uppercase">
                我的题集文件夹
              </span>
              <button
                type="button"
                onClick={() => setIsNewFolderModalOpen(true)}
                className="text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                title="新建文件夹"
              >
                <span className="material-symbols-outlined text-[18px]">create_new_folder</span>
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {collections.map((col, idx) => {
                const isActive = activeColId === col.id;
                const spineColors = ['bg-indigo-700', 'bg-emerald-700', 'bg-amber-700', 'bg-rose-700', 'bg-slate-700'];
                const spineColor = spineColors[idx % spineColors.length];
                return (
                  <motion.button
                    key={col.id}
                    type="button"
                    whileHover={{ x: 3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setActiveColId(col.id);
                      setActiveCategory('all');
                      setActiveEbbinghausBox(null);
                    }}
                    className={`w-full text-left group flex items-center justify-between pr-3 rounded-r-xl rounded-l-sm cursor-pointer transition-all overflow-hidden border ${
                      isActive
                        ? 'bg-[#fffdf7] dark:bg-slate-800 text-primary font-semibold shadow-md border-amber-800/30 dark:border-amber-400/30'
                        : 'bg-surface-container-low/70 hover:bg-[#fffdf7] dark:hover:bg-slate-800/70 text-on-surface border-outline-variant/25'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 py-2.5">
                      <span className={`w-2.5 self-stretch ${spineColor} shrink-0 shadow-inner`} aria-hidden="true" />
                      <span className={`material-symbols-outlined text-[18px] ${isActive ? 'text-primary' : 'text-on-surface-variant'}`} aria-hidden="true">
                        {isActive ? 'menu_book' : 'book_2'}
                      </span>
                      <span className="font-body-md text-body-md truncate">{col.title}</span>
                    </div>
                    <span
                      className={`font-label-mono text-label-mono ml-2 shrink-0 ${
                        isActive ? 'px-1.5 py-0.5 rounded bg-primary text-on-primary font-bold' : 'text-on-surface-variant'
                      }`}
                    >
                      {getCollectionCount(col.id)}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Sidebar Actions */}
            <div className="pt-space-sm flex flex-col gap-space-xs">
              <button
                type="button"
                onClick={() => setIsNewFolderModalOpen(true)}
                className="w-full h-8 px-space-md rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-label-md text-label-md flex items-center justify-center gap-space-xs transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                新建题集文件夹
              </button>
              <button
                type="button"
                onClick={() => setIsImportMistakeModalOpen(true)}
                className="w-full h-8 px-space-md rounded-lg bg-surface-tint/10 hover:bg-surface-tint/20 text-primary font-label-md text-label-md flex items-center justify-center gap-space-xs transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                AI 智能导入错题分析
              </button>
            </div>
          </div>
        </aside>

        {/* RIGHT/MAIN CANVAS: Question Stream & Topic Dashboard */}
        <section className="flex-1 min-w-0 flex flex-col gap-space-md sm:gap-space-lg">
          {/* Top Folder Telemetry Banner */}
          <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-space-xl shadow-sm border border-outline-variant/30 flex flex-col gap-4 sm:gap-space-lg relative overflow-hidden">
            <div className="absolute right-0 top-0 bottom-0 w-80 bg-gradient-to-l from-primary-fixed/20 to-transparent pointer-events-none"></div>
            <div className="flex flex-col 2xl:flex-row 2xl:items-start justify-between gap-space-md z-10">
              <div className="flex flex-col gap-space-xs">
                <div className="flex items-center gap-space-sm flex-wrap">
                  <span className="px-space-sm py-0.5 rounded bg-primary-fixed text-primary font-label-mono text-label-mono font-semibold">
                    {activeCategory !== 'all' ? (
                      { ebbinghaus_due: '筛选 · 今日待重做', mastered: '筛选 · 已斩题', mistakes: '筛选 · 错题', fav: '筛选 · 收藏', ai: '筛选 · AI 变式', draft: '筛选 · 草稿' }[activeCategory] || `筛选 · ${activeCategory}`
                    ) : (activeCol?.code || 'COL-DEFAULT')}
                  </span>
                  <span className="text-on-surface-variant font-label-mono text-label-mono">
                    共收录 {mistakes.length} 道试题
                  </span>
                  <span className="px-space-sm py-0.5 rounded bg-secondary-container text-on-secondary-container font-label-mono text-label-mono font-medium">
                    {mistakes.length > 0 ? '重点攻坚中' : '等待收录'}
                  </span>
                </div>
                <h1 className="font-headline-lg text-[23px] leading-7 sm:text-headline-lg text-on-surface tracking-tight font-semibold">
                  {activeCategory === 'ebbinghaus_due' ? '艾宾浩斯今日待重做队列' :
                   activeCategory === 'mastered' ? '已彻底斩题档案库' :
                   activeCategory === 'mistakes' ? '错题本 (重点复盘)' :
                   activeCategory === 'fav' ? '高频收藏好题集' :
                   activeCategory === 'ai' ? 'AI 举一反三变式题' :
                   activeCategory === 'draft' ? '草稿与手写收录集' :
                   (activeCol?.title || '我的题集')}
                </h1>
                <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
                  {mistakes.length === 0
                    ? '当前暂无收录题目。您可在全真考场完成测试交卷后，在「AI 判卷复盘」报告页一键将错题或好题归集至此。'
                    : (activeCol?.desc || '针对典型易错点与阶段薄弱计算项进行深度归因与自适应变式练习。')}
                </p>
              </div>

              {/* Actions Group */}
              <div className="flex items-center gap-space-sm flex-wrap flex-shrink-0">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleOpenReviewDeck()}
                  className="h-9 px-3.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-label-md text-label-md flex items-center gap-1.5 shadow-sm cursor-pointer font-semibold"
                >
                  <span className="material-symbols-outlined text-[17px]">style</span>
                  <span>开启今日艾宾浩斯重做 ({leitnerSummary.dueCount})</span>
                </motion.button>
                <button
                  type="button"
                  onClick={handleExportPDF}
                  className="h-9 px-space-md rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-label-md text-label-md flex items-center gap-space-xs transition-colors shadow-xs border border-outline-variant/30 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                  导出 PDF (含解析)
                </button>
                <button
                  type="button"
                  disabled={getCollectionCount(activeColId) === 0}
                  onClick={() => onStartExamWithMistakes(
                    activeCol?.title || '专项题集',
                    mistakes.filter((item) => {
                      const fallbackColId = collections[0]?.id || DEFAULT_COLLECTIONS[0].id;
                      return item.collectionId === activeColId || (!item.collectionId && activeColId === fallbackColId);
                    })
                  )}
                  className="h-9 px-space-md rounded-lg bg-primary-container hover:bg-primary text-on-primary font-label-md text-label-md flex items-center gap-space-xs transition-all shadow-sm active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  title={getCollectionCount(activeColId) === 0 ? '当前题集还没有可复练题目' : '使用当前题集已收录的题目开始复练'}
                >
                  <span className="material-symbols-outlined text-[16px]">bolt</span>
                  用本集题目开始复练
                </button>
              </div>
            </div>

            {/* Leitner 4-Box Ebbinghaus Strip */}
            <div className="z-10 pt-3 border-t border-outline-variant/20 grid grid-cols-2 lg:grid-cols-5 gap-2">
              {EBBINGHAUS_STAGES.map((st) => {
                const count = leitnerSummary.boxCounts[st.level] || 0;
                const isBoxActive = activeEbbinghausBox === st.level;
                return (
                  <button
                    key={st.level}
                    type="button"
                    onClick={() => setActiveEbbinghausBox(isBoxActive ? null : st.level)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isBoxActive
                        ? 'ring-2 ring-primary shadow-sm bg-white dark:bg-slate-800 border-primary/40'
                        : `${st.badgeClass} hover:opacity-95`
                    }`}
                    title={`点击筛选「${st.boxTitle}」的题目`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-label-mono text-[11px] font-bold">{st.boxTitle}</span>
                      <span className="font-label-mono text-xs font-extrabold">{count}</span>
                    </div>
                    <p className="text-[11px] opacity-80 mt-0.5">{st.hint}</p>
                  </button>
                );
              })}
              <div className="col-span-2 lg:col-span-1 p-2.5 rounded-xl border border-amber-900/15 dark:border-slate-700 bg-surface-container-low/70 flex flex-col justify-center">
                <span className="font-label-mono text-[10px] text-on-surface-variant uppercase">今日已完成重做</span>
                <span className="font-label-mono text-base font-bold text-primary mt-0.5">
                  {reviewStats?.todayCount || 0} 题
                </span>
              </div>
            </div>
          </div>

          {/* Mistake Questions Stream */}
          <div className="flex flex-col gap-space-md">
            {(() => {
              const displayItems = mistakes.filter((m) => {
                if (activeEbbinghausBox !== null) {
                  return getMistakeStageInfo(m, todayStr).stage === activeEbbinghausBox;
                }
                if (activeCategory === 'ebbinghaus_due') return isMistakeDue(m, todayStr);
                if (activeCategory === 'mastered') return getMistakeStageInfo(m, todayStr).stage === 4;
                if (activeCategory === 'mistakes') return m.isCorrect === false;
                if (activeCategory === 'fav') return !!m.starred;
                if (activeCategory === 'ai') return !!m.isVariant;
                if (activeCategory === 'draft') return !!(m.hasHandwriting || (m.userWrongAnswer && m.userWrongAnswer.length > 0));
                if (m.collectionId) return m.collectionId === activeColId;
                return true;
              });

              if (displayItems.length === 0) {
                return (
                  <div className="looseleaf-paper-surface rounded-xl p-12 text-center text-on-surface-variant border border-amber-900/20 dark:border-slate-700 shadow-sm">
                    <span className="material-symbols-outlined text-[40px] text-outline mb-2" aria-hidden="true">folder_open</span>
                    <p className="text-body-md font-medium">当前分类下暂无试题收录。</p>
                    <p className="text-body-sm text-outline mt-1">您可以在交卷复盘报告页点击「结果转题集」，勾选对题或错题一键沉淀至本集。</p>
                  </div>
                );
              }

              return displayItems.map((item) => {
                const isManualReview = item.gradingStatus === 'manual-review';
                const isUnanswered = item.gradingStatus === 'unanswered';
                const isCorrect = item.isCorrect === true;
                const statusColor = isCorrect ? 'text-secondary' : (isManualReview ? 'text-primary' : 'text-tertiary');
                const ebbinghausInfo = getMistakeStageInfo(item, todayStr);
                return (
                <article
                  key={item.id}
                  className={`relative looseleaf-paper-surface rounded-xl p-4 sm:p-space-xl pl-12 sm:pl-16 shadow-sm border transition-all flex flex-col gap-space-md hover:shadow-md ${
                    isCorrect ? 'border-secondary/40' : (isManualReview ? 'border-primary/30' : 'border-amber-900/20 dark:border-slate-700')
                  }`}
                >
                  {/* Loose-Leaf Metal Binder Ring Holes */}
                  <div className="absolute left-3 top-6 bottom-6 flex flex-col justify-between pointer-events-none" aria-hidden="true">
                    {[0, 1, 2, 3].map((hole) => (
                      <span
                        key={hole}
                        className="w-3 h-3 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-400/50 shadow-inner"
                      />
                    ))}
                  </div>

                  {/* Header Row */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-amber-900/10 dark:border-slate-700/70">
                    <div className="flex items-center gap-space-sm flex-wrap">
                      <span className={`px-2 py-0.5 rounded font-label-mono text-label-mono font-semibold ${
                        isCorrect
                          ? 'bg-secondary-container text-secondary'
                          : (isManualReview ? 'bg-primary-fixed text-primary' : 'bg-error-container text-on-error-container')
                      }`}>
                        {item.num}
                      </span>
                      <span className="text-on-surface-variant font-label-md text-label-md">
                        {item.type} · 满分 {item.score} 分
                      </span>
                      <span className="text-outline-variant">/</span>
                      <span className={`inline-flex items-center gap-1 font-label-mono font-bold text-label-md ${
                        statusColor
                      }`}>
                        {isCorrect && <span className="material-symbols-outlined text-[15px]" aria-hidden="true">check_circle</span>}
                        {isCorrect ? '状态: 做对保留' : (isManualReview ? '待人工复核' : (isUnanswered ? '未作答' : `失分: ${item.myDeduction}`))}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-label-mono font-semibold ${ebbinghausInfo.stageMeta.badgeClass}`}>
                        {ebbinghausInfo.stageMeta.shortLabel} · {ebbinghausInfo.dueLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleStarMistake(item.id)}
                        className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        title={item.starred ? '取消收藏' : '加入高频收藏'}
                      >
                        <span className={`material-symbols-outlined text-[17px] ${item.starred ? 'text-amber-600 material-symbols-fill' : 'text-outline'}`}>
                          bookmark
                        </span>
                      </button>
                      <span className="font-label-mono text-code-sm text-on-surface-variant">
                        来源：{item.source}
                      </span>
                    </div>
                  </div>

                  {/* Prompt & Formula (Natural Flow, No Giant Empty Gray Box) */}
                  <div className="space-y-2">
                    <MathMarkdown
                      content={item.fullPrompt || item.title}
                      className="font-headline-sm text-headline-sm text-on-surface font-semibold leading-relaxed"
                    />
                    {/* Show standalone formula badge ONLY if not already in prompt and formula is valid */}
                    {item.formula && !item.fullPrompt?.includes(item.formula.trim()) && (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/5 rounded-lg text-primary border border-primary/20 text-code-sm font-mono">
                        <span className="text-[11px] font-semibold text-primary uppercase">核心公式:</span>
                        <MathMarkdown content={item.formula.startsWith('$') ? item.formula : `$${item.formula}$`} />
                      </div>
                    )}
                  </div>

                  {/* Visual Diff: Answer Comparison Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-surface-container-low/60 rounded-xl border border-outline-variant/30 text-code-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                        isCorrect
                          ? 'bg-secondary-container text-secondary'
                          : (isManualReview ? 'bg-primary-fixed text-primary' : 'bg-error-container text-error')
                      }`}>
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          {isCorrect ? 'check_circle' : (isManualReview ? 'hourglass_top' : (isUnanswered ? 'radio_button_unchecked' : 'cancel'))}
                        </span>
                        <span>{isCorrect ? '考生作答' : (isManualReview ? '待复核' : (isUnanswered ? '未作答' : '考生错解'))}</span>
                      </span>
                      <span className="font-mono text-on-surface truncate font-medium">
                        {item.userWrongAnswer || '未填写'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 min-w-0 sm:border-l sm:border-surface-container sm:pl-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary-container text-secondary text-[11px] font-bold shrink-0">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">flag</span>
                        <span>标准标答</span>
                      </span>
                      <span className="font-mono text-secondary font-bold truncate">
                        {item.standardAnswer || '详见解析'}
                      </span>
                    </div>
                  </div>

                  {/* Weak Point & Key Pitfall (Deduplicated, No Blank Hole) */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[11px] font-bold text-on-surface-variant flex items-center gap-1">
                      <span className="material-symbols-outlined text-[15px] text-primary">school</span>
                      考纲考点:
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-primary-fixed/30 text-primary text-[11px] font-semibold border border-primary/20">
                      #{item.weakPoint?.trim() || (item.type?.includes('数学') ? '微积分综合考点' : (item.type || '核心综合真题考点'))}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-[11px] font-mono">
                      分值: {item.score}分
                    </span>
                  </div>

                  {/* AI Tutor Diagnosis & Step Analysis (Deduplicated Content) */}
                  <div className="p-3.5 bg-surface-container-low/40 rounded-xl border border-primary/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-semibold text-primary text-label-sm">
                        <span className="material-symbols-outlined text-[18px]">psychology</span>
                        <span>AI 名师深度诊断与提分点拨</span>
                      </div>
                      <span className="text-[11px] font-label-mono text-on-surface-variant">AI 智能阅卷会诊</span>
                    </div>

                    <div className="text-body-sm text-on-surface leading-relaxed">
                      <MathMarkdown content={item.aiInsight || item.errorReason || '请对照标准解题步骤自核知识盲区。'} />
                    </div>
                  </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(() => {
                      const vKey = item.videoKey || buildMistakeVideoKey(item);
                      const hasSavedVideo = Boolean(openMaicBindings[vKey]?.classroomId);
                      return (
                        <button
                          type="button"
                          onClick={() => setOpenVideoMap((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-label-sm text-[12px] font-semibold border transition-colors cursor-pointer ${
                            openVideoMap[item.id]
                              ? 'bg-primary text-on-primary border-primary'
                              : hasSavedVideo
                                ? 'bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-primary/[0.08] hover:bg-primary/14 text-primary border-primary/25'
                          }`}
                          title={hasSavedVideo ? '已保存讲解视频（与交卷报告共享），点击直接播放' : '观看或生成本题 3 幕精讲视频（与交卷报告共享同一份视频，不重复生成）'}
                        >
                          {hasSavedVideo && !openVideoMap[item.id] && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                          )}
                          <span className="material-symbols-outlined text-[15px]">smart_display</span>
                          <span>{openVideoMap[item.id] ? '收起视频' : (hasSavedVideo ? '观看精讲（已保存）' : '讲解视频')}</span>
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => handleOpenReviewDeck([item])}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100/80 dark:bg-amber-950/50 hover:bg-amber-200/80 text-amber-900 dark:text-amber-200 font-label-sm text-[12px] font-semibold border border-amber-700/20 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">flip</span>
                      <span>3D 翻卡重做</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playStampSound(240);
                        handleRateMistake(item.id, 4);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-100/70 dark:bg-emerald-950/40 hover:bg-emerald-200/70 text-emerald-800 dark:text-emerald-200 font-label-sm text-[12px] font-semibold border border-emerald-700/20 cursor-pointer"
                      title="直接标记为彻底斩题 (14天后检验)"
                    >
                      <span className="material-symbols-outlined text-[15px]">verified</span>
                      <span>斩题</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-space-sm flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleGenerateVariant(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-label-md text-label-md transition-colors cursor-pointer border border-primary/20 shadow-xs"
                    >
                      <span className="material-symbols-outlined text-[17px]">psychology_alt</span>
                      <span>AI 举一反三变式练习</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartExamWithMistakes(`${activeCol?.title || '错题集'} · 单题复练`, [item])}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-label-md text-label-md shadow-xs transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">replay</span>
                      加入重做练习卷
                    </button>
                  </div>
                </div>

                {openVideoMap[item.id] && (
                  <div className="pt-2 animate-in fade-in duration-200">
                    <OpenMaicClassroomCard
                      bindingKeyOverride={item.videoKey || buildMistakeVideoKey(item)}
                      customPrompt={buildMistakeOpenMaicPrompt({
                        source: item.source || '',
                        subject: item.type || '',
                        weakPoint: item.weakPoint || '',
                        prompt: item.fullPrompt || item.title || '',
                        options: item.options || [],
                        userAnswer: item.userWrongAnswer || '',
                        standardAnswer: item.standardAnswer || '',
                        analysis: item.analysis || '',
                        aiInsight: item.aiInsight || item.errorReason || ''
                      })}
                      topic={{ id: item.id, title: item.num || '错题精讲' }}
                      cardTitle="错题精讲视频"
                      cardDescription="针对本题生成 3 幕紧凑复盘：错因解剖 → 正解板书推导 → 同型变式检验（与交卷报告共享绑定，不重复花钱）。"
                      defaultExpanded
                      compactMode
                      syncNotesLabel="板书入解析"
                      onBindingChange={({ topicKey, classroomId, binding }) => {
                        setOpenMaicBindings((prev) => ({
                          ...prev,
                          [topicKey]: classroomId ? binding : undefined
                        }));
                      }}
                      onSyncNotes={(md) => {
                        setMistakes((prev) =>
                          prev.map((m) =>
                            m.id === item.id
                              ? {
                                  ...m,
                                  aiInsight: [m.aiInsight || m.errorReason || '', md].filter(Boolean).join('\n\n---\n\n')
                                }
                              : m
                          )
                        );
                      }}
                    />
                  </div>
                )}
              </article>
                );
              });
          })()}
          </div>
        </section>
      </div>

      {/* 3D Loose-Leaf Ebbinghaus Review Deck Modal */}
      <MistakeReviewDeckModal
        isOpen={reviewDeckState.open}
        queue={reviewDeckState.queue}
        boxCounts={leitnerSummary.boxCounts}
        onRateItem={handleRateMistake}
        onClose={() => setReviewDeckState({ open: false, queue: [] })}
        onGenerateVariant={(targetItem) => {
          setReviewDeckState({ open: false, queue: [] });
          handleGenerateVariant(targetItem);
        }}
      />

      {/* AI Variant Modal */}
      {variantModal && (
        <div
          className="fixed inset-0 z-50 bg-on-background/40 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setVariantModal(null); }}
        >
          <div role="dialog" aria-modal="true" className="bg-surface-container-lowest rounded-2xl max-w-2xl w-full p-space-xl shadow-2xl border border-outline-variant/40 space-y-space-md animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between pb-space-xs border-b border-surface-container">
              <div>
                <span className="px-2 py-0.5 rounded bg-primary-fixed text-primary font-label-mono text-label-mono font-semibold">
                  AI 同构变式练习 · 智能出题引擎驱动
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold mt-1">
                  针对「{variantModal.item.title}」的同考点巩固题
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVariantModal(null)}
                className="text-outline hover:text-on-surface p-1 rounded-full hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {variantModal.loading ? (
              <div className="py-12 flex flex-col items-center justify-center space-y-3">
                <span className="material-symbols-outlined text-[36px] text-primary animate-spin">
                  progress_activity
                </span>
                <p className="font-label-md text-on-surface-variant">
                  正在通过 AI 引擎生成同构考点变式题与详细解答...
                </p>
              </div>
            ) : variantModal.data?.variants ? (
              <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                {variantModal.data.variants.map((v, i) => (
                  <div key={i} className="p-space-md bg-surface-container-low rounded-xl space-y-2 border border-outline-variant/20">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-primary font-label-md">{v.title}</span>
                      <span className="text-[11px] font-label-mono px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">同构变式</span>
                    </div>
                    <MathMarkdown content={v.prompt} className="font-body-md text-on-surface font-medium" />
                    {v.formula && (
                      <div className="p-2 bg-surface-container-lowest rounded text-primary">
                        <MathMarkdown content={v.formula.startsWith('$') ? v.formula : `$$${v.formula}$$`} />
                      </div>
                    )}
                    <div className="text-body-sm text-on-surface-variant">
                      <span className="font-semibold text-on-surface">攻关要点：</span> {v.keyPoint}
                    </div>
                    <div className="text-body-sm p-2 bg-secondary/10 text-on-surface rounded border border-secondary/20 flex items-start gap-1">
                      <span className="font-semibold text-secondary shrink-0">参考答案：</span>
                      <MathMarkdown content={v.standardAnswer} className="text-secondary font-semibold" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 bg-error-container/30 text-on-error-container rounded-lg">
                变式题加载异常: {variantModal.error || '未知错误'}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-surface-container">
              <button
                type="button"
                onClick={() => setVariantModal(null)}
                className="px-4 py-2 rounded-lg bg-surface-container text-on-surface font-label-md cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Import Mistake Modal */}
      {isImportMistakeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-background/40 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) { setIsImportMistakeModalOpen(false); setMistakeRawText(''); } }}
        >
          <div role="dialog" aria-modal="true" className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-space-xl shadow-2xl border border-outline-variant/40 space-y-space-md animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between pb-space-xs border-b border-surface-container">
              <div>
                <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label-mono text-label-mono font-semibold">
                  AI 错因深度诊断
                </span>
                <h3 className="font-headline-sm text-headline-sm font-semibold text-on-surface mt-1">
                  AI 智能错题录入并归因
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsImportMistakeModalOpen(false);
                  setMistakeRawText('');
                }}
                className="text-outline hover:text-on-surface p-1 rounded-full hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="space-y-space-sm">
              <div className="flex items-center justify-between">
                <label className="block text-label-sm font-label-sm text-on-surface-variant font-semibold">
                  错题草稿 / 题目原题 / 错因说明：
                </label>
              </div>

              <textarea
                value={mistakeRawText}
                onChange={(e) => setMistakeRawText(e.target.value)}
                placeholder="在此粘贴错题原题、考生草稿推导或做错的原因（支持手机拍照 OCR 识别文字直接粘贴）..."
                className="w-full h-36 p-space-sm bg-surface-container-low rounded-lg font-mono text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest border border-outline-variant/30 resize-none leading-relaxed"
                autoFocus
              />

              <div className="p-2.5 bg-surface-container-low rounded-lg text-[12px] text-on-surface-variant flex items-start gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5">psychology</span>
                <span>
                  大模型将自动提取标准矢量 LaTeX 公式、深度剖析错因认知盲区、提取考纲知识点，并自动编排归入当前题集《{activeCol.title}》。
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-surface-container">
              <button
                type="button"
                onClick={() => {
                  setIsImportMistakeModalOpen(false);
                  setMistakeRawText('');
                }}
                className="px-4 py-2 rounded-lg bg-surface-container text-on-surface font-label-md cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isAiParsingMistake || !mistakeRawText.trim()}
                onClick={handleAiImportMistake}
                className="px-5 py-2 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-label-md shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-[18px] ${isAiParsingMistake ? 'animate-spin' : ''}`} aria-hidden="true">
                  {isAiParsingMistake ? 'progress_activity' : 'auto_fix_high'}
                </span>
                <span>{isAiParsingMistake ? '大模型诊断归因中...' : '启动 AI 深度诊断并录入'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {isNewFolderModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-background/40 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setIsNewFolderModalOpen(false); }}
        >
          <div role="dialog" aria-modal="true" className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-space-xl shadow-2xl border border-outline-variant/40 space-y-space-md">
            <h3 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
              新建题集文件夹
            </h3>
            <div>
              <label htmlFor="mistake-new-folder-name" className="block text-label-sm font-label-sm text-on-surface-variant mb-1">文件夹名称</label>
              <input
                id="mistake-new-folder-name"
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreateFolder();
                  }
                }}
                placeholder="例如：线性代数二次型典型错题"
                className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-body-md border border-outline-variant/30 focus:outline-none focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary"
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-surface-container">
              <button
                type="button"
                onClick={() => setIsNewFolderModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-container text-on-surface font-label-md cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleCreateFolder}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary font-label-md shadow-sm cursor-pointer"
              >
                创建文件夹
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

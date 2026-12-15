import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BOOK_COVER_THEMES, getSuggestedTextbookForSubject } from '../../data/subjectBooks';
import { getSubjectBadgeStyle } from '../../utils/paperSubject';
import { playCardFlipSound, playPaperSlideSound, playStampSound } from '../../utils/tactileSound';
import MathMarkdown from '../MathMarkdown';
import { ConceptVisualFigure, ConceptDerivationStepper } from './ConceptInteractiveLab';

function cleanText(text) {
  return String(text || '').trim().replace(/^【[^】]{1,24}】[:：]?\s*/, '');
}

/**
 * 在线课堂三栏学习工作台
 * 左栏：教材目录树（可收起）
 * 中栏：纯粹的教材正文、活插图、推导、例题与随堂检验
 * 右栏：独立停靠的伴学工作区（AI 助教 / 课堂笔记），随开随用不打断阅读位置
 */
export default function CourseBookPageView({
  book,
  onBack,
  onUpdateBook,
  onAiRegenerateOutline,
  onAiExplainTopic,
  onAiAskTutor,
  isAiGenerating = false,
  explainingTopicId = null,
  modelConfig = null
}) {
  const [chapterIndex, setChapterIndex] = useState(0);
  const [topicIndex, setTopicIndex] = useState(0);
  const [flipDirection, setFlipDirection] = useState(1);
  const [isOutlineOpen, setIsOutlineOpen] = useState(true);
  const [rightPanel, setRightPanel] = useState(null); // null | 'tutor' | 'notes'

  // 随堂互动状态
  const [showExampleAnalysis, setShowExampleAnalysis] = useState(false);
  const [selectedQuizOption, setSelectedQuizOption] = useState(null);

  // 右侧 AI 助教状态（按小节保留对话）
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorThreadByTopic, setTutorThreadByTopic] = useState({});
  const [isTutorThinking, setIsTutorThinking] = useState(false);

  // 侧栏新增章节/小节状态
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [isAddingChapter, setIsAddingChapter] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [isAddingTopic, setIsAddingTopic] = useState(false);

  // 防止同一未完善小节重复自动请求
  const autoHydratedIdsRef = useRef(new Set());
  const tutorBottomRef = useRef(null);

  const chapters = useMemo(() => {
    if (Array.isArray(book?.chapters) && book.chapters.length > 0) {
      return book.chapters;
    }
    return [
      {
        id: 'empty-ch',
        title: '第一章 课程导论',
        summary: '',
        estimatedMinutes: 45,
        topics: [
          {
            id: 'empty-topic',
            title: '1.1 核心概念',
            definition: '暂无内容。',
            whyNeeded: '',
            prerequisites: [],
            completed: false,
            notes: ''
          }
        ]
      }
    ];
  }, [book?.chapters]);

  useEffect(() => {
    setChapterIndex(0);
    setTopicIndex(0);
    setFlipDirection(1);
    setIsAddingChapter(false);
    setIsAddingTopic(false);
  }, [book?.id]);

  const safeChapterIndex = Math.min(chapterIndex, Math.max(0, chapters.length - 1));
  const activeChapter = chapters[safeChapterIndex] || chapters[0];
  const activeTopics = Array.isArray(activeChapter.topics) && activeChapter.topics.length > 0
    ? activeChapter.topics
    : [{
        id: `${activeChapter.id}-fallback`,
        title: `${safeChapterIndex + 1}.1 本章概念`,
        definition: activeChapter.summary || '',
        whyNeeded: '',
        prerequisites: [],
        completed: false,
        notes: ''
      }];

  const safeTopicIndex = Math.min(topicIndex, Math.max(0, activeTopics.length - 1));
  const activeTopic = activeTopics[safeTopicIndex] || activeTopics[0];
  const currentTutorThread = tutorThreadByTopic[activeTopic?.id] || [];

  const hasRichLesson = Boolean(
    activeTopic?.plainIntuition || activeTopic?.workedExample || activeTopic?.quickCheck
  );

  useEffect(() => {
    setShowExampleAnalysis(false);
    setSelectedQuizOption(null);
    setTutorQuestion('');
  }, [activeTopic?.id]);

  // 若当前小节只有精简大纲条目且平台已配置 AI 模型，静默自动补全完整讲义，不在正文中显示推广横幅
  useEffect(() => {
    if (!book || !activeTopic?.id || !onAiExplainTopic) return;
    if (hasRichLesson || !modelConfig?.hasApiKey || explainingTopicId) return;
    if (autoHydratedIdsRef.current.has(activeTopic.id)) return;
    autoHydratedIdsRef.current.add(activeTopic.id);
    onAiExplainTopic(book, safeChapterIndex, activeTopic, { silent: true });
  }, [book, activeTopic, hasRichLesson, modelConfig?.hasApiKey, explainingTopicId, safeChapterIndex, onAiExplainTopic]);

  useEffect(() => {
    if (rightPanel === 'tutor' && tutorBottomRef.current) {
      tutorBottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [currentTutorThread.length, isTutorThinking, rightPanel]);

  const flatSequence = useMemo(() => {
    const seq = [];
    chapters.forEach((ch, cIdx) => {
      const tList = Array.isArray(ch.topics) ? ch.topics : [];
      tList.forEach((tp, tIdx) => {
        seq.push({ cIdx, tIdx, chapter: ch, topic: tp });
      });
    });
    return seq;
  }, [chapters]);

  const currentFlatIndex = flatSequence.findIndex(
    (item) => item.cIdx === safeChapterIndex && item.tIdx === safeTopicIndex
  );
  const prevLesson = currentFlatIndex > 0 ? flatSequence[currentFlatIndex - 1] : null;
  const nextLesson = currentFlatIndex >= 0 && currentFlatIndex < flatSequence.length - 1
    ? flatSequence[currentFlatIndex + 1]
    : null;

  const navigateToLesson = (cIdx, tIdx) => {
    const isForward = cIdx > safeChapterIndex || (cIdx === safeChapterIndex && tIdx >= safeTopicIndex);
    playCardFlipSound();
    setFlipDirection(isForward ? 1 : -1);
    setChapterIndex(cIdx);
    setTopicIndex(tIdx);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowRight' && nextLesson) {
        navigateToLesson(nextLesson.cIdx, nextLesson.tIdx);
      } else if (e.key === 'ArrowLeft' && prevLesson) {
        navigateToLesson(prevLesson.cIdx, prevLesson.tIdx);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  if (!book) return null;

  const theme = BOOK_COVER_THEMES[book.theme] || BOOK_COVER_THEMES.indigo;
  const badgeStyle = getSubjectBadgeStyle(book.subject);
  const textbookLabel = book.referenceTextbook || getSuggestedTextbookForSubject(book.subject);

  const bookStats = chapters.reduce(
    (acc, ch) => {
      const topics = Array.isArray(ch.topics) ? ch.topics : [];
      acc.totalTopics += topics.length;
      acc.completedTopics += topics.filter((t) => t.completed).length;
      return acc;
    },
    { totalTopics: 0, completedTopics: 0 }
  );

  const progressPercent = bookStats.totalTopics > 0
    ? Math.round((bookStats.completedTopics / bookStats.totalTopics) * 100)
    : 0;

  const handleToggleTopicCompleted = () => {
    if (!onUpdateBook || !activeTopic) return;
    const nextChapters = chapters.map((ch, idx) => {
      if (idx !== safeChapterIndex) return ch;
      return {
        ...ch,
        topics: (ch.topics || []).map((tp) =>
          tp.id === activeTopic.id ? { ...tp, completed: !tp.completed } : tp
        )
      };
    });
    playStampSound(1.05);
    onUpdateBook({ ...book, chapters: nextChapters });
  };

  const handleTopicNotesChange = (notesValue) => {
    if (!onUpdateBook || !activeTopic) return;
    const nextChapters = chapters.map((ch, idx) => {
      if (idx !== safeChapterIndex) return ch;
      return {
        ...ch,
        topics: (ch.topics || []).map((tp) =>
          tp.id === activeTopic.id ? { ...tp, notes: notesValue } : tp
        )
      };
    });
    onUpdateBook({ ...book, chapters: nextChapters });
  };

  const handleAskTutor = async (customPrompt = null) => {
    const q = (customPrompt || tutorQuestion).trim();
    if (!q || !onAiAskTutor || isTutorThinking) return;
    setRightPanel('tutor');
    if (!customPrompt) setTutorQuestion('');

    const topicId = activeTopic.id;
    const prevMsgs = tutorThreadByTopic[topicId] || [];
    const nextMsgs = [...prevMsgs, { role: 'user', content: q }];
    setTutorThreadByTopic((prev) => ({ ...prev, [topicId]: nextMsgs }));
    setIsTutorThinking(true);

    try {
      const answer = await onAiAskTutor({
        book,
        chapter: activeChapter,
        topic: activeTopic,
        question: q,
        history: prevMsgs
      });
      setTutorThreadByTopic((prev) => ({
        ...prev,
        [topicId]: [...nextMsgs, { role: 'assistant', content: answer }]
      }));
    } catch (err) {
      setTutorThreadByTopic((prev) => ({
        ...prev,
        [topicId]: [...nextMsgs, { role: 'assistant', content: `暂时无法回复：${err.message}` }]
      }));
    } finally {
      setIsTutorThinking(false);
    }
  };

  const handleAddChapterSubmit = (e) => {
    e.preventDefault();
    const title = newChapterTitle.trim();
    if (!title || !onUpdateBook) return;
    const nextChapter = {
      id: `ch-${Date.now()}`,
      title,
      summary: '',
      estimatedMinutes: 45,
      topics: [
        {
          id: `topic-${Date.now()}-0`,
          title: `${chapters.length + 1}.1 核心概念`,
          definition: '',
          whyNeeded: '',
          prerequisites: [],
          notes: '',
          completed: false
        }
      ]
    };
    const nextChapters = [...chapters, nextChapter];
    playCardFlipSound();
    onUpdateBook({ ...book, chapters: nextChapters });
    setNewChapterTitle('');
    setIsAddingChapter(false);
    navigateToLesson(nextChapters.length - 1, 0);
  };

  const handleAddTopicSubmit = (e) => {
    e.preventDefault();
    const title = newTopicTitle.trim();
    if (!title || !onUpdateBook) return;
    const createdTopic = {
      id: `topic-${Date.now()}`,
      title,
      definition: '',
      whyNeeded: '',
      prerequisites: [],
      notes: '',
      completed: false
    };
    const nextChapters = chapters.map((ch, idx) =>
      idx === safeChapterIndex
        ? { ...ch, topics: [...(ch.topics || []), createdTopic] }
        : ch
    );
    playPaperSlideSound();
    onUpdateBook({ ...book, chapters: nextChapters });
    const nextIdx = (activeChapter.topics || []).length;
    setNewTopicTitle('');
    setIsAddingTopic(false);
    navigateToLesson(safeChapterIndex, nextIdx);
  };

  const isExplainingCurrent = explainingTopicId === activeTopic?.id;
  const prereqs = Array.isArray(activeTopic?.prerequisites) ? activeTopic.prerequisites : [];
  const hasNotes = Boolean(activeTopic?.notes?.trim());

  const toggleRightPanel = (panelName) => {
    playPaperSlideSound();
    setRightPanel((prev) => (prev === panelName ? null : panelName));
  };

  return (
    <motion.div
      key={`book-page-${book.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      className="w-full flex-1 flex flex-col bg-[#fcfaf4] dark:bg-slate-950"
    >
      {/* Classroom Single-Row Header Bar */}
      <div className="sticky top-14 z-20 border-b border-amber-900/10 dark:border-slate-800 bg-[#faf7ef]/95 dark:bg-slate-900/95 backdrop-blur-xs px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              playPaperSlideSound();
              onBack?.();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-900/12 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-700 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">arrow_back</span>
            <span>书架</span>
          </button>

          <button
            type="button"
            onClick={() => setIsOutlineOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
              isOutlineOpen
                ? 'bg-amber-900/5 dark:bg-slate-800 border-amber-900/12 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
            }`}
            title={isOutlineOpen ? '收起左侧目录' : '展开左侧目录'}
          >
            <span className="material-symbols-outlined text-[15px]">
              {isOutlineOpen ? 'left_panel_close' : 'left_panel_open'}
            </span>
            <span className="hidden sm:inline">{isOutlineOpen ? '目录' : '展开目录'}</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0 text-xs pl-1">
            <span className={`px-1.5 py-0.5 rounded font-bold font-label-mono shrink-0 ${badgeStyle}`}>
              {book.subject}
            </span>
            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[180px] sm:max-w-xs">
              《{book.title}》
            </span>
            <span className="hidden xl:inline text-slate-300 dark:text-slate-700">|</span>
            <span className="hidden xl:inline text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
              {textbookLabel}
            </span>
          </div>
        </div>

        {/* Right Classroom Tools: Progress + Docked Notes + Docked AI Tutor + Subtle Refresh */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-800 border border-amber-900/10 dark:border-slate-700 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>{bookStats.completedTopics}/{bookStats.totalTopics}</span>
            <div className="w-12 h-1.5 rounded-full bg-amber-900/10 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleRightPanel('notes')}
            className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
              rightPanel === 'notes'
                ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                : 'bg-white dark:bg-slate-800 border-amber-900/15 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-700'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">edit_note</span>
            <span>课堂笔记</span>
            {hasNotes && rightPanel !== 'notes' && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleRightPanel('tutor')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
              rightPanel === 'tutor'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                : 'bg-white dark:bg-slate-800 border-amber-900/15 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-50/70 dark:hover:bg-slate-700'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">forum</span>
            <span>AI 助教</span>
          </button>

          <div className="w-px h-4 bg-amber-900/15 dark:bg-slate-700 mx-0.5 hidden sm:block" />

          <button
            type="button"
            disabled={Boolean(explainingTopicId)}
            onClick={() => onAiExplainTopic?.(book, safeChapterIndex, activeTopic)}
            title="重新生成本节讲义"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-amber-900/5 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
            aria-label="重新生成本节讲义"
          >
            <span className={`material-symbols-outlined text-[17px] block ${isExplainingCurrent ? 'animate-spin' : ''}`}>
              {isExplainingCurrent ? 'progress_activity' : 'refresh'}
            </span>
          </button>

          <button
            type="button"
            disabled={isAiGenerating}
            onClick={() => onAiRegenerateOutline?.(book)}
            title="按标准教材重新编排整本大纲"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-amber-900/5 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
            aria-label="重新编排课程大纲"
          >
            <span className={`material-symbols-outlined text-[17px] block ${isAiGenerating ? 'animate-spin' : ''}`}>
              {isAiGenerating ? 'progress_activity' : 'account_tree'}
            </span>
          </button>
        </div>
      </div>

      {/* Three-Pane Online Classroom Body */}
      <div className="flex-1 flex flex-col lg:flex-row relative">
        {/* Left Spine Accent */}
        <div
          className={`hidden lg:block w-1 shrink-0 bg-gradient-to-b ${theme.coverClass}`}
          aria-hidden="true"
        />

        {/* PANE 1: Collapsible Left Chapter Outline Rail */}
        {isOutlineOpen && (
          <aside className="lg:w-[244px] xl:w-[258px] shrink-0 border-b lg:border-b-0 lg:border-r border-amber-900/10 dark:border-slate-800 bg-[#f6f1e6] dark:bg-slate-900/95 lg:sticky lg:top-[101px] lg:h-[calc(100vh-101px)] flex flex-col p-3">
            <div className="flex items-center justify-between px-1.5 pb-2 mb-2 border-b border-amber-900/10 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                目录 ({chapters.length}章)
              </span>
              <button
                type="button"
                onClick={() => setIsAddingChapter((prev) => !prev)}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                + 章节
              </button>
            </div>

            {isAddingChapter && (
              <form onSubmit={handleAddChapterSubmit} className="mb-2 flex gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  placeholder="新章节名..."
                  className="flex-1 min-w-0 px-2 py-1 rounded-md text-xs bg-white dark:bg-slate-800 border border-amber-900/20 dark:border-slate-700"
                />
                <button type="submit" className="px-2 py-1 rounded-md bg-primary text-white text-xs">
                  添
                </button>
              </form>
            )}

            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
              {chapters.map((ch, cIdx) => {
                const isCurrentChap = cIdx === safeChapterIndex;
                const tList = Array.isArray(ch.topics) ? ch.topics : [];
                return (
                  <div key={ch.id || cIdx} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => navigateToLesson(cIdx, 0)}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-xs transition-colors flex items-start gap-2 ${
                        isCurrentChap
                          ? 'bg-white dark:bg-slate-800 font-bold text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-slate-400 mt-0.5">
                        {String(cIdx + 1).padStart(2, '0')}
                      </span>
                      <span className="leading-snug">{ch.title}</span>
                    </button>

                    <div className="ml-3 pl-2.5 border-l border-amber-900/12 dark:border-slate-800 space-y-0.5">
                      {tList.map((tp, tIdx) => {
                        const isCurrentLesson = isCurrentChap && tIdx === safeTopicIndex;
                        return (
                          <button
                            key={tp.id || tIdx}
                            type="button"
                            onClick={() => navigateToLesson(cIdx, tIdx)}
                            className={`w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center gap-2 transition-colors ${
                              isCurrentLesson
                                ? 'bg-primary text-white font-semibold'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                tp.completed
                                  ? 'bg-emerald-400'
                                  : isCurrentLesson
                                  ? 'bg-white'
                                  : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <span className="truncate">{tp.title}</span>
                          </button>
                        );
                      })}
                      {isCurrentChap && (
                        <button
                          type="button"
                          onClick={() => setIsAddingTopic((prev) => !prev)}
                          className="w-full text-left px-2 py-1 text-[11px] text-primary/80 hover:text-primary"
                        >
                          + 新小节
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {isAddingTopic && (
                <form onSubmit={handleAddTopicSubmit} className="pt-2 border-t border-amber-900/10 flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={newTopicTitle}
                    onChange={(e) => setNewTopicTitle(e.target.value)}
                    placeholder="输入小节名称..."
                    className="flex-1 min-w-0 px-2 py-1 rounded-md text-xs bg-white dark:bg-slate-800 border border-amber-900/20 dark:border-slate-700"
                  />
                  <button type="submit" className="px-2 py-1 rounded-md bg-primary text-white text-xs">
                    加
                  </button>
                </form>
              )}
            </div>

            {Array.isArray(book.outlineSources) && book.outlineSources.length > 0 && (
              <details className="pt-2.5 mt-2 border-t border-amber-900/10 dark:border-slate-800 text-[11px]">
                <summary className="cursor-pointer text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-between select-none">
                  <span>联网参考来源 ({book.outlineSources.length})</span>
                  <span className="font-mono text-[10px] opacity-75">
                    {book.outlineSearchProvider === 'deepseek' ? 'DeepSeek' : book.outlineSearchProvider === 'tavily' ? 'Tavily' : ''}
                  </span>
                </summary>
                <ul className="mt-2 space-y-1.5 max-h-32 overflow-y-auto pr-1">
                  {book.outlineSources.map((src, sIdx) => (
                    <li key={sIdx} className="truncate">
                      {src.url ? (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-600 dark:text-slate-300 hover:text-primary hover:underline block truncate"
                          title={src.title}
                        >
                          {sIdx + 1}. {src.title}
                        </a>
                      ) : (
                        <span className="text-slate-500 block truncate">{sIdx + 1}. {src.title}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </aside>
        )}

        {/* PANE 2: Pure Editorial Textbook Main Content Stage */}
        <main className="flex-1 min-w-0 px-5 sm:px-10 lg:px-12 py-6 sm:py-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.article
              key={activeTopic?.id}
              initial={{ opacity: 0, x: flipDirection > 0 ? 14 : -14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: flipDirection > 0 ? -10 : 10 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="max-w-3xl xl:max-w-4xl mx-auto space-y-8 pb-14"
            >
              {/* Lesson Title & Subtle Prerequisites Line */}
              <header className="space-y-3 pb-6 border-b border-amber-900/12 dark:border-slate-800">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {activeChapter.title} · {safeTopicIndex + 1} / {activeTopics.length}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleTopicCompleted}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                      activeTopic.completed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {activeTopic.completed ? 'check_circle' : 'radio_button_unchecked'}
                    </span>
                    <span>{activeTopic.completed ? '已掌握' : '标记掌握'}</span>
                  </button>
                </div>

                <h1 className="font-headline-sm text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-snug">
                  <MathMarkdown content={activeTopic.title} />
                </h1>

                {prereqs.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                    <span className="text-slate-400 dark:text-slate-500 mr-0.5">先修：</span>
                    {prereqs.map((pre, pIdx) => (
                      <button
                        key={pIdx}
                        type="button"
                        title="点击在右侧 AI 助教中回顾该先修知识"
                        onClick={() => handleAskTutor(`请简要回顾先修概念「${pre}」，并说明它在「${activeTopic.title}」中的作用。`)}
                        className="px-2.5 py-0.5 rounded-full bg-amber-900/[0.06] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 transition-colors"
                      >
                        <MathMarkdown content={pre} />
                      </button>
                    ))}
                  </div>
                )}

                {isExplainingCurrent && (
                  <div className="pt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="material-symbols-outlined text-[15px] animate-spin text-primary">progress_activity</span>
                    <span>正在整理本节教材内容与例题...</span>
                  </div>
                )}
              </header>

              {/* Subtle Margin Highlights: Key Point & Common Pitfall */}
              {(activeTopic.focusPoint || activeTopic.commonPitfall) && (
                <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeTopic.focusPoint && (
                    <div className="border-l-2 border-amber-500 pl-4 py-1 space-y-1">
                      <div className="text-xs font-bold tracking-wider uppercase text-amber-800 dark:text-amber-400">
                        核心要点
                      </div>
                      <div className="text-[15px] leading-7 text-slate-900 dark:text-slate-100">
                        <MathMarkdown content={cleanText(activeTopic.focusPoint)} />
                      </div>
                    </div>
                  )}

                  {activeTopic.commonPitfall && (
                    <div className="border-l-2 border-rose-400 pl-4 py-1 space-y-1">
                      <div className="text-xs font-bold tracking-wider uppercase text-rose-700 dark:text-rose-400">
                        易错辨析
                      </div>
                      <div className="text-[15px] leading-7 text-slate-700 dark:text-slate-300">
                        <MathMarkdown content={cleanText(activeTopic.commonPitfall)} />
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Textbook Flow: 1. Why Introduce */}
              {activeTopic.whyNeeded && (
                <section className="space-y-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">引入背景</h2>
                  <div className="text-[15px] sm:text-base leading-8 text-slate-700 dark:text-slate-200">
                    <MathMarkdown content={cleanText(activeTopic.whyNeeded)} />
                  </div>
                </section>
              )}

              {/* Textbook Flow: 2. Formal Definition */}
              {(activeTopic.definition || activeTopic.keyPoints) && (
                <section className="space-y-2.5">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">定义</h2>
                  <div className="rounded-xl bg-white dark:bg-slate-900 border-l-4 border-indigo-600 border-y border-r border-y-slate-200/80 border-r-slate-200/80 dark:border-y-slate-800 dark:border-r-slate-800 px-5 py-4 text-[15px] sm:text-base leading-8 text-slate-900 dark:text-slate-100">
                    <MathMarkdown content={cleanText(activeTopic.definition || activeTopic.keyPoints)} />
                  </div>
                </section>
              )}

              {/* Textbook Flow: 3. Intuition + Embedded Interactive Figure */}
              <section className="space-y-4">
                {activeTopic.plainIntuition && (
                  <div className="space-y-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">直观理解</h2>
                    <div className="text-[15px] sm:text-base leading-8 text-slate-700 dark:text-slate-200">
                      <MathMarkdown content={cleanText(activeTopic.plainIntuition)} />
                    </div>
                  </div>
                )}

                <ConceptVisualFigure book={book} topic={activeTopic} />
              </section>

              {/* Textbook Flow: 4. Step-by-Step Derivation */}
              <ConceptDerivationStepper topic={activeTopic} />

              {/* Textbook Flow: 5. Worked Example */}
              {activeTopic.workedExample && (
                <section className="space-y-3 pt-2 border-t border-amber-900/10 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">例题</h2>
                    <button
                      type="button"
                      onClick={() => setShowExampleAnalysis((prev) => !prev)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {showExampleAnalysis ? '收起解答' : '查看解答'}
                    </button>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-5 py-4 text-[15px] leading-8 text-slate-900 dark:text-white">
                    <MathMarkdown content={activeTopic.workedExample.problem} />
                  </div>

                  <AnimatePresence>
                    {showExampleAnalysis && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 px-5 py-4 text-[15px] leading-8 text-slate-800 dark:text-slate-200">
                          <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 mb-1">解：</div>
                          <MathMarkdown content={activeTopic.workedExample.analysis} />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
              )}

              {/* Textbook Flow: 6. Quick Concept Check */}
              {activeTopic.quickCheck && Array.isArray(activeTopic.quickCheck.options) && (
                <section className="space-y-3 pt-2 border-t border-amber-900/10 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">随堂检验</h2>
                  <div className="text-[15px] font-medium text-slate-900 dark:text-white leading-7">
                    <MathMarkdown content={activeTopic.quickCheck.question} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeTopic.quickCheck.options.map((opt, oIdx) => {
                      const isPicked = selectedQuizOption === oIdx;
                      const isCorrect = oIdx === activeTopic.quickCheck.answerIndex;
                      const showResult = selectedQuizOption !== null;
                      let btnStyle = 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-400 text-slate-800 dark:text-slate-200';
                      if (showResult && isCorrect) {
                        btnStyle = 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-medium';
                      } else if (showResult && isPicked && !isCorrect) {
                        btnStyle = 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-900 dark:text-rose-200';
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => {
                            setSelectedQuizOption(oIdx);
                            if (oIdx === activeTopic.quickCheck.answerIndex) {
                              playStampSound(1.1);
                            }
                          }}
                          className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors flex items-start gap-2.5 ${btnStyle}`}
                        >
                          <span className="font-mono font-bold text-xs mt-0.5 shrink-0">
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          <span className="leading-relaxed">
                            <MathMarkdown content={opt} />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedQuizOption !== null && (
                    <div
                      className={`rounded-xl px-4 py-3 text-sm leading-7 border ${
                        selectedQuizOption === activeTopic.quickCheck.answerIndex
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      <MathMarkdown content={activeTopic.quickCheck.explanation} />
                    </div>
                  )}
                </section>
              )}

              {/* Bottom Seamless Lesson Pagination */}
              <footer className="pt-6 border-t border-amber-900/12 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                {prevLesson ? (
                  <button
                    type="button"
                    onClick={() => navigateToLesson(prevLesson.cIdx, prevLesson.tIdx)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                    <div className="text-left">
                      <div className="text-[10px] text-slate-400">上一节</div>
                      <div className="font-semibold truncate max-w-[200px]">{prevLesson.topic.title}</div>
                    </div>
                  </button>
                ) : <div />}

                {nextLesson ? (
                  <button
                    type="button"
                    onClick={() => navigateToLesson(nextLesson.cIdx, nextLesson.tIdx)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity"
                  >
                    <div className="text-right">
                      <div className="text-[10px] opacity-70">下一节</div>
                      <div className="font-semibold truncate max-w-[200px]">{nextLesson.topic.title}</div>
                    </div>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                  </button>
                ) : (
                  <span className="text-xs font-mono text-slate-400">已到达本书最后一节</span>
                )}
              </footer>
            </motion.article>
          </AnimatePresence>
        </main>

        {/* PANE 3: Docked Right Classroom Companion Sidebar (AI Tutor / Class Notes) */}
        <AnimatePresence>
          {rightPanel && (
            <motion.aside
              key="classroom-companion-pane"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="w-full lg:w-[356px] xl:w-[384px] shrink-0 border-t lg:border-t-0 lg:border-l border-amber-900/12 dark:border-slate-800 bg-white dark:bg-slate-900 lg:sticky lg:top-[101px] lg:h-[calc(100vh-101px)] flex flex-col"
            >
              {/* Right Companion Switcher Header */}
              <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setRightPanel('tutor')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors flex items-center gap-1 ${
                      rightPanel === 'tutor'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">forum</span>
                    <span>AI 助教</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanel('notes')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors flex items-center gap-1 ${
                      rightPanel === 'notes'
                        ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">edit_note</span>
                    <span>课堂笔记</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setRightPanel(null)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="关闭伴学栏"
                >
                  <span className="material-symbols-outlined text-[18px] block">close</span>
                </button>
              </div>

              {/* Tab 1: Docked AI Tutor */}
              {rightPanel === 'tutor' && (
                <div className="flex-1 flex flex-col min-h-[380px] lg:min-h-0">
                  <div className="px-4 py-2 bg-slate-50/80 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    当前上下文：{activeTopic.title}
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {currentTutorThread.length === 0 ? (
                      <div className="py-6 space-y-3">
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          阅读本节时遇到卡点或公式不理解，可以直接在此提问，无需离开当前正文位置。
                        </p>
                        <div className="flex flex-col gap-1.5">
                          {[
                            '换一个生活里的例子解释这个概念',
                            '定义里的条件顺序为什么不能反过来？',
                            '这一节最常怎么结合后面的知识考？'
                          ].map((presetQ) => (
                            <button
                              key={presetQ}
                              type="button"
                              disabled={isTutorThinking}
                              onClick={() => handleAskTutor(presetQ)}
                              className="text-left px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                            >
                              {presetQ}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      currentTutorThread.map((msg, idx) => (
                        <div
                          key={idx}
                          className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-6 ${
                            msg.role === 'user'
                              ? 'bg-indigo-600 text-white ml-6'
                              : 'bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-100 mr-2'
                          }`}
                        >
                          {msg.role === 'user' ? msg.content : <MathMarkdown content={msg.content} />}
                        </div>
                      ))
                    )}

                    {isTutorThinking && (
                      <div className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400">
                        <span className="material-symbols-outlined text-[15px] animate-spin">progress_activity</span>
                        <span>思考中...</span>
                      </div>
                    )}
                    <div ref={tutorBottomRef} />
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAskTutor();
                    }}
                    className="p-3 border-t border-slate-200/80 dark:border-slate-800 flex gap-2 bg-white dark:bg-slate-900"
                  >
                    <input
                      type="text"
                      value={tutorQuestion}
                      onChange={(e) => setTutorQuestion(e.target.value)}
                      placeholder="针对本节提问..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
                    />
                    <button
                      type="submit"
                      disabled={!tutorQuestion.trim() || isTutorThinking}
                      className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-45 shrink-0"
                    >
                      发送
                    </button>
                  </form>
                </div>
              )}

              {/* Tab 2: Docked Class Notebook */}
              {rightPanel === 'notes' && (
                <div className="flex-1 flex flex-col min-h-[380px] lg:min-h-0 p-4 gap-3 bg-[#fffdf8] dark:bg-slate-900">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                      {activeTopic.title}
                    </span>
                    <span className="font-mono shrink-0">自动保存</span>
                  </div>
                  <textarea
                    value={activeTopic.notes || ''}
                    onChange={(e) => handleTopicNotesChange(e.target.value)}
                    placeholder="边看教材边记录你的推导步骤、理解批注或疑问..."
                    className="flex-1 w-full resize-none rounded-xl bg-white dark:bg-slate-800/80 border border-amber-900/15 dark:border-slate-700 p-3.5 text-sm leading-7 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                  />
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

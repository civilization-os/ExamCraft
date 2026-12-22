import {createPortal} from 'react-dom';
import {LessonTools, Practice, SelectionBar, useClips, useReading} from './LessonTools';
import {addResult, revise, snapshot} from '../../utils/lessonLearning';
import LessonLab from './LessonLab';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BOOK_COVER_THEMES, getSuggestedTextbookForSubject } from '../../data/subjectBooks';
import { getSubjectBadgeStyle } from '../../utils/paperSubject';
import { playCardFlipSound, playPaperSlideSound, playStampSound } from '../../utils/tactileSound';
import { useNotebookStore } from '../../stores/useNotebookStore';
import { showAppToast } from '../../utils/toast';
import MathMarkdown from '../MathMarkdown';
import { ConceptVisualFigure, ConceptDerivationStepper } from './ConceptInteractiveLab';
import OpenMaicClassroomCard, {
  extractSceneDigest,
  formatScenesToMarkdown,
  formatSingleSceneToMarkdown
} from './OpenMaicClassroomCard';

function findMatchingPrereqLesson(flatSequence, currentFlatIndex, prereqText) {
  if (!Array.isArray(flatSequence) || currentFlatIndex <= 0 || !prereqText) return null;
  const cleaned = String(prereqText)
    .replace(/\$[^$]*\$/g, '')
    .replace(/(?:的定义|的概念|及性质|与性质|与运算|与计算|法则|定理|基本)$/g, '')
    .trim();
  const tokens = cleaned
    .split(/[、，,;；\s·与和]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  if (tokens.length === 0) return null;

  let best = null;
  let bestScore = 0;
  for (let i = 0; i < currentFlatIndex; i += 1) {
    const item = flatSequence[i];
    const hay = `${item?.topic?.title || ''} ${item?.topic?.brief || ''} ${item?.topic?.focusPoint || ''}`;
    let score = 0;
    tokens.forEach((tok) => {
      if (hay.includes(tok)) score += tok.length;
    });
    if (score >= 2 && score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

function cleanText(text) {
  return String(text || '')
    .trim()
    .replace(/^(?:【[^】]{1,24}】|首段|正文|标准定义)[:：]?\s*/, '');
}

/**
 * 将无换行或少换行长段「定义」安全拆分为结构化段落与分条列表（严格隔离 LaTeX 公式，同时适配理科数学与 408/计算机课程）
 */
function formatStructuredDefinition(rawText) {
  const cleaned = cleanText(rawText);
  if (!cleaned) return '';

  const hasListOrMultiBreak = /\n\s*[-*•]\s+|\n\s*\d+[.、]\s+|\n{2,}/.test(cleaned);
  if (hasListOrMultiBreak || cleaned.length < 120) {
    return cleaned;
  }

  const mathTokens = [];
  const masked = cleaned
    // 把原有的单换行段落升级为双换行段落，便于拉开层级间距
    .replace(/\n+/g, '\n\n')
    .replace(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g, (match) => {
      const idx = mathTokens.push(match) - 1;
      return `__MATH_TOKEN_${idx}__`;
    });

  const clauseLeadPattern =
    /(^|[。；;：:\n]\s*)((?:有界性|单调性|奇偶性|周期性|连续性|可微性|可导性|可积性|分段函数|初等函数|反函数|复合函数|隐函数|基本性质|核心性质|常用性质|判定定理|充要条件|充分条件|必要条件|几何意义|物理意义|成立条件|适用条件|约束条件|前提条件|存储结构|时间复杂度|空间复杂度|推论\s*\d*|注\s*\d*|性质\s*\d+[：:]|逻辑上|其中|两(?:个)?函数相同)(?:[：:指是为要求称为]|当且仅当)?)/g;

  const keepPeriod = (sep) => (sep && sep.includes('。') ? '。' : '');
  const endParagraphPeriod = (sep) => (sep && /[。；;]/.test(sep) ? '。' : '');

  // 把类似「性质均在指定区间 ... 上讨论：」的过渡短句提升为小节引语并断行
  let formatted = masked.replace(
    /(^|[。；;\n]\s*)([^。；;\n]{2,36}讨论[：:])/g,
    (_, sep, intro) => `${endParagraphPeriod(sep)}${sep ? '\n\n' : ''}**${intro.trim()}**\n`
  );

  formatted = formatted.replace(clauseLeadPattern, (full, sep, lead) => {
    const cleanLead = lead.trim();
    const isIntro = /^(其中|两(?:个)?函数相同|逻辑上)/.test(cleanLead);
    if (!sep && isIntro) return `**${cleanLead}**`;
    if (isIntro) return `${endParagraphPeriod(sep)}\n\n**${cleanLead}**`;
    const isConditionBlock = /^(成立条件|适用条件|约束条件|前提条件|存储结构|时间复杂度|空间复杂度)/.test(cleanLead);
    const baseLabel = cleanLead.replace(/[：:指是为要求称为]+$/, '').trim();
    if (isConditionBlock) {
      return `${endParagraphPeriod(sep)}\n\n**${baseLabel}**：`;
    }
    const tailVerb = cleanLead.slice(baseLabel.length);
    const bodyLead = tailVerb && !/^[：:]$/.test(tailVerb) ? tailVerb : '';
    return `${keepPeriod(sep)}\n- **${baseLabel}**：${bodyLead}`;
  });

  // 处理形如「常见基本操作包括：A；B；C。后续说明」的长段枚举（适配 408 / 理工科 API 或性质清单）
  formatted = formatted
    .split('\n')
    .map((line) => {
      if (!line || line.startsWith('- ') || line.startsWith('**')) return line;
      const enumMatch = line.match(/^([^：\n]{2,42}(?:包括|如下|分为|包含|有)[：:])\s*(.+)$/);
      if (enumMatch && enumMatch[2].includes('；')) {
        const header = `**${enumMatch[1]}**`;
        const rest = enumMatch[2];
        const periodIdx = rest.indexOf('。');
        const enumPart = periodIdx !== -1 ? rest.slice(0, periodIdx + 1) : rest;
        const tailPart = periodIdx !== -1 ? rest.slice(periodIdx + 1).trim() : '';
        const items = enumPart.split(/；\s*/).filter(Boolean);
        if (items.length >= 2) {
          const bullets = items.map((it) => `- ${it.trim()}`).join('\n');
          return tailPart ? `${header}\n\n${bullets}\n\n${tailPart}` : `${header}\n\n${bullets}`;
        }
      }
      return line;
    })
    .join('\n');

  formatted = formatted.replace(/\n{3,}/g, '\n\n');

  // 拆分列表项内部仍用中文分号并列的多条内容
  formatted = formatted
    .split('\n')
    .map((line) => {
      if (line.startsWith('- ') && line.includes('；')) {
        const parts = line.split(/；\s*/).filter(Boolean);
        if (parts.length >= 3) {
          return parts
            .map((p, idx) => (idx === 0 ? p : `- ${p.replace(/^(?:且|并|或)/, '')}`))
            .join('\n');
        }
      }
      return line;
    })
    .join('\n');

  // 仅在普通段落与第一条 `- ` 列表之间保留空行，使多条 `- ` 合并为一个完整 <ul>
  const normalizedLines = [];
  formatted.split('\n').forEach((line) => {
    const isList = line.startsWith('- ');
    const prev = normalizedLines[normalizedLines.length - 1];
    if (isList && prev !== undefined && prev !== '' && !prev.startsWith('- ')) {
      normalizedLines.push('');
    }
    normalizedLines.push(line);
  });
  formatted = normalizedLines.join('\n');

  // 仅对编程/408 风格多字母函数签名（排除 sin/cos/ln/lim/max 等常见数学函数）加行内代码高亮
  formatted = formatted.replace(
    /(?<!`)\b((?!sin\b|cos\b|tan\b|cot\b|sec\b|csc\b|arcsin\b|arccos\b|arctan\b|sinh\b|cosh\b|tanh\b|ln\b|log\b|exp\b|lim\b|max\b|min\b|sup\b|inf\b|det\b|rank\b)[A-Za-z][A-Za-z0-9_]{2,28}\([^()\n]{0,30}\))(?!`)/g,
    '`$1`'
  );

  // 轻量高亮核心概念词（仅匹配非数学公式、非代码签名区间）
  [
    '定义域',
    '值域',
    '对应法则',
    '唯一确定',
    '有限序列',
    '直接前驱',
    '直接后继',
    '逻辑结构',
    '顺序存储',
    '链式存储',
    '位序'
  ].forEach((kw) => {
    const kwRegex = new RegExp(`(?<!\\*\\*)(${kw})(?!\\*\\*)`, 'g');
    formatted = formatted.replace(kwRegex, '**$1**');
  });

  return formatted.replace(/__MATH_TOKEN_(\d+)__/g, (_, idx) => mathTokens[Number(idx)] || '');
}

/**
 * 将「正式定义」拆分为：核心定义主文 + 可扫读的性质/定理速查卡（消除大段白字墙）
 */
function splitDefinitionIntoCoreAndCards(rawText) {
  const formatted = formatStructuredDefinition(rawText);
  if (!formatted) return { core: '', cards: [], tail: '' };

  const lines = formatted.split('\n');
  const coreLines = [];
  const cards = [];
  const tailLines = [];
  let stage = 'core';

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    const bulletMatch = trimmed.match(/^[-*•]\s+(?:\*\*([^*]+)\*\*|([^：:]{1,22}))[：:]\s*(.*)$/);

    if (bulletMatch) {
      stage = 'cards';
      const title = (bulletMatch[1] || bulletMatch[2] || '').trim();
      const body = (bulletMatch[3] || '').replace(/\s+([。；，.,])$/, '$1').trim();
      cards.push({ title, body });
      continue;
    }

    if (stage === 'core') {
      coreLines.push(line);
    } else if (stage === 'cards') {
      if (trimmed === '') continue;
      // 续行（例如独立块公式 $$...$$ 或补充说明）归入上一张卡片
      if (cards.length > 0 && (/^\$\$/.test(trimmed) || trimmed.startsWith('$$') || !/^[-*•]/.test(trimmed))) {
        const last = cards[cards.length - 1];
        if (last.body.includes('$$') && trimmed.length < 180 && !trimmed.startsWith('**')) {
          last.body = `${last.body}\n\n${trimmed}`;
        } else if (/^\$\$/.test(trimmed) || (trimmed.endsWith('$$') && last.body.length < 220)) {
          last.body = `${last.body}\n\n${trimmed}`;
        } else {
          stage = 'tail';
          tailLines.push(line);
        }
      } else {
        stage = 'tail';
        tailLines.push(line);
      }
    } else {
      tailLines.push(line);
    }
  }

  // 至少 2 条性质才拆成双栏速查卡，否则保留流畅原文
  if (cards.length < 2) {
    return {
      core: formatted.replace(/(\$\$[\s\S]*?\$\$)\s+([。.；;])/g, '$1$2'),
      cards: [],
      tail: ''
    };
  }

  return {
    core: coreLines.join('\n').trim().replace(/(\$\$[\s\S]*?\$\$)\s+([。.；;])/g, '$1$2'),
    cards,
    tail: tailLines.join('\n').trim()
  };
}

function extractShortSectionLabel(title = '') {
  const clean = String(title || '').trim();
  if (!clean) return '本节';
  const numMatch = clean.match(/^(\d+(?:\.\d+)+)/);
  if (numMatch) return numMatch[1];
  const cnMatch = clean.match(/^(第[一二三四五六七八九十百0-9]+[讲章节课])/);
  if (cnMatch) return cnMatch[1];
  return clean.slice(0, 6);
}

function resolveBookMarker(chapters, marker) {
  if (!marker || !Array.isArray(chapters) || chapters.length === 0) return null;
  if (marker.topicId) {
    for (let ci = 0; ci < chapters.length; ci += 1) {
      const tps = Array.isArray(chapters[ci]?.topics) ? chapters[ci].topics : [];
      const ti = tps.findIndex((tp) => tp?.id === marker.topicId);
      if (ti >= 0) {
        return {
          cIdx: ci,
          tIdx: ti,
          chapter: chapters[ci],
          topic: tps[ti],
          scrollY: Math.max(0, Number(marker.scrollY) || 0),
          label: marker.label || extractShortSectionLabel(tps[ti]?.title)
        };
      }
    }
  }
  if (marker.chapterId) {
    const ci = chapters.findIndex((ch) => ch?.id === marker.chapterId);
    if (ci >= 0) {
      const tps = Array.isArray(chapters[ci]?.topics) ? chapters[ci].topics : [];
      const ti = Math.min(Math.max(0, Number(marker.tIdx) || 0), Math.max(0, tps.length - 1));
      return {
        cIdx: ci,
        tIdx: ti,
        chapter: chapters[ci],
        topic: tps[ti] || null,
        scrollY: Math.max(0, Number(marker.scrollY) || 0),
        label: marker.label || extractShortSectionLabel(tps[ti]?.title)
      };
    }
  }
  if (marker.cIdx !== undefined || marker.tIdx !== undefined) {
    const ci = Math.min(Math.max(0, Number(marker.cIdx) || 0), Math.max(0, chapters.length - 1));
    const tps = Array.isArray(chapters[ci]?.topics) ? chapters[ci].topics : [];
    const ti = Math.min(Math.max(0, Number(marker.tIdx) || 0), Math.max(0, tps.length - 1));
    return {
      cIdx: ci,
      tIdx: ti,
      chapter: chapters[ci],
      topic: tps[ti] || null,
      scrollY: Math.max(0, Number(marker.scrollY) || 0),
      label: marker.label || extractShortSectionLabel(tps[ti]?.title)
    };
  }
  return null;
}

function getTopicMastery(tp) {
  const raw = String(tp?.mastery || '').trim();
  if (raw === 'mastered' || raw === 'fuzzy' || raw === 'hard' || raw === 'none') return raw;
  return tp?.completed ? 'mastered' : 'none';
}

const PRESET_CHAPTER_TAGS = ['高频考点', '二刷重点', '易错卡点', '必背公式', '代码模板'];

/**
 * 在线课堂三栏学习工作台
 * 左栏：教材目录树（可收起）
 * 中栏：纯粹的教材正文、活插图、推导、例题与随堂检验
 * 右栏：独立停靠的伴学工作区（AI 助教 / 课堂笔记），随开随用不打断阅读位置
 */
export default function CourseBookPageView({
  book,
  onBack,
  onUpdateBook, onPatchTopic,
  onAiRegenerateOutline,
  onAiExplainTopic,
  onAiAskTutor,
  onAiGenerateNotes,
  onStartDrill,
  onTakeExistingQuiz,
  onCopyQuizToLibrary,
  onViewQuizReport,
  isGeneratingDrill = false,
  isAiGenerating = false,
  explainingTopicId = null,
  explainingTopicIds = [],
  modelConfig = null
}) {
  const readSavedBookPosition = (bookObj) => {
    const bookId = bookObj?.id;
    const chList = Array.isArray(bookObj?.chapters) ? bookObj.chapters : [];
    const fromCloud = resolveBookMarker(chList, bookObj?.lastRead);
    if (fromCloud) {
      return {
        cIdx: fromCloud.cIdx,
        tIdx: fromCloud.tIdx,
        scrollY: fromCloud.scrollY,
        source: 'lastRead',
        topicTitle: fromCloud.topic?.title || bookObj?.lastRead?.topicTitle || ''
      };
    }
    if (!bookId) return { cIdx: 0, tIdx: 0, scrollY: 0, source: 'default', topicTitle: '' };
    try {
      const raw = sessionStorage.getItem(`examcraft_course_pos_${bookId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          cIdx: Math.max(0, Number(parsed?.cIdx) || 0),
          tIdx: Math.max(0, Number(parsed?.tIdx) || 0),
          scrollY: Math.max(0, Number(parsed?.scrollY) || 0),
          source: 'session',
          topicTitle: ''
        };
      }
    } catch {}
    return { cIdx: 0, tIdx: 0, scrollY: 0, source: 'default', topicTitle: '' };
  };

  const initialPos = useMemo(() => readSavedBookPosition(book), [book?.id]);
  const [chapterIndex, setChapterIndex] = useState(initialPos.cIdx);
  const [topicIndex, setTopicIndex] = useState(initialPos.tIdx);
  const bookRef = useRef(book);
  bookRef.current = book;
  const restoredForBookRef = useRef('');
  const lastSavedReadSigRef = useRef('');
  const scrollSaveTimerRef = useRef(null);
  const isRestoringScrollRef = useRef(false);
  const [flipDirection, setFlipDirection] = useState(1);
  const [isOutlineOpen, setIsOutlineOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsOutlineOpen(false);
    }
  }, [book?.id]);
  const [rightPanel, setRightPanel] = useState(null); // null | 'tutor' | 'notes'
  const [mobileBookTab, setMobileBookTab] = useState(() => {
    try {
      const requested = sessionStorage.getItem('examcraft_course_mobile_tab');
      if (requested === 'video' || requested === 'reading') {
        sessionStorage.removeItem('examcraft_course_mobile_tab');
        return requested;
      }
    } catch {}
    return 'reading';
  }); // 'reading' | 'video' (used only on < lg)

  // 随堂互动、遮罩背诵与错题收录状态
  const [showExampleAnalysis, setShowExampleAnalysis] = useState(false);
  const [selectedQuizOption, setSelectedQuizOption] = useState(null);
  const [isReciteMode, setIsReciteMode] = useState(false);
  const [recitePeek, setRecitePeek] = useState(false);
  const [savedQuickCheckIds, setSavedQuickCheckIds] = useState({});

  // 右侧 AI 助教与课堂笔记增强状态
  const [openMaicMeta, setOpenMaicMeta] = useState(null);
  const [openMaicScenesData, setOpenMaicScenesData] = useState({ classroomId: '', scenes: [], loading: false });
  const [openMaicTargetScene, setOpenMaicTargetScene] = useState(null);
  const [notesSubTab, setNotesSubTab] = useState('mine'); // 'mine' | 'transcript'
  const [expandedSpeechSceneIds, setExpandedSpeechSceneIds] = useState({});
  const [excerptedSceneIds, setExcerptedSceneIds] = useState({});
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorThreadByTopic, setTutorThreadByTopic] = useState({});
  const [isTutorThinking, setIsTutorThinking] = useState(false);
  const [prefs,change]=useReading();
  const savedOutline=useRef({});
  const touchSelectTimerRef = useRef(null);
  const [focus,setFocus]=useState(false);
  const [wide,setWide]=useState(false);
  const [scene,setScene]=useState(null);
  const [selection,setSelection]=useState(null);
  const [drafts,setDrafts]=useState({});
  const [quotedSelection, setQuotedSelection] = useState('');
  const [showCommandMenu, setShowCommandMenu] = useState(false);
  const [notesSaveState, setNotesSaveState] = useState('saved'); // 'saving' | 'saved'
  const [notesViewMode, setNotesViewMode] = useState('preview'); // 'preview' | 'edit'
  const [isPolishingNotes, setIsPolishingNotes] = useState(false);
  const [aiNoteInstruction, setAiNoteInstruction] = useState('');
  const [aiNoteScope, setAiNoteScope] = useState('topic'); // 'topic' | 'chapter'
  const [isGeneratingAiNotes, setIsGeneratingAiNotes] = useState(false);
  const [aiNotesError, setAiNotesError] = useState('');
  const notesSaveTimerRef = useRef(null);
  const notesTextareaRef = useRef(null);

  // 章节 Tag 与目录筛选状态
  const [chapterTagInput, setChapterTagInput] = useState('');
  const [isAddingTag, setIsAddingTag] = useState(false);
  const [outlineFilter, setOutlineFilter] = useState('all'); // 'all' | 'hard' | 'fuzzy' | 'tag:<name>'

  // 侧栏新增章节/小节状态
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [isAddingChapter, setIsAddingChapter] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [isAddingTopic, setIsAddingTopic] = useState(false);

  // 防止同一未完善小节重复自动请求，并记录失败小节以便显示重试按钮
  const autoHydratedIdsRef = useRef(new Set());
  const [explainErrorByTopic, setExplainErrorByTopic] = useState({});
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
    const pos = readSavedBookPosition(bookRef.current);
    setChapterIndex(pos.cIdx);
    setTopicIndex(pos.tIdx);
    setFlipDirection(1);
    setIsAddingChapter(false);
    setIsAddingTopic(false);
    if (book?.id && restoredForBookRef.current !== book.id) {
      restoredForBookRef.current = book.id;
      const shouldNotify = pos.source === 'lastRead' && (pos.cIdx > 0 || pos.tIdx > 0 || pos.scrollY > 120);
      if (pos.scrollY > 40) {
        isRestoringScrollRef.current = true;
        const restoreTimer = window.setTimeout(() => {
          window.scrollTo({ top: pos.scrollY, behavior: 'auto' });
          window.setTimeout(() => {
            isRestoringScrollRef.current = false;
          }, 300);
        }, 140);
        if (shouldNotify && pos.topicTitle) {
          showAppToast({ type: 'info', title: `已续读：${pos.topicTitle}`, duration: 2400 });
        }
        return () => window.clearTimeout(restoreTimer);
      }
      if (shouldNotify && pos.topicTitle) {
        showAppToast({ type: 'info', title: `已续读：${pos.topicTitle}`, duration: 2400 });
      }
    }
    return undefined;
  }, [book?.id]);

  const persistLastRead = (targetCIdx, targetTIdx, scrollYOverride = null, { force = false } = {}) => {
    const currentBook = bookRef.current;
    if (!currentBook?.id) return;
    const chList = Array.isArray(currentBook.chapters) ? currentBook.chapters : [];
    const safeC = Math.min(Math.max(0, targetCIdx), Math.max(0, chList.length - 1));
    const ch = chList[safeC];
    const tpList = Array.isArray(ch?.topics) ? ch.topics : [];
    const safeT = Math.min(Math.max(0, targetTIdx), Math.max(0, tpList.length - 1));
    const tp = tpList[safeT];
    const nextScrollY = Math.max(
      0,
      Math.round(scrollYOverride !== null ? scrollYOverride : (typeof window !== 'undefined' ? window.scrollY : 0))
    );

    try {
      sessionStorage.setItem(
        `examcraft_course_pos_${currentBook.id}`,
        JSON.stringify({ cIdx: safeC, tIdx: safeT, scrollY: nextScrollY })
      );
    } catch {}

    if (!onUpdateBook || !ch || !tp) return;
    const sig = `${currentBook.id}::${ch.id}::${tp.id}::${Math.round(nextScrollY / 80)}`;
    if (!force && lastSavedReadSigRef.current === sig) return;
    lastSavedReadSigRef.current = sig;

    onUpdateBook({
      ...currentBook,
      lastRead: {
        chapterId: ch.id,
        topicId: tp.id,
        cIdx: safeC,
        tIdx: safeT,
        chapterTitle: ch.title || '',
        topicTitle: tp.title || '',
        label: extractShortSectionLabel(tp.title),
        scrollY: nextScrollY,
        updatedAt: Date.now()
      }
    });
  };

  useEffect(() => {
    if (!book?.id) return undefined;
    const handleScroll = () => {
      if (isRestoringScrollRef.current) return;
      if (document.body.classList.contains('classroom-theater-open')) return;
      if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
      scrollSaveTimerRef.current = setTimeout(() => {
        persistLastRead(chapterIndex, topicIndex, window.scrollY);
      }, 800);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
    };
  }, [book?.id, chapterIndex, topicIndex]);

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
  const currentTutorThread = (Array.isArray(activeTopic?.tutorHistory) && activeTopic.tutorHistory.length > 0)
    ? activeTopic.tutorHistory
    : (tutorThreadByTopic[activeTopic?.id] || []);

  useClips(activeTopic,prefs.mode);
  const hasRichLesson = Boolean(
    activeTopic?.definition || activeTopic?.plainIntuition || activeTopic?.workedExample || activeTopic?.quickCheck
  );
  const isExplainingCurrent =
    (Array.isArray(explainingTopicIds) && explainingTopicIds.includes(activeTopic?.id)) ||
    explainingTopicId === activeTopic?.id;

  useEffect(() => {
    setSelection(null);
    setQuotedSelection('');
    setScene(null);
    setOpenMaicTargetScene(null);
    setShowExampleAnalysis(false);
    setSelectedQuizOption(null);
    setTutorQuestion('');
    if (touchSelectTimerRef.current) {
      clearTimeout(touchSelectTimerRef.current);
      touchSelectTimerRef.current = null;
    }
    setRecitePeek(false);
    setNotesViewMode((activeTopic?.notes || '').trim() ? 'preview' : 'edit');
  }, [activeTopic?.id]);

  // 若当前小节只有精简大纲条目且平台已配置 AI 模型，自动补全完整讲义；多小节切换时支持并发生成不阻塞
  useEffect(() => {
    if (!book || !activeTopic?.id || !onAiExplainTopic) return;
    const isBusyHere =
      (Array.isArray(explainingTopicIds) && explainingTopicIds.includes(activeTopic.id)) ||
      explainingTopicId === activeTopic.id;
    if (hasRichLesson || !modelConfig?.hasApiKey || isBusyHere) return;
    if (autoHydratedIdsRef.current.has(activeTopic.id)) return;
    autoHydratedIdsRef.current.add(activeTopic.id);
    Promise.resolve(onAiExplainTopic(book, safeChapterIndex, activeTopic, { silent: true }))
      .then((res) => {
        if (res && res.ok === false) {
          setExplainErrorByTopic((prev) => ({
            ...prev,
            [activeTopic.id]: res.error || '本节讲义补全未能成功'
          }));
        } else {
          setExplainErrorByTopic((prev) => {
            if (!prev[activeTopic.id]) return prev;
            const next = { ...prev };
            delete next[activeTopic.id];
            return next;
          });
        }
      });
  }, [book, activeTopic, hasRichLesson, modelConfig?.hasApiKey, explainingTopicId, explainingTopicIds, safeChapterIndex, onAiExplainTopic]);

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

  // 当前小节就绪后，后台静默预加载下一节空白节点，连续学习翻页无需干等
  useEffect(() => {
    if (!book || !hasRichLesson || isExplainingCurrent || !modelConfig?.hasApiKey || !onAiExplainTopic) return;
    const nextTopic = nextLesson?.topic;
    if (!nextTopic?.id) return;
    const nextHasRich = Boolean(nextTopic.definition || nextTopic.plainIntuition || nextTopic.workedExample || nextTopic.quickCheck);
    const nextBusy =
      (Array.isArray(explainingTopicIds) && explainingTopicIds.includes(nextTopic.id)) ||
      explainingTopicId === nextTopic.id;
    if (nextHasRich || nextBusy || autoHydratedIdsRef.current.has(nextTopic.id)) return;

    const timer = window.setTimeout(() => {
      autoHydratedIdsRef.current.add(nextTopic.id);
      Promise.resolve(onAiExplainTopic(book, nextLesson.cIdx, nextTopic, { silent: true })).catch(() => {});
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [book, hasRichLesson, isExplainingCurrent, modelConfig?.hasApiKey, nextLesson, explainingTopicId, explainingTopicIds, onAiExplainTopic]);

  const resolvedBookmark = useMemo(
    () => resolveBookMarker(chapters, book?.bookmark),
    [chapters, book?.bookmark]
  );
  const isCurrentBookmarked = Boolean(
    resolvedBookmark &&
    resolvedBookmark.cIdx === safeChapterIndex &&
    resolvedBookmark.tIdx === safeTopicIndex
  );

  const navigateToLesson = (cIdx, tIdx, { targetScrollY = 0 } = {}) => {
    const isForward = cIdx > safeChapterIndex || (cIdx === safeChapterIndex && tIdx >= safeTopicIndex);
    playCardFlipSound();
    setFlipDirection(isForward ? 1 : -1);
    setChapterIndex(cIdx);
    setTopicIndex(tIdx);
    persistLastRead(cIdx, tIdx, targetScrollY, { force: true });
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsOutlineOpen(false);
    }
    if (targetScrollY > 40) {
      isRestoringScrollRef.current = true;
      window.setTimeout(() => {
        window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
        window.setTimeout(() => {
          isRestoringScrollRef.current = false;
        }, 400);
      }, 220);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleToggleBookmark = () => {
    if (!onUpdateBook || !activeTopic) return;
    const currentBook = bookRef.current || book;
    if (isCurrentBookmarked) {
      playPaperSlideSound();
      onUpdateBook({ ...currentBook, bookmark: null });
      showAppToast({ type: 'info', title: '已取下本书书签', duration: 2200 });
      return;
    }
    const scrollY = Math.max(0, Math.round(typeof window !== 'undefined' ? window.scrollY : 0));
    const nextBookmark = {
      chapterId: activeChapter?.id || '',
      topicId: activeTopic?.id || '',
      cIdx: safeChapterIndex,
      tIdx: safeTopicIndex,
      chapterTitle: activeChapter?.title || '',
      topicTitle: activeTopic?.title || '',
      label: extractShortSectionLabel(activeTopic?.title),
      scrollY,
      savedAt: new Date().toISOString()
    };
    playStampSound(1.06);
    onUpdateBook({ ...currentBook, bookmark: nextBookmark });
    showAppToast({
      type: 'success',
      title: `已夹书签：${activeTopic.title}`,
      message: '下次可随时从顶部或书架跳回此处。',
      duration: 2600
    });
  };

  const handleJumpToBookmark = () => {
    if (!resolvedBookmark) return;
    navigateToLesson(resolvedBookmark.cIdx, resolvedBookmark.tIdx, {
      targetScrollY: resolvedBookmark.scrollY
    });
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if(document.querySelector('dialog[open]')) return;
      if(e.key==='Escape'){
        if(selection)setSelection(null);
        else if(focus){setFocus(false);setIsOutlineOpen(savedOutline.current.focus)}
        return;
      }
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
      topics.forEach((t) => {
        const m = getTopicMastery(t);
        if (m === 'mastered') acc.completedTopics += 1;
        else if (m === 'fuzzy') acc.fuzzyTopics += 1;
        else if (m === 'hard') acc.hardTopics += 1;
      });
      return acc;
    },
    { totalTopics: 0, completedTopics: 0, fuzzyTopics: 0, hardTopics: 0 }
  );

  const allChapterTags = useMemo(() => {
    const tagSet = new Set();
    chapters.forEach((ch) => {
      if (Array.isArray(ch.tags)) {
        ch.tags.forEach((t) => {
          const clean = String(t || '').trim();
          if (clean) tagSet.add(clean);
        });
      }
    });
    return Array.from(tagSet);
  }, [chapters]);

  const progressPercent = bookStats.totalTopics > 0
    ? Math.round((bookStats.completedTopics / bookStats.totalTopics) * 100)
    : 0;

  const handleSetTopicMastery = (level) => {
    if (!onUpdateBook || !activeTopic) return;
    const current = getTopicMastery(activeTopic);
    const nextMastery = current === level ? 'none' : level;
    const nextChapters = chapters.map((ch, idx) => {
      if (idx !== safeChapterIndex) return ch;
      return {
        ...ch,
        topics: (ch.topics || []).map((tp) =>
          tp.id === activeTopic.id
            ? { ...tp, mastery: nextMastery, completed: nextMastery === 'mastered' }
            : tp
        )
      };
    });
    playStampSound(nextMastery === 'mastered' ? 1.1 : 0.96);
    onUpdateBook({ ...book, chapters: nextChapters });
  };

  const handleAddChapterTag = (rawTag, targetChapterIdx = safeChapterIndex) => {
    const cleanTag = String(rawTag || '').trim().replace(/^#+/, '').slice(0, 16);
    if (!cleanTag || !onUpdateBook) return;
    const nextChapters = chapters.map((ch, idx) => {
      if (idx !== targetChapterIdx) return ch;
      const existing = Array.isArray(ch.tags) ? ch.tags : [];
      if (existing.includes(cleanTag)) return ch;
      return { ...ch, tags: [...existing, cleanTag] };
    });
    playPaperSlideSound();
    onUpdateBook({ ...book, chapters: nextChapters });
    setChapterTagInput('');
  };

  const handleRemoveChapterTag = (tagToRemove, targetChapterIdx = safeChapterIndex) => {
    if (!onUpdateBook) return;
    const nextChapters = chapters.map((ch, idx) => {
      if (idx !== targetChapterIdx) return ch;
      const existing = Array.isArray(ch.tags) ? ch.tags : [];
      return { ...ch, tags: existing.filter((t) => t !== tagToRemove) };
    });
    onUpdateBook({ ...book, chapters: nextChapters });
  };

  const handleTopicNotesChange = (notesValue) => {
    if (!onUpdateBook || !activeTopic) return;
    setNotesSaveState('saving');
    if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current);
    notesSaveTimerRef.current = setTimeout(() => {
      setNotesSaveState('saved');
    }, 360);

    onPatchTopic(book.id,safeChapterIndex,activeTopic.id,()=>({notes:notesValue}));
  };

  useEffect(() => {
    return () => {
      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current);
    };
  }, []);

  // 提取当前小节最具代表性的完整公式或核心句作为一键引用兜底
  const getTopicQuickQuote = () => {
    const rawDef = cleanText(activeTopic?.definition || activeTopic?.keyPoints || activeTopic?.focusPoint || '');
    const mathTokens = rawDef.match(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g) || [];
    const substantiveFormula = mathTokens.find((tok) => tok.replace(/\$/g, '').trim().length >= 6);
    if (substantiveFormula) {
      return `${activeTopic.title} 核心表达：${substantiveFormula}`;
    }
    return rawDef.slice(0, 88) + (rawDef.length > 88 ? '…' : '');
  };

  // 监听正文选区，若在学习区划词且非输入框，捕获为动态上下文引用
  const patch=fn=>onPatchTopic(book.id,safeChapterIndex,activeTopic.id,fn);
  const record=result=>patch(t=>addResult(t,result));
  const handleArticleSelection = () => {
    const sel=window.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) return;
    const range=sel.getRangeAt(0);
    const root=document.querySelector('.lesson-body');
    if(!root?.contains(range.commonAncestorContainer))return;
    const part=range.cloneContents();
    part.querySelectorAll('.katex').forEach(el=>el.replaceWith('$'+(el.querySelector('annotation')?.textContent||'')+'$'));
    const text=part.textContent.trim();
    if(text && text.length<=800){
      const prefix=range.cloneRange();
      prefix.selectNodeContents(root);
      prefix.setEnd(range.startContainer,range.startOffset);
      setSelection({text,raw:range.toString(),offset:prefix.toString().length});
    }
  };
  const sceneKind=openMaicScenesData?.scenes?.find(s=>s.id===scene?.id)?.type;
  const sceneSection=sceneKind==='quiz'||/测验|练习|测试|自测|随堂互动/.test(scene?.title)?'练习':/例题|应用|实战/.test(scene?.title)?'例题':/推导|证明|演示/.test(scene?.title)?'推导':'定义';
  const jumpSection=name=>{
    setMobileBookTab('reading');
    if(prefs.mode==='速览')change({mode:'标准'});
    requestAnimationFrame(()=>{
      const root=document.querySelector('.lesson-body');
      (root?.querySelector('[data-part="'+name+'"]')||root)?.scrollIntoView({block:'start',behavior:'smooth'});
    });
  };
  const sceneDigests = useMemo(
    () =>
      (Array.isArray(openMaicScenesData?.scenes) ? openMaicScenesData.scenes : []).map((raw, idx) => ({
        raw,
        digest: extractSceneDigest(raw, idx)
      })),
    [openMaicScenesData?.scenes]
  );

  const formatShortPrereqLabel = (raw) => {
    const cleaned = String(raw || '')
      .replace(/（[^）]*）|\([^)]*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length <= 16) return cleaned || String(raw || '').trim();
    return `${cleaned.slice(0, 15)}…`;
  };

  const buildVideoContextSummary = (currentId) => {
    if (!sceneDigests.length) return '';
    return sceneDigests.filter(({digest})=>!currentId || digest.id===currentId)
      .map(({ digest }) => {
        const parts = [`第${digest.order}幕《${digest.title}》（${digest.typeLabel}）`];
        if (digest.boardPoints.length > 0) {
          parts.push(`板书：${digest.boardPoints.slice(0, 5).join('；')}`);
        }
        if (digest.formulas.length > 0) {
          parts.push(`公式：${digest.formulas.slice(0, 2).join(' | ')}`);
        }
        if (digest.questions.length > 0) {
          parts.push(
            `测验：${digest.questions
              .slice(0, 2)
              .map((q) => `${q.stem.slice(0, 60)}（答案:${q.answer.join(',')}）`)
              .join('；')}`
          );
        }
        if (digest.speeches.length > 0) {
          parts.push(`讲解要点：${digest.speeches[0].text.slice(0, 90)}`);
        }
        return parts.join('\n  ');
      })
      .join('\n');
  };

  const isVideoAlignedCurrent = Boolean(
    activeTopic?.videoAlignedClassroomId &&
      openMaicScenesData?.classroomId &&
      activeTopic.videoAlignedClassroomId === openMaicScenesData.classroomId
  );

  const preview=drafts[activeTopic?.id];
  const setDraft=value=>setDrafts(prev=>({...prev,[activeTopic.id]:value}));
  const generate=async(scope='整节',old)=>{
    if(old){setDraft({scope,data:old,old:true});return}
    if (!onAiExplainTopic || !activeTopic || isExplainingCurrent) return;
    setExplainErrorByTopic((prev) => {
      const next = { ...prev };
      delete next[activeTopic.id];
      return next;
    });
    const videoContext=buildVideoContextSummary();
    const res=await onAiExplainTopic(book,safeChapterIndex,activeTopic,{
      preview:true,scope,context:JSON.stringify(snapshot(activeTopic)),videoContext
    });
    if (res && res.ok === false) {
      setExplainErrorByTopic((prev) => ({
        ...prev,
        [activeTopic.id]: res.error || '讲义生成失败，请重试'
      }));
      showAppToast({ type: 'warning', title: '讲义生成未完成', message: res.error || '请稍后重试' });
      return;
    }
    if(res?.ok && (scope==='整节'||scope==='练习') && res.data.practice?.length!==3){
      const msg = '未收到完整分层练习（需 3 道不同题目），请重试。';
      setExplainErrorByTopic((prev) => ({ ...prev, [activeTopic.id]: msg }));
      showAppToast({type:'warning',title:'未收到分层练习',message:'请确认 ExamCraft 后端已加载新版讲义接口。'});
      return;
    }
    if(res?.ok)setDraft({scope,data:{...res.data,videoAlignedClassroomId:videoContext?openMaicScenesData.classroomId:''}});
  };
  const handleRegenerateTopicAligned=()=>generate();
  const adopt=()=>{
    patch(t=>revise(t,preview.data,preview.scope));
    if(preview.scope==='整节'||preview.scope==='练习') {
      setSelectedQuizOption(null);
      setSavedQuickCheckIds(prev=>({...prev,[activeTopic.id]:false}));
    }
    setDraft(null);
  };

  const handleJumpToOpenMaicScene = (sceneId, title) => {
    if (!sceneId) return;
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileBookTab('video');
      setRightPanel(null);
    }
    setOpenMaicTargetScene({ topicId:activeTopic.id, sceneId, nonce: Date.now() });
    showAppToast({
      type: 'info',
      title: '已切换课堂画面',
      message: title ? `正在跳转至「${title}」` : '已跳转至对应幕次。'
    });
  };

  const handleExcerptSceneToNotes = (raw, digest, idx) => {
    const md = formatSingleSceneToMarkdown(raw, idx);
    const currentText = (activeTopic?.notes || '').trim();
    const block = `> 出处：第 ${digest.order} 幕《${digest.title}》\n\n${md}`;
    handleTopicNotesChange(currentText ? `${currentText}\n\n---\n\n${block}` : block);
    setExcerptedSceneIds((prev) => ({ ...prev, [digest.id]: true }));
    showAppToast({
      type: 'success',
      title: '已摘录至我的笔记',
      message: `第 ${digest.order} 幕《${digest.title}》已加入「我的笔记」。`
    });
    window.setTimeout(() => {
      setExcerptedSceneIds((prev) => {
        if (!prev[digest.id]) return prev;
        const next = { ...prev };
        delete next[digest.id];
        return next;
      });
    }, 2000);
  };

  const handleWriteAllScenesToNotes = () => {
    const scenes = Array.isArray(openMaicScenesData?.scenes) ? openMaicScenesData.scenes : [];
    if (scenes.length === 0) return;
    const md = formatScenesToMarkdown(activeTopic?.title, { scenes });
    const currentText = (activeTopic?.notes || '').trim();
    handleTopicNotesChange(currentText ? `${currentText}\n\n---\n\n${md}` : md);
    setNotesSubTab('mine');
    setNotesViewMode('preview');
    showAppToast({
      type: 'success',
      title: '已写入完整课堂讲稿与板书',
      message: `共整合 ${scenes.length} 幕要点、公式与测验解析。`
    });
  };

  const toggleSpeechExpanded = (sceneId) => {
    setExpandedSpeechSceneIds((prev) => ({ ...prev, [sceneId]: !prev[sceneId] }));
  };

  // 向笔记光标处插入 Markdown / 公式 / 引用片段
  const insertSnippetToNotes = (snippet, wrapSelection = false) => {
    const currentText = activeTopic?.notes || '';
    const el = notesTextareaRef.current;
    if (!el) {
      handleTopicNotesChange(currentText ? `${currentText}\n${snippet}` : snippet);
      return;
    }
    const start = el.selectionStart ?? currentText.length;
    const end = el.selectionEnd ?? currentText.length;
    const selected = currentText.slice(start, end);
    let insertion = snippet;
    let cursorOffset = snippet.length;
    if (wrapSelection) {
      const token = snippet;
      const inner = selected || (token === '**' ? '重点内容' : 'x');
      insertion = `${token}${inner}${token}`;
      cursorOffset = token.length + inner.length;
    }
    const nextText = `${currentText.slice(0, start)}${insertion}${currentText.slice(end)}`;
    handleTopicNotesChange(nextText);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + (wrapSelection && !selected ? snippet.length : cursorOffset);
      el.setSelectionRange(pos, pos);
    });
  };

  const exportContent=[activeTopic?.notes,...(activeTopic?.clips||[]).map(a=>'> '+a.text+'\n\n'+a.note)].filter(Boolean).join('\n\n');
  const handleExportNotesMarkdown = () => {
    const content = exportContent;
    const md = `# ${book.title} - ${activeTopic?.title || '课堂笔记'}\n\n${content}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.title}-${activeTopic?.title || '笔记'}.md`.replace(/[\\/:*?"<>|]/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePolishNotes = async () => {
    const draft = (activeTopic?.notes || '').trim();
    if (!draft || !onAiAskTutor || isPolishingNotes) return;
    setIsPolishingNotes(true);
    try {
      const polished = await onAiAskTutor({
        book,
        chapter: activeChapter,
        topic: activeTopic,
        question: `请将下面这份「${activeTopic.title}」的课堂笔记碎片整理并润色为结构清晰的 Markdown 笔记（保留数学公式规范使用 $...$ / $$...$$，不要闲聊，直接输出整理后的笔记正文）：\n\n${draft}`,
        history: []
      });
      if (polished && polished.trim()) {
        handleTopicNotesChange(polished.trim());
        setNotesViewMode('preview');
      }
    } finally {
      setIsPolishingNotes(false);
    }
  };

  const handleGenerateAiNotes = async (customInstruction = null, overrideScope = null) => {
    const promptText = String(customInstruction ?? aiNoteInstruction).trim();
    if (!promptText || !onAiGenerateNotes || isGeneratingAiNotes) return;
    const effectiveScope = overrideScope || aiNoteScope;
    setIsGeneratingAiNotes(true);
    setAiNotesError('');
    try {
      const generatedMd = await onAiGenerateNotes({
        book,
        chapter: activeChapter,
        topic: activeTopic,
        instruction: promptText,
        scope: effectiveScope
      });
      if (generatedMd && generatedMd.trim()) {
        const currentNotes = (activeTopic?.notes || '').trim();
        const nextNotes = currentNotes
          ? `${currentNotes}\n\n---\n\n${generatedMd.trim()}`
          : generatedMd.trim();
        handleTopicNotesChange(nextNotes);
        setNotesViewMode('preview');
        if (!customInstruction) setAiNoteInstruction('');
        playCardFlipSound();
      }
    } catch (err) {
      setAiNotesError(err.message || 'AI 生成笔记失败，请重试');
    } finally {
      setIsGeneratingAiNotes(false);
    }
  };

  const persistTopicTutorHistory = (targetChapterIdx, targetTopicId, messagesList) => {
    if (!onUpdateBook || !book) return;
    onPatchTopic(book.id,targetChapterIdx,targetTopicId,()=>({tutorHistory:messagesList}));
  };

  const topicQuizzes = Array.isArray(activeTopic?.quizzes) ? activeTopic.quizzes : [];
  const chapterQuizzes = Array.isArray(activeChapter?.quizzes) ? activeChapter.quizzes : [];
  const bookExams = Array.isArray(book?.exams) ? book.exams : [];
  const totalBookQuizzesCount = useMemo(() => {
    let count = Array.isArray(book?.exams) ? book.exams.length : 0;
    chapters.forEach((ch) => {
      if (Array.isArray(ch.quizzes)) count += ch.quizzes.length;
      (ch.topics || []).forEach((tp) => {
        if (Array.isArray(tp.quizzes)) count += tp.quizzes.length;
      });
    });
    return count;
  }, [book?.exams, chapters]);

  const handleDeleteBookQuiz = (quizId) => {
    if (!quizId || !onUpdateBook || !book) return;
    const nextExams = bookExams.filter((q) => q.id !== quizId);
    const nextChapters = chapters.map((ch) => ({
      ...ch,
      quizzes: (Array.isArray(ch.quizzes) ? ch.quizzes : []).filter((q) => q.id !== quizId),
      topics: (Array.isArray(ch.topics) ? ch.topics : []).map((tp) => ({
        ...tp,
        quizzes: (Array.isArray(tp.quizzes) ? tp.quizzes : []).filter((q) => q.id !== quizId)
      }))
    }));
    playPaperSlideSound();
    onUpdateBook({ ...book, exams: nextExams, chapters: nextChapters });
  };

  const renderBookQuizCard = (qz, badgeLabel, badgeClass, startLabel = '作答', retakeLabel = '重做') => (
    <div key={qz.id} className="rounded-lg bg-white dark:bg-slate-800/80 border border-amber-900/12 dark:border-slate-700 p-2.5 space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">{qz.title}</div>
          <div className="text-[10.5px] font-mono text-slate-500 mt-0.5">
            {qz.questionCount} 题 · {qz.totalScore} 分 · {qz.duration} 分钟
            {qz.lastScore != null ? ` · 上次 ${qz.lastScore} 分` : ' · 未作答'}
          </div>
        </div>
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${badgeClass}`}>
          {badgeLabel}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-amber-900/8 dark:border-slate-700/70">
        <button type="button" onClick={() => onTakeExistingQuiz?.(qz)} className="px-2 py-0.5 rounded bg-primary text-white text-[11px] font-medium hover:bg-primary-hover cursor-pointer">
          {qz.attemptCount > 0 ? retakeLabel : startLabel}
        </button>
        {qz.latestSubmissionId && (
          <button type="button" onClick={() => onViewQuizReport?.(qz.latestSubmissionId)} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-[11px] text-slate-700 dark:text-slate-200 hover:text-primary cursor-pointer">
            报告
          </button>
        )}
        <button
          type="button"
          onClick={() => onCopyQuizToLibrary?.(qz)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] cursor-pointer ${
            qz.copiedToLibraryPaperId
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'bg-amber-950/[0.05] text-slate-600 dark:bg-slate-700 dark:text-slate-200 hover:text-primary'
          }`}
        >
          <span className="material-symbols-outlined text-[12px]">{qz.copiedToLibraryPaperId ? 'check' : 'content_copy'}</span>
          <span>{qz.copiedToLibraryPaperId ? '已复制到试卷库' : '复制到试卷库'}</span>
        </button>
        <button type="button" onClick={() => handleDeleteBookQuiz(qz.id)} className="ml-auto text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer" title="移除">
          <span className="material-symbols-outlined text-[14px]">delete_outline</span>
        </button>
      </div>
    </div>
  );

  const triggerChapterQuiz = (targetChapterIdx = safeChapterIndex) => {
    const ch = chapters[targetChapterIdx] || activeChapter;
    const chTopics = Array.isArray(ch?.topics) ? ch.topics : [];
    const weakTopics = chTopics.filter((tp) => {
      const m = getTopicMastery(tp);
      return m === 'hard' || m === 'fuzzy';
    });
    onStartDrill?.({
      book,
      chapter: ch,
      topics: weakTopics.length > 0 ? weakTopics : chTopics,
      mode: 'chapter'
    });
  };

  const triggerBookExam = (examScope = 'midterm') => {
    const splitIdx = Math.max(1, Math.ceil(chapters.length / 2));
    const selectedChapters = examScope === 'midterm' ? chapters.slice(0, splitIdx) : chapters;
    const pickedTopics = [];
    selectedChapters.forEach((ch) => {
      (ch.topics || []).slice(0, 2).forEach((tp) => {
        pickedTopics.push({ ...tp, chapterTitle: ch.title });
      });
    });
    onStartDrill?.({
      book,
      chapter: null,
      topics: pickedTopics.slice(0, 16),
      mode: examScope
    });
  };

  const handleClearTutorThread = () => {
    if (!activeTopic?.id) return;
    setTutorThreadByTopic((prev) => ({ ...prev, [activeTopic.id]: [] }));
    persistTopicTutorHistory(safeChapterIndex, activeTopic.id, []);
  };

  const handleSaveTutorAnswerToNotes = (answerContent) => {
    const clean = String(answerContent || '').trim();
    if (!clean || !activeTopic) return;
    const snippet = `> **AI 助教答疑（${activeTopic.title}）**：\n${clean}`;
    const existing = String(activeTopic.notes || '').trim();
    const nextNotes = existing ? `${existing}\n\n${snippet}` : snippet;
    handleTopicNotesChange(nextNotes);
    playPaperSlideSound();
    showAppToast({
      type: 'success',
      title: '已摘录进课堂笔记',
      message: `助教回复已保存至「${activeTopic.title}」笔记中。`
    });
  };

  const handleSaveQuickCheckToMistakeBook = (extra) => {
    const custom=typeof extra?.question==='string';
    const qc=custom?extra:activeTopic?.quickCheck;
    const picked=custom?extra.picked??null:selectedQuizOption;
    if (!qc || !activeTopic) return;
    const pickedText = picked !== null ? qc.options?.[picked] : '';
    const correctLabel = String.fromCharCode(65 + (Number(qc.answerIndex) || 0));
    const pickedLabel = picked !== null ? String.fromCharCode(65 + picked) : '未填写';
    const isWrong = custom || picked !== null && picked !== qc.answerIndex;
    const qSig = custom ? Array.from(String(qc.question || '')).reduce((h, ch) => ((h * 31 + ch.charCodeAt(0)) | 0), 0).toString(36) : '';
    const itemId = custom ? `course-pr-${book.id}-${activeTopic.id}-${qSig}` : `course-qc-${activeTopic.id}`;

    try {
      const raw = localStorage.getItem('examcraft_notebook_data');
      const existingData = raw ? JSON.parse(raw) : {};
      const collections = Array.isArray(existingData.collections) && existingData.collections.length > 0
        ? existingData.collections
        : [{
            id: 'col-default',
            title: '默认错题集',
            active: true,
            code: 'COL-DEFAULT',
            updated: '刚刚',
            priority: '通用复习',
            desc: '收录您复盘时保存的错题与精选题。',
            icon: 'folder_open'
          }];
      const targetColId = collections[0].id;
      const itemPayload = {
        id: itemId,
        collectionId: targetColId,
        num: `自习室 · ${activeTopic.title}`,
        type: qc.options?.length?'单选题':'课堂练习',
        score: 5,
        title: String(qc.question || activeTopic.title).slice(0, 80),
        formula: '',
        fullPrompt: qc.question,
        options: Array.isArray(qc.options) ? qc.options : [],
        source: `《${book.title}》· ${activeChapter.title}`,
        isCorrect: !isWrong,
        gradingStatus: isWrong ? 'incorrect' : 'correct',
        myDeduction: isWrong ? '-5分' : '+0分 (主动收录巩固)',
        errorReason: qc.explanation || '请结合核心定义与边界条件复核。',
        weakPoint: activeTopic.title,
        userWrongAnswer: qc.response || (picked !== null ? `${pickedLabel}. ${pickedText || ''}` : '未填写'),
        standardAnswer: qc.solution || `${correctLabel}. ${qc.options?.[qc.answerIndex] || ''}`,
        aiInsight: qc.explanation || activeTopic.commonPitfall || '',
        analysis: qc.explanation || ''
      };
      const items = Array.isArray(existingData.items) ? existingData.items : [];
      const nextItems = [itemPayload, ...items.filter((i) => i && i.id !== itemId)];
      const nextPayload = { collections, items: nextItems };
      localStorage.setItem('examcraft_notebook_data', JSON.stringify(nextPayload));
      window.dispatchEvent(new CustomEvent('examcraft-notebook-updated', { detail: nextPayload }));
      useNotebookStore.getState().saveNotebook(nextPayload).catch(() => {});
      if(!custom)setSavedQuickCheckIds((prev) => ({ ...prev, [activeTopic.id]: true }));
      playStampSound(1.0);
      showAppToast({
        type: 'success',
        title: '已收入错题手账',
        message: `该随堂检验题已加入「${collections[0].title}」，可在艾宾浩斯卡片中复习。`
      });
    } catch (err) {
      showAppToast({
        type: 'warning',
        title: '收录失败',
        message: err.message || '请稍后重试'
      });
    }
  };

  const handleAskTutor = async (customPrompt = null) => {
    const rawQ = (customPrompt || tutorQuestion).trim();
    if (!rawQ || !onAiAskTutor || isTutorThinking) return;
    const q = quotedSelection && !customPrompt
      ? `【引用片段】${quotedSelection}\n\n我的问题：${rawQ}`
      : rawQ;
    setRightPanel('tutor');
    setShowCommandMenu(false);
    if (!customPrompt) {
      setTutorQuestion('');
      setQuotedSelection('');
    }

    const topicId = activeTopic.id;
    const targetChapterIdx = safeChapterIndex;
    const prevMsgs = currentTutorThread;
    const nextMsgs = [...prevMsgs, { role: 'user', content: q }];
    setTutorThreadByTopic((prev) => ({ ...prev, [topicId]: nextMsgs }));
    persistTopicTutorHistory(targetChapterIdx, topicId, nextMsgs);
    setIsTutorThinking(true);

    try {
      const answer = await onAiAskTutor({
        book,
        chapter: activeChapter,
        topic: activeTopic,
        question: scene ? '正在学习课堂「'+scene.title+'」\n'+buildVideoContextSummary(scene.id).slice(0,1400)+'\n提问：'+q : q,
        history: prevMsgs
      });
      const completedMsgs = [...nextMsgs, { role: 'assistant', content: answer }];
      setTutorThreadByTopic((prev) => ({
        ...prev,
        [topicId]: completedMsgs
      }));
      persistTopicTutorHistory(targetChapterIdx, topicId, completedMsgs);
    } catch (err) {
      const failedMsgs = [...nextMsgs, { role: 'assistant', content: `暂时无法回复：${err.message}` }];
      setTutorThreadByTopic((prev) => ({
        ...prev,
        [topicId]: failedMsgs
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
      className={'w-full flex-1 flex flex-col study-desk-surface '+(focus?'reader-focus':'')}
    >
      {/* Slim Tactile Book Toolbar + Mobile (< lg) Segmented Switch inside one sticky wrapper so heights never drift */}
      <div className="sticky top-14 z-20 border-b border-amber-900/12 dark:border-slate-800 bg-[#f6f2e8]/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="px-3 sm:px-6 py-2 min-h-[46px] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              persistLastRead(safeChapterIndex, safeTopicIndex, window.scrollY, { force: true });
              playPaperSlideSound();
              onBack?.();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 hover:bg-amber-900/8 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">arrow_back</span>
            <span>书架</span>
          </button>

          <button
            type="button"
            onClick={() => setIsOutlineOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isOutlineOpen
                ? 'bg-amber-900/10 text-slate-900 dark:bg-primary/20 dark:text-indigo-200'
                : 'text-slate-600 dark:text-slate-300 hover:bg-amber-900/8 dark:hover:bg-slate-800'
            }`}
            title={isOutlineOpen ? '收起左侧目录' : '展开左侧目录'}
          >
            <span className="material-symbols-outlined text-[15px]">
              {isOutlineOpen ? 'left_panel_close' : 'left_panel_open'}
            </span>
            <span className="hidden sm:inline">{isOutlineOpen ? '目录' : '展开目录'}</span>
          </button>

          <span className="text-amber-900/20 dark:text-slate-700 text-xs" aria-hidden="true">|</span>

          <div className="flex items-center gap-1.5 min-w-0 text-xs">
            <span className={`px-1.5 py-0.5 rounded font-bold font-label-mono shrink-0 border ${badgeStyle}`}>
              {book.subject}
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[120px] sm:max-w-xs">
              《{book.title}》
            </span>
            <span className="hidden xl:inline text-amber-900/25 dark:text-slate-700">·</span>
            <span className="hidden xl:inline text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
              {textbookLabel}
            </span>
          </div>
        </div>

        {/* Right Classroom Tools: Progress + Unified Segmented Companions + Subtle Refresh */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div
            className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/75 dark:bg-slate-900 border border-amber-900/10 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400"
            title={`本册掌握进度：${bookStats.completedTopics}/${bookStats.totalTopics}`}
          >
            <span>{bookStats.completedTopics}/{bookStats.totalTopics}</span>
            <div className="w-12 h-1.5 rounded-full bg-amber-900/10 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-amber-950/[0.05] dark:bg-slate-900 border border-amber-900/10 dark:border-slate-800">
            <button
              type="button"
              onClick={() => toggleRightPanel('tutor')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                rightPanel === 'tutor'
                  ? 'bg-white dark:bg-slate-800 text-primary shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">forum</span>
              <span className="hidden sm:inline">AI 助教</span>
              <span className="sm:hidden">助教</span>
            </button>

            <button
              type="button"
              onClick={() => toggleRightPanel('notes')}
              className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                rightPanel === 'notes'
                  ? 'bg-white dark:bg-slate-800 text-primary shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">edit_note</span>
              <span className="hidden sm:inline">课堂笔记</span>
              <span className="sm:hidden">笔记</span>
              {hasNotes && rightPanel !== 'notes' && (
                <span className="w-1.5 h-1.5 rounded-full bg-primary" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => toggleRightPanel('quizzes')}
              className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                rightPanel === 'quizzes'
                  ? 'bg-white dark:bg-slate-800 text-primary shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="管理挂载在本书中的节测、章测、期中与期末试卷（不混入标准试卷库）"
            >
              <span className="material-symbols-outlined text-[15px]">assignment</span>
              <span className="hidden sm:inline">随书测验</span>
              <span className="sm:hidden">测验</span>
              {totalBookQuizzesCount > 0 && (
                <span className="px-1 py-0.2 rounded-full bg-primary/12 text-primary font-mono text-[10px] font-bold">
                  {totalBookQuizzesCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-0.5 pl-0.5">
            <button
              type="button"
              disabled={isExplainingCurrent}
              onClick={handleRegenerateTopicAligned}
              title="重新生成本节讲义"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-amber-900/8 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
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
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-amber-900/8 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
              aria-label="重新编排课程大纲"
            >
              <span className={`material-symbols-outlined text-[17px] block ${isAiGenerating ? 'animate-spin' : ''}`}>
                {isAiGenerating ? 'progress_activity' : 'account_tree'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile (< lg) Segmented Switch: 精讲正文 | 互动课堂 */}
      <div className="lg:hidden border-t border-amber-900/10 dark:border-slate-800 px-3 py-1.5">
        <div className="grid grid-cols-2 p-0.5 rounded-xl bg-amber-950/[0.06] dark:bg-slate-900 border border-amber-900/10 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setMobileBookTab('reading')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mobileBookTab === 'reading'
                ? 'bg-white dark:bg-slate-800 text-primary shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">menu_book</span>
            <span>精讲正文</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileBookTab('video')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mobileBookTab === 'video'
                ? 'bg-white dark:bg-slate-800 text-primary shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">play_circle</span>
            <span>互动课堂</span>
            {openMaicMeta?.classroomId && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      </div>

      {/* Three-Pane Online Classroom Body */}
      <div className="flex-1 flex flex-col lg:flex-row relative">
        {/* Left Spine Accent */}
        <div
          className={`hidden lg:block w-1.5 shrink-0 bg-gradient-to-b ${theme.coverClass} shadow-inner`}
          aria-hidden="true"
        />

        {/* PANE 1: Collapsible Left Chapter Outline Rail (Physical Book TOC Feel) */}
        {isOutlineOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
              onClick={() => setIsOutlineOpen(false)}
              aria-hidden="true"
            />
            <aside className="fixed inset-y-0 left-0 z-50 w-[82vw] max-w-[300px] shadow-2xl lg:shadow-none lg:static lg:w-[252px] xl:w-[268px] shrink-0 border-r border-amber-900/12 dark:border-slate-800 book-gutter-rail lg:sticky lg:top-[102px] lg:h-[calc(100vh-102px)] flex flex-col p-3.5 pt-4 lg:pt-3.5 overflow-y-auto">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-amber-900/10 dark:border-slate-800 lg:hidden">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                  《{book.title}》目录
                </span>
                <button
                  type="button"
                  onClick={() => setIsOutlineOpen(false)}
                  className="p-1 rounded-md text-slate-500 hover:bg-amber-900/10 dark:text-slate-400 dark:hover:bg-slate-800"
                  aria-label="关闭目录"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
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

            {(bookStats.hardTopics > 0 || bookStats.fuzzyTopics > 0 || allChapterTags.length > 0) && (
              <div className="flex flex-wrap items-center gap-1 pb-2 mb-2 border-b border-amber-900/10 dark:border-slate-800 text-[10px]">
                <button
                  type="button"
                  onClick={() => setOutlineFilter('all')}
                  className={`px-1.5 py-0.5 rounded font-medium transition-colors ${
                    outlineFilter === 'all'
                      ? 'bg-primary text-white'
                      : 'bg-white/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  全部
                </button>
                {bookStats.hardTopics > 0 && (
                  <button
                    type="button"
                    onClick={() => setOutlineFilter((prev) => (prev === 'hard' ? 'all' : 'hard'))}
                    className={`px-1.5 py-0.5 rounded font-medium transition-colors ${
                      outlineFilter === 'hard'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    疑难 {bookStats.hardTopics}
                  </button>
                )}
                {bookStats.fuzzyTopics > 0 && (
                  <button
                    type="button"
                    onClick={() => setOutlineFilter((prev) => (prev === 'fuzzy' ? 'all' : 'fuzzy'))}
                    className={`px-1.5 py-0.5 rounded font-medium transition-colors ${
                      outlineFilter === 'fuzzy'
                        ? 'bg-amber-500 text-white'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    略懂 {bookStats.fuzzyTopics}
                  </button>
                )}
                {allChapterTags.map((tag) => {
                  const filterKey = `tag:${tag}`;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setOutlineFilter((prev) => (prev === filterKey ? 'all' : filterKey))}
                      className={`px-1.5 py-0.5 rounded font-medium transition-colors ${
                        outlineFilter === filterKey
                          ? 'bg-primary text-white'
                          : 'bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-primary'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex-1 overflow-y-auto drawer-thin-scrollbar space-y-2 pr-0.5">
              {chapters.map((ch, cIdx) => {
                const isCurrentChap = cIdx === safeChapterIndex;
                const tList = Array.isArray(ch.topics) ? ch.topics : [];
                const chTags = Array.isArray(ch.tags) ? ch.tags : [];
                if (outlineFilter.startsWith('tag:') && !chTags.includes(outlineFilter.slice(4))) {
                  return null;
                }
                const visibleTopics = (outlineFilter === 'hard' || outlineFilter === 'fuzzy')
                  ? tList
                      .map((tp, originalIdx) => ({ tp, originalIdx }))
                      .filter(({ tp }) => getTopicMastery(tp) === outlineFilter)
                  : tList.map((tp, originalIdx) => ({ tp, originalIdx }));
                if ((outlineFilter === 'hard' || outlineFilter === 'fuzzy') && visibleTopics.length === 0) {
                  return null;
                }
                return (
                  <div key={ch.id || cIdx} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => navigateToLesson(cIdx, 0)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-start gap-2 cursor-pointer ${
                        isCurrentChap
                          ? 'bg-amber-900/[0.06] dark:bg-slate-800/80 font-bold text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-amber-900/[0.04] dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className={`font-mono text-[10px] mt-0.5 ${isCurrentChap ? 'text-primary font-bold' : 'text-slate-400'}`}>
                        {String(cIdx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="leading-snug block">{ch.title}</span>
                        {chTags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {chTags.map((tg) => (
                              <span
                                key={tg}
                                className="px-1.5 py-0.2 rounded bg-primary/10 text-primary text-[10px] font-medium"
                              >
                                #{tg}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="ml-3 pl-2.5 border-l border-amber-900/12 dark:border-slate-800 space-y-0.5">
                      {visibleTopics.map(({ tp, originalIdx: tIdx }) => {
                        const isCurrentLesson = isCurrentChap && tIdx === safeTopicIndex;
                        const mastery = getTopicMastery(tp);
                        return (
                          <button
                            key={tp.id || tIdx}
                            type="button"
                            onClick={() => navigateToLesson(cIdx, tIdx)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 transition-all cursor-pointer ${
                              isCurrentLesson
                                ? 'bg-[#fffdf8] dark:bg-slate-800 text-slate-950 dark:text-white font-semibold border border-amber-900/12 dark:border-slate-700 border-l-[3px] border-l-primary shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 hover:text-slate-900 dark:hover:bg-slate-800/60 dark:hover:text-slate-200 border border-transparent'
                            }`}
                          >
                            <span
                              title={
                                mastery === 'mastered'
                                  ? '已掌握'
                                  : mastery === 'fuzzy'
                                    ? '略懂'
                                    : mastery === 'hard'
                                      ? '疑难'
                                      : '未标记'
                              }
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                mastery === 'mastered'
                                  ? 'bg-emerald-500'
                                  : mastery === 'fuzzy'
                                    ? 'bg-amber-500'
                                    : mastery === 'hard'
                                      ? 'bg-rose-500'
                                      : isCurrentLesson
                                        ? 'bg-primary'
                                        : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <span className="truncate flex-1">{tp.title}</span>
                            {resolvedBookmark &&
                              resolvedBookmark.cIdx === cIdx &&
                              resolvedBookmark.tIdx === tIdx && (
                                <span
                                  className="material-symbols-outlined material-symbols-fill text-[13px] text-amber-600 dark:text-amber-400 shrink-0"
                                  title="此处夹有书签"
                                  aria-label="此处夹有书签"
                                >
                                  bookmark
                                </span>
                              )}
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
          </>
        )}

        {/* PANE 2: Open Hardcover Textbook Page on Warm Study Desk */}
        <main
          onMouseUp={handleArticleSelection}
          onKeyUp={handleArticleSelection}
          onTouchEnd={() => {
            if (touchSelectTimerRef.current) clearTimeout(touchSelectTimerRef.current);
            touchSelectTimerRef.current = setTimeout(() => {
              touchSelectTimerRef.current = null;
              handleArticleSelection();
            }, 140);
          }}
          onClick={e=>{
            if(e.target.closest('button'))return;
            const tex=e.target.closest('.lesson-body .katex')?.querySelector('annotation')?.textContent;
            if(tex && window.getSelection()?.isCollapsed)setSelection({tex,text:'$$'+tex+'$$'});
          }}
          className={`flex-1 min-w-0 overflow-x-hidden ${
            mobileBookTab === 'video'
              ? 'px-2 pt-2.5 pb-20 lg:px-10 lg:py-8 lg:pb-14'
              : 'px-3 sm:px-6 lg:px-10 py-4 sm:py-8 pb-24 lg:pb-14'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.article
              key={activeTopic?.id}
              initial={{ opacity: 0, x: flipDirection > 0 ? 14 : -14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: flipDirection > 0 ? -10 : 10 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              style={{maxWidth:wide?1360:prefs.width,'--reader-width':prefs.width+'px','--reader-size':prefs.size+'px','--reader-line':prefs.leading}}
              data-mode={prefs.mode} data-paper={prefs.paper}
              className={`reader-sheet mx-auto min-w-0 ${
                mobileBookTab === 'video'
                  ? 'lg:textbook-page-sheet lg:rounded-2xl lg:border lg:border-amber-900/12 lg:dark:border-slate-800 lg:px-12 lg:py-10 lg:space-y-9'
                  : 'textbook-page-sheet rounded-xl sm:rounded-2xl border border-amber-900/12 dark:border-slate-800 px-4 sm:px-10 lg:px-12 py-5 sm:py-10 space-y-6 sm:space-y-9'
              }`}
            >
              <LessonTools prefs={prefs} change={change} topic={activeTopic} book={book} chapter={activeChapter}
                preview={preview} generate={generate} adopt={adopt} close={()=>setDraft(null)} busy={isExplainingCurrent}
                focus={focus} toggleFocus={()=>{if(!focus)savedOutline.current.focus=isOutlineOpen;setFocus(!focus);setIsOutlineOpen(focus?savedOutline.current.focus:false);setRightPanel(null)}}
                navigate={navigateToLesson} jump={handleJumpToOpenMaicScene} save={handleSaveQuickCheckToMistakeBook} patch={patch}/>
              {selection&&<SelectionBar key={selection.text} selection={selection} close={()=>setSelection(null)}
                ask={q=>{if(q)handleAskTutor(q);else{setQuotedSelection(selection.text);setSelection(null);setRightPanel('tutor')}}}
                annotate={note=>patch(t=>({clips:[...(t.clips||[]),{...selection,note}]}))}
                notes={()=>{insertSnippetToNotes('\n> '+selection.text+'\n');setRightPanel('notes');setNotesSubTab('mine')}}/>}
              {/* Running Book Header & Ink-Stamp Mastery Bar */}
              <header className={`${mobileBookTab === 'video' ? 'hidden lg:block' : 'block'} space-y-3.5 pb-5 sm:pb-6 border-b border-amber-900/12 dark:border-slate-800`}>
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-[11px] font-mono tracking-wide text-amber-900/65 dark:text-slate-400">
                      {activeChapter.title} · P.{String(safeTopicIndex + 1).padStart(2, '0')} / {String(activeTopics.length).padStart(2, '0')}
                    </span>

                    {/* 章节 Tag 标签管理 */}
                    <div className="flex flex-wrap items-center gap-1">
                      {(Array.isArray(activeChapter.tags) ? activeChapter.tags : []).map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/[0.08] text-primary text-[11px] font-medium"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveChapterTag(tag)}
                            className="hover:text-rose-600 leading-none cursor-pointer"
                            aria-label={`移除章节标签 ${tag}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      <button
                        type="button"
                        onClick={() => setIsAddingTag((prev) => !prev)}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] text-slate-500 hover:text-primary hover:bg-primary/[0.06] transition-colors cursor-pointer"
                        title="给当前章节打标签"
                      >
                        <span className="material-symbols-outlined text-[13px]">sell</span>
                        <span>+ 标签</span>
                      </button>
                    </div>
                  </div>

                  {/* Tactile Ink-Stamp Mastery Switch + Bookmark Controls */}
                  {(() => {
                    const currentMastery = getTopicMastery(activeTopic);
                    const masteryButtons = [
                      {
                        id: 'mastered',
                        label: '掌握',
                        icon: 'check_circle',
                        activeClass: 'bg-emerald-600 text-white shadow-2xs',
                        idleClass: 'text-slate-600 dark:text-slate-300 hover:text-emerald-700 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40'
                      },
                      {
                        id: 'fuzzy',
                        label: '略懂',
                        icon: 'timelapse',
                        activeClass: 'bg-amber-500 text-white shadow-2xs',
                        idleClass: 'text-slate-600 dark:text-slate-300 hover:text-amber-700 hover:bg-amber-50/80 dark:hover:bg-amber-950/40'
                      },
                      {
                        id: 'hard',
                        label: '疑难',
                        icon: 'priority_high',
                        activeClass: 'bg-rose-600 text-white shadow-2xs',
                        idleClass: 'text-slate-600 dark:text-slate-300 hover:text-rose-700 hover:bg-rose-50/80 dark:hover:bg-rose-950/40'
                      }
                    ];
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <div
                          className="inline-flex items-center p-0.5 rounded-lg bg-[#f6f1e6] dark:bg-slate-900 border border-amber-900/12 dark:border-slate-700 shrink-0"
                          role="group"
                          aria-label="学习掌握程度标记"
                        >
                          {masteryButtons.map((btn) => {
                            const isActive = currentMastery === btn.id;
                            return (
                              <motion.button
                                key={btn.id}
                                type="button"
                                whileTap={{ scale: 0.94 }}
                                onClick={() => handleSetTopicMastery(btn.id)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                                  isActive ? btn.activeClass : btn.idleClass
                                }`}
                              >
                                <span className="material-symbols-outlined text-[13px]">{btn.icon}</span>
                                <span>{btn.label}</span>
                              </motion.button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={handleToggleBookmark}
                          aria-pressed={isCurrentBookmarked}
                          title={isCurrentBookmarked ? '点击取下当前小节书签' : '在当前小节与滚动位置夹一枚书签'}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            isCurrentBookmarked
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                              : 'bg-[#f6f1e6] dark:bg-slate-900 border-amber-900/12 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-700 hover:border-amber-400/50'
                          }`}
                        >
                          <span className={`material-symbols-outlined text-[15px] ${isCurrentBookmarked ? 'material-symbols-fill' : ''}`} aria-hidden="true">
                            {isCurrentBookmarked ? 'bookmark_added' : 'bookmark_add'}
                          </span>
                          <span>{isCurrentBookmarked ? '已夹书签' : '夹书签'}</span>
                        </button>

                        {resolvedBookmark && !isCurrentBookmarked && (
                          <button
                            type="button"
                            onClick={handleJumpToBookmark}
                            title={`跳到书签：${resolvedBookmark.topic?.title || resolvedBookmark.label}`}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-500/35 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[11.5px] font-medium transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined material-symbols-fill text-[14px]" aria-hidden="true">bookmark</span>
                            <span>回书签 {resolvedBookmark.label}</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {isAddingTag && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleAddChapterTag(chapterTagInput);
                      }}
                      className="inline-flex items-center gap-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={chapterTagInput}
                        onChange={(e) => setChapterTagInput(e.target.value)}
                        placeholder="输入章节 Tag..."
                        className="w-32 px-2.5 py-1 rounded-md text-xs bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-700 focus:outline-none focus:border-primary"
                      />
                      <button
                        type="submit"
                        disabled={!chapterTagInput.trim()}
                        className="px-2.5 py-1 rounded-md bg-primary text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
                      >
                        添加
                      </button>
                    </form>
                    <div className="flex flex-wrap items-center gap-1">
                      {PRESET_CHAPTER_TAGS.filter((t) => !(activeChapter.tags || []).includes(t)).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleAddChapterTag(preset)}
                          className="px-2 py-0.5 rounded bg-[#f5f0e4] dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <h1 className="font-headline-sm text-2xl sm:text-[29px] font-bold text-slate-900 dark:text-white leading-snug tracking-tight [text-wrap:balance]">
                    <MathMarkdown content={activeTopic.title} />
                  </h1>
                  {isVideoAlignedCurrent && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-semibold shrink-0">
                      <span className="material-symbols-outlined text-[12px]">verified</span>
                      <span>已对齐视频</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  {prereqs.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400 min-w-0">
                      <span className="shrink-0 font-mono text-[10.5px] text-amber-800/70 dark:text-slate-400">
                        前置：
                      </span>
                      {prereqs.slice(0, 3).map((pre, pIdx) => {
                        const matched = findMatchingPrereqLesson(flatSequence, currentFlatIndex, pre);
                        const shortLabel = formatShortPrereqLabel(pre);
                        return matched ? (
                          <button
                            key={pIdx}
                            type="button"
                            title={`前置：${pre}（点击跳转回顾「${matched.topic.title}」）`}
                            onClick={() => navigateToLesson(matched.cIdx, matched.tIdx)}
                            className="inline-flex items-center gap-0.5 rounded-md bg-amber-950/[0.04] dark:bg-slate-800/70 px-2 py-0.5 border border-amber-900/10 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:border-primary/35 hover:text-primary transition-colors cursor-pointer"
                          >
                            <span className="text-[10px] font-mono text-primary shrink-0">↗</span>
                            <span>{shortLabel}</span>
                          </button>
                        ) : (
                          <button
                            key={pIdx}
                            type="button"
                            title={`前置：${pre}（点击请 AI 助教简要回顾）`}
                            onClick={() => handleAskTutor(`请简要回顾先修概念「${pre}」，并说明它在「${activeTopic.title}」中的作用。`)}
                            className="rounded-md bg-amber-950/[0.035] dark:bg-slate-800/55 px-2 py-0.5 border border-amber-900/8 dark:border-slate-700/55 hover:border-primary/35 hover:text-primary transition-colors cursor-pointer"
                          >
                            {shortLabel}
                          </button>
                        );
                      })}
                      {prereqs.length > 3 && (
                        <span className="text-[10.5px] font-mono text-slate-400" title={prereqs.slice(3).join('、')}>
                          +{prereqs.length - 3}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span />
                  )}

                  {/* 仅当本节已绑定互动视频时才在标题区显示视频对齐快捷键，常规重写收敛在顶部「修订」面板 */}
                  {modelConfig?.hasApiKey && hasRichLesson && sceneDigests.length > 0 && (
                    <button
                      type="button"
                      disabled={isExplainingCurrent}
                      onClick={handleRegenerateTopicAligned}
                      title="结合本节已绑定的互动视频讲稿、板书与测验，重写本节精讲并统一符号口径"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium bg-[#f5efe1] dark:bg-slate-800 border border-amber-900/12 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-primary/40 hover:text-primary transition-colors cursor-pointer disabled:opacity-45 shrink-0"
                    >
                      <span className={`material-symbols-outlined text-[13px] ${isExplainingCurrent ? 'animate-spin' : ''}`}>
                        {isExplainingCurrent ? 'progress_activity' : 'sync'}
                      </span>
                      <span>
                        {isExplainingCurrent
                          ? '重写中…'
                          : isVideoAlignedCurrent
                            ? '重新对齐视频'
                            : '按视频口径重写'}
                      </span>
                    </button>
                  )}
                </div>

                {isExplainingCurrent && (
                  <div className="pt-1 flex items-center gap-2 text-xs text-primary">
                    <span className="material-symbols-outlined text-[15px] animate-spin">progress_activity</span>
                    <span>
                      {sceneDigests.length > 0
                        ? '正在结合互动视频 6 幕内容重写本节精讲并统一公式口径…'
                        : '正在整理本节精讲、对比速查表与例题…'}
                    </span>
                  </div>
                )}
              </header>

              {/* Mobile (< lg) quick jump banner from Reading -> Video Classroom */}
              {mobileBookTab === 'reading' && (
                <button
                  type="button"
                  onClick={() => setMobileBookTab('video')}
                  className="lg:hidden w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#1e3a8a]/[0.07] to-indigo-500/[0.06] dark:from-primary/15 dark:to-indigo-500/10 border border-primary/20 text-left active:scale-[0.99] transition-transform cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">play_circle</span>
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {openMaicMeta?.classroomId ? '打开本节互动视频课堂' : '生成或绑定互动视频课堂'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {openMaicMeta?.classroomId ? '独立全高视角，支持横屏全屏与逐页笔记' : '多角色语音讲解 · 动态板书 · 随堂互动'}
                      </div>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-primary shrink-0" aria-hidden="true">chevron_right</span>
                </button>
              )}

              {/* 1. Embedded Interactive Video Classroom Slot (OpenMAIC — Video First! Kept mounted across mobile tab switches via CSS to preserve playback progress) */}
              <div className={mobileBookTab === 'reading' ? 'hidden lg:block' : 'block'}>
                <div className="flex flex-wrap items-center gap-1.5 mb-2 text-xs">
                  <button
                    type="button"
                    aria-pressed={wide}
                    onClick={() => {
                      if (!wide) savedOutline.current.wide = isOutlineOpen;
                      setWide(!wide);
                      setIsOutlineOpen(wide ? savedOutline.current.wide : false);
                    }}
                    className={`hidden lg:inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border font-medium transition-colors cursor-pointer ${
                      wide
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-lowest/80 dark:bg-slate-800/70 border-amber-900/15 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{wide ? 'close_fullscreen' : 'open_in_full'}</span>
                    <span>{wide ? '标准课堂' : '宽屏课堂'}</span>
                  </button>
                  {sceneDigests.length > 0 && (
                    <select
                      className="h-7 px-2 rounded-lg bg-surface-container-lowest/80 dark:bg-slate-800/70 border border-amber-900/15 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 max-w-[55%] cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary"
                      aria-label="选择课堂幕次"
                      value={scene?.id || ''}
                      onChange={(e) => handleJumpToOpenMaicScene(e.target.value)}
                    >
                      <option value="">跳到课堂…</option>
                      {sceneDigests.map(({ digest }, i) => (
                        <option key={digest.id} value={digest.id}>{i + 1} · {digest.title}</option>
                      ))}
                    </select>
                  )}
                  {scene && (
                    <>
                      <button
                        type="button"
                        onClick={() => jumpSection(sceneSection)}
                        className="h-7 px-2.5 rounded-lg bg-primary/10 hover:bg-primary/18 text-primary font-semibold transition-colors cursor-pointer"
                      >
                        看讲义 · {sceneSection}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          insertSnippetToNotes('\n### 课堂 · ' + scene.title + '\n');
                          setNotesSubTab('mine');
                          setRightPanel('notes');
                          setNotesViewMode('edit');
                        }}
                        className="h-7 px-2.5 rounded-lg bg-amber-500/12 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold transition-colors cursor-pointer"
                      >
                        记本幕笔记
                      </button>
                    </>
                  )}
                </div>
                <OpenMaicClassroomCard wide={wide} onSceneChange={setScene} onClassQuiz={r=>record({...r,label:sceneDigests.find(({digest})=>digest.id===r.sceneId)?.digest.title})}
                  bookId={book?.id}
                  subject={book?.subject}
                  bookTitle={book?.title}
                  chapterTitle={activeChapter?.title}
                  topic={activeTopic}
                  targetScene={openMaicTargetScene?.topicId===activeTopic.id?openMaicTargetScene:null}
                  onMetaChange={setOpenMaicMeta}
                  onScenesLoaded={setOpenMaicScenesData}
                  mobileFitHeight
                  onSyncNotes={(md) => {
                    const currentText = (activeTopic?.notes || '').trim();
                    handleTopicNotesChange(currentText ? `${currentText}\n\n---\n\n${md}` : md);
                    setRightPanel('notes');
                    setNotesSubTab('mine');
                    setNotesViewMode('preview');
                  }}
                />
              </div>

              <div data-scene={scene?sceneSection:''} className={mobileBookTab === 'video' ? 'lesson-body hidden lg:block space-y-8 sm:space-y-9' : 'lesson-body space-y-6 sm:space-y-9'}>
              {/* 2. Video-Companion Study Guide & One-Line Memory Hook */}
              {(activeTopic.videoStudyGuide || activeTopic.memoryHook) && (
                <section className="flex flex-col sm:flex-row gap-2.5 items-stretch">
                  {activeTopic.videoStudyGuide && (
                    <div className="flex-1 rounded-lg bg-[#f4f7fb] dark:bg-primary/10 border border-primary/15 px-3.5 py-2.5 flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                      <span className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5" aria-hidden="true">play_lesson</span>
                      <div>
                        <span className="font-semibold text-primary mr-1.5">配合视频精学</span>
                        <MathMarkdown content={cleanText(activeTopic.videoStudyGuide)} className="inline [&_p]:inline" />
                      </div>
                    </div>
                  )}
                  {activeTopic.memoryHook && (
                    <div className="sm:max-w-[44%] rounded-lg bg-amber-50/90 dark:bg-amber-950/30 border border-amber-500/30 px-3.5 py-2.5 flex items-start gap-2 text-[12.5px] leading-relaxed text-amber-950 dark:text-amber-200">
                      <span className="material-symbols-outlined text-[16px] text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true">tips_and_updates</span>
                      <div>
                        <span className="font-semibold text-amber-800 dark:text-amber-300 mr-1.5">秒记心法</span>
                        <span className="font-medium">{cleanText(activeTopic.memoryHook)}</span>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 3. Editorial Margin Notes Pair: 核心要点 + 易错辨析 */}
              {(activeTopic.focusPoint || activeTopic.commonPitfall) && (
                <section className="grid grid-cols-1 md:grid-cols-2 items-stretch gap-4">
                  {activeTopic.focusPoint && (
                    <div className="h-full flex flex-col rounded-lg bg-[#f3f6fb] dark:bg-primary/10 border border-primary/15 border-t-[2.5px] border-t-primary px-4 sm:px-5 py-4 space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-primary">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">bookmark</span>
                        <span>核心要点</span>
                      </div>
                      <div className="text-[14.5px] leading-7 text-slate-800 dark:text-slate-100">
                        <MathMarkdown content={cleanText(activeTopic.focusPoint)} />
                      </div>
                    </div>
                  )}

                  {activeTopic.commonPitfall && (
                    <div className="h-full flex flex-col rounded-lg bg-[#fdf5f3] dark:bg-rose-950/25 border border-rose-900/15 dark:border-rose-900/50 border-t-[2.5px] border-t-rose-600/85 px-4 sm:px-5 py-4 space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-rose-700 dark:text-rose-400">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">error_outline</span>
                        <span>易错辨析</span>
                      </div>
                      <div className="text-[14.5px] leading-7 text-slate-700 dark:text-slate-300">
                        <MathMarkdown content={cleanText(activeTopic.commonPitfall)} />
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 4. Intuition & Conflict Hook (Editorial left-accent quote — breaks card monotony) */}
              {(activeTopic.plainIntuition || activeTopic.whyNeeded) && (
                <section data-part="intro" className="pl-4 sm:pl-5 py-1 border-l-[3px] border-amber-500/65 dark:border-amber-400/55 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-bold tracking-wider text-amber-700 dark:text-amber-400">01</span>
                    <h2 className="text-[13px] font-bold tracking-wide text-slate-800 dark:text-slate-200">
                      先搞懂为什么要学它
                    </h2>
                  </div>
                  {activeTopic.whyNeeded && (
                    <div className="text-[15px] leading-[1.85] text-slate-800 dark:text-slate-200 [text-wrap:pretty]">
                      <MathMarkdown content={cleanText(activeTopic.whyNeeded)} />
                    </div>
                  )}
                  {activeTopic.plainIntuition && (
                    <div className="text-[14px] leading-[1.8] text-slate-600 dark:text-slate-400 [text-wrap:pretty]">
                      <MathMarkdown content={cleanText(activeTopic.plainIntuition)} />
                    </div>
                  )}
                </section>
              )}

              {/* 5. High-Density Comparison Table (Promoted right before Formal Definition) */}
              {activeTopic.comparisonTable &&
                Array.isArray(activeTopic.comparisonTable.headers) &&
                activeTopic.comparisonTable.headers.length >= 2 &&
                Array.isArray(activeTopic.comparisonTable.rows) &&
                activeTopic.comparisonTable.rows.length > 0 && (
                  <section data-part="comparison" className="rounded-xl bg-[#fbf8ef] dark:bg-slate-800/55 border border-amber-900/15 dark:border-slate-700/80 overflow-hidden shadow-2xs">
                    <div className="px-4 sm:px-5 py-2.5 bg-[#f4efe1]/85 dark:bg-slate-800/90 border-b border-amber-900/10 dark:border-slate-700 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-1.5 h-4 rounded-full bg-primary" aria-hidden="true" />
                        <h2 className="text-[14.5px] font-bold tracking-tight text-slate-900 dark:text-white">
                          {activeTopic.comparisonTable.caption || '一眼对比速查表'}
                        </h2>
                      </div>
                      <span className="text-[10px] font-mono tracking-widest text-amber-900/55 dark:text-slate-400 uppercase">
                        Compare
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[13.5px]">
                        <thead>
                          <tr className="bg-primary/[0.06] dark:bg-primary/15 border-b border-amber-900/10 dark:border-slate-700">
                            {activeTopic.comparisonTable.headers.map((header, hIdx) => (
                              <th
                                key={hIdx}
                                className="px-4 py-2.5 font-semibold text-primary dark:text-primary-light whitespace-nowrap"
                              >
                                <MathMarkdown content={cleanText(header)} className="[&_p]:inline" />
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-amber-900/10 dark:divide-slate-700/70">
                          {activeTopic.comparisonTable.rows.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className={rIdx % 2 === 1 ? 'bg-amber-900/[0.025] dark:bg-slate-900/30' : ''}
                            >
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`px-4 py-2.5 leading-relaxed align-top ${
                                    cIdx === 0
                                      ? 'font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap'
                                      : 'text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <MathMarkdown content={cleanText(cell)} className="[&_p]:inline" />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

              {/* 02 · Academic Definition Plate (Split into Hero Core + Scannable Theorem Cards) */}
              {(activeTopic.definition || activeTopic.keyPoints) && (() => {
                const { core, cards, tail } = splitDefinitionIntoCoreAndCards(activeTopic.definition || activeTopic.keyPoints);
                return (
                  <section data-part="定义" className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-1.5 h-5 rounded-full bg-primary" aria-hidden="true" />
                        <h2 className="text-[17px] sm:text-[18px] font-bold tracking-tight text-slate-900 dark:text-white">
                          正式定义与核心性质
                        </h2>
                        <span className="hidden sm:inline text-[10px] font-mono tracking-widest text-amber-900/55 dark:text-slate-400 uppercase ml-0.5">
                          Definition
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isReciteMode && (
                          <button
                            type="button"
                            onClick={() => setRecitePeek((prev) => !prev)}
                            className="px-2 py-0.5 rounded text-[11px] font-medium text-amber-900/80 dark:text-slate-300 hover:bg-amber-900/10 transition-colors cursor-pointer"
                          >
                            {recitePeek ? '重新遮罩' : '全部揭晓'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsReciteMode((prev) => !prev);
                            setRecitePeek(false);
                          }}
                          title="模糊公式与核心关键词，悬停或点击即可核对背诵"
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                            isReciteMode
                              ? 'bg-primary text-white'
                              : 'bg-surface-container-lowest/85 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-amber-900/12 dark:border-slate-700 hover:text-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[13px]">
                            {isReciteMode ? 'visibility_off' : 'psychology'}
                          </span>
                          <span>{isReciteMode ? '退出背诵' : '遮罩背诵'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Layer A: Primary Definition & Highlighted Core Formulas */}
                    {core && (
                      <div
                        className={`rounded-2xl bg-gradient-to-br from-primary/[0.045] via-[#fbf8ef] to-[#fbf8ef] dark:from-primary/[0.11] dark:via-slate-800/75 dark:to-slate-900/70 border border-primary/20 dark:border-primary/30 px-5 sm:px-6 py-5 text-[15px] leading-8 text-slate-800 dark:text-slate-100 space-y-3 shadow-sm [&_strong]:font-bold [&_strong]:text-slate-950 dark:[&_strong]:text-white [&_.katex-display]:bg-white/90 dark:[&_.katex-display]:bg-slate-950/65 [&_.katex-display]:rounded-xl [&_.katex-display]:py-3.5 [&_.katex-display]:px-4 [&_.katex-display]:border [&_.katex-display]:border-primary/15 dark:[&_.katex-display]:border-primary/25 [&_.katex-display]:my-3 ${
                          isReciteMode && !recitePeek ? 'recite-veil-active' : ''
                        }`}
                      >
                        <MathMarkdown content={core} />
                      </div>
                    )}

                    {/* Layer B: Scannable 2-Column Theorem / Property Cards */}
                    {cards.length > 0 && (
                      <div className={`space-y-2.5 ${isReciteMode && !recitePeek ? 'recite-veil-active' : ''}`}>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span className="uppercase tracking-wider">Key Theorems</span>
                          <span className="h-px flex-1 bg-amber-900/12 dark:bg-slate-700/70" />
                          <span>共 {cards.length} 条速查结论</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {(() => {
                            let colOffset = 0;
                            return cards.map((card, cIdx) => {
                              const isCaution = /反例|易错|慎用|不能|不成立|失效/.test(card.body);
                              const isCore = /重要极限|等价无穷小|充要|夹逼|单调有界/.test(card.title);
                              const nextCard = cards[cIdx + 1];
                              const nextIsCore = nextCard ? /重要极限|等价无穷小|充要|夹逼|单调有界/.test(nextCard.title) : true;
                              const spanFull = isCore || (colOffset % 2 === 0 && nextIsCore);
                              colOffset = spanFull ? 0 : colOffset + 1;
                              return (
                                <div
                                  key={`${card.title}-${cIdx}`}
                                  className={`rounded-xl px-4 py-3.5 border transition-colors space-y-1.5 ${
                                    isCore
                                      ? 'bg-amber-500/[0.06] dark:bg-amber-500/[0.08] border-amber-500/30 md:col-span-2'
                                      : isCaution
                                        ? `bg-rose-500/[0.04] dark:bg-rose-500/[0.07] border-rose-500/25 ${spanFull ? 'md:col-span-2' : ''}`
                                        : `bg-[#fcfaf3] dark:bg-slate-800/50 border-amber-900/12 dark:border-slate-700/70 ${spanFull ? 'md:col-span-2' : ''}`
                                  }`}
                                >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-slate-900 dark:text-white">
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      isCore ? 'bg-amber-500' : isCaution ? 'bg-rose-500' : 'bg-primary'
                                    }`} />
                                    <span>{card.title}</span>
                                  </span>
                                  {isCore && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0">
                                      高频必背
                                    </span>
                                  )}
                                  {!isCore && isCaution && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-bold shrink-0">
                                      易错红线
                                    </span>
                                  )}
                                </div>
                                <div className="text-[13.5px] leading-7 text-slate-700 dark:text-slate-200 [&_.katex-display]:bg-white/75 dark:[&_.katex-display]:bg-slate-950/55 [&_.katex-display]:rounded-lg [&_.katex-display]:py-2.5 [&_.katex-display]:px-3 [&_.katex-display]:my-2">
                                  <MathMarkdown content={card.body} />
                                </div>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </div>
                    )}

                    {tail && (
                      <div className="text-[13.5px] leading-7 text-slate-600 dark:text-slate-400 px-1">
                        <MathMarkdown content={tail} />
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* 未展开完整讲义时的轻量兜底提示（自动补全失败、未配置 Key 或大纲占位节点可见） */}
              {!hasRichLesson && !isExplainingCurrent && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f3e8] dark:bg-slate-900/60 border border-dashed border-amber-900/20 dark:border-slate-800 px-4 py-3 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">
                    {explainErrorByTopic[activeTopic.id]
                      ? `本节完整讲义生成中断（${explainErrorByTopic[activeTopic.id]}），目前仅显示大纲提要。`
                      : modelConfig?.hasApiKey
                        ? '当前仅显示课程大纲提要，点击右侧可展开完整精讲、推导与例题。'
                        : '当前仅显示课程大纲提要；请由管理员在系统设置配置模型 API Key 后即可展开完整精讲。'}
                  </span>
                  <button
                    type="button"
                    disabled={isExplainingCurrent}
                    onClick={async () => {
                      setExplainErrorByTopic((prev) => {
                        const next = { ...prev };
                        delete next[activeTopic.id];
                        return next;
                      });
                      const res = await onAiExplainTopic?.(book, safeChapterIndex, activeTopic);
                      if (res && res.ok === false) {
                        setExplainErrorByTopic((prev) => ({
                          ...prev,
                          [activeTopic.id]: res.error || '请求失败'
                        }));
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white font-medium hover:bg-primary-hover disabled:opacity-45 shrink-0 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                    <span>{explainErrorByTopic[activeTopic.id] ? '重试展开本节讲义' : '展开本节完整精讲'}</span>
                  </button>
                </div>
              )}

              {/* 6. Interactive Figure */}
              <div data-part="推导" className="space-y-6">
              <LessonLab book={book} topic={activeTopic} fallback={<ConceptVisualFigure book={book} topic={activeTopic}/>}/>

              {/* Textbook Flow: 4. Step-by-Step Derivation */}
              <ConceptDerivationStepper topic={activeTopic} />
              {prefs.mode==='精读'&&<div className="lesson-tools"><strong>拓展探究</strong>
                {activeTopic.extension?<MathMarkdown content={activeTopic.extension}/>:<button onClick={()=>handleAskTutor('请给出本节的变式、反例与详细推导')}>请助教拓展</button>}</div>}
              </div>

              {/* Textbook Flow: 4.5 High-Frequency Problem Solving Patterns */}
              {Array.isArray(activeTopic.examMethods) && activeTopic.examMethods.length > 0 && (
                <section data-part="methods" className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono tracking-wider text-amber-800/65 dark:text-slate-400 uppercase">
                      Methods
                    </span>
                    <h2 className="text-[17px] sm:text-[18px] font-bold tracking-tight text-slate-900 dark:text-white">
                      高频题型与切入套路
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {activeTopic.examMethods.map((item, mIdx) => (
                      <div
                        key={mIdx}
                        className="relative rounded-2xl bg-[#fcfaf3] dark:bg-slate-800/50 border border-amber-900/12 dark:border-slate-700/75 p-4 pl-5 space-y-2.5 flex flex-col overflow-hidden"
                      >
                        <span className="absolute left-0 top-0 bottom-0 w-1 bg-primary/70" aria-hidden="true" />
                        <div className="flex items-start gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-primary/12 text-primary text-[10.5px] font-mono font-bold shrink-0 mt-0.5">
                            0{mIdx + 1}
                          </span>
                          <h3 className="text-[14.5px] font-bold text-slate-900 dark:text-white leading-snug">
                            {item.pattern}
                          </h3>
                        </div>
                        {item.clue && (
                          <div className="text-xs leading-6 text-amber-900 dark:text-amber-200 bg-amber-500/10 dark:bg-amber-500/12 rounded-xl px-3 py-1.5 border border-amber-500/25">
                            <span className="font-bold">看到信号：</span>
                            <MathMarkdown content={item.clue} className="inline [&_p]:inline" />
                          </div>
                        )}
                        {item.method && (
                          <div className="text-[13.5px] leading-7 text-slate-700 dark:text-slate-200 pt-0.5">
                            <span className="text-[11px] font-bold text-primary mr-1">破题：</span>
                            <MathMarkdown content={item.method} className="inline [&_p]:inline" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Textbook Flow: 5. Worked Example Plate */}
              {activeTopic.workedExample && (
                <section data-part="例题" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono tracking-wider text-amber-800/65 dark:text-slate-400 uppercase">
                        Example
                      </span>
                      <h2 className="text-[17px] sm:text-[18px] font-bold tracking-tight text-slate-900 dark:text-white">
                        典型例题
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExampleAnalysis((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-primary/[0.08] text-primary hover:bg-primary/14 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        {showExampleAnalysis ? 'visibility_off' : 'visibility'}
                      </span>
                      <span>{showExampleAnalysis ? '收起解答' : '查看解答'}</span>
                    </button>
                  </div>

                  <div className="rounded-xl bg-[#fcfaf3] dark:bg-slate-800/45 border border-amber-900/12 dark:border-slate-700/80 px-5 sm:px-6 py-5 text-[15px] leading-8 text-slate-900 dark:text-white">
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
                        <div className="rounded-xl bg-[#f3f6fb] dark:bg-primary/10 border border-primary/15 dark:border-primary/25 px-5 sm:px-6 py-4 text-[14.5px] leading-7 text-slate-800 dark:text-slate-200">
                          <div className="text-xs font-bold tracking-wide text-primary mb-1.5">【详解】</div>
                          <MathMarkdown content={activeTopic.workedExample.analysis} />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
              )}

              <Practice key={`${activeTopic.id}-${activeTopic.lessonVersions?.length || 0}-${activeTopic.practice?.length || 0}`} topic={activeTopic} record={record} save={handleSaveQuickCheckToMistakeBook} generate={generate} busy={isExplainingCurrent}/>
              {/* Textbook Flow: 6. Quick Concept Check */}
              {activeTopic.quickCheck && Array.isArray(activeTopic.quickCheck.options) && (
                <section data-part="练习" className="space-y-3 pt-2 border-t border-dashed border-amber-900/15 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono tracking-wider text-amber-800/65 dark:text-slate-400 uppercase">
                      Quick Check
                    </span>
                    <h2 className="text-[17px] sm:text-[18px] font-bold tracking-tight text-slate-900 dark:text-white">
                      随堂检验
                    </h2>
                  </div>
                  <div className="text-[15px] font-medium text-slate-900 dark:text-white leading-7">
                    <MathMarkdown content={activeTopic.quickCheck.question} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeTopic.quickCheck.options.map((opt, oIdx) => {
                      const isPicked = selectedQuizOption === oIdx;
                      const isCorrect = oIdx === activeTopic.quickCheck.answerIndex;
                      const showResult = selectedQuizOption !== null;
                      let btnStyle = 'bg-[#fcfaf4] dark:bg-slate-900 border-amber-900/12 dark:border-slate-800 hover:border-primary/40 hover:bg-white text-slate-800 dark:text-slate-200';
                      let badgeCircle = 'bg-amber-950/[0.06] dark:bg-slate-800 text-slate-600 dark:text-slate-300';
                      if (showResult && isCorrect) {
                        btnStyle = 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-medium';
                        badgeCircle = 'bg-emerald-600 text-white';
                      } else if (showResult && isPicked && !isCorrect) {
                        btnStyle = 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-500 text-rose-900 dark:text-rose-200';
                        badgeCircle = 'bg-rose-600 text-white';
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => {
                            if(selectedQuizOption===null)record({source:'自测',score:oIdx===activeTopic.quickCheck.answerIndex?100:0,
                              missed:oIdx===activeTopic.quickCheck.answerIndex?[]:[{...activeTopic.quickCheck,picked:oIdx}]});
                            setSelectedQuizOption(oIdx);
                            if (oIdx === activeTopic.quickCheck.answerIndex) {
                              playStampSound(1.1);
                            }
                          }}
                          className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors flex items-start gap-2.5 cursor-pointer ${btnStyle}`}
                        >
                          <span className={`w-5 h-5 rounded-full font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5 ${badgeCircle}`}>
                            {String.fromCharCode(65 + oIdx)}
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
                      className={`rounded-xl px-4 py-3 text-sm leading-7 border space-y-2.5 ${
                        selectedQuizOption === activeTopic.quickCheck.answerIndex
                          ? 'bg-emerald-50/75 dark:bg-emerald-950/30 border-emerald-200 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-50/75 dark:bg-rose-950/30 border-rose-200 text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      <MathMarkdown content={activeTopic.quickCheck.explanation} />
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-current/10">
                        <button
                          type="button"
                          onClick={handleSaveQuickCheckToMistakeBook}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            savedQuickCheckIds[activeTopic.id]
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white/85 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border border-current/20 hover:bg-white'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {savedQuickCheckIds[activeTopic.id] ? 'bookmark_added' : 'bookmark_add'}
                          </span>
                          <span>{savedQuickCheckIds[activeTopic.id] ? '已收入错题手账' : '收入错题手账'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Practice Bridge: Book-Mounted Quizzes (节测 / 章测, isolated from standard paper library) */}
                  {onStartDrill && (
                    <div className="mt-4 rounded-xl bg-[#f6f1e4] dark:bg-slate-800/70 border border-amber-900/12 dark:border-slate-700 px-4 py-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[15px] text-primary">target</span>
                            <span>随书节测与章测 · 独立存放在本课本中</span>
                          </div>
                          <p className="text-[11.5px] text-slate-600 dark:text-slate-400">
                            节测/章测直接挂载在当前小节或章节下，不混入「标准试卷库」；需要归档大卷时可手动复制到试卷库。
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isGeneratingDrill || !modelConfig?.hasApiKey}
                            onClick={() =>
                              onStartDrill({
                                book,
                                chapter: activeChapter,
                                topic: activeTopic,
                                topics: [activeTopic],
                                mode: 'topic'
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-hover disabled:opacity-45 transition-colors cursor-pointer shadow-2xs"
                          >
                            <span className={`material-symbols-outlined text-[15px] ${isGeneratingDrill ? 'animate-spin' : ''}`}>
                              {isGeneratingDrill ? 'progress_activity' : 'quiz'}
                            </span>
                            <span>{isGeneratingDrill ? '命题中...' : '生成本节节测 (4题)'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isGeneratingDrill || !modelConfig?.hasApiKey}
                            onClick={() => triggerChapterQuiz(safeChapterIndex)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white/90 dark:bg-slate-900 border border-amber-900/15 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-primary/40 hover:text-primary disabled:opacity-45 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">bolt</span>
                            <span>生成本章章测 (6题)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRightPanel('quizzes')}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium text-primary hover:bg-primary/[0.08] transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">assignment</span>
                            <span>全部随书测验 ({totalBookQuizzesCount})</span>
                          </button>
                        </div>
                      </div>

                      {topicQuizzes.length > 0 && (
                        <div className="pt-2 border-t border-amber-900/10 dark:border-slate-700/70 space-y-1.5">
                          <div className="text-[11px] font-semibold text-amber-900/70 dark:text-slate-400">
                            本节已挂节测 ({topicQuizzes.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {topicQuizzes.map((qz) => (
                              <div
                                key={qz.id}
                                className="rounded-lg bg-white/90 dark:bg-slate-900/85 border border-amber-900/12 dark:border-slate-700 px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {qz.title}
                                  </div>
                                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                                    {qz.questionCount} 题 · {qz.totalScore} 分
                                    {qz.lastScore != null && ` · 上次 ${qz.lastScore} 分`}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onTakeExistingQuiz?.(qz)}
                                    className="px-2 py-1 rounded bg-primary/10 text-primary text-[11px] font-semibold hover:bg-primary hover:text-white transition-colors cursor-pointer"
                                  >
                                    {qz.attemptCount > 0 ? '重做' : '作答'}
                                  </button>
                                  {qz.latestSubmissionId && (
                                    <button
                                      type="button"
                                      onClick={() => onViewQuizReport?.(qz.latestSubmissionId)}
                                      className="p-1 rounded text-slate-500 hover:text-primary hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                      title="查看上次报告"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">analytics</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onCopyQuizToLibrary?.(qz)}
                                    className={`p-1 rounded cursor-pointer ${
                                      qz.copiedToLibraryPaperId
                                        ? 'text-emerald-600'
                                        : 'text-slate-500 hover:text-primary hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                    title={qz.copiedToLibraryPaperId ? '已复制到标准试卷库' : '复制到标准试卷库'}
                                  >
                                    <span className="material-symbols-outlined text-[14px]">
                                      {qz.copiedToLibraryPaperId ? 'check_circle' : 'content_copy'}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* Bottom Seamless Page-Turn Footer */}
              <footer className="pt-6 border-t border-amber-900/12 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                {prevLesson ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => navigateToLesson(prevLesson.cIdx, prevLesson.tIdx)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#faf6ec] dark:bg-slate-900 border border-amber-900/12 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-primary/35 hover:bg-white transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                    <div className="text-left">
                      <div className="text-[10px] text-amber-900/60 dark:text-slate-400">上一节</div>
                      <div className="font-semibold truncate max-w-[125px] sm:max-w-[200px]">{prevLesson.topic.title}</div>
                    </div>
                  </motion.button>
                ) : <div />}

                {nextLesson ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => navigateToLesson(nextLesson.cIdx, nextLesson.tIdx)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-medium hover:bg-primary-hover shadow-xs transition-colors cursor-pointer"
                  >
                    <div className="text-right">
                      <div className="text-[10px] opacity-80">下一节</div>
                      <div className="font-semibold truncate max-w-[125px] sm:max-w-[200px]">{nextLesson.topic.title}</div>
                    </div>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                  </motion.button>
                ) : (
                  <span className="text-xs font-mono text-amber-900/55 dark:text-slate-400">已到达本书最后一节</span>
                )}
              </footer>
              </div>
            </motion.article>
          </AnimatePresence>
        </main>

        {/* PANE 3: Docked Right Classroom Companion Sidebar (AI Tutor / Class Notes) */}
        <AnimatePresence>
          {rightPanel && (
            <motion.div
              key="classroom-companion-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRightPanel(null)}
              className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
              aria-hidden="true"
            />
          )}
          {rightPanel && (
            <motion.aside
              key="classroom-companion-pane"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="fixed inset-x-0 bottom-0 z-50 h-[78dvh] rounded-t-2xl shadow-2xl lg:shadow-none lg:rounded-none lg:static lg:w-[356px] xl:w-[384px] shrink-0 border-t lg:border-t-0 lg:border-l border-amber-900/12 dark:border-slate-800 bg-[#fdfbf6] dark:bg-slate-900 lg:sticky lg:top-[102px] lg:h-[calc(100vh-102px)] flex flex-col overflow-hidden"
            >
              <div
                className="lg:hidden flex items-center justify-center pt-2 pb-1 shrink-0 cursor-pointer"
                onClick={() => setRightPanel(null)}
                title="收起面板"
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              {/* Unified DrawerHeader shared identically by AI 助教 & 课堂笔记 (eliminates tab-switch jump) */}
              <div className="px-4 pt-3 pb-2.5 border-b border-amber-900/10 dark:border-slate-800 space-y-2 shrink-0 bg-[#fdfbf6] dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2 h-8">
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-[#f3eee2] dark:bg-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setRightPanel('tutor')}
                      className={`px-3 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                        rightPanel === 'tutor'
                          ? 'bg-white dark:bg-slate-700 text-primary shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">forum</span>
                      <span>AI 助教</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightPanel('notes')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                        rightPanel === 'notes'
                          ? 'bg-white dark:bg-slate-700 text-primary shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">edit_note</span>
                      <span>笔记</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightPanel('quizzes')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                        rightPanel === 'quizzes'
                          ? 'bg-white dark:bg-slate-700 text-primary shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">assignment</span>
                      <span>测验</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {rightPanel === 'notes' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 dark:text-slate-500 pr-1">
                        {notesSaveState === 'saving' ? (
                          <>
                            <span className="material-symbols-outlined text-[12px] animate-spin text-primary">progress_activity</span>
                            <span>保存中...</span>
                          </>
                        ) : (
                          <>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                            <span>已保存</span>
                          </>
                        )}
                      </span>
                    )}
                    {currentTutorThread.length > 0 && rightPanel === 'tutor' && (
                      <button
                        type="button"
                        onClick={handleClearTutorThread}
                        title="清空本节助教问答记录"
                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                        aria-label="清空助教对话"
                      >
                        <span className="material-symbols-outlined text-[16px] block">delete_sweep</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRightPanel(null)}
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      aria-label="关闭伴学栏"
                    >
                      <span className="material-symbols-outlined text-[18px] block">close</span>
                    </button>
                  </div>
                </div>

                {/* Merged Context Capsule (dynamically switches to selection quote card when text is quoted) */}
                {quotedSelection && rightPanel === 'tutor' ? (
                  <div className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-primary/[0.06] dark:bg-primary/15 border border-primary/15 text-[11px] text-slate-700 dark:text-slate-200">
                    <div className="min-w-0 line-clamp-2 leading-relaxed flex items-baseline gap-1 flex-wrap">
                      <span className="font-semibold text-primary shrink-0">引用：</span>
                      <MathMarkdown content={quotedSelection} className="inline [&_div]:inline" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuotedSelection('')}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 mt-0.5"
                      title="清除引用"
                    >
                      <span className="material-symbols-outlined text-[14px]">close</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center">
                    <span
                      className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 rounded-md bg-slate-100/90 dark:bg-slate-800/90 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate"
                      title={activeTopic.title}
                    >
                      <span className="material-symbols-outlined text-[13px] text-primary shrink-0">menu_book</span>
                      <span className="truncate">{activeTopic.title}</span>
                    </span>
                  </div>
                )}
              </div>

              {/* Tab 1: Docked AI Tutor */}
              {rightPanel === 'tutor' && (
                <div className="flex-1 flex flex-col min-h-[380px] lg:min-h-0">
                  <div className="flex-1 overflow-y-auto drawer-thin-scrollbar px-4 py-3 space-y-3">
                    {currentTutorThread.length === 0 ? (
                      <div className="pt-2 pb-4 space-y-3">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          针对「{activeTopic.title}」提问
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { icon: '🎭', label: '多角色互动讲解', q: '请用「主讲老师 + 提问同学 + 助教点评」三个角色，以简短课堂对话形式讲透本节核心难点并给 1 道互动小问' },
                            { icon: '💡', label: '生活类比解释', q: '换一个直观的生活或几何例子解释这个核心概念' },
                            { icon: '❓', label: '条件顺序为何不能反', q: '定义里的条件顺序或前提为什么不能反过来？' },
                            { icon: '🎯', label: '高频考法与串联', q: '这一节最常怎么结合后面的知识考查？' }
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              disabled={isTutorThinking}
                              onClick={() => handleAskTutor(preset.q)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:border-primary/40 hover:bg-primary/[0.04] hover:text-primary dark:hover:text-indigo-300 transition-colors"
                            >
                              <span aria-hidden="true">{preset.icon}</span>
                              <span>{preset.label}</span>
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
                              ? 'bg-primary text-white ml-6'
                              : 'bg-white dark:bg-slate-800 border border-amber-900/12 dark:border-slate-700 text-slate-800 dark:text-slate-100 mr-2 space-y-2'
                          }`}
                        >
                          {msg.role === 'user' ? (
                            msg.content
                          ) : (
                            <>
                              <MathMarkdown content={msg.content} />
                              <div className="flex justify-end pt-1 border-t border-amber-900/8 dark:border-slate-700/70">
                                <button
                                  type="button"
                                  onClick={() => handleSaveTutorAnswerToNotes(msg.content)}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-primary transition-colors cursor-pointer"
                                  title="将这条助教讲解摘录进本节课堂笔记"
                                >
                                  <span className="material-symbols-outlined text-[13px]">note_add</span>
                                  <span>写入笔记</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))
                    )}

                    {isTutorThinking && (
                      <div className="flex items-center gap-1.5 text-xs text-primary">
                        <span className="material-symbols-outlined text-[15px] animate-spin">progress_activity</span>
                        <span>思考中...</span>
                      </div>
                    )}
                    <div ref={tutorBottomRef} />
                  </div>

                  {/* Upgraded Interactive Composer with Quote + Slash Commands + ↑ Send */}
                  <div className="p-3 bg-[#fdfbf6] dark:bg-slate-900 border-t border-amber-900/10 dark:border-slate-800 relative">
                    {showCommandMenu && (
                      <div className="absolute left-3 right-3 bottom-full mb-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg p-1.5 space-y-0.5 z-10">
                        <div className="px-2 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                          快捷指令
                        </div>
                        {[
                          { icon: 'quiz', label: '出道变式题', prompt: `请围绕「${activeTopic.title}」出一道考研/标准考试风格的变式小题，并附分步解析。` },
                          { icon: 'warning', label: '总结易错点', prompt: `请归纳「${activeTopic.title}」最容易丢分的 3 个陷阱及避坑判断口诀。` },
                          { icon: 'account_tree', label: '梳理推导骨架', prompt: `请用 3 步提炼「${activeTopic.title}」从引入动机到核心结论的推导主线。` },
                          { icon: 'compare_arrows', label: '举一个反例', prompt: `请举一个在「${activeTopic.title}」中看似成立实则不满足核心条件的典型反例。` }
                        ].map((cmd) => (
                          <button
                            key={cmd.label}
                            type="button"
                            onClick={() => handleAskTutor(cmd.prompt)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-primary/[0.06] hover:text-primary flex items-center gap-2 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[15px] text-primary">{cmd.icon}</span>
                            <span>{cmd.label}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleAskTutor();
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 pt-2.5 pb-2 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15 transition-all"
                    >
                      <textarea
                        rows={2}
                        value={tutorQuestion}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTutorQuestion(val);
                          if (val === '/') setShowCommandMenu(true);
                          else if (showCommandMenu && !val.startsWith('/')) setShowCommandMenu(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleAskTutor();
                          }
                        }}
                        placeholder={`向助教提问「${activeTopic.title}」，或输入 / 呼出指令...`}
                        className="w-full resize-none bg-transparent text-xs leading-5 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none drawer-thin-scrollbar"
                      />

                      <div className="flex items-center justify-between gap-2 pt-1.5">
                        <div className="flex items-center gap-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => setQuotedSelection(getTopicQuickQuote())}
                            title="引用本节核心公式或段落（也可在左侧正文划词选中）"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-primary hover:bg-primary/[0.06] transition-colors truncate"
                          >
                            <span>+ 引用公式/段落</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowCommandMenu((prev) => !prev)}
                            title="快捷学习指令"
                            className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors shrink-0 ${
                              showCommandMenu
                                ? 'bg-primary/10 text-primary'
                                : 'text-slate-500 dark:text-slate-400 hover:text-primary hover:bg-primary/[0.06]'
                            }`}
                          >
                            <span className="font-mono font-bold">/</span>
                            <span>指令</span>
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={!tutorQuestion.trim() || isTutorThinking}
                          title="发送提问 (Enter)"
                          aria-label="发送提问"
                          className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center hover:bg-primary/90 disabled:opacity-35 shrink-0 transition-opacity"
                        >
                          <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Tab 2: Docked Class Notebook (我的笔记 | 课堂讲稿) */}
              {rightPanel === 'notes' && (
                <div className="flex-1 flex flex-col min-h-[380px] lg:min-h-0 px-4 py-3 gap-2.5 bg-[#fdfbf6] dark:bg-slate-900">
                  {/* Top Dual-View Switcher: 我的笔记 | 课堂讲稿 */}
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-amber-900/10 dark:border-slate-700/80 shrink-0">
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-[#f3eee2] dark:bg-slate-800 text-[11.5px]">
                      <button
                        type="button"
                        onClick={() => setNotesSubTab('mine')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                          notesSubTab === 'mine'
                            ? 'bg-white dark:bg-slate-700 text-primary shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">edit_note</span>
                        <span>我的笔记</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotesSubTab('transcript')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                          notesSubTab === 'transcript'
                            ? 'bg-white dark:bg-slate-700 text-primary shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">menu_book</span>
                        <span>课堂讲稿</span>
                        {sceneDigests.length > 0 && (
                          <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-primary/10 text-primary text-[10px] font-mono">
                            {sceneDigests.length}
                          </span>
                        )}
                      </button>
                    </div>
                    {notesSubTab === 'transcript' && sceneDigests.length > 0 && (
                      <button
                        type="button"
                        onClick={handleWriteAllScenesToNotes}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-primary/[0.08] text-primary hover:bg-primary/14 transition-colors cursor-pointer shrink-0"
                        title="把所有幕次的板书、公式、测验解析与讲解摘录写入「我的笔记」"
                      >
                        <span className="material-symbols-outlined text-[13px]">note_add</span>
                        <span>全部写入</span>
                      </button>
                    )}
                  </div>

                  {notesSubTab === 'mine' && (
                    <>
                      {/* Notes Mode Switcher (Rendered Preview vs Markdown Edit) & Micro-Toolbar */}
                  <div className="flex items-center justify-between gap-1.5 pb-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <div className="inline-flex items-center p-0.5 rounded-lg bg-[#f3eee2] dark:bg-slate-800 text-[11px] shrink-0">
                        <button
                          type="button"
                          onClick={() => setNotesViewMode('preview')}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                            notesViewMode === 'preview'
                              ? 'bg-white dark:bg-slate-700 text-primary shadow-2xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[13px]">visibility</span>
                          <span>预览</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNotesViewMode('edit');
                            requestAnimationFrame(() => notesTextareaRef.current?.focus());
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                            notesViewMode === 'edit'
                              ? 'bg-white dark:bg-slate-700 text-primary shadow-2xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[13px]">edit</span>
                          <span>编辑</span>
                        </button>
                      </div>

                      {notesViewMode === 'edit' && (
                        <div className="flex items-center gap-0.5 pl-1 border-l border-amber-900/10 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={() => insertSnippetToNotes('\n## 小节要点\n')}
                            title="插入 H2 小节标题"
                            className="px-1.5 py-1 rounded-md text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-primary transition-colors cursor-pointer"
                          >
                            H2
                          </button>
                          <button
                            type="button"
                            onClick={() => insertSnippetToNotes('**', true)}
                            title="加粗标记"
                            className="px-1.5 py-1 rounded-md text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-primary transition-colors cursor-pointer"
                          >
                            B
                          </button>
                          <button
                            type="button"
                            onClick={() => insertSnippetToNotes('$$', true)}
                            title="插入 LaTeX 公式块"
                            className="px-1.5 py-1 rounded-md text-xs font-serif text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-primary transition-colors cursor-pointer"
                          >
                            ∑
                          </button>
                          <button
                            type="button"
                            onClick={() => insertSnippetToNotes(`> [${activeTopic.title}] ${quotedSelection || getTopicQuickQuote()}\n`)}
                            title="插入当前知识点或公式引用"
                            className="inline-flex items-center px-1.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-primary transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px]">link</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!(activeTopic.notes || '').trim() || isPolishingNotes}
                      onClick={handlePolishNotes}
                      title="由 AI 助教帮忙梳理并规范已有笔记排版与公式"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-primary/[0.08] text-primary hover:bg-primary/14 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                    >
                      <span className={`material-symbols-outlined text-[13px] ${isPolishingNotes ? 'animate-spin' : ''}`}>
                        {isPolishingNotes ? 'progress_activity' : 'auto_fix_high'}
                      </span>
                      <span>{isPolishingNotes ? '整理中...' : '润色已有'}</span>
                    </button>
                  </div>

                  {/* AI Prompt-to-Notes Bar（一句话描述让模型直接生成本节或整章笔记） */}
                  <div className="rounded-xl bg-primary/[0.035] dark:bg-primary/10 border border-primary/15 dark:border-primary/25 p-2.5 space-y-2 shrink-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                        <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                        <span>AI 按描述生成笔记</span>
                      </span>
                      <div className="inline-flex p-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[10px]">
                        {[
                          { id: 'topic', label: '本小节' },
                          { id: 'chapter', label: '整章串联' }
                        ].map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => setAiNoteScope(sc.id)}
                            className={`px-2 py-0.5 rounded font-medium transition-colors ${
                              aiNoteScope === sc.id
                                ? 'bg-primary text-white'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                            }`}
                          >
                            {sc.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleGenerateAiNotes();
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={aiNoteInstruction}
                        onChange={(e) => setAiNoteInstruction(e.target.value)}
                        placeholder={
                          aiNoteScope === 'chapter'
                            ? '描述整章总结要求（如：公式汇总与Tag考点）...'
                            : '输入笔记要求（如：核心定义与易错反例）...'
                        }
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-primary"
                      />
                      <button
                        type="submit"
                        disabled={!aiNoteInstruction.trim() || isGeneratingAiNotes}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90 disabled:opacity-40 shrink-0 transition-colors"
                      >
                        {isGeneratingAiNotes && (
                          <span className="material-symbols-outlined text-[13px] animate-spin">progress_activity</span>
                        )}
                        <span>{isGeneratingAiNotes ? '生成中' : '生成'}</span>
                      </button>
                    </form>

                    {!aiNoteInstruction.trim() && !isGeneratingAiNotes && (
                      <div className="flex flex-wrap items-center gap-1">
                        {[
                          { label: '本节核心速记', scope: 'topic', prompt: '提炼本节核心定义、关键公式/代码接口和 2 个易错提醒' },
                          { label: '整章串联框架', scope: 'chapter', prompt: '结合本章小节脉络与标签重点，生成一页式二刷复习总览笔记' },
                          { label: '疑难/略懂避坑', scope: 'chapter', prompt: '重点针对本章标记为疑难和略懂的知识点，整理避坑口诀与解题切入点' }
                        ].map((q) => (
                          <button
                            key={q.label}
                            type="button"
                            onClick={() => {
                              setAiNoteScope(q.scope);
                              handleGenerateAiNotes(q.prompt, q.scope);
                            }}
                            className="px-2 py-0.5 rounded bg-white/90 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-300 hover:border-primary/40 hover:text-primary transition-colors"
                          >
                            ✨ {q.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const classroomRef = openMaicMeta?.hasOfflineHtml
                              ? `离线互动课件：${openMaicMeta.offlineName || 'HTML'}`
                              : openMaicMeta?.serverStatus === 'online'
                                ? `OpenMAIC 实时课堂：${openMaicMeta.effectiveLiveUrl}`
                                : 'OpenMAIC 课堂（待连接/导入课件）';
                            insertSnippetToNotes(
                              `\n## 互动课堂笔记 · ${activeTopic.title}\n- 课堂来源：${classroomRef}\n- 核心要点：${activeTopic.focusPoint || '（待补充）'}\n- 易错提醒：${activeTopic.commonPitfall || '（待补充）'}\n- 关键板书/疑惑：\n`
                            );
                            setNotesViewMode('edit');
                          }}
                          className="px-2 py-0.5 rounded bg-primary/10 border border-primary/25 text-[10px] text-primary font-medium hover:bg-primary/15 transition-colors cursor-pointer"
                        >
                          🎬 插入课堂锚点
                        </button>
                      </div>
                    )}

                    {sceneDigests.filter(({digest})=>activeTopic.notes?.includes('### 课堂 · '+digest.title)).map(({digest})=>
                      <button className="text-xs text-primary text-left" key={digest.id} onClick={()=>handleJumpToOpenMaicScene(digest.id,digest.title)}>▶ 回看 · {digest.title}</button>)}
                    {aiNotesError && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        {aiNotesError}
                      </div>
                    )}
                  </div>

                  {/* Notebook Rendered Reader / Markdown Editor */}
                  <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-[#fffdf8] dark:bg-slate-800/60 border border-amber-900/12 dark:border-slate-700 focus-within:border-primary/45 focus-within:ring-2 focus-within:ring-primary/10 transition-all overflow-hidden">
                    {notesViewMode === 'preview' && (activeTopic.notes || '').trim() ? (
                      <div
                        onDoubleClick={() => {
                          setNotesViewMode('edit');
                          requestAnimationFrame(() => notesTextareaRef.current?.focus());
                        }}
                        title="双击笔记任意处即可切换为编辑源码"
                        className="flex-1 overflow-y-auto drawer-thin-scrollbar p-4 text-[13px] leading-7 text-slate-800 dark:text-slate-100 cursor-text"
                      >
                        <MathMarkdown content={activeTopic.notes} />
                      </div>
                    ) : (
                      <>
                        <textarea
                          ref={notesTextareaRef}
                          value={activeTopic.notes || ''}
                          onChange={(e) => handleTopicNotesChange(e.target.value)}
                          placeholder="边看教材边记录你的推导步骤、理解批注或疑问（支持 $...$ / $$...$$ 公式与 Markdown，切回「预览」即刻排版）..."
                          className="flex-1 w-full resize-none bg-transparent p-3.5 text-[13px] leading-7 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none drawer-thin-scrollbar font-mono"
                        />

                        {/* Empty-State Quick Structured Templates */}
                        {!(activeTopic.notes || '').trim() && (
                          <div className="px-3.5 pb-3 pt-1.5 flex flex-wrap items-center gap-1.5 border-t border-amber-900/10 dark:border-slate-700/60">
                            <span className="text-[11px] text-slate-400 mr-0.5">模板：</span>
                            {[
                              {
                                label: '+ 易错点记录',
                                tpl: `### 易错点记录（${activeTopic.title}）\n- 错因：\n- 正解：\n`
                              },
                              {
                                label: '+ 推导草稿',
                                tpl: `### 推导草稿\n1. 前提条件：\n2. 核心转化：\n3. 结论：\n`
                              },
                              {
                                label: '+ 待二刷疑问',
                                tpl: `### 待二刷疑问\n- 卡点：\n- 待核查方法：\n`
                              }
                            ].map((item) => (
                              <button
                                key={item.label}
                                type="button"
                                onClick={() => handleTopicNotesChange(item.tpl)}
                                className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-amber-900/12 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:border-primary/40 hover:text-primary transition-colors cursor-pointer"
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                      {/* Subtle Footer: Word Count & Markdown Export */}
                      <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 px-0.5 shrink-0">
                        <span className="font-mono">{(activeTopic.notes || '').length} 字</span>
                        <button onClick={()=>window.print()}>打印 / PDF</button>
                        {createPortal(<div className="lesson-print"><h1>{book.title} · {activeTopic.title}</h1><MathMarkdown content={exportContent}/></div>,document.body)}
                        <button
                          type="button"
                          onClick={handleExportNotesMarkdown}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                          title="导出为 Markdown 文件"
                        >
                          <span className="material-symbols-outlined text-[14px]">download</span>
                          <span>导出 Markdown</span>
                        </button>
                      </div>
                    </>
                  )}

                  {notesSubTab === 'transcript' && (
                    <div className="flex-1 min-h-0 overflow-y-auto drawer-thin-scrollbar pr-0.5 space-y-3">
                      {openMaicScenesData?.loading ? (
                        <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="material-symbols-outlined text-[22px] text-primary animate-spin">progress_activity</span>
                          <span>正在同步互动课堂讲稿与板书…</span>
                        </div>
                      ) : sceneDigests.length === 0 ? (
                        <div className="rounded-xl bg-[#fffdf8] dark:bg-slate-800/60 border border-dashed border-amber-900/20 dark:border-slate-700 px-4 py-8 text-center space-y-2">
                          <span className="material-symbols-outlined text-[28px] text-amber-700/50 dark:text-slate-500">
                            smart_display
                          </span>
                          <p className="text-[12.5px] font-medium text-slate-700 dark:text-slate-200">
                            当前小节尚未绑定互动课堂
                          </p>
                          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            在正文区「互动视频课堂」中点击生成或绑定课堂后，各幕板书、公式、老师讲稿与随堂测验解析会自动出现在这里。
                          </p>
                        </div>
                      ) : (
                        <div className="relative pl-4 space-y-3 before:content-[''] before:absolute before:left-[6px] before:top-2 before:bottom-2 before:w-[1.5px] before:bg-amber-900/12 dark:before:bg-slate-700">
                          {sceneDigests.map(({ raw, digest }, idx) => {
                            const isQuiz = digest.type === 'quiz';
                            const isSpeechOpen = Boolean(expandedSpeechSceneIds[digest.id]);
                            const isExcerpted = Boolean(excerptedSceneIds[digest.id]);
                            return (
                              <article
                                key={digest.id}
                                className="relative rounded-xl bg-[#fffdf8] dark:bg-slate-800/65 border border-amber-900/12 dark:border-slate-700/90 p-3 space-y-2.5 shadow-2xs"
                              >
                                {/* Timeline node dot */}
                                <span
                                  aria-hidden="true"
                                  className={`absolute -left-[15px] top-3.5 w-2.5 h-2.5 rounded-full border-2 border-[#fdfbf6] dark:border-slate-900 ${
                                    isQuiz ? 'bg-amber-500' : 'bg-primary'
                                  }`}
                                />

                                {/* Scene header */}
                                <div className="space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="text-[12.5px] font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                      <span className="font-mono text-amber-800/70 dark:text-slate-400 mr-1">
                                        {String(digest.order).padStart(2, '0')}
                                      </span>
                                      {digest.title}
                                    </h3>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                          isQuiz
                                            ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                                            : 'bg-primary/10 text-primary'
                                        }`}
                                      >
                                        {digest.typeLabel}
                                      </span>
                                      {digest.voicedCount > 0 && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">
                                          <span className="material-symbols-outlined text-[11px]">volume_up</span>
                                          <span>{digest.voicedCount} 句讲解</span>
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleJumpToOpenMaicScene(digest.id, digest.title)}
                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                        title="在上方互动课堂播放器中跳转至这一幕"
                                      >
                                        <span className="material-symbols-outlined text-[12px]">play_circle</span>
                                        <span>跳至此幕</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleExcerptSceneToNotes(raw, digest, idx)}
                                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer ${
                                          isExcerpted
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                            : 'bg-amber-900/[0.06] dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-primary/12 hover:text-primary'
                                        }`}
                                        title="将本幕板书与讲解摘录至「我的笔记」"
                                      >
                                        <span className="material-symbols-outlined text-[12px]">
                                          {isExcerpted ? 'check' : 'add'}
                                        </span>
                                        <span>{isExcerpted ? '已摘录' : '摘录'}</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>

                                {/* Board points */}
                                {digest.boardPoints.length > 0 && (
                                  <div className="rounded-lg bg-[#f7f2e6]/80 dark:bg-slate-900/50 border border-amber-900/8 dark:border-slate-700/70 px-2.5 py-2 space-y-1">
                                    <div className="text-[10px] font-semibold text-amber-900/65 dark:text-slate-400">
                                      板书要点
                                    </div>
                                    <ul className="space-y-1 text-[11.5px] leading-relaxed text-slate-700 dark:text-slate-200 list-disc pl-3.5">
                                      {digest.boardPoints.slice(0, 6).map((pt, pIdx) => (
                                        <li key={pIdx}>{pt}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {/* Formulas */}
                                {digest.formulas.length > 0 && (
                                  <div className="space-y-1.5 overflow-x-auto">
                                    {digest.formulas.map((fm, fIdx) => (
                                      <div
                                        key={fIdx}
                                        className="rounded-lg bg-primary/[0.04] dark:bg-primary/10 border border-primary/15 px-2.5 py-1.5 text-[12px]"
                                      >
                                        <MathMarkdown content={`$$\n${fm}\n$$`} />
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* Tables */}
                                {digest.tables.length > 0 &&
                                  digest.tables.map((tbl, tIdx) => (
                                    <div
                                      key={tIdx}
                                      className="overflow-x-auto rounded-lg border border-amber-900/10 dark:border-slate-700"
                                    >
                                      <table className="w-full text-left border-collapse text-[11px]">
                                        <thead>
                                          <tr className="bg-primary/[0.06] dark:bg-primary/15">
                                            {tbl.headers.map((h, hIdx) => (
                                              <th key={hIdx} className="px-2 py-1 font-semibold text-primary whitespace-nowrap">
                                                {h}
                                              </th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-amber-900/8 dark:divide-slate-700/70">
                                          {tbl.rows.map((row, rIdx) => (
                                            <tr key={rIdx}>
                                              {row.map((cell, cIdx) => (
                                                <td key={cIdx} className="px-2 py-1 text-slate-700 dark:text-slate-200 align-top">
                                                  {cell}
                                                </td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  ))}

                                {/* Quiz questions */}
                                {digest.questions.length > 0 && (
                                  <div className="space-y-2">
                                    {digest.questions.map((q, qIdx) => (
                                      <div
                                        key={q.id}
                                        className="rounded-lg bg-amber-50/75 dark:bg-amber-950/20 border border-amber-500/20 px-2.5 py-2 space-y-1.5 text-[11.5px]"
                                      >
                                        <div className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                                          Q{qIdx + 1}. {q.stem || '随堂测验题'}
                                        </div>
                                        {q.options.length > 0 && (
                                          <ul className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                                            {q.options.map((opt) => {
                                              const isCorrect = q.answer.includes(opt.value);
                                              return (
                                                <li
                                                  key={opt.value}
                                                  className={`px-1.5 py-0.5 rounded ${
                                                    isCorrect
                                                      ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 font-semibold'
                                                      : ''
                                                  }`}
                                                >
                                                  {opt.value}. {opt.label}
                                                  {isCorrect ? ' ✓' : ''}
                                                </li>
                                              );
                                            })}
                                          </ul>
                                        )}
                                        {q.answer.length > 0 && (
                                          <div className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                                            正确答案：{q.answer.join('、')}
                                          </div>
                                        )}
                                        {q.analysis && (
                                          <div className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 pt-1 border-t border-amber-500/15">
                                            <span className="font-semibold text-amber-900 dark:text-amber-300">解析：</span>
                                            {q.analysis}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* Collapsible teacher speeches */}
                                {digest.speeches.length > 0 && (
                                  <div className="pt-0.5 border-t border-amber-900/8 dark:border-slate-700/70">
                                    <button
                                      type="button"
                                      onClick={() => toggleSpeechExpanded(digest.id)}
                                      className="w-full flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-primary py-0.5 cursor-pointer"
                                    >
                                      <span className="inline-flex items-center gap-1">
                                        <span className="material-symbols-outlined text-[13px]">record_voice_over</span>
                                        <span>{isSpeechOpen ? '收起讲解逐字稿' : `展开讲解逐字稿（${digest.speeches.length} 句）`}</span>
                                      </span>
                                      <span className="material-symbols-outlined text-[15px]">
                                        {isSpeechOpen ? 'expand_less' : 'expand_more'}
                                      </span>
                                    </button>
                                    {!isSpeechOpen ? (
                                      <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                                        {digest.speeches[0].text}
                                      </p>
                                    ) : (
                                      <div className="mt-1.5 space-y-1.5 max-h-60 overflow-y-auto drawer-thin-scrollbar pr-1">
                                        {digest.speeches.map((sp, sIdx) => (
                                          <div
                                            key={sIdx}
                                            className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-slate-700 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-900/40 rounded-md px-2 py-1.5"
                                          >
                                            <span className="font-mono text-[10px] text-slate-400 shrink-0 mt-0.5">
                                              {sIdx + 1}.
                                            </span>
                                            <span className="flex-1">{sp.text}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Book-Mounted Quizzes & Exams (节测 / 章测 / 期中 / 期末 — Isolated from Standard Paper Library) */}
              {rightPanel === 'quizzes' && (
                <div className="flex-1 flex flex-col min-h-[380px] lg:min-h-0 px-4 py-3 gap-3 bg-[#fdfbf6] dark:bg-slate-900 overflow-y-auto drawer-thin-scrollbar">
                  <div className="rounded-lg bg-amber-50/75 dark:bg-amber-950/25 border border-amber-900/12 dark:border-amber-900/40 px-3 py-2 text-[11px] leading-5 text-amber-900/85 dark:text-amber-200 space-y-1">
                    <div>
                      本面板中的<strong>节测、章测、期中与期末卷</strong>全部挂载在《{book.title}》内部，不混入「标准试卷库」；可将任意卷子点击「复制到试卷库」。
                    </div>
                    <div className="flex items-center gap-1.5 text-[10.5px] opacity-90">
                      <span className={`w-1.5 h-1.5 rounded-full ${openMaicMeta?.serverStatus === 'online' || openMaicMeta?.hasOfflineHtml ? 'bg-emerald-500' : 'bg-amber-500/70'}`} />
                      <span>
                        {openMaicMeta?.hasOfflineHtml
                          ? '已挂载本节离线互动课件，可在课堂内完成随堂互动并在此归档正式测验。'
                          : openMaicMeta?.serverStatus === 'online'
                            ? '同源课堂交卷后，可在「学习路径」查看成绩和错题。'
                            : '可先生成节测，稍后再连接互动课堂。'}
                      </span>
                    </div>
                  </div>

                  {activeTopic.studyResults?.length>0&&<section className="lesson-tools">
                    <strong>最近练习</strong>
                    {activeTopic.studyResults.slice(0,5).map((r,i)=><div key={i} className="lt-row">
                      <span>{r.source} · {r.score}%　{new Date(r.at).toLocaleDateString()}</span>
                      {r.sceneId&&<button onClick={()=>{setRightPanel(null);handleJumpToOpenMaicScene(r.sceneId,r.label)}}>回看本幕</button>}
                    </div>)}
                  </section>}
                  {/* Scope 1: Topic Quiz (节测) */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        本节节测 · {activeTopic.title}
                      </span>
                      <button
                        type="button"
                        disabled={isGeneratingDrill || !modelConfig?.hasApiKey}
                        onClick={() =>
                          onStartDrill?.({
                            book,
                            chapter: activeChapter,
                            topic: activeTopic,
                            topics: [activeTopic],
                            mode: 'topic'
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-primary text-white text-[11px] font-medium hover:bg-primary-hover disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        {isGeneratingDrill ? '命题中...' : '+ 新建节测 (4题)'}
                      </button>
                    </div>
                    {topicQuizzes.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-1">本节暂未挂入随堂节测。</p>
                    ) : (
                      <div className="space-y-1.5">
                        {topicQuizzes.map((qz) =>
                          renderBookQuizCard(qz, '节测', 'bg-blue-500/10 text-blue-700 dark:text-blue-300')
                        )}
                      </div>
                    )}
                  </section>

                  {/* Scope 2: Chapter Quiz (章测) */}
                  <section className="space-y-2 pt-2 border-t border-amber-900/10 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        本章章测 · {activeChapter.title}
                      </span>
                      <button
                        type="button"
                        disabled={isGeneratingDrill || !modelConfig?.hasApiKey}
                        onClick={() => triggerChapterQuiz(safeChapterIndex)}
                        className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-primary/35 text-primary text-[11px] font-medium hover:bg-primary hover:text-white disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
                      >
                        {isGeneratingDrill ? '命题中...' : '+ 新建章测 (6题)'}
                      </button>
                    </div>
                    {chapterQuizzes.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-1">本章暂未挂入章测（生成时将优先聚焦标记疑难/略懂的小节）。</p>
                    ) : (
                      <div className="space-y-1.5">
                        {chapterQuizzes.map((qz) =>
                          renderBookQuizCard(qz, '章测', 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300')
                        )}
                      </div>
                    )}
                  </section>

                  {/* Scope 3: Book Midterm & Final Exams (期中 / 期末) */}
                  <section className="space-y-2 pt-2 border-t border-amber-900/10 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        全书期中 / 期末考
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isGeneratingDrill || !modelConfig?.hasApiKey}
                          onClick={() => triggerBookExam('midterm')}
                          className="px-2 py-1 rounded-md bg-white dark:bg-slate-800 border border-amber-900/15 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-primary/40 hover:text-primary disabled:opacity-40 cursor-pointer"
                        >
                          + 期中 (8题)
                        </button>
                        <button
                          type="button"
                          disabled={isGeneratingDrill || !modelConfig?.hasApiKey}
                          onClick={() => triggerBookExam('final')}
                          className="px-2 py-1 rounded-md bg-white dark:bg-slate-800 border border-amber-900/15 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-primary/40 hover:text-primary disabled:opacity-40 cursor-pointer"
                        >
                          + 期末 (10题)
                        </button>
                      </div>
                    </div>
                    {bookExams.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-1">暂未生成本书期中或期末考试卷。</p>
                    ) : (
                      <div className="space-y-1.5">
                        {bookExams.map((qz) =>
                          renderBookQuizCard(
                            qz,
                            qz.quizScope === 'final' ? '期末' : '期中',
                            qz.quizScope === 'final'
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
                            '开考',
                            '重考'
                          )
                        )}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

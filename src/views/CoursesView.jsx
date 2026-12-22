import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BOOK_COVER_THEMES,
  LEGACY_DEMO_BOOK_IDS,
  buildChaptersFromLines,
  getThemeForSubject,
  normalizeCourseBook,
  normalizeCourseQuiz
} from '../data/subjectBooks';
import SubjectBookShelfCard from '../components/tactile/SubjectBookShelfCard';
import CourseBookPageView from '../components/tactile/CourseBookPageView';
import {
  DEFAULT_SUBJECTS,
  addCustomSubject,
  getCustomSubjects,
  getSubjectBadgeStyle,
  inferPaperSubject
} from '../utils/paperSubject';
import { playCardFlipSound, playPaperSlideSound } from '../utils/tactileSound';
import { authFetch, getToken, apiCleanupOpenMaicBindings } from '../utils/auth';
import { removeLocalOpenMaicBindings } from '../components/tactile/OpenMaicClassroomCard';
import { showAppToast } from '../utils/toast';

const STORAGE_KEY = 'examcraft_subject_books_v1';
const LEGACY_DEMO_BOOK_ID_SET = new Set(LEGACY_DEMO_BOOK_IDS);

function loadStoredBooks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      // 顺手剔除旧版本内置的示例书本，避免 demo 数据继续留在书架上
      return parsed
        .filter((book) => book && !LEGACY_DEMO_BOOK_ID_SET.has(book.id))
        .map(normalizeCourseBook);
    }
  } catch (e) {
    console.warn('读取课程书架数据失败:', e);
  }
  return [];
}

async function requestAiCourseOutline({ subject, title, referenceTextbook, targetGoal, focusNote, chapterCount = null, useWebSearch = true }) {
  const res = await authFetch('/api/model/generate-course-outline', {
    method: 'POST',
    body: {
      subject,
      title,
      referenceTextbook,
      targetGoal,
      focusNote,
      chapterCount,
      useWebSearch
    }
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.success || !payload.data) {
    throw new Error(payload.error || `请求失败 (${res.status})`);
  }
  return payload;
}

async function requestAiExplainTopic({ subject, bookTitle, referenceTextbook, chapterTitle, topicTitle, videoContext = '', scope, context }) {
  const res = await authFetch('/api/model/explain-course-topic', {
    method: 'POST',
    body: {
      subject,
      bookTitle,
      referenceTextbook,
      chapterTitle,
      topicTitle,
      videoContext, scope, context
    }
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.success || !payload.data) {
    throw new Error(payload.error || `请求失败 (${res.status})`);
  }
  return payload;
}

async function requestAiCourseTutor({ subject, bookTitle, referenceTextbook, chapterTitle, topicTitle, definition, whyNeeded, question, history }) {
  const res = await authFetch('/api/model/ask-course-tutor', {
    method: 'POST',
    body: {
      subject,
      bookTitle,
      referenceTextbook,
      chapterTitle,
      topicTitle,
      definition,
      whyNeeded,
      question,
      history
    }
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.success || !payload.answer) {
    throw new Error(payload.error || `请求失败 (${res.status})`);
  }
  return payload.answer;
}

async function requestAiGenerateCourseNotes({
  subject,
  bookTitle,
  referenceTextbook,
  chapterTitle,
  chapterTags,
  chapterTopics,
  topicTitle,
  topicMastery,
  topicDefinition,
  existingNotes,
  instruction,
  scope = 'topic'
}) {
  const res = await authFetch('/api/model/generate-course-notes', {
    method: 'POST',
    body: {
      subject,
      bookTitle,
      referenceTextbook,
      chapterTitle,
      chapterTags,
      chapterTopics,
      topicTitle,
      topicMastery,
      topicDefinition,
      existingNotes,
      instruction,
      scope
    }
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.success || !payload.notes) {
    throw new Error(payload.error || `请求失败 (${res.status})`);
  }
  return payload;
}

async function requestAiGenerateCourseDrill({
  subject,
  bookTitle,
  referenceTextbook,
  chapterTitle,
  chapterTags,
  topics,
  mode = 'topic',
  questionCount = 4
}) {
  const res = await authFetch('/api/model/generate-course-drill', {
    method: 'POST',
    body: {
      subject,
      bookTitle,
      referenceTextbook,
      chapterTitle,
      chapterTags,
      topics,
      mode,
      questionCount
    }
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.success || !payload.paper) {
    throw new Error(payload.error || `请求失败 (${res.status})`);
  }
  return payload;
}

/**
 * 课程模块 — 按科目分架陈列的 3D 书架 + 整页大纲学习视图 + AI 生成课程大纲
 */
export default function CoursesView({
  onBookActiveChange,
  onStartExam,
  onCopyQuizToLibrary,
  onViewSubmissionById
} = {}) {
  const [books, setBooks] = useState(loadStoredBooks);
  const [customSubjects, setCustomSubjects] = useState(getCustomSubjects);
  const [selectedSubject, setSelectedSubject] = useState('全部科目');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeBookId, setActiveBookId] = useState(() => {
    try {
      return sessionStorage.getItem('examcraft_active_course_book_id') || null;
    } catch {
      return null;
    }
  });
  const [modelConfig, setModelConfig] = useState(null);
  const [isAiBusy, setIsAiBusy] = useState(false);
  const [isGeneratingDrill, setIsGeneratingDrill] = useState(false);
  const [explainingTopicIds, setExplainingTopicIds] = useState([]);

  useEffect(() => {
    try {
      if (activeBookId) sessionStorage.setItem('examcraft_active_course_book_id', activeBookId);
      else sessionStorage.removeItem('examcraft_active_course_book_id');
    } catch {}
  }, [activeBookId]);

  useEffect(() => {
    const onExternalUpdate = () => {
      setBooks(loadStoredBooks());
    };
    window.addEventListener('examcraft-subject-books-updated', onExternalUpdate);
    return () => window.removeEventListener('examcraft-subject-books-updated', onExternalUpdate);
  }, []);

  // 新建科目书本弹窗状态
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState('ai'); // 'ai' | 'manual'
  const [newSubject, setNewSubject] = useState('数学');
  const [hasManualSubjectLock, setHasManualSubjectLock] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newEdition, setNewEdition] = useState('');
  const [newTextbook, setNewTextbook] = useState('');
  const [newTheme, setNewTheme] = useState('indigo');
  const [newFocusNote, setNewFocusNote] = useState('');
  const [newChaptersText, setNewChaptersText] = useState('');
  const [aiDraftChapters, setAiDraftChapters] = useState(null);
  const [aiDraftSources, setAiDraftSources] = useState([]);
  const [aiDraftSearchProvider, setAiDraftSearchProvider] = useState('none');
  const [createError, setCreateError] = useState('');

  // 新建科目 & AI 生成首本大纲弹窗状态
  const [isAddSubjectOpen, setIsAddSubjectOpen] = useState(false);
  const [customSubjectInput, setCustomSubjectInput] = useState('');
  const [customSubjectTextbook, setCustomSubjectTextbook] = useState('');
  const [customSubjectGoal, setCustomSubjectGoal] = useState('');
  const [generateOutlineOnAddSubject, setGenerateOutlineOnAddSubject] = useState(true);

  // 删除确认弹窗与编辑书册弹窗状态
  const [pendingDeleteBook, setPendingDeleteBook] = useState(null);
  const [deleteBookVideos, setDeleteBookVideos] = useState(true);
  const [editingBook, setEditingBook] = useState(null);
  const [editBookSubject, setEditBookSubject] = useState('');
  const [editBookTitle, setEditBookTitle] = useState('');
  const [editBookSubtitle, setEditBookSubtitle] = useState('');
  const [editBookTextbook, setEditBookTextbook] = useState('');
  const [editBookTheme, setEditBookTheme] = useState('indigo');

  useEffect(() => {
    const token = getToken();
    fetch('/api/model/config', {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        const resolvedConfig = res?.config || res?.model;
        if (res?.success && resolvedConfig) {
          setModelConfig(resolvedConfig);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
    } catch (e) {
      console.warn('保存课程书架数据失败:', e);
      showAppToast({type:'warning',title:'书架保存失败',message:'请检查浏览器存储空间，关闭页面前先导出笔记。'});
    }
  }, [books]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) || null,
    [books, activeBookId]
  );

  useEffect(() => {
    onBookActiveChange?.(Boolean(activeBook));
    return () => onBookActiveChange?.(false);
  }, [activeBook, onBookActiveChange]);

  const allSubjects = useMemo(() => {
    const merged = [...DEFAULT_SUBJECTS, ...customSubjects];
    books.forEach((book) => {
      if (book.subject && !merged.includes(book.subject)) {
        merged.push(book.subject);
      }
    });
    return merged;
  }, [customSubjects, books]);

  const filteredBooks = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      const matchesSubject = selectedSubject === '全部科目' || book.subject === selectedSubject;
      if (!matchesSubject) return false;
      if (!keyword) return true;
      return (
        book.title?.toLowerCase().includes(keyword) ||
        book.subtitle?.toLowerCase().includes(keyword) ||
        book.subject?.toLowerCase().includes(keyword) ||
        (book.chapters || []).some((ch) => ch.title?.toLowerCase().includes(keyword))
      );
    });
  }, [books, selectedSubject, searchQuery]);

  const [shelfSort,sortShelf]=useState('最近阅读');
  const [shelfMode,showShelf]=useState('书架');
  const [stars,onlyStars]=useState(false);
  const [grouped,groupShelf]=useState(true);
  const toggleFlag=(book,key)=>setBooks(prev=>prev.map(b=>b.id===book.id?{...b,[key]:!b[key]}:b));
  const groupedShelves = useMemo(() => {
    const groups = new Map();
    const orderedSubjects = selectedSubject === '全部科目' ? allSubjects : [selectedSubject];
    orderedSubjects.forEach((sub) => {
      groups.set(sub, []);
    });
    filteredBooks.filter(b=>!stars||b.starred).sort((a,b)=>
      Number(!!b.pinned)-Number(!!a.pinned) ||
      (shelfSort==='书名'?a.title.localeCompare(b.title,'zh'):shelfSort==='章节数'?b.chapters.length-a.chapters.length:
      (b.lastRead?.updatedAt||0)-(a.lastRead?.updatedAt||0))
    ).forEach((book) => {
      const sub = !grouped?'全部书册':book.subject || '其他科目';
      if (!groups.has(sub)) {
        groups.set(sub, []);
      }
      groups.get(sub).push(book);
    });
    return Array.from(groups.entries()).filter(([, items]) => items.length > 0);
  }, [filteredBooks, allSubjects, selectedSubject, stars, shelfSort, grouped]);

  const totalChapters = useMemo(
    () => books.reduce((sum, b) => sum + (Array.isArray(b.chapters) ? b.chapters.length : 0), 0),
    [books]
  );

  const handleOpenBookPage = (book) => {
    if (!book) return;
    setActiveBookId(book.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateBook = (updatedBook) => {
    setBooks((prev) => prev.map((b) => (b.id === updatedBook.id ? normalizeCourseBook(updatedBook) : b)));
  };

  const openCreateModal = (presetSubject = null) => {
    const hasExplicitPreset = Boolean(presetSubject) || selectedSubject !== '全部科目';
    const initialSubject = presetSubject || (selectedSubject === '全部科目' ? '' : selectedSubject);
    setCreateMode('ai');
    setNewSubject(initialSubject);
    setHasManualSubjectLock(hasExplicitPreset);
    setNewTheme(getThemeForSubject(initialSubject || '数学'));
    setNewTitle('');
    setNewSubtitle('');
    setNewEdition('');
    setNewTextbook('');
    setNewFocusNote('');
    setNewChaptersText('');
    setAiDraftChapters(null);
    setAiDraftSources([]);
    setAiDraftSearchProvider('none');
    setCreateError('');
    setIsCreateOpen(true);
    playPaperSlideSound();
  };

  const resolveEffectiveSubject = (rawSubject = newSubject, rawTitle = newTitle) => {
    const cleanSub = String(rawSubject || '').trim();
    if (cleanSub) return cleanSub;
    const cleanT = String(rawTitle || '').trim();
    const inferred = inferPaperSubject(cleanT);
    if (inferred && inferred !== '未分类') return inferred;
    return cleanT || '自命题专业课';
  };

  const handleAiGenerateDraftOutline = async () => {
    const cleanTitle = newTitle.trim();
    if (!cleanTitle && !newTextbook.trim()) {
      setCreateError('请至少输入书本/课程名称或参考教材，才能联网检索标准目录。');
      return null;
    }
    const effectiveSubject = resolveEffectiveSubject(newSubject, cleanTitle || newTextbook.trim());
    setCreateError('');
    setIsAiBusy(true);
    try {
      const payload = await requestAiCourseOutline({
        subject: effectiveSubject,
        title: cleanTitle || newTextbook.trim(),
        referenceTextbook: newTextbook.trim(),
        focusNote: newFocusNote.trim(),
        chapterCount: null
      });

      const generated = payload.data;
      if (!cleanTitle && generated.title) {
        setNewTitle(generated.title);
      }
      if (generated.subtitle) {
        setNewSubtitle(generated.subtitle);
      }
      if (generated.edition) {
        setNewEdition(generated.edition);
      }
      if (!newTextbook.trim() && generated.referenceTextbook) {
        setNewTextbook(generated.referenceTextbook);
      }
      setAiDraftChapters(generated.chapters);
      setAiDraftSources(Array.isArray(generated.outlineSources) ? generated.outlineSources : []);
      setAiDraftSearchProvider(generated.outlineSearchProvider || 'none');
      setNewChaptersText(generated.chapters.map((ch) => ch.title).join('\n'));
      playCardFlipSound();
      const searchHint = payload.searchMeta?.used
        ? `（已通过 ${payload.searchMeta.provider === 'deepseek' ? 'DeepSeek 搜索' : 'Tavily'} 参考 ${payload.searchMeta.sources.length} 条网上标准目录）`
        : '';
      showAppToast({
        type: 'success',
        title: '标准教材大纲已生成',
        message: `已按标准教材生成 ${generated.chapters.length} 章大纲${searchHint}。`
      });
      return payload;
    } catch (err) {
      setCreateError(err.message || '生成大纲失败，请重试');
      showAppToast({
        type: 'warning',
        title: '生成大纲未成功',
        message: err.message
      });
      return null;
    } finally {
      setIsAiBusy(false);
    }
  };

  const handleCreateBook = async (e) => {
    e.preventDefault();
    const titleInput = newTitle.trim();
    if (!titleInput && !newTextbook.trim()) {
      showAppToast({ type: 'warning', title: '请填写书本名称', message: '请先填写课程/书本名称。' });
      return;
    }

    const effectiveSubject = resolveEffectiveSubject(newSubject, titleInput || newTextbook.trim());
    if (effectiveSubject && !allSubjects.includes(effectiveSubject)) {
      setCustomSubjects(addCustomSubject(effectiveSubject));
    }

    // 在「联网按教材生成」模式下，若尚未先预览生成，点主按钮直接一键联网生成并上架打开
    if (createMode === 'ai' && (!Array.isArray(aiDraftChapters) || aiDraftChapters.length === 0)) {
      const payload = await handleAiGenerateDraftOutline();
      if (!payload?.data) return;
      const generated = payload.data;
      const createdBook = normalizeCourseBook({
        id: `book-${Date.now()}`,
        subject: effectiveSubject,
        title: titleInput || generated.title || `${effectiveSubject}标准讲义`,
        subtitle: generated.subtitle || `${effectiveSubject} · 标准教材体系`,
        edition: generated.edition || '标准教材大纲',
        referenceTextbook: generated.referenceTextbook || newTextbook.trim() || undefined,
        outlineSources: Array.isArray(generated.outlineSources) ? generated.outlineSources : [],
        outlineSearchProvider: generated.outlineSearchProvider || 'none',
        theme: newTheme || getThemeForSubject(effectiveSubject),
        chapters: generated.chapters
      });
      setBooks((prev) => [createdBook, ...prev]);
      setIsCreateOpen(false);
      setSelectedSubject(effectiveSubject);
      setActiveBookId(createdBook.id);
      return;
    }

    const chapters = createMode === 'ai' && Array.isArray(aiDraftChapters) && aiDraftChapters.length > 0
      ? aiDraftChapters
      : buildChaptersFromLines(newChaptersText);

    const createdBook = normalizeCourseBook({
      id: `book-${Date.now()}`,
      subject: effectiveSubject,
      title: titleInput || newTextbook.trim(),
      subtitle: newSubtitle.trim() || `${effectiveSubject} · 按大纲系统学习`,
      edition: newEdition.trim() || (createMode === 'ai' ? '标准教材大纲' : '自编目录'),
      referenceTextbook: newTextbook.trim() || undefined,
      outlineSources: createMode === 'ai' ? aiDraftSources : [],
      outlineSearchProvider: createMode === 'ai' ? aiDraftSearchProvider : 'none',
      theme: newTheme || getThemeForSubject(effectiveSubject),
      chapters
    });

    setBooks((prev) => [createdBook, ...prev]);
    setIsCreateOpen(false);
    setSelectedSubject(effectiveSubject);
    setActiveBookId(createdBook.id);
    playPaperSlideSound();
    showAppToast({
      type: 'success',
      title: '新书已上架',
      message: `《${createdBook.title}》已放入「${createdBook.subject}」书架。`
    });
  };

  const handleAddSubjectSubmit = async (e) => {
    e.preventDefault();
    const trimmed = customSubjectInput.trim();
    if (!trimmed) return;

    const updatedSubjects = addCustomSubject(trimmed);
    setCustomSubjects(updatedSubjects);
    setSelectedSubject(trimmed);

    if (!generateOutlineOnAddSubject) {
      setCustomSubjectInput('');
      setIsAddSubjectOpen(false);
      playPaperSlideSound();
      showAppToast({
        type: 'success',
        title: '已添加新科目',
        message: `科目「${trimmed}」已创建，可随时点击「新建科目书本」补充大纲。`
      });
      return;
    }

    setIsAiBusy(true);
    try {
      const payload = await requestAiCourseOutline({
        subject: trimmed,
        title: `${trimmed}核心课程大纲`,
        referenceTextbook: customSubjectTextbook.trim(),
        targetGoal: customSubjectGoal.trim(),
        chapterCount: null
      });
      const generated = payload.data;
      const createdBook = normalizeCourseBook({
        id: `book-${Date.now()}`,
        subject: trimmed,
        title: generated.title || `${trimmed}核心课程大纲`,
        subtitle: generated.subtitle || `${trimmed} · 系统知识大纲`,
        edition: generated.edition || '标准教材大纲',
        referenceTextbook: generated.referenceTextbook || customSubjectTextbook.trim() || undefined,
        outlineSources: Array.isArray(generated.outlineSources) ? generated.outlineSources : [],
        outlineSearchProvider: generated.outlineSearchProvider || 'none',
        theme: getThemeForSubject(trimmed),
        chapters: generated.chapters
      });
      setBooks((prev) => [createdBook, ...prev]);
      setCustomSubjectInput('');
      setCustomSubjectTextbook('');
      setIsAddSubjectOpen(false);
      setActiveBookId(createdBook.id);
      playCardFlipSound();
      const searchTag = payload.searchMeta?.used
        ? `（联网参考 ${payload.searchMeta.sources.length} 条网上目录 · ${payload.searchMeta.provider === 'deepseek' ? 'DeepSeek 搜索' : 'Tavily'}）`
        : '';
      showAppToast({
        type: 'success',
        title: '科目与教材大纲已就绪',
        message: `已创建科目「${trimmed}」并生成 ${createdBook.chapters.length} 章大纲${searchTag}。`
      });
    } catch (err) {
      // 如果未配置 API Key 或接口异常，仍创建科目并使用基础大纲模板保底，避免卡住流程
      const fallbackBook = normalizeCourseBook({
        id: `book-${Date.now()}`,
        subject: trimmed,
        title: `${trimmed}课程学习大纲`,
        subtitle: `${trimmed} · 待扩展大纲体系`,
        edition: '基础模板大纲',
        referenceTextbook: customSubjectTextbook.trim() || undefined,
        theme: getThemeForSubject(trimmed),
        chapters: buildChaptersFromLines('第一章 学科导论与核心概念\n第二章 重点理论与方法体系\n第三章 真题拆解与综合应用')
      });
      setBooks((prev) => [fallbackBook, ...prev]);
      setCustomSubjectInput('');
      setCustomSubjectTextbook('');
      setIsAddSubjectOpen(false);
      setActiveBookId(fallbackBook.id);
      showAppToast({
        type: 'warning',
        title: '已创建科目并启用基础大纲',
        message: `${err.message}；已先为你建立《${fallbackBook.title}》基础大纲，配置模型后可随时点击「AI 按教材重排大纲」。`
      });
    } finally {
      setIsAiBusy(false);
    }
  };

  const handleAiRegenerateForActiveBook = async (targetBook) => {
    if (!targetBook) return;
    setIsAiBusy(true);
    try {
      const payload = await requestAiCourseOutline({
        subject: targetBook.subject,
        title: targetBook.title,
        referenceTextbook: targetBook.referenceTextbook || '',
        targetGoal: targetBook.subtitle || '',
        chapterCount: null
      });
      const generated = payload.data;
      const updated = normalizeCourseBook({
        ...targetBook,
        subtitle: generated.subtitle || targetBook.subtitle,
        edition: generated.edition || '标准教材大纲',
        referenceTextbook: generated.referenceTextbook || targetBook.referenceTextbook,
        outlineSources: Array.isArray(generated.outlineSources) ? generated.outlineSources : (targetBook.outlineSources || []),
        outlineSearchProvider: generated.outlineSearchProvider || targetBook.outlineSearchProvider || 'none',
        chapters: generated.chapters
      });
      handleUpdateBook(updated);
      playCardFlipSound();
      const searchTag = payload.searchMeta?.used
        ? `，已参考 ${payload.searchMeta.sources.length} 条网上目录（${payload.searchMeta.provider === 'deepseek' ? 'DeepSeek 搜索' : 'Tavily'}）`
        : '';
      showAppToast({
        type: 'success',
        title: '已按教材更新大纲',
        message: `《${updated.title}》已刷新为 ${updated.chapters.length} 章标准教材大纲${searchTag}。`
      });
    } catch (err) {
      showAppToast({
        type: 'warning',
        title: 'AI 生成大纲失败',
        message: err.message
      });
    } finally {
      setIsAiBusy(false);
    }
  };

  const handleAiExplainTopic = async (targetBook, chapterIdx, targetTopic, options = {}) => {
    if (!targetBook || !targetTopic) return { ok: false, error: '无效小节' };
    const chapter = targetBook.chapters?.[chapterIdx];
    const targetBookId = targetBook.id;
    const targetTopicId = targetTopic.id;
    setExplainingTopicIds((prev) => (prev.includes(targetTopicId) ? prev : [...prev, targetTopicId]));
    try {
      const payload = await requestAiExplainTopic({
        subject: targetBook.subject,
        bookTitle: targetBook.title,
        referenceTextbook: targetBook.referenceTextbook || '',
        chapterTitle: chapter?.title || '',
        topicTitle: targetTopic.title,
        videoContext: options?.videoContext || '',
        scope: options?.scope,
        context: options?.context
      });
      const explained = payload.data;
      if (options?.preview) return { ok: true, data: explained };
      // 使用函数式更新合并到最新 books，避免快速切节并发请求互相覆盖
      setBooks((prevBooks) =>
        prevBooks.map((bk) => {
          if (bk.id !== targetBookId) return bk;
          const nextChapters = (bk.chapters || []).map((ch, idx) => {
            if (idx !== chapterIdx) return ch;
            return {
              ...ch,
              topics: (ch.topics || []).map((tp) =>
                tp.id === targetTopicId
                  ? {
                      ...tp,
                      ...(explained.extension !== undefined ? { extension: explained.extension } : {}),
                      ...(explained.practice !== undefined ? { practice: explained.practice } : {}),
                      focusPoint: explained.focusPoint || tp.focusPoint,
                      commonPitfall: explained.commonPitfall || tp.commonPitfall,
                      videoStudyGuide: explained.videoStudyGuide || tp.videoStudyGuide || '',
                      memoryHook: explained.memoryHook || tp.memoryHook || '',
                      comparisonTable: explained.comparisonTable || tp.comparisonTable || null,
                      videoAlignedClassroomId: options?.videoAlignedClassroomId || tp.videoAlignedClassroomId || '',
                      plainIntuition: explained.plainIntuition || tp.plainIntuition,
                      definition: explained.definition || tp.definition,
                      whyNeeded: explained.whyNeeded || tp.whyNeeded,
                      prerequisites: Array.isArray(explained.prerequisites) && explained.prerequisites.length > 0
                        ? explained.prerequisites
                        : tp.prerequisites,
                      derivationSteps: Array.isArray(explained.derivationSteps) && explained.derivationSteps.length > 0
                        ? explained.derivationSteps
                        : tp.derivationSteps,
                      examMethods: Array.isArray(explained.examMethods) && explained.examMethods.length > 0
                        ? explained.examMethods
                        : tp.examMethods,
                      workedExample: explained.workedExample || tp.workedExample,
                      quickCheck: explained.quickCheck || tp.quickCheck,
                      visualSpec: explained.visualSpec || tp.visualSpec || null
                    }
                  : tp
              )
            };
          });
          return normalizeCourseBook({ ...bk, chapters: nextChapters });
        })
      );
      if (!options?.silent) {
        playCardFlipSound();
        showAppToast({
          type: 'success',
          title: '已更新本节内容',
          message: `「${targetTopic.title}」已刷新完毕（${payload.modelName || 'AI 模型'}）。`
        });
      }
      return { ok: true };
    } catch (err) {
      if (!options?.silent) {
        showAppToast({
          type: 'warning',
          title: '更新本节内容失败',
          message: err.message
        });
      }
      return { ok: false, error: err.message || '请求失败' };
    } finally {
      setExplainingTopicIds((prev) => prev.filter((id) => id !== targetTopicId));
    }
  };

  const handleAiAskTutor = async ({ book: targetBook, chapter, topic, question, history }) => {
    return requestAiCourseTutor({
      subject: targetBook?.subject,
      bookTitle: targetBook?.title,
      referenceTextbook: targetBook?.referenceTextbook || '',
      chapterTitle: chapter?.title || '',
      topicTitle: topic?.title || '',
      definition: topic?.definition || '',
      whyNeeded: topic?.whyNeeded || '',
      question,
      history
    });
  };

  const handleAiGenerateNotes = async ({ book: targetBook, chapter, topic, instruction, scope }) => {
    const chapterTopics = Array.isArray(chapter?.topics)
      ? chapter.topics.map((tp) => ({
          title: tp.title,
          mastery: tp.mastery || (tp.completed ? 'mastered' : 'none')
        }))
      : [];
    const payload = await requestAiGenerateCourseNotes({
      subject: targetBook?.subject,
      bookTitle: targetBook?.title,
      referenceTextbook: targetBook?.referenceTextbook || '',
      chapterTitle: chapter?.title || '',
      chapterTags: Array.isArray(chapter?.tags) ? chapter.tags : [],
      chapterTopics,
      topicTitle: topic?.title || '',
      topicMastery: topic?.mastery || (topic?.completed ? 'mastered' : 'none'),
      topicDefinition: topic?.definition || topic?.keyPoints || '',
      existingNotes: topic?.notes || '',
      instruction,
      scope
    });
    return payload.notes;
  };

  const handleStartCourseDrill = async ({
    book: targetBook,
    chapter = null,
    topic = null,
    topics: targetTopics = [],
    mode = 'topic'
  }) => {
    const effectiveTopics = Array.isArray(targetTopics) && targetTopics.length > 0
      ? targetTopics
      : (topic ? [topic] : []);
    if (!targetBook || effectiveTopics.length === 0 || isGeneratingDrill) return;

    const normalizedScope = mode === 'final'
      ? 'final'
      : mode === 'midterm'
        ? 'midterm'
        : (mode === 'chapter' || mode === 'chapter-weak')
          ? 'chapter'
          : 'topic';
    const defaultCount = normalizedScope === 'final'
      ? 10
      : normalizedScope === 'midterm'
        ? 8
        : normalizedScope === 'chapter'
          ? 6
          : 4;
    const scopeLabel = normalizedScope === 'final'
      ? '期末总测'
      : normalizedScope === 'midterm'
        ? '期中测试'
        : normalizedScope === 'chapter'
          ? '章测'
          : '节测';

    setIsGeneratingDrill(true);
    try {
      const payload = await requestAiGenerateCourseDrill({
        subject: targetBook.subject,
        bookTitle: targetBook.title,
        referenceTextbook: targetBook.referenceTextbook || '',
        chapterTitle: chapter?.title || (normalizedScope === 'midterm' ? '期中前半程综合' : normalizedScope === 'final' ? '全书综合总测' : ''),
        chapterTags: Array.isArray(chapter?.tags) ? chapter.tags : [],
        topics: effectiveTopics.map((tp) => ({
          title: tp.title,
          chapterTitle: tp.chapterTitle || chapter?.title || '',
          mastery: tp.mastery || (tp.completed ? 'mastered' : 'none'),
          definition: tp.definition || tp.brief || ''
        })),
        mode: normalizedScope,
        questionCount: defaultCount
      });

      const quizMeta = {
        bookId: targetBook.id,
        bookTitle: targetBook.title,
        subject: targetBook.subject,
        chapterId: chapter?.id || null,
        chapterTitle: chapter?.title || '',
        topicId: topic?.id || null,
        topicTitle: topic?.title || '',
        quizScope: normalizedScope
      };

      const mountedQuiz = normalizeCourseQuiz(
        {
          ...payload.paper,
          isCourseQuiz: true,
          quizScope: normalizedScope,
          quizMeta,
          createdAt: Date.now()
        },
        quizMeta
      );

      // 挂载到课本对应层级并同步写入 localStorage（防止紧接着跳转进考场卸载 CoursesView 导致尚未落盘）
      const baseBooks = books.length > 0 ? books : loadStoredBooks();
      const nextBooks = baseBooks.map((bk) => {
        if (bk.id !== targetBook.id) return bk;
        if (normalizedScope === 'midterm' || normalizedScope === 'final') {
          return normalizeCourseBook({
            ...bk,
            exams: [mountedQuiz, ...(Array.isArray(bk.exams) ? bk.exams : [])]
          });
        }
        const nextChapters = (bk.chapters || []).map((ch) => {
          if (chapter?.id ? ch.id !== chapter.id : ch.title !== chapter?.title) return ch;
          if (normalizedScope === 'chapter') {
            return {
              ...ch,
              quizzes: [mountedQuiz, ...(Array.isArray(ch.quizzes) ? ch.quizzes : [])]
            };
          }
          return {
            ...ch,
            topics: (ch.topics || []).map((tp) =>
              (topic?.id ? tp.id === topic.id : tp.title === topic?.title)
                ? { ...tp, quizzes: [mountedQuiz, ...(Array.isArray(tp.quizzes) ? tp.quizzes : [])] }
                : tp
            )
          };
        });
        return normalizeCourseBook({ ...bk, chapters: nextChapters });
      });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextBooks));
        window.dispatchEvent(new CustomEvent('examcraft-subject-books-updated', { detail: nextBooks }));
      } catch {}
      setBooks(nextBooks);

      playCardFlipSound();
      showAppToast({
        type: 'success',
        title: `随书${scopeLabel}已挂载并备好`,
        message: `《${mountedQuiz.title}》（${mountedQuiz.questionCount} 题）已挂入课本中，随时可重做或拷贝到试卷库。`
      });
      onStartExam?.(mountedQuiz);
    } catch (err) {
      showAppToast({
        type: 'warning',
        title: `随书${scopeLabel}生成失败`,
        message: err.message || '请检查模型配置后重试'
      });
    } finally {
      setIsGeneratingDrill(false);
    }
  };

  const openEditModal = (book) => {
    if (!book) return;
    setEditingBook(book);
    setEditBookSubject(book.subject || '');
    setEditBookTitle(book.title || '');
    setEditBookSubtitle(book.subtitle || '');
    setEditBookTextbook(book.referenceTextbook || '');
    setEditBookTheme(book.theme || getThemeForSubject(book.subject));
    playPaperSlideSound();
  };

  const handleSaveBookEdit = (e) => {
    e.preventDefault();
    if (!editingBook) return;
    const nextSubject = editBookSubject.trim() || editingBook.subject || '自命题专业课';
    const nextTitle = editBookTitle.trim() || editingBook.title;
    if (nextSubject && !DEFAULT_SUBJECTS.includes(nextSubject) && !customSubjects.includes(nextSubject)) {
      const updatedCustoms = addCustomSubject(nextSubject);
      setCustomSubjects(updatedCustoms);
    }
    const updatedBook = normalizeCourseBook({
      ...editingBook,
      subject: nextSubject,
      title: nextTitle,
      subtitle: editBookSubtitle.trim() || editingBook.subtitle,
      referenceTextbook: editBookTextbook.trim() || editingBook.referenceTextbook,
      theme: editBookTheme || getThemeForSubject(nextSubject)
    });
    handleUpdateBook(updatedBook);
    setEditingBook(null);
    playCardFlipSound();
    showAppToast({
      type: 'success',
      title: '书本信息已更新',
      message: `《${updatedBook.title}》已归类至「${updatedBook.subject}」书架。`
    });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteBook) return;
    const book = pendingDeleteBook;
    const shouldDeleteVideos = deleteBookVideos;
    setBooks((prev) => prev.filter((item) => item.id !== book.id));
    if (activeBookId === book.id) {
      setActiveBookId(null);
    }
    setPendingDeleteBook(null);
    setDeleteBookVideos(true);
    playPaperSlideSound();

    if (shouldDeleteVideos && book.id) {
      const prefix = `${book.id}::`;
      removeLocalOpenMaicBindings({ topicPrefixes: [prefix] });
      if (getToken()) {
        try {
          const cleanup = await apiCleanupOpenMaicBindings({
            topicPrefixes: [prefix],
            deleteRemote: true
          });
          if (cleanup?.failedStageIds?.length > 0) {
            showAppToast({
              type: 'warning',
              title: '书本已下架，部分教学视频待清理',
              message: `${cleanup.failedStageIds.length} 节 OpenMAIC 视频暂未响应（请确认服务在线）。`
            });
            return;
          }
          const deletedCount = (cleanup?.deletedStageIds?.length || 0);
          showAppToast({
            type: 'info',
            title: '书本已下架',
            message: deletedCount > 0
              ? `已移除《${book.title}》并级联删除 ${deletedCount} 节关联教学视频与音频。`
              : `已从书架移除《${book.title}》（无待删关联教学视频）。`
          });
          return;
        } catch (err) {
          showAppToast({
            type: 'warning',
            title: '书本已下架，远端视频清理失败',
            message: err?.message || '请稍后检查 OpenMAIC 服务状态。'
          });
          return;
        }
      }
    }

    showAppToast({
      type: 'info',
      title: '书本已下架',
      message: `已从书架移除《${book.title}》。`
    });
  };

  // 点击书架上的书本后，直接切换为正常整页大纲学习视图（非弹窗）
  if (activeBook) {
    return (
      <CourseBookPageView
        book={activeBook}
        onBack={() => setActiveBookId(null)}
        onPatchTopic={(bookId, chapterIndex, topicId, patch) => setBooks(prev=>prev.map(bk=>bk.id!==bookId ? bk : {
          ...bk, chapters:bk.chapters.map((ch,i)=>i!==chapterIndex ? ch : {...ch,topics:ch.topics.map(t=>t.id===topicId ? {...t,...patch(t)} : t)})
        }))}
        onUpdateBook={handleUpdateBook}
        onAiRegenerateOutline={handleAiRegenerateForActiveBook}
        onAiExplainTopic={handleAiExplainTopic}
        onAiAskTutor={handleAiAskTutor}
        onAiGenerateNotes={handleAiGenerateNotes}
        onStartDrill={handleStartCourseDrill}
        onTakeExistingQuiz={(qz) => onStartExam?.(qz)}
        onCopyQuizToLibrary={onCopyQuizToLibrary}
        onViewQuizReport={onViewSubmissionById}
        isGeneratingDrill={isGeneratingDrill}
        isAiGenerating={isAiBusy}
        explainingTopicId={explainingTopicIds[0] || null}
        explainingTopicIds={explainingTopicIds}
        modelConfig={modelConfig}
      />
    );
  }

  return (
    <div className="w-full max-w-[1560px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-20 lg:pb-8 space-y-5 sm:space-y-6">
      {/* Top Study Bookshelf Header (Warm, Uncluttered Library Banner) */}
      <div className="rounded-2xl border border-amber-900/14 dark:border-slate-700/80 bg-gradient-to-br from-[#fffdf8] via-[#f8f3e7] to-[#efe7d6] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/90 p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
          <div className="space-y-1 sm:space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-amber-900/70 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 font-semibold text-amber-900 dark:text-amber-300">
                <span className="material-symbols-outlined text-[14px]">auto_stories</span>
                <span>自习室 · 科目书架</span>
              </span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline-flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${modelConfig?.hasApiKey ? 'bg-emerald-600' : 'bg-slate-400'}`} aria-hidden="true" />
                <span>
                  {modelConfig?.hasApiKey
                    ? `AI 引擎就绪 (${modelConfig.modelName || 'LLM'})`
                    : '未配置 API Key（支持手动建大纲）'}
                </span>
              </span>
              {modelConfig?.hasWebSearch && (
                <span className="hidden sm:inline-flex items-center gap-2">
                  <span aria-hidden="true">·</span>
                  <span>
                    联网搜索：{modelConfig.effectiveSearchProvider === 'deepseek' ? 'DeepSeek' : 'Tavily'}
                  </span>
                </span>
              )}
            </div>
            <h1 className="font-headline-sm text-xl sm:text-[28px] font-bold text-slate-900 dark:text-white tracking-tight">
              科目课程书架
            </h1>
            <p className="hidden sm:block text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              按科目陈列精装课程书册，点击任意书本即可展开书页大纲学习；支持联网检索标准教材目录并按章精讲。
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
            <div className="flex items-center justify-between sm:justify-start gap-4 px-4 py-2 rounded-xl bg-[#fffdf8]/90 dark:bg-slate-800/80 border border-amber-900/12 dark:border-slate-700 text-xs shadow-2xs">
              <div>
                <div className="text-slate-400 dark:text-slate-500">上架书册</div>
                <div className="font-mono text-sm sm:text-base font-bold text-slate-800 dark:text-white">{books.length} 本</div>
              </div>
              <div className="w-px h-6 bg-amber-900/10 dark:bg-slate-700" />
              <div>
                <div className="text-slate-400 dark:text-slate-500">涵盖科目</div>
                <div className="font-mono text-sm sm:text-base font-bold text-slate-800 dark:text-white">
                  {new Set(books.map((b) => b.subject)).size} 科
                </div>
              </div>
              <div className="w-px h-6 bg-amber-900/10 dark:bg-slate-700" />
              <div>
                <div className="text-slate-400 dark:text-slate-500">大纲章数</div>
                <div className="font-mono text-sm sm:text-base font-bold text-slate-800 dark:text-white">{totalChapters} 章</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium shadow-xs hover:bg-primary-hover transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">library_add</span>
              <span>新建科目书本</span>
            </button>
          </div>
        </div>

        {/* Subject Filter Pills + Search */}
        <div className="mt-4 sm:mt-5 pt-3.5 sm:pt-4 border-t border-amber-900/10 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0 sm:flex-wrap sm:overflow-visible -mx-1 px-1">
            {['全部科目', ...allSubjects].map((sub) => {
              const isSelected = selectedSubject === sub;
              const count = sub === '全部科目'
                ? books.length
                : books.filter((b) => b.subject === sub).length;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    playPaperSlideSound();
                    setSelectedSubject(sub);
                  }}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                      : 'bg-white/75 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-amber-900/10 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{sub}</span>
                  <span className={`font-mono text-[10px] ${isSelected ? 'opacity-80' : 'text-slate-400'}`}>
                    {count}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setCustomSubjectInput('');
                setCustomSubjectTextbook('');
                setCustomSubjectGoal('');
                setGenerateOutlineOnAddSubject(true);
                setIsAddSubjectOpen(true);
                playPaperSlideSound();
              }}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border border-dashed border-primary/40 text-primary hover:bg-primary/5 transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
              <span>新建科目 · AI 建大纲</span>
            </button>
          </div>

          <div className="relative w-full md:w-64 shrink-0">
            <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索书名、科目或大纲章节..."
              className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-white/90 dark:bg-slate-800 border border-amber-900/15 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
        </div>
      </div>

      {/* Unified Shelf View Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
        <div className="inline-flex items-center p-1 rounded-xl bg-amber-900/6 dark:bg-slate-800/80 border border-amber-900/10 dark:border-slate-700/70">
          {[
            ['书架', 'grid_view'],
            ['紧凑', 'apps'],
            ['列表', 'view_list']
          ].map(([mode, icon]) => {
            const active = mode === shelfMode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => showShelf(mode)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{icon}</span>
                <span>{mode}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={stars}
            onClick={() => onlyStars(!stars)}
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              stars
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300 font-semibold'
                : 'bg-white/80 dark:bg-slate-800/70 border-amber-900/12 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">star</span>
            <span>仅收藏</span>
          </button>
          <button
            type="button"
            aria-pressed={grouped}
            onClick={() => groupShelf(!grouped)}
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              grouped
                ? 'bg-primary/10 border-primary/35 text-primary font-semibold'
                : 'bg-white/80 dark:bg-slate-800/70 border-amber-900/12 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">category</span>
            <span>按学科分组</span>
          </button>
          <select
            aria-label="书册排序"
            value={shelfSort}
            onChange={(e) => sortShelf(e.target.value)}
            className="h-8 px-2.5 rounded-xl bg-white/80 dark:bg-slate-800/70 border border-amber-900/12 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/35 cursor-pointer"
          >
            {['最近阅读', '书名', '章节数'].map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </select>
        </div>
      </div>
      {/* Subject-Grouped Wooden Bookshelves */}
      {groupedShelves.length > 0 ? (
        <div className="space-y-8">
          {groupedShelves.map(([subject, shelfBooks]) => (
            <section key={subject} className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2.5">
                  <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold font-label-mono ${getSubjectBadgeStyle(subject)}`}>
                    {subject}
                  </span>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {shelfBooks.length} 本书册
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openCreateModal(subject)}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primary dark:text-slate-400 dark:hover:text-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]">add_circle</span>
                  <span>在此科目添书 / 生成大纲</span>
                </button>
              </div>

              <div className="relative rounded-2xl bg-gradient-to-b from-[#f8f3e8]/85 via-[#f2ead8]/90 to-[#e8dec9]/95 dark:from-slate-900/75 dark:to-slate-900/95 border border-amber-900/12 dark:border-slate-800 px-3 sm:px-7 pt-6 sm:pt-8 pb-3.5 shadow-[inset_0_12px_28px_-18px_rgba(92,62,28,0.18)]">
                <div className={shelfMode==='列表'?'divide-y divide-current/10 pb-4': 'grid grid-cols-2 justify-items-center sm:flex sm:flex-wrap sm:items-end gap-5 sm:gap-8 pb-4'}>
                  <AnimatePresence>
                    {shelfBooks.map((book) => (
                      <SubjectBookShelfCard mode={shelfMode} toggle={toggleFlag}
                        key={book.id}
                        book={book}
                        onOpen={handleOpenBookPage}
                        onEdit={openEditModal}
                        onDelete={(target) => setPendingDeleteBook(target)}
                      />
                    ))}
                  </AnimatePresence>
                </div>

                <div className="wood-shelf-ledge h-4 rounded-md w-full" aria-hidden="true" />
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-amber-900/20 dark:border-slate-700 bg-[#fdfaf2]/70 dark:bg-slate-900/50 py-14 px-6 text-center space-y-3">
          <span className="material-symbols-outlined text-4xl text-amber-700/60 dark:text-slate-500">
            menu_book
          </span>
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">
            {stars?'没有符合条件的收藏':books.length === 0 ? '书架暂时空空如也' : `「${selectedSubject}」书架暂无书册`}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {books.length === 0
              ? '点击下方按钮新建科目书本，并让 AI 自动生成完整学习大纲。'
              : '点击下方按钮即可为当前科目新建书本，并让 AI 自动生成完整学习大纲。'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              新建书本并生成大纲
            </button>
            {books.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSubject('全部科目');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                查看全部科目
              </button>
            )}
          </div>
        </div>
      )}

      {/* Create New Subject Book Modal (Clean 2-Tab Design) */}
      <AnimatePresence>
        {isCreateOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => !isAiBusy && setIsCreateOpen(false)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              onSubmit={handleCreateBook}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-4 sm:p-6 space-y-4 my-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-lg font-bold text-slate-900 dark:text-white">
                  新建科目书本
                </h3>
                <button
                  type="button"
                  disabled={isAiBusy}
                  onClick={() => setIsCreateOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-40"
                  aria-label="关闭"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              {/* Mode Switch Tabs */}
              <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium">
                <button
                  type="button"
                  disabled={isAiBusy}
                  onClick={() => setCreateMode('ai')}
                  className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    createMode === 'ai'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">travel_explore</span>
                  <span>联网按标准教材生成</span>
                </button>
                <button
                  type="button"
                  disabled={isAiBusy}
                  onClick={() => setCreateMode('manual')}
                  className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    createMode === 'manual'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">edit_note</span>
                  <span>手动编写目录</span>
                </button>
              </div>

              {/* Primary Input: Exam / Course Name First (with auto subject detection) */}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  考试 / 课程名称 *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={newTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewTitle(val);
                    if (!hasManualSubjectLock) {
                      const inferred = inferPaperSubject(val.trim());
                      if (inferred && inferred !== '未分类') {
                        setNewSubject(inferred);
                        setNewTheme(getThemeForSubject(inferred));
                      } else if (!val.trim()) {
                        setNewSubject('');
                      }
                    }
                  }}
                  placeholder="例如：考研数二 / 408 数据结构 / 软考架构师 / 大学物理"
                  className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              {/* Editable Subject + Quick Pills + Cover Color Dots */}
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        归属科目（可点选或直接输入）
                      </label>
                      {!hasManualSubjectLock && newSubject && (
                        <span className="text-[10px] font-medium text-primary">✨ 已自动匹配</span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={newSubject}
                      onChange={(e) => {
                        const sub = e.target.value;
                        setHasManualSubjectLock(Boolean(sub.trim()));
                        setNewSubject(sub);
                        if (sub.trim()) {
                          setNewTheme(getThemeForSubject(sub.trim()));
                        }
                      }}
                      placeholder="留空按名称自动归类，或直接填新科目..."
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      封面色
                    </label>
                    <div className="flex items-center gap-1.5 py-1">
                      {Object.entries(BOOK_COVER_THEMES).map(([key, item]) => (
                        <button
                          key={key}
                          type="button"
                          title={item.name}
                          onClick={() => setNewTheme(key)}
                          className={`w-6 h-6 rounded-full bg-gradient-to-br ${item.coverClass} transition-transform ${
                            newTheme === key ? 'ring-2 ring-offset-2 ring-primary scale-110' : 'opacity-75 hover:opacity-100'
                          }`}
                          aria-label={item.name}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Quick Subject Selector Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {allSubjects.map((sub) => {
                    const isPicked = newSubject === sub;
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          setHasManualSubjectLock(true);
                          setNewSubject(sub);
                          setNewTheme(getThemeForSubject(sub));
                        }}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                          isPicked
                            ? 'bg-primary text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-primary hover:bg-primary/10'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>
              </div>

              {createMode === 'ai' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      指定参考标准教材（选填）
                    </label>
                    <input
                      type="text"
                      value={newTextbook}
                      onChange={(e) => setNewTextbook(e.target.value)}
                      placeholder="例如：浙大《概率论与数理统计》第五版；留空自动匹配经典教材"
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      学习范围或侧重（选填）
                    </label>
                    <input
                      type="text"
                      value={newFocusNote}
                      onChange={(e) => setNewFocusNote(e.target.value)}
                      placeholder="例如：仅限考研数一范围 / 侧重微积分上册"
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span className={`material-symbols-outlined text-[14px] ${isAiBusy ? 'animate-spin text-primary' : 'text-sky-600'}`}>
                      {isAiBusy ? 'progress_activity' : 'travel_explore'}
                    </span>
                    <span>
                      {isAiBusy
                        ? '正在联网检索网上标准教材目录并编排章节，请稍候...'
                        : modelConfig?.hasWebSearch
                        ? `将通过 ${modelConfig.effectiveSearchProvider === 'deepseek' ? 'DeepSeek 搜索' : 'Tavily'} 检索网上标准教材真实目录，按实际章数自动编排。`
                        : '将按该学科公认标准教材实际章数自动编排（可在管理后台开启联网检索）。'}
                    </span>
                  </p>

                  {createError && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                      <span className="material-symbols-outlined text-[15px] shrink-0 mt-0.5">error</span>
                      <span>{createError}</span>
                    </div>
                  )}

                  {Array.isArray(aiDraftChapters) && aiDraftChapters.length > 0 && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-emerald-500/30 p-3 max-h-44 overflow-y-auto space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        <span>
                          已按标准教材生成 {aiDraftChapters.length} 章
                          {aiDraftSources.length > 0 ? ` · 参考 ${aiDraftSources.length} 条网上来源` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={handleAiGenerateDraftOutline}
                          disabled={isAiBusy}
                          className="text-primary hover:underline"
                        >
                          重新检索
                        </button>
                      </div>
                      {aiDraftChapters.map((ch, idx) => (
                        <div key={ch.id || idx} className="text-xs border-l-2 border-primary/40 pl-2.5">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{ch.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {(ch.topics || []).map((t) => t.title).join(' · ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    章节目录（每行一章）
                  </label>
                  <textarea
                    rows={5}
                    value={newChaptersText}
                    onChange={(e) => setNewChaptersText(e.target.value)}
                    placeholder={'第一章 函数与极限\n第二章 导数与微分\n第三章 微分中值定理与导数应用'}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {createMode === 'ai' && (!aiDraftChapters || aiDraftChapters.length === 0) ? (
                  <button
                    type="button"
                    disabled={isAiBusy}
                    onClick={handleAiGenerateDraftOutline}
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-primary disabled:opacity-40"
                  >
                    {isAiBusy ? '正在联网检索...' : '先预览章节目录'}
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isAiBusy}
                    onClick={() => setIsCreateOpen(false)}
                    className="px-3.5 py-2 rounded-xl text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={isAiBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
                  >
                    {isAiBusy && (
                      <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                    )}
                    <span>
                      {isAiBusy
                        ? '正在检索生成...'
                        : createMode === 'ai' && (!aiDraftChapters || aiDraftChapters.length === 0)
                        ? '联网生成并上架'
                        : '确认上架'}
                    </span>
                  </button>
                </div>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Subject Modal */}
      <AnimatePresence>
        {isAddSubjectOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !isAiBusy && setIsAddSubjectOpen(false)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              onSubmit={handleAddSubjectSubmit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-lg font-bold text-slate-900 dark:text-white">
                  新建科目
                </h3>
                <button
                  type="button"
                  disabled={isAiBusy}
                  onClick={() => setIsAddSubjectOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  科目名称 *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={customSubjectInput}
                  onChange={(e) => setCustomSubjectInput(e.target.value)}
                  placeholder="例如：概率论与数理统计 / 计算机网络 / 离散数学"
                  className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={generateOutlineOnAddSubject}
                  onChange={(e) => setGenerateOutlineOnAddSubject(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  同时联网检索标准教材目录并生成首本书册
                </span>
              </label>

              {generateOutlineOnAddSubject && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      指定参考标准教材（选填）
                    </label>
                    <input
                      type="text"
                      value={customSubjectTextbook}
                      onChange={(e) => setCustomSubjectTextbook(e.target.value)}
                      placeholder="例如：谢希仁《计算机网络》；留空自动匹配"
                      className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      范围偏好（选填）
                    </label>
                    <input
                      type="text"
                      value={customSubjectGoal}
                      onChange={(e) => setCustomSubjectGoal(e.target.value)}
                      placeholder="例如：408 统考范围 / 本科一学期核心"
                      className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isAiBusy}
                  onClick={() => setIsAddSubjectOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isAiBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
                >
                  {isAiBusy && (
                    <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                  )}
                  <span>
                    {isAiBusy
                      ? '检索生成中...'
                      : generateOutlineOnAddSubject
                      ? '创建并联网生成大纲'
                      : '仅创建科目'}
                  </span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Delete Book Modal */}
      <AnimatePresence>
        {pendingDeleteBook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPendingDeleteBook(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
            >
              <h3 className="font-headline-sm text-base font-bold text-slate-900 dark:text-white">
                确认下架书本？
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                确定要将《{pendingDeleteBook.title}》从「{pendingDeleteBook.subject}」书架移出吗？
              </p>
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={deleteBookVideos}
                  onChange={(e) => setDeleteBookVideos(e.target.checked)}
                  className="mt-0.5 accent-rose-600 w-4 h-4 shrink-0 cursor-pointer"
                />
                <span className="text-xs leading-snug text-slate-700 dark:text-slate-200">
                  <strong className="font-semibold">同步删除本书各小节关联的教学视频与音频</strong>（不可恢复）
                </span>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteBook(null)}
                  className="px-3.5 py-1.5 rounded-xl text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  保留
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-sm font-medium hover:bg-rose-700"
                >
                  确认移除
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Book Metadata / Move Subject Shelf Modal */}
      <AnimatePresence>
        {editingBook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setEditingBook(null)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onSubmit={handleSaveBookEdit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-base font-bold text-slate-900 dark:text-white">
                  调整书本归属与信息
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingBook(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="关闭"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  所属书架科目 *
                </label>
                <input
                  type="text"
                  required
                  value={editBookSubject}
                  onChange={(e) => setEditBookSubject(e.target.value)}
                  placeholder="例如：数学、408、大学物理..."
                  className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/35"
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {allSubjects.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => {
                        setEditBookSubject(sub);
                        setEditBookTheme(getThemeForSubject(sub));
                      }}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                        editBookSubject === sub
                          ? 'bg-primary text-white border-primary'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent hover:border-primary/30'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  书本名称 *
                </label>
                <input
                  type="text"
                  required
                  value={editBookTitle}
                  onChange={(e) => setEditBookTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  副标题 / 学习说明
                </label>
                <input
                  type="text"
                  value={editBookSubtitle}
                  onChange={(e) => setEditBookSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  参考标准教材
                </label>
                <input
                  type="text"
                  value={editBookTextbook}
                  onChange={(e) => setEditBookTextbook(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  精装封面色
                </label>
                <div className="flex items-center gap-2">
                  {Object.entries(BOOK_COVER_THEMES).map(([key, cfg]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setEditBookTheme(key)}
                      title={cfg.name}
                      className={`w-7 h-7 rounded-full bg-gradient-to-br ${cfg.coverClass} transition-transform cursor-pointer ${
                        editBookTheme === key ? 'ring-2 ring-offset-2 ring-primary scale-110' : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingBook(null)}
                  className="px-3.5 py-2 rounded-xl text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary-hover cursor-pointer"
                >
                  保存并挪架
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

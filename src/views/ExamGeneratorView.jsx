import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import MathMarkdown from '../components/MathMarkdown';
import SelectMenu from '../components/SelectMenu';
import { extractExamMeta, sliceMarkdownIntoChunks } from '../utils/examChunker';
import { calculatePaperMetrics } from '../utils/paperMetrics';
import { getQuestionTypeClass, healQuestionOptions, deduplicateQuestions } from '../utils/questionTypes';
import { inferPaperSubject, DEFAULT_SUBJECTS, getCustomSubjects } from '../utils/paperSubject';

function loadGeneratorSession() {
  try {
    const session = JSON.parse(localStorage.getItem('examcraft_generator_session') || 'null');
    if (!session || typeof session !== 'object') return null;
    if (session.parsedExam && Array.isArray(session.parsedExam.questions)) {
      const healed = deduplicateQuestions(
        session.parsedExam.questions.map(healQuestionOptions),
        session.parsedExam.title
      );
      session.parsedExam.questions = healed;
      session.parsedExam.questionCount = healed.length;
    }
    return session;
  } catch {
    return null;
  }
}

async function loadStructuredRetryLimit() {
  try {
    const response = await fetch('/api/model/config');
    const data = await response.json();
    const limit = Number(data?.config?.structuredRetryLimit);
    return Number.isFinite(limit) ? Math.min(10, Math.max(3, Math.floor(limit))) : 3;
  } catch {
    return 3;
  }
}

function formatFileSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ExamGeneratorView({ papers, onStartExam, onSavePaper, onNavigate }) {
  const [restoredSession] = useState(loadGeneratorSession);
  const [saveToast, setSaveToast] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);
  const [appToast, setAppToast] = useState(null);
  const [modelConfig, setModelConfig] = useState(null);
  const [parseEngineMode, setParseEngineMode] = useState('ai'); // 'ai' | 'local'

  useEffect(() => {
    fetch('/api/model/config')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.config) {
          setModelConfig(data.config);
        }
      })
      .catch(() => {});
  }, []);

  const showToast = useCallback((type, message, title = '提示') => {
    const id = Date.now();
    setAppToast({ id, type, title, message });
    setTimeout(() => {
      setAppToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  // File Upload & Source Text State
  const [uploadedFile, setUploadedFile] = useState(() => restoredSession?.uploadedFile || null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [markdownText, setMarkdownText] = useState(() => restoredSession?.markdownText || '');
  const [isSourceEditorOpen, setIsSourceEditorOpen] = useState(() => (
    Boolean(restoredSession?.markdownText && !restoredSession?.uploadedFile)
  ));
  const sourceTextareaRef = useRef(null);
  const fileInputRef = useRef(null);

  const chunkListPreview = useMemo(
    () => (markdownText.trim() ? sliceMarkdownIntoChunks(markdownText) : []),
    [markdownText]
  );
  const markdownBatchCount = chunkListPreview.length;
  const estimatedQuestionCount = useMemo(
    () => chunkListPreview.reduce((sum, ch) => sum + (ch.qNums?.length || 0), 0),
    [chunkListPreview]
  );

  // Parsed Exam State
  const [parsedExam, setParsedExam] = useState(() => {
    if (!restoredSession?.parsedExam) return null;
    const pe = restoredSession.parsedExam;
    if (Array.isArray(pe.questions)) {
      const healed = deduplicateQuestions(pe.questions.map(healQuestionOptions), pe.title);
      return {
        ...pe,
        questionCount: healed.length,
        questions: healed
      };
    }
    return pe;
  });
  const [isParsingAI, setIsParsingAI] = useState(false);
  const [showAnswers, setShowAnswers] = useState(() => {
    try { return localStorage.getItem('examcraft_exam_show_answers_default') !== 'false'; }
    catch { return true; }
  });
  const [expandedAnalysis, setExpandedAnalysis] = useState({});
  const [expandedPassages, setExpandedPassages] = useState({});
  const [aiEnhanceMessage, setAiEnhanceMessage] = useState(() => (
    restoredSession?.parseInProgress
      ? '上次解析因离开页面而中断；草稿与已完成批次已恢复，可继续解析。'
      : ''
  ));
  const [parseUsageSummary, setParseUsageSummary] = useState(() => restoredSession?.parseUsageSummary || null);
  const [parseNeedsResume, setParseNeedsResume] = useState(() => Boolean(restoredSession?.parseInProgress));
  const [failedChunkIndices, setFailedChunkIndices] = useState(() => restoredSession?.failedChunkIndices || []);
  const [parseSourceText, setParseSourceText] = useState(() => (
    restoredSession?.parseSourceSameAsMarkdown
      ? (restoredSession?.markdownText || '')
      : (restoredSession?.parseSourceText || '')
  ));

  // Single Question Interactive Editing & AI Assist
  const [editingQId, setEditingQId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [aiAssistQId, setAiAssistQId] = useState(null);
  const [aiAssistLoading, setAiAssistLoading] = useState(false);
  const [customAiPrompt, setCustomAiPrompt] = useState('');
  const [flashSuccessId, setFlashSuccessId] = useState(null);
  const [checkingQId, setCheckingQId] = useState(null);
  const [isBatchInspecting, setIsBatchInspecting] = useState(false);
  const [inspectProgress, setInspectProgress] = useState({ current: 0, total: 0 });

  const activeJobIdRef = useRef(0);
  const parseRequestInFlightRef = useRef(false);
  const parseAbortControllerRef = useRef(null);
  const [parsedMarkdownSource, setParsedMarkdownSource] = useState(() => (
    restoredSession?.parsedSameAsMarkdown
      ? (restoredSession?.markdownText || '')
      : (restoredSession?.parsedMarkdownSource || '')
  ));
  const [completedChunkCount, setCompletedChunkCount] = useState(() => Number(restoredSession?.completedChunkCount) || 0);
  const [chunkProgress, setChunkProgress] = useState(() => restoredSession?.chunkProgress || { current: 0, total: 0, summary: '' });

  // Deduplicated localStorage session persistence (avoids storing 2-3x redundant text copies)
  useEffect(() => {
    try {
      const sourceSame = parseSourceText === markdownText;
      const parsedSame = parsedMarkdownSource === markdownText;
      localStorage.setItem('examcraft_generator_session', JSON.stringify({
        uploadedFile,
        markdownText,
        parsedExam,
        parsedSameAsMarkdown: parsedSame,
        parsedMarkdownSource: parsedSame ? '' : parsedMarkdownSource,
        chunkProgress,
        completedChunkCount,
        failedChunkIndices,
        parseUsageSummary,
        parseSourceSameAsMarkdown: sourceSame,
        parseSourceText: sourceSame ? '' : parseSourceText,
        parseInProgress: isParsingAI || parseNeedsResume
      }));
    } catch {
      // Skip persistence gracefully if storage quota is exceeded on very large papers
    }
  }, [
    uploadedFile, markdownText, parsedExam, parsedMarkdownSource,
    chunkProgress, completedChunkCount, failedChunkIndices,
    parseUsageSummary, parseSourceText, isParsingAI, parseNeedsResume
  ]);

  useEffect(() => () => {
    activeJobIdRef.current += 1;
    if (parseAbortControllerRef.current) {
      parseAbortControllerRef.current.abort();
      try {
        const session = loadGeneratorSession() || {};
        session.parseInProgress = true;
        localStorage.setItem('examcraft_generator_session', JSON.stringify(session));
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (!confirmModal) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !confirmModal.preventBackdropClose) {
        if (confirmModal.onCancel) confirmModal.onCancel();
        setConfirmModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmModal]);

  const toggleAnalysis = (id) => {
    setExpandedAnalysis((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const togglePassage = (id) => {
    setExpandedPassages((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const triggerFlashSuccess = (id) => {
    setFlashSuccessId(id);
    setTimeout(() => {
      setFlashSuccessId((prev) => (prev === id ? null : prev));
    }, 2500);
  };

  // Controlled-Concurrency Chunked AI Parser (concurrency = 2, supports resume & failed-batch retry)
  const runProgressiveChunkParser = async (mdText, { resume = true, confirmed = false, retryIndices = null } = {}) => {
    if (!mdText || !mdText.trim()) {
      showToast('warning', '请先上传试卷文件或粘贴题稿内容。', '内容为空');
      return;
    }
    if (parseRequestInFlightRef.current || isParsingAI) return;

    // If no API key is configured, route directly to zero-cost local rule parser
    if (!modelConfig?.hasApiKey) {
      await runLocalRuleParser(mdText);
      return;
    }

    const chunks = sliceMarkdownIntoChunks(mdText);
    const savedSession = loadGeneratorSession();
    const savedSource = savedSession?.parseSourceSameAsMarkdown
      ? savedSession?.markdownText
      : savedSession?.parseSourceText;
    const canResume = Boolean(
      resume &&
      !retryIndices &&
      savedSession?.parseInProgress &&
      savedSource === mdText &&
      Number(savedSession.completedChunkCount) > 0
    );
    const resumeFrom = canResume
      ? Math.min(chunks.length, Math.max(0, Number(savedSession.completedChunkCount) || 0))
      : 0;

    const targetIndices = Array.isArray(retryIndices) && retryIndices.length > 0
      ? retryIndices.filter((idx) => idx >= 0 && idx < chunks.length)
      : Array.from({ length: Math.max(0, chunks.length - resumeFrom) }, (_, offset) => resumeFrom + offset);

    if (targetIndices.length === 0) return;

    const scoreContext = mdText.split(/\r?\n/)
      .filter((line) => /\d/.test(line) && /每(?:小)?题|小题.*分|题.*每.*分/.test(line))
      .slice(0, 30)
      .join('\n');

    const activeModelName = modelConfig?.modelName || 'deepseek-flash';
    const activeModelLabel = activeModelName.toLowerCase() === 'deepseek-flash' ? 'DeepSeek Flash' : activeModelName;

    if (targetIndices.length > 8 && !confirmed && !canResume && !retryIndices) {
      setConfirmModal({
        title: '题稿分批解析提醒',
        badge: `${targetIndices.length} 批`,
        icon: 'auto_awesome',
        iconBg: 'bg-primary/10 text-primary',
        confirmIcon: 'play_arrow',
        description: `题稿已切分为 ${chunks.length} 批（双并发流式解析），解析结果会逐步呈现在右侧预览中。`,
        modelUsage: {
          mode: 'ai',
          title: '将调用 AI 大模型',
          detail: `${activeModelLabel} · 共 ${targetIndices.length} 次切片请求，按实际 Token 用量计费`
        },
        details: [
          { label: '切分批次', value: `${chunks.length} 批` },
          { label: '预计题数', value: `约 ${chunks.flatMap((c) => c.qNums).length || '全卷'} 道` },
          { label: '进度控制', value: '可随时暂停或重试失败批' }
        ],
        tip: '已完成批次会实时保留；若希望零成本极速预览，也可返回点击「纯本地秒速解析」。',
        tipTone: 'info',
        confirmText: `开始 AI 解析 · ${targetIndices.length} 批`,
        cancelText: '返回',
        onConfirm: () => {
          runProgressiveChunkParser(mdText, { resume, confirmed: true, retryIndices });
        }
      });
      return;
    }

    parseRequestInFlightRef.current = true;
    const currentJobId = ++activeJobIdRef.current;
    const controller = new AbortController();
    parseAbortControllerRef.current = controller;
    setParseNeedsResume(false);
    setIsParsingAI(true);
    setParseEngineMode('ai');
    setParseSourceText(mdText);

    const isRetryRun = Array.isArray(retryIndices) && retryIndices.length > 0;
    const usageSummary = (canResume || isRetryRun) && parseUsageSummary
      ? { ...parseUsageSummary, totalCalls: chunks.length, complete: false }
      : {
          completedCalls: 0,
          totalCalls: chunks.length,
          totalTokens: 0,
          estimatedCostCny: 0,
          pricedCalls: 0,
          unpricedCalls: 0,
          structuredRetries: 0,
          fallbackCalls: 0,
          truncatedCalls: 0,
          complete: false
        };

    const retryLimitForRun = await loadStructuredRetryLimit();
    usageSummary.retryLimit = retryLimitForRun;
    setParseUsageSummary({ ...usageSummary });
    let retryBudgetRemaining = Math.max(0, retryLimitForRun - (Number(usageSummary.structuredRetries) || 0));

    const meta = extractExamMeta(mdText, uploadedFile?.name || '');
    const initialQuestions = isRetryRun
      ? (parsedExam?.questions || [])
      : (canResume ? (savedSession?.parsedExam?.questions || []) : []);
    let accumulatedQuestions = deduplicateQuestions(initialQuestions, meta.title);

    if (!isRetryRun && !canResume) {
      setParsedExam({
        title: meta.title,
        subject: meta.subject,
        duration: meta.duration,
        totalScore: meta.totalScore,
        questionCount: 0,
        questions: []
      });
    }

    let finishedInThisRun = isRetryRun ? (chunks.length - targetIndices.length) : resumeFrom;
    setChunkProgress({
      current: finishedInThisRun,
      total: chunks.length,
      summary: chunks[targetIndices[0]]?.summary || '准备切片解析...'
    });
    if (!isRetryRun) setCompletedChunkCount(resumeFrom);

    const newFailedIndices = [];
    let abortedByUser = false;
    let cursor = 0;
    const CONCURRENCY = Math.min(2, targetIndices.length);

    const runWorker = async () => {
      while (cursor < targetIndices.length) {
        if (controller.signal.aborted || activeJobIdRef.current !== currentJobId) return;
        const i = targetIndices[cursor];
        cursor += 1;
        const ch = chunks[i];

        setChunkProgress((prev) => ({
          ...prev,
          summary: ch.summary
        }));

        try {
          const budgetForChunk = retryBudgetRemaining;
          const res = await fetch('/api/model/parse-chunk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chunk: {
                section: ch.section,
                passageTitle: ch.passageTitle,
                passage: ch.passage,
                rawQuestionsText: ch.rawQuestionsText,
                expectedQuestionNumbers: ch.qNums,
                examTitle: meta.title,
                scoreContext
              },
              useAI: true,
              structuredRetryBudget: budgetForChunk
            }),
            signal: controller.signal
          });

          if (activeJobIdRef.current !== currentJobId) return;

          const data = await res.json();
          if (!res.ok || !data.success) {
            newFailedIndices.push(i);
            continue;
          }

          const retriesUsed = Number(data.structuredRetryCount) || 0;
          usageSummary.structuredRetries += retriesUsed;
          retryBudgetRemaining = Math.max(0, retryBudgetRemaining - retriesUsed);
          const isAlgorithmicFallback = data.mode === 'algorithmic' || data.usedAI === false;
          if (isAlgorithmicFallback) usageSummary.fallbackCalls += 1;
          if (data.truncationDetected) usageSummary.truncatedCalls = (Number(usageSummary.truncatedCalls) || 0) + 1;

          if (data.usage?.usageReported) {
            usageSummary.completedCalls += 1;
            const inputTokens = Number(data.usage.inputTokens) || 0;
            const outputTokens = Number(data.usage.outputTokens) || 0;
            usageSummary.totalTokens += Number(data.usage.totalTokens) || inputTokens + outputTokens;
            if (Number.isFinite(Number(data.usage.estimatedCostCny))) {
              usageSummary.estimatedCostCny += Number(data.usage.estimatedCostCny);
              usageSummary.pricedCalls += 1;
            } else {
              usageSummary.unpricedCalls += 1;
            }
          }
          setParseUsageSummary({ ...usageSummary });

          if (data.questions && data.questions.length > 0) {
            const healed = data.questions.map(healQuestionOptions);
            accumulatedQuestions = deduplicateQuestions([...accumulatedQuestions, ...healed], meta.title);
            const sorted = [...accumulatedQuestions].sort((a, b) => {
              const numA = parseInt(String(a.num || a.id).replace(/\D/g, ''), 10) || 0;
              const numB = parseInt(String(b.num || b.id).replace(/\D/g, ''), 10) || 0;
              return numA - numB;
            });
            const hasAi = usageSummary.completedCalls > 0;
            const computedMode = hasAi ? (usageSummary.fallbackCalls > 0 ? 'partial' : 'ai') : 'fallback';
            const computedTotalScore = sorted.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
            setParsedExam((prev) => ({
              ...prev,
              title: prev?.title || meta.title,
              subject: prev?.subject || meta.subject,
              duration: prev?.duration || meta.duration,
              totalScore: computedTotalScore > 0 ? computedTotalScore : (prev?.totalScore || meta.totalScore),
              questionCount: sorted.length,
              questions: sorted,
              parseMode: computedMode,
              fallbackCalls: usageSummary.fallbackCalls,
              modelName: hasAi ? (data.modelName || modelConfig?.modelName) : null
            }));
          }

          finishedInThisRun += 1;
          setChunkProgress({
            current: Math.min(chunks.length, finishedInThisRun),
            total: chunks.length,
            summary: ch.summary
          });
          setCompletedChunkCount((prev) => Math.min(chunks.length, Math.max(prev, finishedInThisRun)));
        } catch (err) {
          if (controller.signal.aborted) {
            abortedByUser = true;
            return;
          }
          console.warn(`[Chunk ${i + 1} parse error]:`, err.message);
          newFailedIndices.push(i);
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

    if (activeJobIdRef.current !== currentJobId) return;

    const sortedFailed = [...new Set(newFailedIndices)].sort((a, b) => a - b);
    setFailedChunkIndices(sortedFailed);
    parseRequestInFlightRef.current = false;
    parseAbortControllerRef.current = null;
    setIsParsingAI(false);

    const hasIncomplete = abortedByUser || sortedFailed.length > 0;
    if (!hasIncomplete) {
      setChunkProgress({ current: chunks.length, total: chunks.length, summary: '全部分片解析完成' });
      setParsedMarkdownSource(mdText);
    }
    usageSummary.complete = !hasIncomplete;
    setParseUsageSummary({ ...usageSummary });
    setParseNeedsResume(abortedByUser);

    if (abortedByUser) {
      setAiEnhanceMessage('解析已暂停，已完成批次与试题已保留，点击「继续解析」可接着处理。');
    } else if (sortedFailed.length > 0) {
      setAiEnhanceMessage(
        `已完成部分解析，第 ${sortedFailed.map((idx) => idx + 1).join('、')} 批网络/请求失败（已规整 ${accumulatedQuestions.length} 题），可点击「重试失败批次」。`
      );
      showToast('warning', `有 ${sortedFailed.length} 个分片解析失败，可一键仅重试失败批次。`, '部分批次待重试');
    } else {
      const retryNotice = usageSummary.structuredRetries > 0 ? ` 结构纠错 ${usageSummary.structuredRetries} 次。` : '';
      const fallbackNotice = usageSummary.fallbackCalls > 0 ? ` 其中 ${usageSummary.fallbackCalls} 批由本地规则兜底，建议核对。` : '';
      const truncationNotice = usageSummary.truncatedCalls > 0 ? ` ${usageSummary.truncatedCalls} 批触发输出上限，已用本地规则兜底。` : '';
      setAiEnhanceMessage(`分片解析完成：共 ${chunks.length} 批，规整 ${accumulatedQuestions.length} 道试题。${retryNotice}${fallbackNotice}${truncationNotice}`);
      showToast('success', `已规整 ${accumulatedQuestions.length} 道试题`, 'AI 解析完成');
    }
  };

  const pauseChunkParsing = () => {
    if (!parseRequestInFlightRef.current || !parseAbortControllerRef.current) return;
    parseAbortControllerRef.current.abort();
  };

  const runLocalRuleParser = async (mdText, fileNameOverride = '') => {
    if (!mdText || !mdText.trim()) {
      showToast('warning', '请先上传文件或粘贴试卷内容。', '内容为空');
      return;
    }
    if (parseRequestInFlightRef.current || isParsingAI) return;
    setIsParsingAI(true);
    setParseEngineMode('local');
    setFailedChunkIndices([]);
    setAiEnhanceMessage('正在使用纯本地规则引擎秒速解析试卷（免模型 / 0 Token 消耗）…');

    try {
      const meta = extractExamMeta(mdText, fileNameOverride || uploadedFile?.name || '');
      const res = await fetch('/api/model/parse-markdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown: mdText, useAI: false })
      });
      const data = await res.json();
      if (data.success && data.data) {
        const exam = data.data;
        if ((!exam.title || exam.title === '《Markdown 智能生成测评卷》') && meta.title) {
          exam.title = meta.title;
        }
        exam.subject = exam.subject || meta.subject;
        const healed = (exam.questions || []).map(healQuestionOptions);
        exam.questions = deduplicateQuestions(healed, exam.title);
        exam.questionCount = exam.questions.length;
        const computedScore = exam.questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
        if (computedScore > 0) exam.totalScore = computedScore;
        exam.parseMode = 'local';
        exam.modelName = null;
        setParsedExam(exam);
        setParsedMarkdownSource(mdText);
        setParseSourceText(mdText);
        setCompletedChunkCount(0);
        setParseNeedsResume(false);
        setParseUsageSummary({
          completedCalls: 0,
          totalCalls: 0,
          totalTokens: 0,
          estimatedCostCny: 0,
          pricedCalls: 0,
          unpricedCalls: 0,
          structuredRetries: 0,
          fallbackCalls: 0,
          truncatedCalls: 0,
          complete: true,
          mode: 'local'
        });
        setAiEnhanceMessage(`纯本地规则解析完成：共规整 ${exam.questions?.length || 0} 道试题（未调用大模型，0 Token 消耗）。`);
        showToast('success', `纯本地解析完成，共提取 ${exam.questions?.length || 0} 道试题`, '本地解析成功');
      } else {
        showToast('error', data.error || '本地规则解析失败', '解析失败');
      }
    } catch (err) {
      showToast('error', `本地规则解析异常: ${err.message}`, '解析异常');
    } finally {
      setIsParsingAI(false);
    }
  };

  // Improved PDF text extractor: dynamic font-height baseline threshold & empty/scanned page tracking
  const extractPdfText = async (file) => {
    const [pdfjsLib, workerModule] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
    ]);
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    const emptyPages = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const linesByY = [];

      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const rawY = item.transform[5];
        const rawX = item.transform[4];
        const fontHeight = Math.abs(item.height || item.transform[3] || 11);
        const tolerance = Math.max(2.5, Math.min(7, fontHeight * 0.45));

        let bucket = linesByY.find((b) => Math.abs(b.y - rawY) <= tolerance);
        if (!bucket) {
          bucket = { y: rawY, items: [] };
          linesByY.push(bucket);
        }
        bucket.items.push({ x: rawX, text: item.str.trim() });
      }

      if (linesByY.length === 0) {
        emptyPages.push(pageNumber);
        continue;
      }

      const pageLines = linesByY
        .sort((a, b) => b.y - a.y)
        .map((bucket) => bucket.items.sort((a, b) => a.x - b.x).map((it) => it.text).join(' '));
      pages.push(pageLines.join('\n'));
    }

    return {
      text: pages.join('\n\n').trim(),
      pageCount: pdf.numPages,
      emptyPages
    };
  };

  // Decode text files with UTF-8 first and automatic GB18030 fallback when mojibake (\uFFFD) appears
  const readTextFileSmart = async (file) => {
    const buffer = await file.arrayBuffer();
    const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    if (!utf8Text.includes('\uFFFD')) return utf8Text;
    try {
      const gbkText = new TextDecoder('gb18030', { fatal: false }).decode(buffer);
      return gbkText.split('\uFFFD').length < utf8Text.split('\uFFFD').length ? gbkText : utf8Text;
    } catch {
      return utf8Text;
    }
  };

  const processSelectedFile = async (file) => {
    if (!file) return;
    if (isReadingFile || isParsingAI) return;

    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'md', 'markdown', 'tex', 'txt'].includes(extension)) {
      showToast('warning', '当前支持 PDF、Markdown (.md)、TeX 与 TXT 文件；Word 文档请先全选复制文字后粘贴到文本框。', '文件格式不支持');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      showToast('warning', '单个文件大小请控制在 25MB 以内。', '文件过大');
      return;
    }

    setIsReadingFile(true);
    try {
      let extractedText = '';
      let pageCount = null;
      let emptyPages = [];

      if (extension === 'pdf') {
        const result = await extractPdfText(file);
        extractedText = result.text;
        pageCount = result.pageCount;
        emptyPages = result.emptyPages;
        if (!extractedText) {
          throw new Error('该 PDF 未提取到可选文字，可能为纯扫描图片版，需先经 OCR 识别后再导入。');
        }
      } else {
        extractedText = (await readTextFileSmart(file)).trim();
        if (!extractedText) {
          throw new Error('文件内容为空，请检查后重新选择。');
        }
      }

      const chunks = sliceMarkdownIntoChunks(extractedText);
      const qCount = chunks.reduce((sum, ch) => sum + (ch.qNums?.length || 0), 0);

      setUploadedFile({
        name: file.name,
        sizeLabel: formatFileSize(file.size),
        typeLabel: extension.toUpperCase(),
        isPdf: extension === 'pdf',
        pages: pageCount,
        emptyPages,
        charCount: extractedText.length,
        lineCount: extractedText.split('\n').length,
        batchCount: chunks.length,
        estQuestions: qCount
      });

      setMarkdownText(extractedText);
      setParsedExam(null);
      setParsedMarkdownSource('');
      setParseSourceText('');
      setCompletedChunkCount(0);
      setFailedChunkIndices([]);
      setChunkProgress({ current: 0, total: 0, summary: '' });
      setParseUsageSummary(null);
      setParseNeedsResume(false);

      const scanWarning = emptyPages.length > 0
        ? `（注意：第 ${emptyPages.join('、')} 页未提取到文字，可能包含扫描图片）`
        : '';
      setAiEnhanceMessage(`已读取「${file.name}」，预估 ${qCount || '若干'} 题 / ${chunks.length} 批${scanWarning}。请选择「AI 智能解析」或「纯本地秒速解析」。`);
      showToast('success', `已载入 ${file.name}${qCount ? `（检测到 ${qCount} 道题）` : ''}`, '文件读取成功');
    } catch (error) {
      showToast('error', `读取「${file.name}」失败：${error.message || '无法解析文件'}`, '读取异常');
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleFileInputChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processSelectedFile(file);
  };

  const handleDropFile = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    await processSelectedFile(file);
  };

  const handleClearUploadedSource = () => {
    setUploadedFile(null);
    setMarkdownText('');
    setParsedExam(null);
    setParsedMarkdownSource('');
    setParseSourceText('');
    setCompletedChunkCount(0);
    setFailedChunkIndices([]);
    setChunkProgress({ current: 0, total: 0, summary: '' });
    setParseUsageSummary(null);
    setParseNeedsResume(false);
    setAiEnhanceMessage('');
  };

  const handleRecalculateTotalScore = () => {
    if (!parsedExam || !parsedExam.questions) return;
    const computedTotal = parsedExam.questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
    setParsedExam((prev) => ({
      ...prev,
      totalScore: computedTotal
    }));
  };

  const handleStartEdit = (q) => {
    setEditingQId(q.id);
    setAiAssistQId(null);
    setEditForm({
      id: q.id,
      num: q.num || '01',
      type: q.type || '单项选择题',
      score: q.score || 5,
      section: q.section || '试题',
      prompt: q.prompt || '',
      options: q.options ? JSON.parse(JSON.stringify(q.options)) : [],
      standardAnswer: q.standardAnswer || '',
      analysis: q.analysis || '',
      passage: q.passage || '',
      passageTitle: q.passageTitle || ''
    });
  };

  const handleCancelEdit = () => {
    setEditingQId(null);
    setEditForm(null);
  };

  const handleSaveEdit = () => {
    if (!editForm || !parsedExam) return;
    const updatedQuestions = parsedExam.questions.map((q) => (
      q.id === editForm.id
        ? { ...q, ...editForm, score: Number(editForm.score) || 5 }
        : q
    ));
    setParsedExam((prev) => ({ ...prev, questions: updatedQuestions }));
    setEditingQId(null);
    setEditForm(null);
    triggerFlashSuccess(editForm.id);
  };

  const handleDeleteQuestion = (qId) => {
    const targetQ = parsedExam?.questions?.find((q) => q.id === qId);
    setConfirmModal({
      title: '删除试题确认',
      icon: 'delete',
      iconBg: 'bg-error/10 text-error',
      confirmIcon: 'delete',
      confirmVariant: 'error',
      description: targetQ
        ? `确定要从当前试卷中删除第 ${targetQ.num || qId} 题吗？`
        : '确定要从试卷中删除本道题目吗？',
      tip: '删除后，试卷题号将自动重新顺延编号，试卷总分也将重新计算。',
      confirmText: '确认删除',
      cancelText: '取消',
      onConfirm: () => {
        if (!parsedExam || !parsedExam.questions) return;
        const filtered = parsedExam.questions.filter((q) => q.id !== qId);
        filtered.forEach((q, idx) => {
          q.num = String(idx + 1).padStart(2, '0');
        });
        setParsedExam((prev) => ({
          ...prev,
          questions: filtered,
          questionCount: filtered.length
        }));
        showToast('info', '题目已从试卷中移除，题号已顺延重排。', '已删除');
      }
    });
  };

  const handleExecuteAiAssist = async (q, instructionType, customMsg = '') => {
    setAiAssistLoading(true);
    try {
      const res = await fetch('/api/model/question-edit-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          instructionType,
          customPrompt: customMsg || customAiPrompt
        })
      });
      const data = await res.json();
      if (data.success && data.updatedQuestion) {
        const newQ = data.updatedQuestion;
        setParsedExam((prev) => ({
          ...prev,
          questions: prev.questions.map((item) => (item.id === q.id ? { ...item, ...newQ } : item))
        }));
        setAiAssistQId(null);
        setCustomAiPrompt('');
        triggerFlashSuccess(q.id);
        setAiEnhanceMessage(`题目 #${q.num || q.id} 已完成 AI 智能微调，已应用最新排版与分步推导。`);
      } else {
        showToast('error', data.error || '单题 AI 辅助修改失败，请检查 API Key 配置。', '修改失败');
      }
    } catch (err) {
      showToast('error', `AI 辅助修改调用异常: ${err.message}`, '接口异常');
    } finally {
      setAiAssistLoading(false);
    }
  };

  const handleCheckAndFixQuestion = async (q) => {
    if (checkingQId || isParsingAI) return;
    setCheckingQId(q.id);
    try {
      const res = await fetch('/api/model/question-check-and-fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q })
      });
      const data = await res.json();
      if (data.success && data.updatedQuestion) {
        const healed = healQuestionOptions(data.updatedQuestion);
        setParsedExam((prev) => ({
          ...prev,
          questions: (prev?.questions || []).map((item) => (item.id === q.id ? healed : item))
        }));
        triggerFlashSuccess(q.id);
        if (data.needsFix) {
          const detail = (data.issues && data.issues.length > 0) ? data.issues.join('；') : '已拆分合并选项并规范 LaTeX';
          showToast('success', `题目 #${q.num || q.id} 已由模型完成修正：${detail}`, '模型修正成功');
          setAiEnhanceMessage(`题目 #${q.num || q.id} 模型质检并修正成功：${detail}`);
        } else {
          showToast('success', `题目 #${q.num || q.id} 模型质检通过：选项结构与公式完全规范`, '质检合格');
        }
      } else {
        showToast('error', data.error || '模型质检失败，请检查网络或 API Key', '质检失败');
      }
    } catch (err) {
      showToast('error', `质检接口异常: ${err.message}`, '请求失败');
    } finally {
      setCheckingQId(null);
    }
  };

  const handleBatchCheckAndFix = async () => {
    if (!parsedExam?.questions?.length || isBatchInspecting || isParsingAI) return;
    setIsBatchInspecting(true);
    const qs = [...parsedExam.questions];
    setInspectProgress({ current: 0, total: qs.length });
    let fixedCount = 0;
    const updatedList = [...qs];

    try {
      for (let i = 0; i < qs.length; i++) {
        setInspectProgress({ current: i + 1, total: qs.length });
        const curQ = qs[i];
        try {
          const res = await fetch('/api/model/question-check-and-fix', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: curQ })
          });
          const data = await res.json();
          if (data.success && data.updatedQuestion) {
            const healed = healQuestionOptions(data.updatedQuestion);
            updatedList[i] = healed;
            if (data.needsFix) fixedCount += 1;
            setParsedExam((prev) => ({ ...prev, questions: [...updatedList] }));
          }
        } catch (itemErr) {
          console.warn(`[Batch inspect question ${curQ.num || i + 1} failed]:`, itemErr);
        }
      }
      showToast('success', `AI 全卷质检完成：共巡检 ${qs.length} 题，修正 ${fixedCount} 道题目。`, '全卷质检完成');
      setAiEnhanceMessage(`AI 全卷质检完成：共巡检 ${qs.length} 道试题，模型智能修正了 ${fixedCount} 道题目。`);
    } catch (err) {
      showToast('error', `批量质检异常: ${err.message}`, '质检中断');
    } finally {
      setIsBatchInspecting(false);
    }
  };

  const buildMarkdownPaperObject = () => {
    if (!parsedExam || !parsedExam.questions || parsedExam.questions.length === 0) {
      return null;
    }

    const deduplicated = deduplicateQuestions(parsedExam.questions, parsedExam.title);
    const fallbackTitle = uploadedFile?.name ? uploadedFile.name.replace(/\.[^/.]+$/, '').trim() : '';
    const finalTitle = parsedExam.title || fallbackTitle || '《智能生成与规整测评卷》';

    const modelTag = parsedExam.parseMode === 'local'
      ? '#纯本地规则解析'
      : `#AI模型规整(${parsedExam.modelName || modelConfig?.modelName || 'deepseek-flash'})`;

    return {
      id: parsedExam.id || ('md-exam-' + Date.now()),
      title: finalTitle,
      subject: parsedExam.subject || inferPaperSubject({ ...parsedExam, title: finalTitle }),
      source: uploadedFile?.name
        ? `文件导入 (${uploadedFile.name})`
        : parsedExam.parseMode === 'local'
        ? '题稿生成 (纯本地规则引擎)'
        : `题稿生成 (AI 大模型: ${parsedExam.modelName || modelConfig?.modelName || 'deepseek-flash'})`,
      sourceType: uploadedFile?.name ? 'file-imported' : 'markdown',
      date: '刚刚',
      questionCount: deduplicated.length,
      totalScore: parsedExam.totalScore || 100,
      duration: parsedExam.duration || 120,
      difficulty: calculatePaperMetrics({ ...parsedExam, title: finalTitle, questions: deduplicated }).difficulty,
      tags: [
        uploadedFile?.name ? `#${uploadedFile.typeLabel || '文件'}导入` : '#题稿录入',
        '#KaTeX公式渲染',
        modelTag,
        '#已存试卷库'
      ],
      status: '未作答 (已保存)',
      questions: deduplicated
    };
  };

  const handleSaveMarkdownExam = (goToLibrary = false) => {
    const paper = buildMarkdownPaperObject();
    if (!paper) {
      showToast('warning', '请先上传或粘贴试卷并完成解析。', '暂无已解析题目');
      return;
    }
    setParsedExam((prev) => ({ ...prev, id: paper.id }));
    if (onSavePaper) onSavePaper(paper, goToLibrary);
    setSaveToast({ title: paper.title, id: paper.id });
    setTimeout(() => setSaveToast(null), 4000);
  };

  const handleLaunchMarkdownExam = () => {
    const paper = buildMarkdownPaperObject();
    if (!paper) {
      showToast('warning', '请先上传或粘贴试卷并完成解析。', '未解析出题目');
      return;
    }
    onStartExam(paper);
  };

  const canContinueParse = Boolean(
    parseNeedsResume &&
    parseSourceText === markdownText &&
    completedChunkCount > 0 &&
    completedChunkCount < markdownBatchCount
  );
  const hasCurrentParse = Boolean(
    markdownText.trim() && (
      (parsedExam?.questions?.length && parsedMarkdownSource === markdownText) ||
      (parseSourceText === markdownText && (parseNeedsResume || completedChunkCount > 0))
    )
  );

  return (
    <div className="flex flex-col w-full min-w-0 relative min-h-full pb-16 overflow-x-hidden">
      {/* Background Matrix */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
        <div className="absolute -top-32 left-1/4 w-[640px] h-[360px] bg-primary/5 rounded-full blur-[120px]"></div>
        <div className="absolute top-48 right-10 w-[420px] h-[300px] bg-secondary-container/30 rounded-full blur-[100px]"></div>
        <svg className="w-full h-full opacity-[0.035]" height="100%" width="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern height="32" id="workbench-grid" patternUnits="userSpaceOnUse" width="32">
              <circle cx="2" cy="2" fill="#3525cd" r="1"></circle>
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#131b2e" strokeDasharray="2,6" strokeWidth="0.5"></path>
            </pattern>
          </defs>
          <rect fill="url(#workbench-grid)" height="100%" width="100%"></rect>
        </svg>
      </div>

      <div className="relative z-10 w-full max-w-[1440px] mx-auto px-3 sm:px-margin-desktop py-4 sm:py-space-xl flex flex-col gap-4 sm:gap-space-lg min-w-0">
        {/* Top Header */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-space-lg">
          <div className="space-y-space-xs max-w-2xl">
            <div className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded bg-surface-container text-primary font-label-mono text-label-mono tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>
              <span>文件上传与智能组卷工作台 · 一步直达全真考场</span>
            </div>
            <h1 className="font-headline-xl text-[26px] leading-8 sm:text-headline-xl text-on-surface tracking-tight font-semibold">
              导入文件或题稿 · 生成交互试卷
            </h1>
            <p className="font-body-md sm:font-body-lg text-on-surface-variant">
              直接拖入 PDF、Markdown（如真题 `.md`）、TeX 或 TXT 文件，支持零消耗纯本地秒速提取与 AI 深度校对规整。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-label-mono text-[11px]">
            {modelConfig?.hasApiKey ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-primary/25 text-primary shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>AI 模型就绪: {modelConfig.modelName || 'deepseek-flash'}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-amber-500/30 text-amber-700 dark:text-amber-300 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>未配置 API Key · 仅本地规则解析</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/30 text-on-surface shadow-2xs">
              <span className="material-symbols-outlined text-[15px] text-secondary">verified</span>
              <span>KaTeX 高保真公式渲染</span>
            </span>
          </div>
        </section>

        {/* AI Status / Notice Banner */}
        {aiEnhanceMessage && (
          <div className="p-3 bg-secondary-container/40 border border-secondary/30 rounded-xl text-secondary text-body-sm flex items-start sm:items-center justify-between gap-2 animate-in fade-in">
            <div className="min-w-0 flex items-start gap-2 font-medium">
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 sm:mt-0">auto_awesome</span>
              <span>{aiEnhanceMessage}</span>
            </div>
            <button
              type="button"
              aria-label="关闭提示横幅"
              onClick={() => setAiEnhanceMessage('')}
              className="text-on-surface-variant hover:text-on-surface cursor-pointer p-1 rounded shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
            </button>
          </div>
        )}

        {/* Unified Two-Column File-First Workbench */}
        <div className="grid min-w-0 grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-space-lg items-start">
          {/* LEFT (5 cols): File Upload + File Summary Card + Action Controls + Collapsible Source Editor */}
          <div className="lg:col-span-5 min-w-0 flex flex-col gap-3">
            <section className="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 p-3.5 sm:p-5 space-y-3.5">
              {/* True Drag & Drop Zone */}
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragActive(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isDragActive) setIsDragActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setIsDragActive(false);
                  }
                }}
                onDrop={handleDropFile}
                className={`relative rounded-xl border-2 border-dashed p-5 text-center transition-all ${
                  isDragActive
                    ? 'border-primary bg-primary/[0.07] scale-[1.01]'
                    : 'border-outline-variant/60 bg-surface-container-low/70 hover:bg-surface-container hover:border-primary/50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  aria-label="选择试卷文件上传"
                  accept=".pdf,.tex,.md,.markdown,.txt,application/pdf,text/plain,text/markdown"
                  onChange={handleFileInputChange}
                  className="hidden"
                  disabled={isReadingFile || isParsingAI}
                />

                <div className="flex flex-col items-center gap-2">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs transition-transform ${
                    isDragActive ? 'bg-primary text-on-primary scale-110' : 'bg-surface-container-lowest text-primary'
                  }`}>
                    <span className={`material-symbols-outlined text-[26px] ${isReadingFile ? 'animate-spin' : ''}`}>
                      {isReadingFile ? 'progress_activity' : isDragActive ? 'file_download' : 'cloud_upload'}
                    </span>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isReadingFile || isParsingAI}
                      className="text-[14px] font-semibold text-on-surface hover:text-primary transition cursor-pointer disabled:opacity-50"
                    >
                      {isReadingFile
                        ? '正在读取并分析文件内容…'
                        : isDragActive
                        ? '松开鼠标即可立即导入文件'
                        : <>拖拽试卷文件到这里，或 <span className="text-primary underline underline-offset-2">点击浏览本地文件</span></>}
                    </button>
                    <p className="mt-1 text-[11px] font-label-mono text-on-surface-variant leading-relaxed">
                      支持 .md / .pdf / .tex / .txt · 自动兼容 UTF-8 与 GBK 编码
                    </p>
                  </div>
                </div>
              </div>

              {/* Uploaded File Summary Card */}
              {uploadedFile && (
                <div className="rounded-xl border border-primary/25 bg-primary/[0.04] p-3 space-y-2 animate-in fade-in">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[20px]">
                          {uploadedFile.isPdf ? 'picture_as_pdf' : 'description'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-on-surface truncate" title={uploadedFile.name}>
                          {uploadedFile.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-on-surface-variant">
                          <span>{uploadedFile.sizeLabel}</span>
                          {uploadedFile.pages && <span>· {uploadedFile.pages} 页 PDF</span>}
                          <span>· {uploadedFile.charCount?.toLocaleString()} 字</span>
                          <span>· {markdownBatchCount} 批</span>
                          {estimatedQuestionCount > 0 && (
                            <span className="text-primary font-semibold">· 检测到约 {estimatedQuestionCount} 题</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleClearUploadedSource}
                      disabled={isParsingAI}
                      aria-label="移除当前文件并清空"
                      title="清空当前导入的文件与预览"
                      className="p-1 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 transition cursor-pointer shrink-0 disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  </div>

                  {Array.isArray(uploadedFile.emptyPages) && uploadedFile.emptyPages.length > 0 && (
                    <div className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                      <span className="material-symbols-outlined text-[15px] shrink-0 mt-0.5">warning</span>
                      <span>第 {uploadedFile.emptyPages.join('、')} 页未检测到可选文本（可能是扫描图片），请核对后补充。</span>
                    </div>
                  )}
                </div>
              )}

              {/* Parse Actions */}
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => runProgressiveChunkParser(markdownText, { resume: false })}
                    disabled={!markdownText.trim() || isParsingAI || isReadingFile}
                    title={modelConfig?.hasApiKey
                      ? `调用 ${modelConfig.modelName} 分批校对与结构化解析（预计 ${markdownBatchCount} 批）`
                      : '未配置 API Key，将自动使用纯本地规则解析'}
                    className="min-w-0 px-3 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-on-primary text-[12.5px] font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-45 shadow-sm"
                  >
                    <span className={`material-symbols-outlined text-[17px] ${isParsingAI && parseEngineMode === 'ai' ? 'animate-spin' : ''}`}>
                      {isParsingAI && parseEngineMode === 'ai' ? 'progress_activity' : 'auto_awesome'}
                    </span>
                    <span className="truncate">
                      {isParsingAI && parseEngineMode === 'ai'
                        ? 'AI 正在解析…'
                        : modelConfig?.hasApiKey
                        ? `${hasCurrentParse ? 'AI 重新解析' : 'AI 智能解析'} (${markdownBatchCount}批)`
                        : `开始解析 (${markdownBatchCount}批)`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => runLocalRuleParser(markdownText)}
                    disabled={!markdownText.trim() || isParsingAI || isReadingFile}
                    title="无需网络请求与 API 消耗，规则引擎 0.1 秒秒速解析规范 Markdown / 题稿"
                    className="min-w-0 px-3 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/40 text-[12.5px] font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-45"
                  >
                    <span className={`material-symbols-outlined text-[17px] text-amber-500 ${isParsingAI && parseEngineMode === 'local' ? 'animate-spin' : ''}`}>
                      {isParsingAI && parseEngineMode === 'local' ? 'progress_activity' : 'offline_bolt'}
                    </span>
                    <span className="truncate">
                      {isParsingAI && parseEngineMode === 'local' ? '本地解析中…' : '纯本地秒速解析 (0 Token)'}
                    </span>
                  </button>
                </div>

                {/* Resume / Retry / Pause Controls */}
                {(isParsingAI || canContinueParse || failedChunkIndices.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {isParsingAI && (
                      <button
                        type="button"
                        onClick={pauseChunkParsing}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">pause</span>
                        <span>暂停解析</span>
                      </button>
                    )}

                    {canContinueParse && !isParsingAI && (
                      <button
                        type="button"
                        onClick={() => runProgressiveChunkParser(markdownText, { resume: true })}
                        className="px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">play_arrow</span>
                        <span>从第 {completedChunkCount + 1} 批继续</span>
                      </button>
                    )}

                    {failedChunkIndices.length > 0 && !isParsingAI && (
                      <button
                        type="button"
                        onClick={() => runProgressiveChunkParser(markdownText, { resume: false, retryIndices: failedChunkIndices })}
                        className="px-3 py-1.5 rounded-lg bg-error/10 hover:bg-error/20 text-error border border-error/25 text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">refresh</span>
                        <span>重试失败批次 ({failedChunkIndices.length})</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Token & Usage Summary */}
                {parseUsageSummary && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-on-surface-variant pt-2 border-t border-outline-variant/20" aria-live="polite">
                    <span className="material-symbols-outlined text-[14px] text-primary">
                      {parseUsageSummary.mode === 'local' ? 'offline_bolt' : 'monitoring'}
                    </span>
                    {parseUsageSummary.mode === 'local' ? (
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        纯本地规则解析完成 · 0 Token 消耗 · 0 网络费用
                      </span>
                    ) : parseUsageSummary.completedCalls === 0 && parseUsageSummary.fallbackCalls > 0 ? (
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        模型未返回结果，已自动由本地规则兜底提取
                      </span>
                    ) : (
                      <span>
                        <strong className="text-primary font-mono mr-1">
                          {parsedExam?.modelName || modelConfig?.modelName || 'deepseek-flash'}
                        </strong>
                        {parseUsageSummary.totalTokens.toLocaleString()} tok
                        {' · '}
                        {parseUsageSummary.pricedCalls > 0
                          ? `约 ¥${parseUsageSummary.estimatedCostCny.toFixed(6)}`
                          : '费用暂不可估'}
                        {' · '}
                        {parseUsageSummary.completedCalls}/{parseUsageSummary.totalCalls} 批
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Collapsible Raw Source / Paste Editor Drawer */}
              <div className="pt-2 border-t border-outline-variant/20">
                <button
                  type="button"
                  aria-expanded={isSourceEditorOpen}
                  onClick={() => setIsSourceEditorOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between py-1 text-[12px] font-semibold text-on-surface-variant hover:text-primary transition cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px]">code</span>
                    <span>
                      {markdownText.trim()
                        ? `查看 / 微调原文本源码 (${markdownText.length.toLocaleString()} 字)`
                        : '没有文件？点击直接粘贴原卷或 Markdown 文本'}
                    </span>
                  </span>
                  <span className="material-symbols-outlined text-[17px]">
                    {isSourceEditorOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {isSourceEditorOpen && (
                  <div className="mt-2 space-y-2 animate-in fade-in duration-150">
                    <textarea
                      ref={sourceTextareaRef}
                      value={markdownText}
                      onChange={(e) => setMarkdownText(e.target.value)}
                      placeholder="支持直接粘贴 Word/PDF 复制文本或 Markdown 题稿（如 # 标题、### 1、- A. 选项、**答案：** A）..."
                      className="w-full h-56 sm:h-72 p-3 bg-surface-container-low rounded-xl font-mono text-[12px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest border border-outline-variant/30 leading-relaxed resize-y"
                    />
                    <div className="flex items-center justify-between text-[11px] text-on-surface-variant font-mono">
                      <span>{markdownText.length} 字符 · {markdownText ? markdownText.split('\n').length : 0} 行 · {markdownBatchCount} 批</span>
                      {markdownText && (
                        <button
                          type="button"
                          onClick={handleClearUploadedSource}
                          disabled={isParsingAI}
                          className="text-error hover:underline cursor-pointer disabled:opacity-40"
                        >
                          清空文本
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT (7 cols): KaTeX Paper Preview & Question Workbench */}
          <div className="lg:col-span-7 min-w-0 bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 p-3.5 sm:p-5 flex flex-col justify-between space-y-4 relative overflow-hidden">
            <div className="space-y-4">
              {/* Preview Header & Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-surface-container">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-secondary text-[19px]">functions</span>
                  <span className="font-label-md text-label-md font-semibold text-on-surface">KaTeX 高保真预览与校对</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {parsedExam?.questions?.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={handleBatchCheckAndFix}
                        disabled={isBatchInspecting || isParsingAI || Boolean(checkingQId)}
                        className="px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary hover:text-on-primary text-primary text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 disabled:opacity-45"
                        title="逐题调用模型核对选项拆分与 LaTeX 规范度"
                      >
                        <span className={`material-symbols-outlined text-[14px] ${isBatchInspecting ? 'animate-spin' : ''}`}>
                          {isBatchInspecting ? 'progress_activity' : 'fact_check'}
                        </span>
                        <span>
                          {isBatchInspecting
                            ? `巡检 ${inspectProgress.current}/${inspectProgress.total}`
                            : 'AI 全卷质检'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowAnswers(!showAnswers)}
                        className="px-2.5 py-1 rounded-lg bg-surface-container text-on-surface hover:text-primary text-[11px] font-medium transition cursor-pointer flex items-center gap-1 border border-outline-variant/30"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {showAnswers ? 'visibility' : 'visibility_off'}
                        </span>
                        <span>{showAnswers ? '隐藏答案/解析' : '显示答案/解析'}</span>
                      </button>
                    </>
                  )}

                  {isParsingAI ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-mono text-[11px] font-semibold flex items-center gap-1.5 animate-pulse">
                      <span className="material-symbols-outlined text-[13px] animate-spin">progress_activity</span>
                      <span>{parseEngineMode === 'local' ? '本地解析中...' : 'AI 解析中...'}</span>
                    </span>
                  ) : parsedExam ? (
                    parsedExam.parseMode === 'local' ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 font-label-mono text-[11px] font-semibold border border-amber-500/20">
                        纯本地解析
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-label-mono text-[11px] font-semibold border border-primary/20">
                        {parsedExam.parseMode === 'partial' || parsedExam.parseMode === 'fallback'
                          ? 'AI + 本地混合'
                          : `AI 规整 (${parsedExam.modelName || modelConfig?.modelName || 'AI'})`}
                      </span>
                    )
                  ) : markdownText.trim() ? (
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-label-mono text-[11px] font-semibold">
                      待解析
                    </span>
                  ) : (
                    <span className="text-[11px] text-on-surface-variant">等待文件或题稿</span>
                  )}
                </div>
              </div>

              {/* Paper Header Metadata Editor */}
              {parsedExam && (
                <div className="p-3.5 bg-surface-container-low rounded-xl space-y-3 border border-outline-variant/20">
                  <div>
                    <label className="text-[11px] font-label-mono text-on-surface-variant block mb-1">
                      试卷标题（可点击直接修改）
                    </label>
                    <input
                      type="text"
                      value={parsedExam.title || ''}
                      onChange={(e) => setParsedExam((prev) => ({ ...prev, title: e.target.value }))}
                      className="w-full px-2.5 py-1.5 bg-surface-container-lowest rounded-lg font-headline-sm text-on-surface font-bold border border-outline-variant/30 focus:outline-none focus:ring-1 focus:ring-primary text-[15px]"
                      placeholder="输入试卷标题..."
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="p-2 rounded-lg bg-surface-container-lowest flex items-center justify-between border border-outline-variant/20">
                      <div className="w-full">
                        <span className="text-[11px] text-on-surface-variant block font-label-mono">科目归类</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="material-symbols-outlined text-[16px] text-primary">school</span>
                          <input
                            type="text"
                            list="subject-presets-list"
                            value={parsedExam.subject || inferPaperSubject(parsedExam)}
                            onChange={(e) => setParsedExam((prev) => ({ ...prev, subject: e.target.value }))}
                            className="w-full font-sans font-bold text-on-surface text-[14px] bg-transparent border-b border-primary/40 focus:outline-none"
                            placeholder="选择或输入科目..."
                          />
                          <datalist id="subject-presets-list">
                            {Array.from(new Set([...DEFAULT_SUBJECTS, ...getCustomSubjects()])).map((s) => (
                              <option key={s} value={s} />
                            ))}
                          </datalist>
                        </div>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-surface-container-lowest flex items-center justify-between border border-outline-variant/20">
                      <div>
                        <span className="text-[11px] text-on-surface-variant block font-label-mono">全卷设定总分</span>
                        <div className="flex items-baseline gap-1">
                          <input
                            type="number"
                            value={parsedExam.totalScore || 100}
                            onChange={(e) => setParsedExam((prev) => ({ ...prev, totalScore: Number(e.target.value) || 0 }))}
                            className="w-14 font-label-mono font-bold text-primary text-[16px] bg-transparent border-b border-primary/40 focus:outline-none"
                          />
                          <span className="text-[11px] text-on-surface-variant">分</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="减少 10 分"
                          onClick={() => setParsedExam((prev) => ({ ...prev, totalScore: Math.max(10, (prev.totalScore || 100) - 10) }))}
                          className="w-6 h-6 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-bold flex items-center justify-center cursor-pointer text-[13px]"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          aria-label="增加 10 分"
                          onClick={() => setParsedExam((prev) => ({ ...prev, totalScore: (prev.totalScore || 100) + 10 }))}
                          className="w-6 h-6 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-bold flex items-center justify-center cursor-pointer text-[13px]"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={handleRecalculateTotalScore}
                          className="shrink-0 whitespace-nowrap px-1.5 py-1 rounded bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer ml-0.5"
                          title="按各题分值重新累计总分"
                        >
                          <span className="material-symbols-outlined text-[13px]">calculate</span>
                          <span>重算</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-surface-container-lowest flex items-center justify-between border border-outline-variant/20">
                      <div>
                        <span className="text-[11px] text-on-surface-variant block font-label-mono">建议测试时限</span>
                        <div className="flex items-baseline gap-1">
                          <input
                            type="number"
                            value={parsedExam.duration || 120}
                            onChange={(e) => setParsedExam((prev) => ({ ...prev, duration: Number(e.target.value) || 0 }))}
                            className="w-14 font-label-mono font-bold text-secondary text-[16px] bg-transparent border-b border-secondary/40 focus:outline-none"
                          />
                          <span className="text-[11px] text-on-surface-variant">分钟</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="减少 10 分钟"
                          onClick={() => setParsedExam((prev) => ({ ...prev, duration: Math.max(10, (prev.duration || 120) - 10) }))}
                          className="w-6 h-6 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-bold flex items-center justify-center cursor-pointer text-[13px]"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          aria-label="增加 10 分钟"
                          onClick={() => setParsedExam((prev) => ({ ...prev, duration: (prev.duration || 120) + 10 }))}
                          className="w-6 h-6 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-bold flex items-center justify-center cursor-pointer text-[13px]"
                        >
                          +
                        </button>
                        <span className="material-symbols-outlined text-[16px] text-secondary ml-0.5">timer</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-label-mono text-on-surface-variant">
                    <span className="text-secondary font-semibold">
                      总计: {parsedExam.questions?.length || parsedExam.questionCount} 道试题
                    </span>
                    <span>支持对任意题执行「编辑本题」、「AI 质检修正」或「AI 辅助微调」</span>
                  </div>
                </div>
              )}

              {/* Progressive Chunk Parsing Progress Strip */}
              {isParsingAI && chunkProgress.total > 0 && (
                <div className="p-3 rounded-xl bg-secondary-container/25 border border-secondary/30 space-y-1.5 animate-in fade-in">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[12px] font-semibold text-secondary">
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                      <span>分批解析中: {chunkProgress.summary}</span>
                    </span>
                    <span className="font-mono text-[11px] bg-secondary/15 px-2 py-0.5 rounded text-secondary font-bold">
                      {Math.round((chunkProgress.current / chunkProgress.total) * 100)}% ({chunkProgress.current}/{chunkProgress.total})
                    </span>
                  </div>
                  <div className="w-full bg-surface-container h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-secondary h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(5, (chunkProgress.current / chunkProgress.total) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Questions Stream Container */}
              <div className="min-w-0 h-[56vh] min-h-[340px] max-h-[68vh] lg:h-[540px] lg:max-h-none overflow-y-auto space-y-space-md pr-1.5 relative">
                {isParsingAI && (!parsedExam || !parsedExam.questions || parsedExam.questions.length === 0) ? (
                  <div className="py-16 flex flex-col items-center justify-center space-y-4 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                      <span className="material-symbols-outlined text-[32px] animate-spin">progress_activity</span>
                    </div>
                    <div className="space-y-1 max-w-sm">
                      <h4 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                        正在结构化解析试题与数学公式…
                      </h4>
                      <p className="text-body-sm text-on-surface-variant">
                        正在拆分题型、核对选项、剥离冗余干扰并渲染矢量 KaTeX 公式。
                      </p>
                    </div>
                    <div className="w-full space-y-3 pt-2">
                      <div className="h-16 rounded-xl bg-surface-container-low animate-pulse" />
                      <div className="h-24 rounded-xl bg-surface-container-low animate-pulse" />
                    </div>
                  </div>
                ) : parsedExam && parsedExam.questions && parsedExam.questions.length > 0 ? (
                  parsedExam.questions.map((rawQ, idx) => {
                    const q = healQuestionOptions(rawQ);
                    const isAnalysisExpanded = expandedAnalysis[q.id || idx];
                    const isPassageExpanded = expandedPassages[q.id || idx];
                    const isEditingThis = editingQId === q.id;
                    const isAiTrayOpen = aiAssistQId === q.id;
                    const isFlashSuccess = flashSuccessId === q.id;

                    return (
                      <div
                        key={q.id || idx}
                        className={`p-space-md rounded-xl bg-surface-container-lowest border space-y-3 shadow-xs transition-all duration-300 ${
                          isFlashSuccess
                            ? 'border-secondary ring-2 ring-secondary/50 bg-secondary/5'
                            : isEditingThis
                            ? 'border-primary ring-2 ring-primary/40'
                            : 'border-outline-variant/30 hover:border-primary/40'
                        }`}
                      >
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-primary-fixed text-primary font-label-mono text-label-mono font-semibold">
                              {q.num || String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className={`px-2 py-0.5 rounded border text-label-sm font-semibold ${getQuestionTypeClass(q.type)}`}>{q.type}</span>
                            <span className="text-primary font-semibold text-[12px] bg-surface-container px-2 py-0.5 rounded font-label-mono">
                              {Number(q.score) > 0 ? `${q.score} 分` : '未设分值'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCheckAndFixQuestion(q)}
                              disabled={checkingQId === q.id || isParsingAI || isBatchInspecting}
                              className={`px-2.5 py-1 rounded-lg font-label-sm text-[12px] font-semibold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                checkingQId === q.id
                                  ? 'bg-primary text-on-primary animate-pulse'
                                  : 'bg-primary/10 hover:bg-primary hover:text-on-primary text-primary'
                              }`}
                              title="调用模型检查本题选项与公式规范度"
                            >
                              <span className={`material-symbols-outlined text-[14px] ${checkingQId === q.id ? 'animate-spin' : ''}`}>
                                {checkingQId === q.id ? 'progress_activity' : 'verified'}
                              </span>
                              <span>{checkingQId === q.id ? '质检中…' : 'AI 质检'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setAiAssistQId(isAiTrayOpen ? null : q.id);
                                setEditingQId(null);
                              }}
                              className={`px-2.5 py-1 rounded-lg font-label-sm text-[12px] font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                                isAiTrayOpen
                                  ? 'bg-secondary text-on-secondary shadow-xs'
                                  : 'bg-secondary-container/70 hover:bg-secondary hover:text-on-secondary text-secondary'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[14px]">auto_fix_high</span>
                              <span>微调</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => (isEditingThis ? handleCancelEdit() : handleStartEdit(q))}
                              className={`px-2.5 py-1 rounded-lg font-label-sm text-[12px] transition-colors flex items-center gap-1 cursor-pointer ${
                                isEditingThis
                                  ? 'bg-primary text-on-primary font-semibold'
                                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                {isEditingThis ? 'close' : 'edit'}
                              </span>
                              <span>{isEditingThis ? '取消' : '编辑'}</span>
                            </button>

                            <button
                              type="button"
                              aria-label="删除此题"
                              onClick={() => handleDeleteQuestion(q.id)}
                              className="p-1 rounded-lg hover:bg-error/15 text-on-surface-variant hover:text-error transition-colors cursor-pointer"
                              title="删除此题"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        </div>

                        {isEditingThis && editForm && (
                          <div className="p-3 bg-surface-container-low rounded-xl border border-primary/30 space-y-3 animate-in fade-in duration-150">
                            <div className="flex items-center justify-between pb-1 border-b border-outline-variant/20">
                              <span className="font-semibold text-primary text-[13px] flex items-center gap-1">
                                <span className="material-symbols-outlined text-[15px]">edit_note</span>
                                编辑题目 #{editForm.num}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <div>
                                <label className="text-[11px] text-on-surface-variant block mb-0.5">题型</label>
                                <SelectMenu
                                  ariaLabel={`设置第 ${editForm.num} 题的题型`}
                                  value={editForm.type}
                                  onChange={(type) => setEditForm((f) => ({ ...f, type }))}
                                  options={[
                                    { value: '单项选择题', label: '单项选择题' },
                                    { value: '多项选择题', label: '多项选择题' },
                                    { value: '填空题', label: '填空题' },
                                    { value: '综合计算与解答题', label: '综合计算与解答题' },
                                    { value: '证明题', label: '证明题' },
                                    { value: '阅读理解题', label: '阅读理解题' }
                                  ]}
                                  className="w-full"
                                  buttonClassName="inline-flex h-8 w-full items-center justify-between gap-1 rounded border border-outline-variant/30 bg-surface-container-lowest px-2 text-left text-[12px] text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                />
                              </div>

                              <div>
                                <label className="text-[11px] text-on-surface-variant block mb-0.5">分值 (分)</label>
                                <input
                                  type="number"
                                  value={editForm.score}
                                  onChange={(e) => setEditForm((f) => ({ ...f, score: e.target.value }))}
                                  className="w-full h-8 px-2 bg-surface-container-lowest rounded text-[12px] border border-outline-variant/30 text-on-surface focus:outline-none font-mono"
                                />
                              </div>

                              <div>
                                <label className="text-[11px] text-on-surface-variant block mb-0.5">标准答案</label>
                                <input
                                  type="text"
                                  value={editForm.standardAnswer}
                                  onChange={(e) => setEditForm((f) => ({ ...f, standardAnswer: e.target.value }))}
                                  className="w-full h-8 px-2 bg-surface-container-lowest rounded text-[12px] border border-outline-variant/30 text-on-surface focus:outline-none font-mono"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="text-[11px] text-on-surface-variant block mb-0.5">题干内容 (支持 KaTeX)</label>
                              <textarea
                                value={editForm.prompt}
                                onChange={(e) => setEditForm((f) => ({ ...f, prompt: e.target.value }))}
                                className="w-full h-24 p-2 bg-surface-container-lowest rounded text-[13px] border border-outline-variant/30 text-on-surface focus:outline-none font-mono leading-relaxed"
                              />
                            </div>

                            {editForm.options && editForm.options.length > 0 && (
                              <div className="space-y-1.5">
                                <label className="text-[11px] text-on-surface-variant block">选项内容</label>
                                {editForm.options.map((opt, optIdx) => (
                                  <div key={optIdx} className="flex items-center gap-1.5">
                                    <span className="w-6 font-mono font-bold text-primary text-center">({opt.key})</span>
                                    <input
                                      type="text"
                                      value={opt.text}
                                      onChange={(e) => {
                                        const newOpts = [...editForm.options];
                                        newOpts[optIdx].text = e.target.value;
                                        setEditForm((f) => ({ ...f, options: newOpts }));
                                      }}
                                      className="flex-1 h-7 px-2 bg-surface-container-lowest rounded text-[12px] border border-outline-variant/30 font-mono text-on-surface"
                                    />
                                  </div>
                                ))}
                              </div>
                            )}

                            <div>
                              <label className="text-[11px] text-on-surface-variant block mb-0.5">分步解析 / 踩分点</label>
                              <textarea
                                value={editForm.analysis}
                                onChange={(e) => setEditForm((f) => ({ ...f, analysis: e.target.value }))}
                                className="w-full h-24 p-2 bg-surface-container-lowest rounded text-[13px] border border-outline-variant/30 text-on-surface focus:outline-none font-mono leading-relaxed"
                              />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={handleCancelEdit}
                                className="px-3 py-1 rounded bg-surface-container text-on-surface text-[12px] hover:bg-surface-container-high cursor-pointer"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveEdit}
                                className="px-3.5 py-1 rounded bg-primary text-on-primary font-semibold text-[12px] hover:bg-primary-container cursor-pointer shadow-xs"
                              >
                                保存修改
                              </button>
                            </div>
                          </div>
                        )}

                        {isAiTrayOpen && (
                          <div className="p-3 bg-secondary-container/20 rounded-xl border border-secondary/30 space-y-2.5 animate-in fade-in duration-150">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 text-secondary font-semibold text-[13px]">
                                <span className="material-symbols-outlined text-[16px]">magic_button</span>
                                <span>AI 智能辅助微调本题</span>
                              </div>
                              <span className="text-[11px] text-on-surface-variant">快捷指令或自定义要求</span>
                            </div>

                            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {[
                                { id: 'format', icon: 'tune', title: '规范 LaTeX', desc: '校准符号排版', cls: 'text-primary' },
                                { id: 'variant', icon: 'restart_alt', title: '同考点变式题', desc: '生成同构新题', cls: 'text-secondary' },
                                { id: 'expand_analysis', icon: 'school', title: '扩充分步解析', desc: '补充推导步骤', cls: 'text-on-surface' },
                                { id: 'adjust_difficulty', icon: 'trending_up', title: '提升难度', desc: '加深思维考查', cls: 'text-primary', msg: '适度提升综合推导量与考查深度' }
                              ].map((act) => (
                                <button
                                  key={act.id}
                                  type="button"
                                  disabled={aiAssistLoading}
                                  onClick={() => handleExecuteAiAssist(q, act.id, act.msg || '')}
                                  className="p-2 rounded-lg bg-surface-container-lowest hover:bg-surface-container text-on-surface text-left text-[11px] font-medium border border-outline-variant/30 transition-all cursor-pointer flex flex-col gap-0.5 disabled:opacity-50"
                                >
                                  <span className={`font-semibold flex items-center gap-1 ${act.cls}`}>
                                    <span className="material-symbols-outlined text-[13px]">{act.icon}</span>
                                    {act.title}
                                  </span>
                                  <span className="text-[10px] text-on-surface-variant">{act.desc}</span>
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="text"
                                value={customAiPrompt}
                                onChange={(e) => setCustomAiPrompt(e.target.value)}
                                placeholder="或输入自定义修改指令，如：将数字 2 改为 3 重新推导…"
                                className="flex-1 h-8 px-2.5 bg-surface-container-lowest rounded text-[12px] border border-outline-variant/30 text-on-surface focus:outline-none focus:ring-1 focus:ring-secondary"
                              />
                              <button
                                type="button"
                                disabled={aiAssistLoading || !customAiPrompt.trim()}
                                onClick={() => handleExecuteAiAssist(q, 'custom', customAiPrompt)}
                                className="h-8 px-3 rounded bg-secondary hover:bg-secondary/90 text-on-secondary font-semibold text-[12px] transition-all cursor-pointer disabled:opacity-40 flex items-center gap-1 shrink-0"
                              >
                                <span className={`material-symbols-outlined text-[14px] ${aiAssistLoading ? 'animate-spin' : ''}`}>
                                  {aiAssistLoading ? 'progress_activity' : 'send'}
                                </span>
                                <span>{aiAssistLoading ? '处理中…' : '发送'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {q.passage && (
                          <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/30 text-body-sm space-y-1">
                            <div className="flex items-center justify-between text-secondary font-semibold font-label-sm">
                              <span className="flex items-center gap-1">
                                <span className="material-symbols-outlined text-[16px]">menu_book</span>
                                <span>{q.passageTitle || '关联阅读篇章 / 材料'}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => togglePassage(q.id || idx)}
                                className="text-[12px] text-primary hover:underline cursor-pointer flex items-center gap-0.5"
                              >
                                <span>{isPassageExpanded ? '收起材料' : '展开阅读材料'}</span>
                                <span className="material-symbols-outlined text-[14px]">
                                  {isPassageExpanded ? 'expand_less' : 'expand_more'}
                                </span>
                              </button>
                            </div>
                            {isPassageExpanded && (
                              <div className="max-h-56 overflow-y-auto p-2 bg-surface-container-lowest rounded text-[13px] leading-relaxed text-on-surface mt-1 border border-outline-variant/20 whitespace-pre-line font-sans">
                                <MathMarkdown content={q.passage} />
                              </div>
                            )}
                          </div>
                        )}

                        <div className="font-body-md text-on-surface font-medium leading-relaxed">
                          <MathMarkdown content={q.prompt} />
                        </div>

                        {q.mathExpression && (
                          <div className="p-2 bg-surface-container-low rounded font-mono text-code-sm text-primary">
                            <MathMarkdown content={q.mathExpression} />
                          </div>
                        )}

                        {q.options && q.options.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {q.options.map((opt) => (
                              <div
                                key={opt.key}
                                className="p-2 px-3 rounded-lg bg-surface-container-low text-body-sm flex items-start gap-2 border border-outline-variant/20 hover:border-primary/30 transition-colors"
                              >
                                <span className="font-bold text-primary font-mono text-label-sm shrink-0 mt-0.5">
                                  ({opt.key})
                                </span>
                                <div className="min-w-0 flex-1">
                                  <MathMarkdown content={opt.text} />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {showAnswers && q.standardAnswer && (
                          <div className="pt-2 border-t border-surface-container text-body-sm flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container text-[11px] font-bold">
                                标准答案
                              </span>
                              <div className="text-secondary font-bold text-label-md">
                                <MathMarkdown content={q.standardAnswer} autoMath />
                              </div>
                            </div>

                            {q.analysis && (
                              <button
                                type="button"
                                onClick={() => toggleAnalysis(q.id || idx)}
                                className="text-primary hover:underline text-[12px] flex items-center gap-0.5 cursor-pointer"
                              >
                                <span>{isAnalysisExpanded ? '收起解析' : '展开名师详细解析'}</span>
                                <span className="material-symbols-outlined text-[14px]">
                                  {isAnalysisExpanded ? 'expand_less' : 'expand_more'}
                                </span>
                              </button>
                            )}
                          </div>
                        )}

                        {showAnswers && q.analysis && isAnalysisExpanded && (
                          <div className="mt-2 p-space-md bg-surface-container-low rounded-xl border border-primary/20 space-y-1 animate-in fade-in duration-150">
                            <div className="flex items-center gap-1 font-semibold text-primary text-label-sm mb-1">
                              <span className="material-symbols-outlined text-[16px]">school</span>
                              <span>真题推导与分步解析：</span>
                            </div>
                            <div className="text-body-sm text-on-surface leading-relaxed">
                              <MathMarkdown content={q.analysis} />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="py-24 text-center text-on-surface-variant space-y-2.5 px-4">
                    <span className="material-symbols-outlined text-[40px] opacity-35">upload_file</span>
                    <p className="font-label-md text-on-surface">在左侧拖入试卷文件（如 `.md` / `.pdf`），或粘贴文本后点击解析</p>
                    <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                      解析后的每道题都会在此生成高保真 KaTeX 交互预览卡片，支持单题修改、AI 质检与一键进入考场。
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Action CTA: Save Paper & Enter Exam Room */}
            <div className="pt-3 border-t border-surface-container flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => handleSaveMarkdownExam(false)}
                disabled={!parsedExam || !parsedExam.questions || parsedExam.questions.length === 0}
                className="w-full sm:flex-1 h-11 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-primary font-headline-sm text-label-md flex items-center justify-center gap-2 border border-primary/30 shadow-xs transition-all active:scale-[0.99] cursor-pointer disabled:opacity-45"
                title="将当前已排版试卷保存到试卷库中"
              >
                <span className="material-symbols-outlined text-[20px]">bookmark_add</span>
                <span>保存试卷到试卷库</span>
              </button>

              <button
                type="button"
                onClick={handleLaunchMarkdownExam}
                disabled={!parsedExam || !parsedExam.questions || parsedExam.questions.length === 0}
                className="w-full sm:flex-[1.2] h-11 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-label-md flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] cursor-pointer disabled:opacity-45"
              >
                <span className="material-symbols-outlined text-[20px]">play_circle</span>
                <span>确认此试卷并进入全真考场</span>
              </button>
            </div>
          </div>
        </div>

        {/* Recent Workspace Papers Row */}
        <section className="space-y-space-md pt-space-md">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between items-start gap-2">
            <div className="flex items-center gap-space-sm">
              <span className="material-symbols-outlined text-primary text-[20px]">history_edu</span>
              <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">近期生成的试卷快速入口</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('paper-library')}
              className="font-label-md text-label-md text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>查看试卷库全集 ({papers.length}份)</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-space-md">
            {papers.slice(0, 3).map((paper) => (
              <button
                key={paper.id}
                type="button"
                onClick={() => onStartExam(paper)}
                className="text-left rounded-xl bg-surface-container-lowest p-space-md shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between group cursor-pointer border border-outline-variant/30"
              >
                <div className="space-y-space-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-space-xs py-0.5 rounded bg-surface-container text-on-primary-fixed-variant font-label-mono text-label-mono truncate">
                      {paper.source}
                    </span>
                    <span className="font-label-mono text-label-mono text-on-surface-variant shrink-0">最近</span>
                  </div>
                  <h4 className="font-headline-sm text-headline-sm text-on-surface group-hover:text-primary transition-colors font-semibold line-clamp-2 leading-snug">
                    {paper.title}
                  </h4>
                  <p className="font-body-sm text-body-sm text-on-surface-variant line-clamp-1">
                    全卷 {paper.questionCount} 题 · 满分 {paper.totalScore} 分 · 建议 {paper.duration} 分钟
                  </p>
                </div>
                <div className="mt-space-md pt-space-xs flex items-center justify-between font-label-mono text-label-mono text-on-surface-variant">
                  <span className="text-secondary flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>已就绪
                  </span>
                  <span className="group-hover:translate-x-1 transition-transform text-primary font-semibold flex items-center">
                    开考 →
                  </span>
                </div>
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setIsSourceEditorOpen(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
                setTimeout(() => sourceTextareaRef.current?.focus(), 200);
              }}
              className="text-left rounded-xl bg-surface-container-low p-space-md flex flex-col justify-between hover:bg-surface-container transition-colors group cursor-pointer border border-dashed border-outline-variant/60"
            >
              <div className="space-y-space-xs">
                <div className="flex items-center justify-between">
                  <span className="px-space-xs py-0.5 rounded bg-surface-container-lowest text-on-surface-variant font-label-mono text-label-mono">
                    粘贴题稿 / 源码
                  </span>
                  <span className="material-symbols-outlined text-[16px] text-on-surface-variant" aria-hidden="true">edit_note</span>
                </div>
                <h4 className="font-headline-sm text-headline-sm text-on-surface font-semibold line-clamp-2 leading-snug">
                  直接粘贴文本或上传新卷
                </h4>
                <p className="font-body-sm text-body-sm text-on-surface-variant">展开原文本编辑框快速粘入试题或修改局部内容</p>
              </div>
              <div className="mt-space-md pt-space-xs flex items-center justify-between font-label-mono text-label-mono text-primary font-medium">
                <span>回到工作台输入</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_upward</span>
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Toast Notification for Saved Paper */}
      {saveToast && (
        <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-3 right-3 sm:bottom-6 sm:left-auto sm:right-6 z-50 min-w-0 bg-inverse-surface text-inverse-on-surface px-3 sm:px-4 py-3 rounded-xl shadow-xl border border-outline-variant/30 flex items-center gap-2 sm:gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <span className="material-symbols-outlined text-secondary text-[22px]">check_circle</span>
          <div className="min-w-0 flex-1 text-body-sm">
            <span className="font-semibold block max-w-xs truncate">{saveToast.title}</span>
            <span className="text-[12px] opacity-80">已成功保存至试卷库</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('paper-library')}
            className="shrink-0 ml-1 sm:ml-2 px-2 sm:px-3 py-1.5 rounded-lg bg-primary text-on-primary text-[11px] sm:text-[12px] font-semibold hover:bg-primary-container cursor-pointer transition-colors shadow-xs"
          >
            去试卷库查看
          </button>
          <button
            type="button"
            aria-label="关闭保存提示"
            onClick={() => setSaveToast(null)}
            className="shrink-0 text-on-surface-variant hover:text-on-surface cursor-pointer p-1 ml-0.5 rounded"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
          </button>
        </div>
      )}

      {/* App Toast Notification */}
      {appToast && (
        <div className="fixed top-16 right-4 z-[120] max-w-sm w-[calc(100%-2rem)] animate-in fade-in slide-in-from-top-4 duration-200">
          <div className={`p-3.5 rounded-xl shadow-2xl border flex items-start gap-3 backdrop-blur-md ${
            appToast.type === 'error'
              ? 'bg-error-container text-on-error-container border-error/30'
              : appToast.type === 'warning'
              ? 'bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-500/30'
              : appToast.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border-emerald-500/30'
              : 'bg-surface-container-highest text-on-surface border-outline-variant/40'
          }`}>
            <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5">
              {appToast.type === 'error' ? 'error' : appToast.type === 'warning' ? 'warning' : appToast.type === 'success' ? 'check_circle' : 'info'}
            </span>
            <div className="min-w-0 flex-1 text-xs">
              <div className="font-semibold text-sm leading-tight">{appToast.title}</div>
              {appToast.message && <div className="mt-1 leading-relaxed opacity-90">{appToast.message}</div>}
            </div>
            <button
              type="button"
              aria-label="关闭通知"
              onClick={() => setAppToast(null)}
              className="shrink-0 text-current opacity-60 hover:opacity-100 p-1 cursor-pointer rounded"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
            </button>
          </div>
        </div>
      )}

      {/* Confirmation & Batch Modal */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-[70] bg-on-background/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !confirmModal.preventBackdropClose) {
              confirmModal.onCancel ? confirmModal.onCancel() : setConfirmModal(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="bg-surface-container-lowest text-on-surface rounded-2xl max-w-xl w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-outline-variant/40 space-y-4 animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${
                confirmModal.iconBg || (confirmModal.confirmVariant === 'error' ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary')
              }`}>
                <span className="material-symbols-outlined text-[22px] sm:text-[24px]">
                  {confirmModal.icon || 'help'}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-headline-sm text-[17px] sm:text-headline-sm font-semibold text-on-surface">
                    {confirmModal.title}
                  </h3>
                  {confirmModal.badge && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-surface-container-high text-on-surface-variant font-label-mono">
                      {confirmModal.badge}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[13px] sm:text-body-sm text-on-surface-variant leading-relaxed">
                  {confirmModal.description}
                </p>
              </div>
            </div>

            {confirmModal.modelUsage && (
              <div className={`flex items-start gap-3 rounded-xl border p-3.5 sm:p-4 ${
                confirmModal.modelUsage.mode === 'ai'
                  ? 'border-primary/20 bg-primary/[0.045]'
                  : 'border-secondary/25 bg-secondary/[0.06]'
              }`}>
                <span className={`material-symbols-outlined mt-0.5 text-[20px] ${confirmModal.modelUsage.mode === 'ai' ? 'text-primary' : 'text-secondary'}`}>
                  {confirmModal.modelUsage.mode === 'ai' ? 'smart_toy' : 'offline_bolt'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-on-surface">{confirmModal.modelUsage.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${confirmModal.modelUsage.mode === 'ai' ? 'bg-primary/10 text-primary' : 'bg-secondary/15 text-secondary'}`}>
                      {confirmModal.modelUsage.mode === 'ai' ? 'AI 解析' : '本地解析'}
                    </span>
                  </div>
                  <p className="mt-1 break-words text-xs leading-relaxed text-on-surface-variant">{confirmModal.modelUsage.detail}</p>
                </div>
              </div>
            )}

            {confirmModal.details && confirmModal.details.length > 0 && (
              <div className={`grid grid-cols-2 ${confirmModal.details.length > 2 ? 'sm:grid-cols-3' : ''} gap-2`}>
                {confirmModal.details.map((d, i) => (
                  <div key={i} className="min-w-0 rounded-xl border border-outline-variant/20 bg-surface-container-low/70 p-3">
                    <div className="text-[11px] text-on-surface-variant">{d.label}</div>
                    <div className="mt-1 break-words text-[13px] font-semibold leading-snug text-on-surface">{d.value}</div>
                  </div>
                ))}
              </div>
            )}

            {confirmModal.tip && (
              <div className={`flex items-start gap-2 p-3 rounded-xl text-xs leading-relaxed border ${confirmModal.tipTone === 'info' ? 'bg-surface-container-low text-on-surface-variant border-outline-variant/30' : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'}`}>
                <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">{confirmModal.tipTone === 'info' ? 'pause_circle' : 'info'}</span>
                <span>{confirmModal.tip}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-3 border-t border-surface-container">
              <button
                type="button"
                onClick={() => {
                  if (confirmModal.onCancel) confirmModal.onCancel();
                  setConfirmModal(null);
                }}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md cursor-pointer transition-colors"
              >
                {confirmModal.cancelText || '取消'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const cb = confirmModal.onConfirm;
                  setConfirmModal(null);
                  if (cb) cb();
                }}
                className={`w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-xl font-label-md font-semibold cursor-pointer transition-colors shadow-sm flex items-center gap-1.5 ${
                  confirmModal.confirmVariant === 'error'
                    ? 'bg-error text-on-error hover:bg-error/90'
                    : 'bg-primary text-on-primary hover:bg-primary/90'
                }`}
              >
                {confirmModal.confirmIcon && (
                  <span className="material-symbols-outlined text-[16px]">{confirmModal.confirmIcon}</span>
                )}
                <span>{confirmModal.confirmText || '确定'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

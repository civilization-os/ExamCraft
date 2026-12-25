import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useVocabularyStore } from '../stores/useVocabularyStore';
import { showAppToast } from '../utils/toast';
import MobileBottomSheet from '../components/MobileBottomSheet';
import SentenceWordInspector from '../components/SentenceWordInspector';
import CelebrationBurst from '../components/CelebrationBurst';
import {
  isTactileSoundEnabled,
  playCardFlipSound,
  playCorrectChime,
  playVictoryFanfare,
  playWrongThud,
  setTactileSoundEnabled
} from '../utils/tactileSound';

// 生成确定性的四选一释义选项（优先同词性干扰项，保证挑战性）
function hashStr(s = '') {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildQuizOptions(targetWord, allWords = []) {
  if (!targetWord) return [];
  const targetDef = String(targetWord.definition || '').split('\n')[0].trim();
  const targetLower = String(targetWord.word || '').toLowerCase();
  const targetPos = String(targetWord.pos || '').trim().toLowerCase();

  const seenDefs = new Set([targetDef]);
  const samePosPool = [];
  const otherPool = [];

  for (let i = 0; i < allWords.length; i += 1) {
    const w = allWords[i];
    if (!w || !w.definition) continue;
    if (String(w.word || '').toLowerCase() === targetLower) continue;
    const def = String(w.definition).split('\n')[0].trim();
    if (!def || def.length < 2 || seenDefs.has(def)) continue;
    seenDefs.add(def);
    if (targetPos && String(w.pos || '').trim().toLowerCase() === targetPos) {
      samePosPool.push({ id: w.id || w.word, word: w.word, pos: w.pos || '', definition: def });
    } else {
      otherPool.push({ id: w.id || w.word, word: w.word, pos: w.pos || '', definition: def });
    }
  }

  const seed = hashStr(targetWord.id || targetLower);
  const pickFrom = (arr, need) => {
    if (arr.length === 0 || need <= 0) return [];
    const out = [];
    const step = Math.max(1, (seed % Math.max(2, arr.length - 1)) | 1);
    let idx = seed % arr.length;
    const used = new Set();
    while (out.length < need && used.size < arr.length) {
      if (!used.has(idx)) {
        used.add(idx);
        out.push(arr[idx]);
      }
      idx = (idx + step) % arr.length;
    }
    return out;
  };

  const distractors = pickFrom(samePosPool, 3);
  if (distractors.length < 3) {
    distractors.push(...pickFrom(otherPool, 3 - distractors.length));
  }

  const combined = [
    { id: targetWord.id || targetLower, word: targetWord.word, pos: targetWord.pos || '', definition: targetDef, isCorrect: true },
    ...distractors.map((d) => ({ ...d, isCorrect: false }))
  ];

  // Deterministic Fisher-Yates shuffle
  let s = seed || 42;
  for (let i = combined.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = combined[i];
    combined[i] = combined[j];
    combined[j] = tmp;
  }
  return combined;
}
import { getLocalDateKey, isWordDueForReview, isWordInbox, isWordMastered, isWordNew } from '../utils/vocabSchedule';
import {
  VOCAB_BADGE_DEFINITIONS,
  getLast14DaysStrip,
  loadVocabAchievements,
  recordInboxOrganized,
  recordVocabSessionComplete
} from '../utils/vocabAchievements';

export default function VocabularyFlashcardsView({ onNavigate }) {
  const {
    words,
    folders,
    activeFolderId,
    activeCategory,
    currentIndex,
    studyStats,
    studyPlan,
    setActiveFolder,
    setActiveCategory,
    setCurrentIndex,
    setDailyTarget,
    nextCard,
    prevCard,
    rateWord,
    addFolder,
    addWords,
    removeWord,
    moveWordToFolder,
    getFilteredWords,
    getCategoryCounts,
    getFolderCounts,
    getRetentionRate,
    getTodayPlanQueue,
    loadCoreWords
  } = useVocabularyStore();

  useEffect(() => {
    loadCoreWords();
  }, [loadCoreWords]);

  const [isFlipped, setIsFlipped] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [activeVoiceType, setActiveVoiceType] = useState(null); // 'uk' | 'us'
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isNewFolderModalOpen, setIsNewFolderModalOpen] = useState(false);
  const [isMobileFolderSheetOpen, setIsMobileFolderSheetOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [aiInputText, setAiInputText] = useState('');
  const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);
  const [isStudyMode, setIsStudyMode] = useState(false);
  const [alwaysShowBack, setAlwaysShowBack] = useState(false);
  // 流程阶段: 'home' (词库主页) | 'studying' (背诵中) | 'completed' (完成结果页)
  const [viewPhase, setViewPhase] = useState('home');
  const [sessionWords, setSessionWords] = useState([]);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [sessionResults, setSessionResults] = useState({}); // { [wordId]: ratingLevel }
  const [sessionStartTime, setSessionStartTime] = useState(null);
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewLetter, setPreviewLetter] = useState('ALL');
  const [previewPage, setPreviewPage] = useState(1);
  const [comboCount, setComboCount] = useState(0);
  const [sessionMaxCombo, setSessionMaxCombo] = useState(0);
  const [achievements, setAchievements] = useState(loadVocabAchievements);
  const [newlyUnlockedBadges, setNewlyUnlockedBadges] = useState([]);
  const [showBadgeWall, setShowBadgeWall] = useState(false);
  const [studyModeType, setStudyModeType] = useState('quiz'); // 'quiz' (四选一选义) | 'flashcard' (主动回忆闪卡)
  const [soundEnabled, setSoundEnabled] = useState(isTactileSoundEnabled);
  const [quizChoice, setQuizChoice] = useState(null); // { optionId, isCorrect }
  const [burstState, setBurstState] = useState({ key: 0, origin: null });
  const [showerKey, setShowerKey] = useState(0);
  const quizAdvanceTimerRef = React.useRef(null);
  const swipeStartRef = React.useRef(null);

  const showToast = (msg) => {
    showAppToast({ type: 'info', title: msg, duration: 3000 });
  };

  const filteredWords = useMemo(() => getFilteredWords(), [words, activeFolderId, activeCategory]);
  const counts = useMemo(() => getCategoryCounts(), [words, activeFolderId]);
  const folderCounts = useMemo(() => getFolderCounts(), [words]);
  const retentionRate = useMemo(() => getRetentionRate(), [words]);
  const todayPlan = useMemo(
    () => getTodayPlanQueue(filteredWords),
    [filteredWords, studyPlan, studyStats, activeCategory, getTodayPlanQueue]
  );
  const activeFolder = folders.find((f) => f.id === activeFolderId) || folders[0];
  const currentWord =
    viewPhase === 'studying'
      ? sessionWords[sessionIndex] || null
      : filteredWords[currentIndex] || filteredWords[0];

  // 开始一轮背诵
  const startSession = useCallback((customList) => {
    const list = Array.isArray(customList) && customList.length > 0 ? customList : filteredWords;
    if (list.length === 0) {
      showToast('当前分类暂无可背诵的生词');
      return;
    }
    setSessionWords(list);
    setSessionIndex(0);
    setSessionResults({});
    setComboCount(0);
    setSessionMaxCombo(0);
    setNewlyUnlockedBadges([]);
    setQuizChoice(null);
    setBurstState({ key: 0, origin: null });
    setShowerKey(0);
    if (quizAdvanceTimerRef.current) {
      clearTimeout(quizAdvanceTimerRef.current);
      quizAdvanceTimerRef.current = null;
    }
    setSessionStartTime(Date.now());
    setIsFlipped(false);
    setViewPhase('studying');
  }, [filteredWords]);

  // 切词时重置选义作答、爆点状态与定时器，避免翻页时重复播放礼花
  useEffect(() => {
    setQuizChoice(null);
    setBurstState({ key: 0, origin: null });
    if (quizAdvanceTimerRef.current) {
      clearTimeout(quizAdvanceTimerRef.current);
      quizAdvanceTimerRef.current = null;
    }
  }, [sessionIndex, currentWord?.id]);

  useEffect(() => () => {
    if (quizAdvanceTimerRef.current) clearTimeout(quizAdvanceTimerRef.current);
  }, []);

  // 背诵中评级并推进（到达最后一个词时进入完成页并记录打卡与勋章）
  const handleSessionRate = useCallback((wordId, level, { skipSound = false } = {}) => {
    rateWord(wordId, level);
    const nextResults = { ...sessionResults, [wordId]: level };
    setSessionResults(nextResults);
    setIsFlipped(false);

    // 第一层即时微反馈：清脆音效 + 震动 + 连胜计数
    let nextMaxCombo = sessionMaxCombo;
    if (level >= 3) {
      const nextCombo = comboCount + 1;
      setComboCount(nextCombo);
      nextMaxCombo = Math.max(sessionMaxCombo, nextCombo);
      setSessionMaxCombo(nextMaxCombo);
      if (!skipSound) playCorrectChime(nextCombo);
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(level === 4 ? 14 : 8);
        }
      } catch {}
    } else {
      setComboCount(0);
      if (!skipSound) playWrongThud();
    }

    if (viewPhase === 'studying') {
      if (sessionIndex + 1 >= sessionWords.length) {
        setIsStudyMode(false);
        // 结算最新掌握总数与到期数
        const latestState = useVocabularyStore.getState();
        const latestWords = latestState.words || [];
        const masteredTotal = latestWords.filter(isWordMastered).length;
        const dueRemaining = latestWords.filter((w) => isWordDueForReview(w)).length;
        const goalMet = (latestState.studyStats?.todayReviewed || 0) >= (latestState.studyPlan?.dailyTarget || 30);
        const { state: nextAch, newlyUnlocked } = recordVocabSessionComplete({
          count: sessionWords.length,
          maxCombo: nextMaxCombo,
          masteredTotal,
          dueRemaining,
          goalMet
        });
        setAchievements(nextAch);
        setNewlyUnlockedBadges(newlyUnlocked);
        playVictoryFanfare();
        setShowerKey(Date.now());
        // 右上角 Message 通知：每日达成 & 新解锁勋章
        const dailyWasMet = (latestState.studyStats?.todayReviewed || 0) >= (latestState.studyPlan?.dailyTarget || 30);
        const dailyToastKey = `examcraft_daily_toast_${getLocalDateKey()}`;
        let alreadyToastedDaily = false;
        try { alreadyToastedDaily = localStorage.getItem(dailyToastKey) === '1'; } catch {}
        if (dailyWasMet && !alreadyToastedDaily) {
          try { localStorage.setItem(dailyToastKey, '1'); } catch {}
          showAppToast({
            type: 'achievement',
            title: '今日背词目标已达成！',
            message: `连续打卡 ${nextAch.streakDays} 天 · 获得经验 +40 XP`,
            duration: 5000
          });
        } else {
          showAppToast({
            type: 'success',
            title: '本组背词已完成！',
            message: `完成 ${sessionWords.length} 词 · 最高连胜 ${nextMaxCombo} 词 · +40 XP`,
            duration: 4200
          });
        }
        newlyUnlocked.forEach((b, idx) => {
          window.setTimeout(() => {
            showAppToast({
              type: 'achievement',
              title: `解锁新勋章 · ${b.title}`,
              message: `${b.desc} · 经验 +30 XP`,
              duration: 5200
            });
          }, (idx + 1) * 320);
        });
        try { window.dispatchEvent(new CustomEvent('examcraft-user-progress-updated')); } catch {}
        setViewPhase('completed');
      } else {
        setSessionIndex((prev) => prev + 1);
      }
    }
  }, [rateWord, viewPhase, sessionIndex, sessionWords.length, sessionResults, comboCount, sessionMaxCombo]);

  const quizOptions = useMemo(
    () => (studyModeType === 'quiz' ? buildQuizOptions(currentWord, words) : []),
    [studyModeType, currentWord, words]
  );

  const handleSelectQuizOption = useCallback((opt, clickEvent = null) => {
    if (!currentWord || quizChoice) return;
    setQuizChoice({ optionId: opt.id, isCorrect: Boolean(opt.isCorrect) });
    if (opt.isCorrect) {
      const nextCombo = comboCount + 1;
      playCorrectChime(nextCombo);
      const rect = clickEvent?.currentTarget?.getBoundingClientRect?.();
      const origin = clickEvent?.clientX
        ? { x: clickEvent.clientX, y: clickEvent.clientY }
        : rect
          ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
          : null;
      setBurstState({ key: Date.now(), origin });
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(12);
      } catch {}
      quizAdvanceTimerRef.current = setTimeout(() => {
        quizAdvanceTimerRef.current = null;
        handleSessionRate(currentWord.id, nextCombo >= 3 ? 4 : 3, { skipSound: true });
      }, 950);
    } else {
      playWrongThud();
    }
  }, [currentWord, quizChoice, comboCount, handleSessionRate]);

  // 切换单词或分类时自动重置翻面至正面
  useEffect(() => {
    setIsFlipped(false);
  }, [currentIndex, activeFolderId, activeCategory]);

  // 音频发音 (Web Speech API) — 再次点击同一按钮可停止播放
  const playPronunciation = useCallback((text, langType = 'us', sourceKey = langType, rate = 0.88) => {
    if (!text || !window.speechSynthesis) return;
    try {
      const wasSameActive = isPlayingAudio && activeVoiceType === sourceKey;
      window.speechSynthesis.cancel();
      if (wasSameActive) {
        setIsPlayingAudio(false);
        setActiveVoiceType(null);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = langType === 'uk' ? 'en-GB' : 'en-US';
      utterance.rate = rate;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const matched = voices.find((v) =>
          langType === 'uk'
            ? v.lang.includes('GB') || v.name.includes('British') || v.name.includes('UK')
            : v.lang.includes('US') || v.name.includes('United States') || v.name.includes('David')
        );
        if (matched) utterance.voice = matched;
      }

      setIsPlayingAudio(true);
      setActiveVoiceType(sourceKey);
      utterance.onend = () => {
        setIsPlayingAudio(false);
        setActiveVoiceType(null);
      };
      utterance.onerror = () => {
        setIsPlayingAudio(false);
        setActiveVoiceType(null);
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      setIsPlayingAudio(false);
      setActiveVoiceType(null);
    }
  }, [isPlayingAudio, activeVoiceType]);

  // 切词或离开页面时自动停止正在朗读的语音
  useEffect(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {}
    setIsPlayingAudio(false);
    setActiveVoiceType(null);
  }, [currentWord?.id]);

  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {}
    };
  }, []);

  // 键盘快捷键监听
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isAiModalOpen) {
          setIsAiModalOpen(false);
          return;
        }
        if (isNewFolderModalOpen) {
          setIsNewFolderModalOpen(false);
          return;
        }
        if (isStudyMode) {
          setIsStudyMode(false);
          return;
        }
        if (viewPhase === 'studying') {
          setViewPhase('home');
          showToast('已返回词库主页');
          return;
        }
      }
      // 若处于弹窗输入中则不响应快捷键
      if (isAiModalOpen || isNewFolderModalOpen) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (viewPhase !== 'studying') return;

      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        e.preventDefault();
        const num = Number(e.key);
        if (studyModeType === 'quiz') {
          if (!quizChoice && quizOptions[num - 1]) {
            handleSelectQuizOption(quizOptions[num - 1]);
          }
          return;
        }
        if (currentWord) handleSessionRate(currentWord.id, num);
        const labels = {
          1: '已标记：完全忘记（1天后复现）',
          2: '已标记：模糊犹豫（3天后巩固）',
          3: '已标记：基本掌握（7天后检验）',
          4: '已标记：轻松秒杀（14天后归档）'
        };
        showToast(labels[num]);
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (studyModeType === 'quiz') {
          if (quizChoice && currentWord) {
            if (quizAdvanceTimerRef.current) {
              clearTimeout(quizAdvanceTimerRef.current);
              quizAdvanceTimerRef.current = null;
            }
            handleSessionRate(currentWord.id, quizChoice.isCorrect ? (comboCount + 1 >= 3 ? 4 : 3) : 1, { skipSound: true });
          }
        } else {
          setIsFlipped((prev) => !prev);
        }
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setSessionIndex((prev) => Math.min(sessionWords.length - 1, prev + 1));
        setIsFlipped(false);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setSessionIndex((prev) => Math.max(0, prev - 1));
        setIsFlipped(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentWord, handleSessionRate, viewPhase, sessionWords.length, isAiModalOpen, isNewFolderModalOpen, isStudyMode, studyModeType, quizChoice, quizOptions, handleSelectQuizOption, comboCount]);

  // AI 智能提取词汇
  const handleAiExtract = async () => {
    if (!aiInputText.trim()) return;
    setIsAiAnalyzing(true);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            {
              role: 'system',
              content: `你是一名顶级考研英语词汇学专家。请从用户输入的英文阅读文本/长难句中，精准提取 3~6 个考研英语核心高频生词或长难句重点词，并返回严格的 JSON 数组格式，不要包含任何 markdown 代码块外部文字：
[
  {
    "word": "单词原形",
    "phoneticUk": "/英音音标/",
    "phoneticUs": "/美音音标/",
    "pos": "词性如 adj./v./n.",
    "definition": "精准中文释义",
    "examFrequency": 5,
    "examFrequencyCount": 8,
    "examSource": "真题考点",
    "contextSlice": {
      "source": "提取自输入文本",
      "difficulty": 3,
      "sentence": "包含该单词的原文整句",
      "highlightWord": "单词原形",
      "translation": "整句精准考研级中文译文"
    },
    "morphologyMnemonic": {
      "title": "构词与联想记忆",
      "analysis": "词根剖析与记忆法联想"
    },
    "synonymsComparison": {
      "title": "考研同义替换高频辨析",
      "items": ["近义词1: 辨析说明", "近义词2: 辨析说明"]
    }
  }
]`
            },
            {
              role: 'user',
              content: aiInputText
            }
          ]
        })
      });

      const data = await response.json();
      let extractedWords = [];
      const content = data.content || data.reply || '';
      try {
        const jsonMatch = content.match(/\[\s*\{[\s\S]*\}\s*\]/);
        if (jsonMatch) {
          extractedWords = JSON.parse(jsonMatch[0]);
        } else {
          extractedWords = JSON.parse(content);
        }
        if (!Array.isArray(extractedWords)) extractedWords = [];
      } catch {
        extractedWords = [];
      }

      if (extractedWords.length > 0) {
        addWords(extractedWords, activeFolderId);
        showToast(`已提取并入库 ${extractedWords.length} 个核心生词`);
        setIsAiModalOpen(false);
        setAiInputText('');
      } else {
        showToast(data?.error || 'AI 返回格式异常，未能提取到有效生词，请检查模型配置或重试');
      }
    } catch (err) {
      console.error(err);
      showToast('AI 提取请求遇到异常，请检查网络或模型配置');
    } finally {
      setIsAiAnalyzing(false);
    }
  };

  // 导出 PDF 打印处理
  const handleExportPdf = () => {
    window.print();
  };

  const categories = [
    { key: 'all', label: '全部生词', icon: 'grid_view', count: counts.all },
    { key: 'inbox_temp', label: '临时生词箱', icon: 'inbox', count: counts.inbox_temp || 0 },
    { key: 'ebbinghaus_due', label: '艾宾浩斯复盘 (待办)', icon: 'alarm', count: counts.ebbinghaus_due, alert: true },
    { key: 'kaoyan_core', label: '考研核心高频', icon: 'bookmark', count: counts.kaoyan_core },
    { key: 'ai_extracted', label: 'AI 错题提取生词', icon: 'auto_awesome', count: counts.ai_extracted },
    { key: 'mastered', label: '已掌握 / 斩获', icon: 'check_circle', count: counts.mastered }
  ];

  const showBackContent = alwaysShowBack || isFlipped;

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-[calc(100dvh-3.5rem)] bg-background text-on-surface">
      {/* 左侧：词库体系分类与文件夹导航栏 (桌面 md+ 展示，移动端收拢进顶部胶囊 + BottomSheet) */}
      {!isStudyMode && (
      <aside className="hidden md:flex w-full md:w-72 lg:w-80 border-r border-surface-container bg-surface-container-lowest/80 backdrop-blur-md flex-col shrink-0 select-none">
        <div className="p-4 space-y-6 flex-1 flex flex-col overflow-y-auto">
          {/* Section 1: 词库体系分类 */}
          <div>
            <div className="flex items-center gap-2 px-2 pb-2.5">
              <span className="text-xs font-bold text-on-surface-variant tracking-wider flex items-center gap-1.5">
                词库体系分类
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            </div>
            <div className="space-y-1">
              {categories.map((cat) => {
                const isActive = activeCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveCategory(cat.key)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      isActive
                        ? 'bg-primary/10 text-primary font-bold shadow-2xs'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`material-symbols-outlined text-[17px] ${cat.alert ? 'text-rose-500' : (isActive ? 'text-primary' : 'text-on-surface-variant')}`}>
                        {cat.icon}
                      </span>
                      <span>{cat.label}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                        cat.alert
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold'
                          : (isActive ? 'bg-primary/15 text-primary' : 'bg-surface-container text-on-surface-variant')
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: 我的词单文件夹 */}
          <div className="flex-1">
            <div className="flex items-center justify-between px-2 pb-2.5">
              <span className="text-xs font-bold text-on-surface-variant tracking-wider">
                我的词单文件夹
              </span>
              <button
                type="button"
                onClick={() => setIsNewFolderModalOpen(true)}
                className="text-on-surface-variant hover:text-primary transition-colors cursor-pointer p-0.5 rounded hover:bg-surface-container"
                title="新建词单文件夹"
              >
                <span className="material-symbols-outlined text-[18px]">create_new_folder</span>
              </button>
            </div>
            <div className="space-y-1">
              {folders.map((f) => {
                const isActive = activeFolderId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveFolder(f.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      isActive
                        ? 'bg-primary/10 text-primary font-bold border border-primary/20 shadow-2xs'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <span className={`material-symbols-outlined text-[17px] ${isActive ? 'text-primary' : 'text-on-surface-variant'}`}>
                        {isActive ? 'folder_open' : 'folder'}
                      </span>
                      <span className="truncate">{f.name}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${isActive ? 'bg-primary text-on-primary font-bold' : 'bg-surface-container text-on-surface-variant'}`}>
                      {folderCounts[f.id] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 底部功能按钮 */}
          <div className="pt-3 mt-auto space-y-2 border-t border-surface-container/60">
            <button
              type="button"
              onClick={() => setIsNewFolderModalOpen(true)}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-dashed border-outline-variant/60 hover:border-primary/50 text-on-surface-variant hover:text-primary text-xs font-semibold transition-all cursor-pointer bg-surface-container-lowest/50"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
              <span>新建词单文件夹</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAiModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary text-xs font-semibold transition-all cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">auto_awesome</span>
              <span>AI 智能导入词汇</span>
            </button>
          </div>
        </div>
      </aside>
      )}

      {/* 右侧：背单词核心操作台与艾宾浩斯闪卡 */}
      <section className={`flex-1 flex flex-col p-3.5 sm:p-6 lg:p-8 mx-auto w-full ${viewPhase === 'studying' ? 'pb-48 sm:pb-6' : 'pb-20 sm:pb-6'} ${isStudyMode ? 'max-w-4xl justify-center' : 'max-w-6xl'}`}>
        {/* Mobile (< md) Compact Vocab Category Strip + BottomSheet Trigger */}
        {!isStudyMode && viewPhase === 'home' && (
          <div className="md:hidden flex items-center gap-2 mb-3">
            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
              {categories.map((cat) => {
                const isActive = activeCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveCategory(cat.key)}
                    className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-primary text-on-primary border-primary shadow-2xs'
                        : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/35'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span className={`font-mono text-[10px] ${isActive ? 'opacity-90' : 'text-outline'}`}>
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setIsMobileFolderSheetOpen(true)}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-container-lowest border border-outline-variant/45 text-xs font-semibold text-on-surface shadow-2xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">folder_open</span>
              <span>词库</span>
            </button>
          </div>
        )}

        <MobileBottomSheet
          open={isMobileFolderSheetOpen}
          onClose={() => setIsMobileFolderSheetOpen(false)}
          title="词单与分类筛选"
          subtitle={`共 ${folders.length} 个词单 · ${words.length} 词`}
          icon="menu_book"
          footer={
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsMobileFolderSheetOpen(false);
                  setIsNewFolderModalOpen(true);
                }}
                className="h-10 rounded-xl bg-surface-container text-on-surface text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>新建词单</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMobileFolderSheetOpen(false);
                  setIsAiModalOpen(true);
                }}
                className="h-10 rounded-xl bg-primary text-on-primary text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                <span>AI 导入词汇</span>
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-on-surface-variant tracking-wider px-1">词库体系分类</div>
              <div className="grid grid-cols-2 gap-1.5">
                {categories.map((cat) => {
                  const isActive = activeCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setActiveCategory(cat.key);
                        setIsMobileFolderSheetOpen(false);
                      }}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium border cursor-pointer ${
                        isActive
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
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-on-surface-variant tracking-wider px-1">我的词单文件夹</div>
              <div className="space-y-1.5">
                {folders.map((f) => {
                  const isActive = activeFolderId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setActiveFolder(f.id);
                        setIsMobileFolderSheetOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs border cursor-pointer ${
                        isActive
                          ? 'bg-primary/10 text-primary border-primary/30 font-semibold'
                          : 'bg-surface-container-low text-on-surface border-outline-variant/25'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-[18px]">{isActive ? 'folder_open' : 'folder'}</span>
                        <span className="truncate">{f.name}</span>
                      </span>
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-surface-container-lowest border border-outline-variant/25">
                        {folderCounts[f.id] ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </MobileBottomSheet>

        {/* Top Header Row */}
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${viewPhase === 'studying' ? 'pb-3 sm:pb-6' : 'pb-4 sm:pb-6'} border-b border-surface-container/60`}>
          <div>
            <div className="flex items-center gap-2 mb-1 sm:mb-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-primary-fixed text-on-primary-fixed text-[11px] font-bold tracking-wider font-mono">
                {isStudyMode ? '沉浸背词模式' : '艾宾浩斯词库'}
              </span>
              <span className="text-xs text-on-surface-variant">
                共 <strong className="text-on-surface font-semibold">{filteredWords.length}</strong> 词
              </span>
              <span className="text-outline-variant">·</span>
              <span className="text-xs text-secondary font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>
                待复习 {counts.ebbinghaus_due} 词
              </span>
            </div>
            <h1 className="text-lg sm:text-2xl font-bold text-on-surface tracking-tight">
              {activeFolder.name}
            </h1>
            <p className="hidden sm:block text-xs text-on-surface-variant mt-0.5">
              {isStudyMode
                ? '已隐藏侧栏干扰，按 Space 翻面自测，按 1-4 快速评级并进入下一词（Esc 退出）。'
                : '基于艾宾浩斯记忆遗忘曲线，可结合模考真题错题一键导入高频生词。'}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            {viewPhase === 'studying' && (
              <button
                type="button"
                onClick={() => {
                  setIsStudyMode(false);
                  setViewPhase('home');
                  showToast('已返回词库主页');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-lowest hover:bg-surface-container text-xs font-semibold text-on-surface transition-all cursor-pointer shadow-2xs active:scale-[0.98]"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
                <span>返回词库</span>
              </button>
            )}

            {!isStudyMode && viewPhase !== 'studying' && (
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-lowest hover:bg-surface-container text-xs font-semibold text-on-surface transition-all cursor-pointer shadow-2xs"
                title="导出当前生词本为 PDF 或打印"
              >
                <span className="material-symbols-outlined text-[16px] text-on-surface-variant" aria-hidden="true">download</span>
                <span>导出词单 PDF</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isStudyMode) {
                  setIsStudyMode(false);
                  showToast('已退出沉浸闪卡模式');
                } else {
                  setIsStudyMode(true);
                  if (viewPhase !== 'studying' && todayPlan.queue.length > 0) {
                    startSession(todayPlan.queue);
                  }
                  showToast(`已进入沉浸闪卡模式（本组 ${todayPlan.queue.length} 词）`);
                }
              }}
              aria-pressed={isStudyMode}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-xs hover:shadow-sm active:scale-[0.99] ${
                isStudyMode
                  ? 'bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/40'
                  : 'bg-primary-container hover:bg-primary text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {isStudyMode ? 'fullscreen_exit' : 'bolt'}
              </span>
              <span>{isStudyMode ? '退出沉浸 (Esc)' : (viewPhase === 'studying' ? '进入沉浸模式' : '开始沉浸闪卡复习')}</span>
            </button>
          </div>
        </div>

        {/* 核心内容区：主页 / 背诵中 / 完成结果页 */}
        {viewPhase === 'home' ? (
          <div className="flex-1 flex flex-col gap-5 mt-6">
            {/* 概览卡片 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xs">
                <div className="text-[11px] text-on-surface-variant font-medium">词单总词数</div>
                <div className="text-2xl font-bold text-on-surface mt-1 font-mono">{filteredWords.length}</div>
                <div className="text-[11px] text-outline mt-1">全部词库共 {words.length} 词</div>
              </div>
              <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xs">
                <div className="text-[11px] text-on-surface-variant font-medium">待复习</div>
                <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 font-mono">{counts.ebbinghaus_due}</div>
                <div className="text-[11px] text-outline mt-1">需优先巩固</div>
              </div>
              <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xs">
                <div className="text-[11px] text-on-surface-variant font-medium">已掌握 / 斩获</div>
                <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">{counts.mastered}</div>
                <div className="text-[11px] text-outline mt-1">14天记忆归档</div>
              </div>
              <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xs">
                <div className="text-[11px] text-on-surface-variant font-medium">总体掌握率</div>
                <div className="text-2xl font-bold text-primary mt-1 font-mono">{retentionRate}%</div>
                <div className="text-[11px] text-outline mt-1">今日目标 {studyStats.todayReviewed}/{todayPlan.dailyTarget} 词</div>
              </div>
            </div>

            {/* 词库总进度三段式进度条（已掌握 / 巩固中 / 未学新词） */}
            {(() => {
              const scopePool = activeCategory === 'inbox_temp'
                ? words.filter((w) => !isWordInbox(w))
                : filteredWords.filter((w) => !isWordInbox(w));
              const total = scopePool.length;
              const masteredCnt = scopePool.filter(isWordMastered).length;
              const learningCnt = scopePool.filter((w) => !isWordMastered(w) && !isWordNew(w)).length;
              const newCnt = Math.max(0, total - masteredCnt - learningCnt);
              const masteredPct = total > 0 ? Math.round((masteredCnt / total) * 1000) / 10 : 0;
              const learningPct = total > 0 ? Math.round((learningCnt / total) * 1000) / 10 : 0;
              const studiedCnt = masteredCnt + learningCnt;
              return (
                <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xs space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-emerald-600 dark:text-emerald-400" aria-hidden="true">trending_up</span>
                      <span>词库总进度</span>
                    </span>
                    <span className="font-mono text-[11.5px] text-on-surface-variant tabular-nums">
                      已攻克 <strong className="text-emerald-600 dark:text-emerald-400">{masteredCnt}</strong> / {total} 词 · <strong className="text-primary">{masteredPct}%</strong>
                      {studiedCnt > masteredCnt && (
                        <span className="text-amber-600 dark:text-amber-400 ml-1.5">（另 {learningCnt} 词巩固中）</span>
                      )}
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-surface-container overflow-hidden flex">
                    {masteredCnt > 0 && (
                      <div
                        className="h-full bg-emerald-500 transition-all duration-500 min-w-[6px]"
                        style={{ width: `${masteredPct}%` }}
                        title={`已掌握 ${masteredCnt} 词 (${masteredPct}%)`}
                      />
                    )}
                    {learningCnt > 0 && (
                      <div
                        className="h-full bg-amber-400 transition-all duration-500 min-w-[6px]"
                        style={{ width: `${learningPct}%` }}
                        title={`巩固中 ${learningCnt} 词 (${learningPct}%)`}
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-on-surface-variant">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span>已掌握 <strong className="font-mono text-on-surface">{masteredCnt}</strong></span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        <span>巩固中 <strong className="font-mono text-on-surface">{learningCnt}</strong></span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-surface-container-highest border border-outline-variant/40" />
                        <span>未学新词 <strong className="font-mono text-on-surface">{newCnt}</strong></span>
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] text-outline tabular-nums">
                      {todayPlan.estimatedDays > 0
                        ? `按 ${todayPlan.dailyTarget} 词/天，预计 ${todayPlan.estimatedDays} 天刷完`
                        : '当前词库已全部掌握'}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* 连续打卡 14 天小圆点条 + 研词勋章墙 */}
            {(() => {
              const strip14 = getLast14DaysStrip(achievements.historyDays);
              const unlockedCount = Object.keys(achievements.unlockedAt || {}).length;
              return (
                <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-bold font-mono">
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">local_fire_department</span>
                        <span>连续打卡 {achievements.streakDays || 0} 天</span>
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        累计完成 <strong className="text-on-surface font-mono">{achievements.sessionsCompleted || 0}</strong> 组 · 最高连胜 <strong className="text-on-surface font-mono">{achievements.maxCombo || 0}</strong> 词
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowBadgeWall((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-primary cursor-pointer transition-colors"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">workspace_premium</span>
                      <span>研词勋章 {unlockedCount}/{VOCAB_BADGE_DEFINITIONS.length}</span>
                    </button>
                  </div>

                  {/* 近 14 天打卡圆点（今日置左，防止窄屏与描边裁切，支持键盘与读屏） */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-outline px-1">
                      <span>近 14 天记录（今日 → 前 13 天）</span>
                      <span className="font-mono">
                        {strip14[strip14.length - 1]?.label} ~ {strip14[0]?.label}
                      </span>
                    </div>
                    <ul
                      aria-label="近 14 天背词打卡记录"
                      className="flex items-center justify-between gap-1.5 overflow-x-auto scrollbar-none px-1.5 py-1.5"
                    >
                      {[...strip14].reverse().map((day, idx) => {
                        const statusText = day.goalMet ? '已达成' : day.active ? '已背词' : '未打卡';
                        return (
                          <li
                            key={day.key}
                            tabIndex={0}
                            aria-label={`${day.isToday ? '今天' : day.label}，${statusText}`}
                            className="flex flex-col items-center gap-1 shrink-0 min-w-[24px] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            title={`${day.label} · ${statusText}`}
                          >
                            <div
                              aria-hidden="true"
                              className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border transition-all ${
                                day.goalMet
                                  ? 'bg-emerald-500 border-emerald-600 shadow-2xs'
                                  : day.active
                                    ? 'bg-amber-400 border-amber-500'
                                    : 'bg-surface-container border-outline-variant/40'
                              } ${day.isToday ? 'ring-2 ring-primary/50 ring-offset-2 ring-offset-surface-container-lowest' : ''}`}
                            />
                            <span className={`text-[10.5px] font-mono leading-none ${day.isToday ? 'text-primary font-bold' : 'text-outline'}`}>
                              {day.isToday ? '今' : idx === 1 ? '昨' : day.label.split('/')[1]}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* 勋章墙（点击展开） */}
                  {showBadgeWall && (
                    <div className="pt-3 border-t border-surface-container/60 grid grid-cols-2 sm:grid-cols-4 gap-2.5 animate-in fade-in duration-150">
                      {VOCAB_BADGE_DEFINITIONS.map((b) => {
                        const unlockedDate = achievements.unlockedAt?.[b.id];
                        const isUnlocked = Boolean(unlockedDate);
                        return (
                          <div
                            key={b.id}
                            className={`p-3 rounded-xl border flex flex-col gap-1 transition-all ${
                              isUnlocked
                                ? `bg-gradient-to-br ${b.accent}`
                                : 'bg-surface-container-low/60 border-outline-variant/25 opacity-55 grayscale'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{b.icon}</span>
                              {isUnlocked && <span className="text-[10px] font-mono opacity-80">{unlockedDate.slice(5)}</span>}
                            </div>
                            <div className="text-xs font-bold leading-tight mt-0.5">{b.title}</div>
                            <div className="text-[10px] opacity-80 leading-snug">{b.desc}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 今日进度 + 艾宾浩斯阶段分布看板 */}
            {(() => {
              const s1 = filteredWords.filter((w) => (w.ebbinghausStage || 1) === 1 && !w.mastered).length;
              const s2 = filteredWords.filter((w) => w.ebbinghausStage === 2 && !w.mastered).length;
              const s3 = filteredWords.filter((w) => w.ebbinghausStage === 3 && !w.mastered).length;
              const s4 = filteredWords.filter((w) => w.mastered || w.ebbinghausStage === 4).length;
              const todayPct = Math.min(100, Math.round((studyStats.todayReviewed / Math.max(1, todayPlan.dailyTarget)) * 100));
              const targetPresets = [15, 20, 30, 50, 80, 100];
              return (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">calendar_today</span>
                        每日学习计划
                      </span>
                      <span className="font-mono font-semibold text-primary">
                        {studyStats.todayReviewed} / {todayPlan.dailyTarget} 词 ({todayPct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-surface-container overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${todayPlan.isGoalMet ? 'bg-emerald-500' : 'bg-primary'}`}
                        style={{ width: `${todayPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between flex-wrap gap-2 pt-0.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-[11px] text-on-surface-variant mr-1">每日目标:</span>
                        {targetPresets.map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => {
                              setDailyTarget(n);
                              showToast(`已调整每日目标为 ${n} 词/天`);
                            }}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold transition-all cursor-pointer ${
                              todayPlan.dailyTarget === n
                                ? 'bg-primary text-on-primary shadow-2xs'
                                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] text-on-surface-variant">
                        {todayPlan.estimatedDays > 0
                          ? `预计还需 ${todayPlan.estimatedDays} 天（${todayPlan.estimatedFinishDate}）`
                          : '当前词单已全部掌握'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-on-surface">艾宾浩斯记忆阶段分布</span>
                      <span className="text-[11px] text-on-surface-variant">共 {filteredWords.length} 词</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="p-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/50 text-rose-800 dark:text-rose-200">
                        <div className="text-[10px]">1天复现</div>
                        <div className="text-sm font-bold font-mono">{s1}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-200">
                        <div className="text-[10px]">3天巩固</div>
                        <div className="text-sm font-bold font-mono">{s2}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/50 text-blue-800 dark:text-blue-200">
                        <div className="text-[10px]">7天检验</div>
                        <div className="text-sm font-bold font-mono">{s3}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-200">
                        <div className="text-[10px]">已掌握</div>
                        <div className="text-sm font-bold font-mono">{s4}</div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 开始背诵行动卡（按每日计划分批，不再一次塞入 6000+ 词） */}
            <div className="p-6 rounded-3xl bg-gradient-to-br from-primary/10 via-surface-container-lowest to-secondary/10 border border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div>
                <h2 className="text-lg font-bold text-on-surface">
                  {todayPlan.isGoalMet ? '今日学习目标已达成！' : '今日学习任务已就绪'}
                </h2>
                <p className="text-xs text-on-surface-variant mt-1">
                  {todayPlan.isGoalMet ? (
                    <>
                      今日已完成 <strong className="text-emerald-600 dark:text-emerald-400">{todayPlan.todayReviewed}</strong> 词，
                      如需继续冲刺可加练一组 <strong className="text-on-surface">{todayPlan.queue.length}</strong> 词（待学池剩余 {todayPlan.remainingTotal} 词）。
                    </>
                  ) : (
                    <>
                      本组已按每日计划（{todayPlan.dailyTarget} 词/天）为你精选 <strong className="text-on-surface">{todayPlan.queue.length}</strong> 词
                      （含复习 <strong className="text-rose-600 dark:text-rose-400">{todayPlan.reviewCount}</strong> 词 + 新词 <strong className="text-primary">{todayPlan.newCount}</strong> 词）。
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={todayPlan.queue.length === 0}
                  onClick={() => startSession(todayPlan.queue)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span>
                  <span>
                    {todayPlan.isGoalMet
                      ? `加练一组 (${todayPlan.queue.length} 词)`
                      : `开始今日学习 (${todayPlan.queue.length} 词)`}
                  </span>
                </button>
              </div>
            </div>

            {/* 单词列表预览（支持搜索 + A-Z 首字母分类 + 分页总览） */}
            {(() => {
              const q = previewSearch.trim().toLowerCase();
              const previewList = filteredWords.filter((w) => {
                if (previewLetter !== 'ALL' && !(w.word || '').toUpperCase().startsWith(previewLetter)) {
                  return false;
                }
                if (q) {
                  const matchWord = (w.word || '').toLowerCase().includes(q);
                  const matchDef = (w.definition || '').toLowerCase().includes(q);
                  if (!matchWord && !matchDef) return false;
                }
                return true;
              });
              const pageSize = 30;
              const totalPages = Math.max(1, Math.ceil(previewList.length / pageSize));
              const safePage = Math.min(previewPage, totalPages);
              const pageItems = previewList.slice((safePage - 1) * pageSize, safePage * pageSize);
              const letters = ['ALL', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

              return (
                <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-3xl p-5 shadow-2xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="text-xs font-bold text-on-surface-variant tracking-wider uppercase">
                      词单词汇总览 ({previewList.length} / {filteredWords.length})
                    </h3>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 sm:w-56">
                        <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-outline">search</span>
                        <input
                          type="text"
                          value={previewSearch}
                          onChange={(e) => { setPreviewSearch(e.target.value); setPreviewPage(1); }}
                          placeholder="搜索单词或中文释义..."
                          className="w-full h-8 pl-8 pr-3 rounded-xl bg-surface-container-low border border-outline-variant/40 text-xs text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                      </div>
                      {(previewLetter !== 'ALL' || previewSearch.trim()) && previewList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => startSession(previewList)}
                          className="shrink-0 h-8 px-3 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          背这 {previewList.length} 词
                        </button>
                      )}
                    </div>
                  </div>

                  {/* A-Z 首字母分类条 */}
                  <div className="flex flex-wrap items-center gap-1">
                    {letters.map((lt) => {
                      const active = previewLetter === lt;
                      return (
                        <button
                          key={lt}
                          type="button"
                          onClick={() => { setPreviewLetter(lt); setPreviewPage(1); }}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                          }`}
                        >
                          {lt === 'ALL' ? '全部' : lt}
                        </button>
                      );
                    })}
                  </div>

                  {pageItems.length > 0 ? (
                    <>
                      <div className="divide-y divide-surface-container/60">
                        {pageItems.map((w, idx) => (
                          <div key={w.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <span className="text-[11px] font-mono text-outline">{(safePage - 1) * pageSize + idx + 1}.</span>
                                <span className="font-serif font-bold text-base text-on-surface">{w.word}</span>
                                <span className="text-xs font-mono text-on-surface-variant">{w.phoneticUs}</span>
                                <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant italic">
                                  {w.pos}
                                </span>
                                <span
                                  className={`sm:hidden ml-auto px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    w.mastered
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {w.mastered ? '已掌握' : '待巩固'}
                                </span>
                              </div>
                              <p className="text-xs text-on-surface-variant mt-1 sm:pl-6 leading-relaxed whitespace-pre-line">{w.definition}</p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {(activeCategory === 'inbox_temp' || w.tags?.includes('inbox_temp')) && (
                                <>
                                  <select
                                    aria-label={`将 ${w.word} 移入词表`}
                                    defaultValue=""
                                    onChange={(e) => {
                                      const targetId = e.target.value;
                                      if (!targetId) return;
                                      moveWordToFolder(w.id, targetId, true);
                                      const { state: nextAch, newlyUnlocked } = recordInboxOrganized();
                                      setAchievements(nextAch);
                                      const targetName = folders.find((f) => f.id === targetId)?.name || '目标词表';
                                      if (newlyUnlocked.length > 0) {
                                        showAppToast({
                                          type: 'achievement',
                                          title: `解锁新勋章 · ${newlyUnlocked[0].title}`,
                                          message: `${newlyUnlocked[0].desc} · 经验 +30 XP`,
                                          duration: 5000
                                        });
                                      } else {
                                        showToast(`已将「${w.word}」移入「${targetName}」`);
                                      }
                                      try { window.dispatchEvent(new CustomEvent('examcraft-user-progress-updated')); } catch {}
                                      e.target.value = '';
                                    }}
                                    className="h-7 px-2 rounded-lg bg-primary/10 text-primary border border-primary/25 text-[11px] font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary"
                                  >
                                    <option value="">移入词表…</option>
                                    {folders.map((f) => (
                                      <option key={f.id} value={f.id}>{f.name}</option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      removeWord(w.id);
                                      showToast(`已移除「${w.word}」`);
                                    }}
                                    aria-label={`移除 ${w.word}`}
                                    title="太简单或不需要，直接移除"
                                    className="h-7 px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">delete</span>
                                    <span>移除</span>
                                  </button>
                                </>
                              )}
                              <span
                                className={`hidden sm:inline-block shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                  w.tags?.includes('inbox_temp')
                                    ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                                    : w.mastered
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {w.tags?.includes('inbox_temp') ? '待整理' : (w.mastered ? '已掌握' : '待巩固')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 分页控制 */}
                      {totalPages > 1 && (
                        <div className="pt-3 border-t border-surface-container/60 flex items-center justify-between text-xs text-on-surface-variant">
                          <span>
                            第 <strong className="text-on-surface">{safePage}</strong> / {totalPages} 页
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={safePage <= 1}
                              onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                              className="px-3 py-1 rounded-lg border border-outline-variant/40 bg-surface-container-low hover:bg-surface-container disabled:opacity-40 cursor-pointer"
                            >
                              上一页
                            </button>
                            <button
                              type="button"
                              disabled={safePage >= totalPages}
                              onClick={() => setPreviewPage((p) => Math.min(totalPages, p + 1))}
                              className="px-3 py-1 rounded-lg border border-outline-variant/40 bg-surface-container-low hover:bg-surface-container disabled:opacity-40 cursor-pointer"
                            >
                              下一页
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="py-10 text-center text-xs text-on-surface-variant">
                      未找到匹配的词汇，试试切换字母或清空搜索框。
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ) : viewPhase === 'completed' ? (
          (() => {
            const total = sessionWords.length;
            const values = Object.values(sessionResults);
            const count1 = values.filter((v) => v === 1).length;
            const count2 = values.filter((v) => v === 2).length;
            const count3 = values.filter((v) => v === 3).length;
            const count4 = values.filter((v) => v === 4).length;
            const weakWords = sessionWords.filter((w) => (sessionResults[w.id] || 0) <= 2);
            const masteredInSession = count3 + count4;
            const sessionMasteryRate = total > 0 ? Math.round((masteredInSession / total) * 100) : 0;
            const elapsedSec = sessionStartTime ? Math.max(1, Math.round((Date.now() - sessionStartTime) / 1000)) : 0;
            const avgSec = total > 0 ? (elapsedSec / total).toFixed(1) : '0.0';
            const mins = Math.floor(elapsedSec / 60);
            const secs = elapsedSec % 60;

            const ratingMeta = {
              1: { label: '完全忘记', next: '1天后复现', badge: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60' },
              2: { label: '模糊犹豫', next: '3天后巩固', badge: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60' },
              3: { label: '基本掌握', next: '7天后检验', badge: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-800/60' },
              4: { label: '轻松秒杀', next: '14天后归档', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/60' }
            };

            return (
              <div className="flex-1 flex flex-col gap-5 mt-6">
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="relative overflow-hidden bg-surface-container-lowest border border-outline-variant/40 rounded-3xl p-6 sm:p-8 shadow-md space-y-6"
                >
                  <CelebrationBurst triggerKey={showerKey} variant="shower" />
                  {/* 顶部标题 + 盖章打卡仪式感 */}
                  <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-surface-container/60">
                    <div className="flex items-center gap-3.5">
                      <motion.div
                        initial={{ scale: 0.6, rotate: -18, opacity: 0 }}
                        animate={{ scale: 1, rotate: -6, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                        className="w-16 h-16 rounded-2xl border-[2.5px] border-emerald-600/80 dark:border-emerald-400/80 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex flex-col items-center justify-center shrink-0 shadow-sm"
                        aria-hidden="true"
                      >
                        <span className="material-symbols-outlined text-[24px]">task_alt</span>
                        <span className="text-[9px] font-bold tracking-wider">
                          {todayPlan.isGoalMet ? '已达成' : '已打卡'}
                        </span>
                      </motion.div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-xl font-bold text-on-surface">本轮背诵已完成！</h2>
                          {achievements.streakDays > 0 && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold font-mono">
                              <span className="material-symbols-outlined text-[13px]">local_fire_department</span>
                              <span>连续 {achievements.streakDays} 天</span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          共完成 <strong className="text-on-surface">{total}</strong> 个词汇自测 · 总用时{' '}
                          <strong className="text-on-surface">{mins > 0 ? `${mins}分${secs}秒` : `${secs}秒`}</strong>
                          {counts.ebbinghaus_due === 0 && (
                            <span className="ml-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">· 今日待复习已全部清零</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setViewPhase('home')}
                        className="px-3.5 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface cursor-pointer transition-colors"
                      >
                        返回词库
                      </button>
                      {(counts.inbox_temp || 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCategory('inbox_temp');
                            setViewPhase('home');
                          }}
                          className="px-3.5 py-2 rounded-xl bg-indigo-500/12 hover:bg-indigo-500/20 border border-indigo-400/35 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer transition-colors"
                        >
                          整理生词箱 ({counts.inbox_temp}) →
                        </button>
                      )}
                      {weakWords.length > 0 && (
                        <button
                          type="button"
                          onClick={() => startSession(weakWords)}
                          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer transition-colors shadow-xs"
                        >
                          巩固未掌握 ({weakWords.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startSession(sessionWords)}
                        className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold cursor-pointer transition-colors shadow-xs"
                      >
                        再背一轮 ({total})
                      </button>
                    </div>
                  </div>

                  {/* 新解锁勋章提示条 */}
                  {newlyUnlockedBadges.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/12 via-emerald-500/10 to-indigo-500/10 border border-amber-400/35 flex flex-wrap items-center gap-3"
                    >
                      <span className="text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1 shrink-0">
                        <span className="material-symbols-outlined text-[16px]">workspace_premium</span>
                        <span>新解锁勋章</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {newlyUnlockedBadges.map((b) => (
                          <span key={b.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-lowest border border-amber-400/40 text-xs font-bold text-on-surface shadow-2xs">
                            <span className="material-symbols-outlined text-[15px] text-amber-600 dark:text-amber-400">{b.icon}</span>
                            <span>{b.title}</span>
                          </span>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {/* 核心指标看板 */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/30">
                      <div className="text-[11px] text-on-surface-variant">本轮掌握率</div>
                      <div className="text-2xl font-bold font-mono text-primary mt-1">{sessionMasteryRate}%</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/30">
                      <div className="text-[11px] text-on-surface-variant">最高连胜</div>
                      <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">{sessionMaxCombo} 词</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/30">
                      <div className="text-[11px] text-on-surface-variant">平均每词耗时</div>
                      <div className="text-2xl font-bold font-mono text-on-surface mt-1">{avgSec}s</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/30">
                      <div className="text-[11px] text-on-surface-variant">今日累计背词</div>
                      <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                        {studyStats.todayReviewed} / {todayPlan.dailyTarget}
                      </div>
                    </div>
                  </div>

                  {/* 四档分布条 + 卡片 */}
                  <div className="space-y-3">
                    <div className="h-2.5 w-full rounded-full bg-surface-container overflow-hidden flex">
                      {total > 0 && count1 > 0 && (
                        <div className="bg-rose-500 h-full" style={{ width: `${(count1 / total) * 100}%` }} title={`完全忘记 ${count1} 词`} />
                      )}
                      {total > 0 && count2 > 0 && (
                        <div className="bg-amber-400 h-full" style={{ width: `${(count2 / total) * 100}%` }} title={`模糊犹豫 ${count2} 词`} />
                      )}
                      {total > 0 && count3 > 0 && (
                        <div className="bg-blue-500 h-full" style={{ width: `${(count3 / total) * 100}%` }} title={`基本掌握 ${count3} 词`} />
                      )}
                      {total > 0 && count4 > 0 && (
                        <div className="bg-emerald-500 h-full" style={{ width: `${(count4 / total) * 100}%` }} title={`轻松秒杀 ${count4} 词`} />
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
                      <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800/60 dark:text-rose-200">
                        <div className="text-[11px] font-medium">完全忘记 · 1天后复现</div>
                        <div className="text-xl font-bold font-mono mt-1">{count1} 词</div>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800/60 dark:text-amber-200">
                        <div className="text-[11px] font-medium">模糊犹豫 · 3天后巩固</div>
                        <div className="text-xl font-bold font-mono mt-1">{count2} 词</div>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-blue-800 dark:bg-blue-950/40 dark:border-blue-800/60 dark:text-blue-200">
                        <div className="text-[11px] font-medium">基本掌握 · 7天后检验</div>
                        <div className="text-xl font-bold font-mono mt-1">{count3} 词</div>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800/60 dark:text-emerald-200">
                        <div className="text-[11px] font-medium">轻松秒杀 · 14天后归档</div>
                        <div className="text-xl font-bold font-mono mt-1">{count4} 词</div>
                      </div>
                    </div>
                  </div>

                  {/* 本轮词汇复盘明细 */}
                  <div className="pt-2 border-t border-surface-container/60">
                    <h3 className="text-xs font-bold text-on-surface-variant tracking-wider uppercase mb-3">
                      本轮词汇复盘明细 ({total})
                    </h3>
                    <div className="divide-y divide-surface-container/60">
                      {sessionWords.map((w, idx) => {
                        const r = sessionResults[w.id] || 1;
                        const meta = ratingMeta[r] || ratingMeta[1];
                        return (
                          <div key={w.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-mono text-outline">{idx + 1}.</span>
                                <span className="font-serif font-bold text-sm text-on-surface">{w.word}</span>
                                <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant italic">
                                  {w.pos}
                                </span>
                                <span className={`sm:hidden ml-auto px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badge}`}>
                                  {meta.label}
                                </span>
                              </div>
                              <p className="text-xs text-on-surface-variant mt-0.5 sm:pl-6 leading-relaxed">{w.definition}</p>
                            </div>
                            <div className="hidden sm:flex items-center gap-2 shrink-0">
                              <span className="text-[11px] text-on-surface-variant">{meta.next}</span>
                              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badge}`}>
                                {meta.label}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })()
        ) : currentWord ? (
          <div className="flex-1 flex flex-col justify-start sm:justify-center mt-3 sm:mt-6">
            <CelebrationBurst triggerKey={burstState.key} origin={burstState.origin} variant="burst" />
            <motion.div
              key={currentWord.id}
              initial={{ opacity: 0, y: 10, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              onTouchStart={(e) => {
                const t = e.touches?.[0];
                if (!t) return;
                swipeStartRef.current = { x: t.clientX, y: t.clientY };
              }}
              onTouchEnd={(e) => {
                const start = swipeStartRef.current;
                swipeStartRef.current = null;
                const t = e.changedTouches?.[0];
                if (!start || !t) return;
                const dx = t.clientX - start.x;
                const dy = t.clientY - start.y;
                if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
                if (dx < 0 && sessionIndex < sessionWords.length - 1) {
                  setSessionIndex((p) => Math.min(sessionWords.length - 1, p + 1));
                  setIsFlipped(false);
                } else if (dx > 0 && sessionIndex > 0) {
                  setSessionIndex((p) => Math.max(0, p - 1));
                  setIsFlipped(false);
                }
              }}
              className="bg-surface-container-lowest border border-outline-variant/40 rounded-3xl p-4 sm:p-8 shadow-md relative flex flex-col justify-between min-h-[340px] sm:min-h-[420px] touch-pan-y"
            >
              {/* 卡片顶部元数据、模式切换与音效开关 */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-surface-container/60">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono font-bold tracking-wider text-outline uppercase">
                    第 {sessionWords.length > 0 ? `${sessionIndex + 1} / ${sessionWords.length}` : '0 / 0'} 词
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-surface-container-low border border-outline-variant/30">
                    <button
                      type="button"
                      onClick={() => { setStudyModeType('quiz'); setQuizChoice(null); }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        studyModeType === 'quiz'
                          ? 'bg-primary text-on-primary shadow-2xs'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      选义测验
                    </button>
                    <button
                      type="button"
                      onClick={() => { setStudyModeType('flashcard'); setQuizChoice(null); }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        studyModeType === 'flashcard'
                          ? 'bg-primary text-on-primary shadow-2xs'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      闪卡自评
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      setTactileSoundEnabled(next);
                      if (next) playCorrectChime(1);
                    }}
                    title={soundEnabled ? '点击关闭答题音效' : '点击开启答题音效'}
                    aria-label={soundEnabled ? '关闭答题音效' : '开启答题音效'}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      soundEnabled
                        ? 'bg-secondary/10 text-secondary border-secondary/25'
                        : 'bg-surface-container-low text-outline border-outline-variant/30'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {soundEnabled ? 'volume_up' : 'volume_off'}
                    </span>
                    <span className="hidden sm:inline">{soundEnabled ? '音效开' : '静音'}</span>
                  </button>
                  {studyModeType === 'flashcard' && (
                  <button
                    type="button"
                    onClick={() => setAlwaysShowBack((prev) => !prev)}
                    aria-pressed={alwaysShowBack}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      alwaysShowBack
                        ? 'bg-primary/10 text-primary border-primary/25'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant/30 hover:text-on-surface'
                    }`}
                    title={alwaysShowBack ? '当前为全览模式（直接显示全部解析），点击切换为自测翻转' : '当前为主动回忆模式（先看词头自测，按 Space 翻面）'}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {alwaysShowBack ? 'visibility' : 'flip'}
                    </span>
                    <span>{alwaysShowBack ? '全览模式' : '自测翻转'}</span>
                  </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1 text-xs font-semibold text-amber-700">
                    <span>考研频次</span>
                    <span className="text-amber-500 font-bold" aria-hidden="true">★★★★★</span>
                    <span>{currentWord.examFrequencyCount || 8}次</span>
                  </div>
                  <span className="text-outline-variant" aria-hidden="true">|</span>
                  <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-semibold border border-primary/20">
                    {currentWord.examSource || '2021真题源词'}
                  </span>
                </div>
              </div>

              {/* 核心词头、音标与词性释义 */}
              <div className="py-3 sm:py-6">
                <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-4 mb-2 sm:mb-3">
                  <h2 className="text-3xl sm:text-5xl font-black font-serif text-on-surface tracking-tight select-text">
                    {currentWord.word}
                  </h2>

                  {/* 英音发音胶囊 */}
                  <button
                    type="button"
                    onClick={() => playPronunciation(currentWord.word, 'uk')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono border transition-all cursor-pointer ${
                      activeVoiceType === 'uk' && isPlayingAudio
                        ? 'bg-primary text-on-primary border-primary animate-pulse'
                        : 'bg-surface-container-low hover:bg-surface-container text-on-surface-variant border-outline-variant/40'
                    }`}
                    title="点击播放英式发音"
                  >
                    <span className="text-outline">英</span>
                    <span>{currentWord.phoneticUk}</span>
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">volume_up</span>
                  </button>

                  {/* 美音发音胶囊 */}
                  <button
                    type="button"
                    onClick={() => playPronunciation(currentWord.word, 'us')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono border transition-all cursor-pointer ${
                      activeVoiceType === 'us' && isPlayingAudio
                        ? 'bg-primary text-on-primary border-primary animate-pulse'
                        : 'bg-surface-container-low hover:bg-surface-container text-on-surface-variant border-outline-variant/40'
                    }`}
                    title="点击播放美式发音"
                  >
                    <span className="text-outline">美</span>
                    <span>{currentWord.phoneticUs}</span>
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">volume_up</span>
                  </button>

                  {/* 词性与中文释义标签：翻面后显示 */}
                  {showBackContent ? (
                    <div className="px-3 py-1 rounded-lg bg-primary/10 text-primary border border-primary/20 text-xs sm:text-sm font-semibold select-text">
                      <span className="italic mr-1.5">{currentWord.pos}</span>
                      <span>{currentWord.definition}</span>
                    </div>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-surface-container text-on-surface-variant text-xs font-medium">
                      {currentWord.pos || '核心词'} · 释义已隐藏
                    </span>
                  )}
                </div>

                {/* 真题语境切片卡片 */}
                {currentWord.contextSlice && (
                  <div className="mt-3 sm:mt-4 p-3 sm:p-4 rounded-2xl bg-primary/[0.04] border-l-4 border-primary shadow-2xs">
                    <div className="flex items-center justify-between gap-2 text-xs text-primary font-semibold mb-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">book</span>
                        <span className="truncate">真题语境切片 ({currentWord.contextSlice.source})</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playPronunciation(currentWord.contextSlice.sentence, 'us', 'sentence', 0.92);
                          }}
                          aria-label={activeVoiceType === 'sentence' && isPlayingAudio ? '停止朗读例句' : '朗读真题例句'}
                          title={activeVoiceType === 'sentence' && isPlayingAudio ? '点击停止朗读' : '点击朗读整句真题例句'}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer active:scale-95 ${
                            activeVoiceType === 'sentence' && isPlayingAudio
                              ? 'bg-primary text-on-primary border-primary animate-pulse'
                              : 'bg-surface-container-lowest/90 hover:bg-primary/10 text-primary border-primary/25'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            {activeVoiceType === 'sentence' && isPlayingAudio ? 'stop_circle' : 'volume_up'}
                          </span>
                          <span>{activeVoiceType === 'sentence' && isPlayingAudio ? '停止' : '朗读'}</span>
                        </button>
                        <span className="hidden sm:inline text-on-surface-variant font-mono text-[11px]">
                          长难句难度 ★★★☆☆
                        </span>
                      </div>
                    </div>

                    <SentenceWordInspector
                      sentence={currentWord.contextSlice.sentence}
                      highlightWord={currentWord.word}
                      source={currentWord.contextSlice.source}
                      translation={currentWord.contextSlice.translation}
                      existingWords={words}
                      onPlayWord={(wordText, accent, sourceKey) => playPronunciation(wordText, accent, sourceKey, 0.88)}
                      onAddToInbox={(wordItem) => {
                        addWords([wordItem], 'folder-default');
                        showToast(`已将「${wordItem.word}」加入「临时生词箱」`);
                      }}
                    />

                    {(showBackContent || quizChoice) && (
                      <p className="text-xs text-on-surface-variant mt-2 font-sans select-text">
                        <span className="font-semibold text-primary">【真题译文】</span>
                        {currentWord.contextSlice.translation}
                      </p>
                    )}
                  </div>
                )}

                {/* 四选一选义测验区 vs 主动回忆闪卡区 */}
                {studyModeType === 'quiz' ? (
                  <div className="mt-3 sm:mt-5 space-y-3 relative">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {quizOptions.map((opt, idx) => {
                        const letter = ['A', 'B', 'C', 'D'][idx];
                        const isPicked = quizChoice?.optionId === opt.id;
                        const revealed = Boolean(quizChoice);
                        let cls = 'bg-surface-container-low hover:bg-primary/5 border-outline-variant/40 hover:border-primary/45 text-on-surface';
                        if (revealed) {
                          if (opt.isCorrect) {
                            cls = 'bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-100 ring-1 ring-emerald-500/40';
                          } else if (isPicked && !opt.isCorrect) {
                            cls = 'bg-rose-500/15 border-rose-500 text-rose-900 dark:text-rose-100';
                          } else {
                            cls = 'bg-surface-container-low/50 border-outline-variant/25 text-on-surface-variant opacity-60';
                          }
                        }
                        return (
                          <button
                            key={`${currentWord.id}-${opt.id}-${idx}`}
                            type="button"
                            disabled={revealed}
                            onClick={(e) => handleSelectQuizOption(opt, e)}
                            className={`w-full min-h-[54px] p-3.5 rounded-2xl border text-left flex items-start gap-2.5 transition-all cursor-pointer active:scale-[0.99] disabled:cursor-default ${cls}`}
                          >
                            <span className={`shrink-0 w-6 h-6 rounded-lg text-xs font-mono font-bold flex items-center justify-center ${
                              revealed && opt.isCorrect
                                ? 'bg-emerald-600 text-white'
                                : revealed && isPicked && !opt.isCorrect
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-surface-container-lowest border border-outline-variant/40 text-on-surface-variant'
                            }`}>
                              {revealed && opt.isCorrect ? '✓' : revealed && isPicked && !opt.isCorrect ? '✕' : letter}
                            </span>
                            <span className="text-xs sm:text-[13px] font-medium leading-snug">
                              {opt.pos && <span className="italic text-[11px] opacity-75 mr-1">{opt.pos}</span>}
                              {opt.definition}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {quizChoice && (
                      <div className={`p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs font-semibold animate-in fade-in duration-150 ${
                        quizChoice.isCorrect
                          ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200 border border-emerald-400/35'
                          : 'bg-rose-500/12 text-rose-800 dark:text-rose-200 border border-rose-400/35'
                      }`}>
                        <span>
                          {quizChoice.isCorrect
                            ? `回答正确！连胜 ${comboCount + 1} 词 · 即将自动进入下一词…`
                            : `选错了，正确答案是「${currentWord.definition?.split('\n')[0]}」`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (quizAdvanceTimerRef.current) {
                              clearTimeout(quizAdvanceTimerRef.current);
                              quizAdvanceTimerRef.current = null;
                            }
                            handleSessionRate(currentWord.id, quizChoice.isCorrect ? (comboCount + 1 >= 3 ? 4 : 3) : 1, { skipSound: true });
                          }}
                          className={`px-3 py-1.5 rounded-xl text-white text-xs font-semibold cursor-pointer ${
                            quizChoice.isCorrect ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          {quizChoice.isCorrect ? '立即下一词 →' : '记住了，下一词 →'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : !showBackContent ? (
                  <div className="mt-3 sm:mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-primary/30 bg-surface-container-low/70 p-3.5 sm:p-6 text-center">
                    <p className="text-[11px] sm:text-xs text-on-surface-variant mb-2.5 sm:mb-3">
                      先结合真题语境尝试回忆词义与搭配，再点击揭晓答案
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsFlipped(true)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold shadow-sm transition-all cursor-pointer active:scale-[0.98]"
                    >
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">flip</span>
                      <span>点击揭晓释义与助记</span>
                      <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-mono">Space</kbd>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* 两个并列深度剖析卡片 (Grid 2 cols) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-4">
                      {/* Card 1: 构词与联想记忆 */}
                      <div className="p-4 rounded-2xl bg-primary/[0.04] border border-primary/15 text-xs leading-relaxed">
                        <div className="flex items-center gap-1.5 text-primary font-bold mb-1.5">
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">auto_awesome</span>
                          <span>{currentWord.morphologyMnemonic?.title || '构词与联想记忆'}</span>
                        </div>
                        <p className="text-on-surface-variant select-text">
                          {currentWord.morphologyMnemonic?.analysis}
                        </p>
                      </div>

                      {/* Card 2: 考研同义替换高频辨析 */}
                      <div className="p-4 rounded-2xl bg-secondary/[0.05] border border-secondary/20 text-xs leading-relaxed">
                        <div className="flex items-center gap-1.5 text-secondary font-bold mb-1.5">
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">compare_arrows</span>
                          <span>{currentWord.synonymsComparison?.title || '考研同义替换高频辨析'}</span>
                        </div>
                        <ul className="space-y-1 text-on-surface-variant select-text">
                          {currentWord.synonymsComparison?.items?.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <span className="text-secondary font-bold" aria-hidden="true">•</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {!alwaysShowBack && (
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setIsFlipped(false)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-on-surface-variant hover:text-primary cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">visibility_off</span>
                          <span>收起释义 (Space)</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 底部切换与艾宾浩斯记忆评级反馈按钮 (手机端吸底拇指热区，桌面端跟随卡片) */}
              <div className="fixed inset-x-0 bottom-[calc(54px+env(safe-area-inset-bottom))] z-30 bg-surface-container-lowest/96 backdrop-blur-md border-t border-outline-variant/35 px-3 py-2.5 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] sm:static sm:z-auto sm:bg-transparent sm:backdrop-blur-none sm:px-0 sm:py-0 sm:pt-4 sm:shadow-none sm:border-t sm:border-surface-container/60 space-y-2 sm:space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => { setSessionIndex((p) => Math.max(0, p - 1)); setIsFlipped(false); }}
                    disabled={sessionIndex <= 0}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-low hover:bg-surface-container text-xs font-medium text-on-surface disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">chevron_left</span>
                    <span>上一词</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsStudyMode(false); setViewPhase('home'); }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-on-surface-variant hover:text-primary hover:bg-surface-container cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_back</span>
                    <span>返回词库</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSessionIndex((p) => Math.min(sessionWords.length - 1, p + 1)); setIsFlipped(false); }}
                    disabled={sessionIndex >= sessionWords.length - 1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-low hover:bg-surface-container text-xs font-medium text-on-surface disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    <span>下一词</span>
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">chevron_right</span>
                  </button>
                </div>
                {studyModeType === 'flashcard' && (
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                  {/* 1: 完全忘记 */}
                  <button
                    type="button"
                    onClick={() => {
                      handleSessionRate(currentWord.id, 1);
                      showToast('已标记：完全忘记（1天后复现）');
                    }}
                    className="min-h-[50px] p-2 sm:p-3 rounded-xl sm:rounded-2xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-200 transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 hover:scale-[1.02] active:scale-[0.96] shadow-2xs"
                  >
                    <span className="text-[11px] sm:text-xs font-bold flex items-center gap-1 whitespace-nowrap">
                      <span className="sm:hidden">不认识</span>
                      <span className="hidden sm:inline">完全忘记</span>
                      <kbd className="hidden sm:inline px-1.5 py-0.2 rounded bg-rose-200/70 dark:bg-rose-800/60 text-[10px] font-mono">1</kbd>
                    </span>
                    <span className="text-[10px] sm:text-[11px] opacity-85">1天<span className="hidden sm:inline">后复现 (重置)</span></span>
                  </button>

                  {/* 2: 模糊犹豫 */}
                  <button
                    type="button"
                    onClick={() => {
                      handleSessionRate(currentWord.id, 2);
                      showToast('已标记：模糊犹豫（3天后巩固）');
                    }}
                    className="min-h-[50px] p-2 sm:p-3 rounded-xl sm:rounded-2xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 dark:text-amber-200 transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 hover:scale-[1.02] active:scale-[0.96] shadow-2xs"
                  >
                    <span className="text-[11px] sm:text-xs font-bold flex items-center gap-1 whitespace-nowrap">
                      <span className="sm:hidden">模糊</span>
                      <span className="hidden sm:inline">模糊犹豫</span>
                      <kbd className="hidden sm:inline px-1.5 py-0.2 rounded bg-amber-200/70 dark:bg-amber-800/60 text-[10px] font-mono">2</kbd>
                    </span>
                    <span className="text-[10px] sm:text-[11px] opacity-85">3天<span className="hidden sm:inline">后巩固</span></span>
                  </button>

                  {/* 3: 基本掌握 */}
                  <button
                    type="button"
                    onClick={() => {
                      handleSessionRate(currentWord.id, 3);
                      showToast('已标记：基本掌握（7天后检验）');
                    }}
                    className="min-h-[50px] p-2 sm:p-3 rounded-xl sm:rounded-2xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 dark:text-blue-200 transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 hover:scale-[1.02] active:scale-[0.96] shadow-2xs"
                  >
                    <span className="text-[11px] sm:text-xs font-bold flex items-center gap-1 whitespace-nowrap">
                      <span className="sm:hidden">认识</span>
                      <span className="hidden sm:inline">基本掌握</span>
                      <kbd className="hidden sm:inline px-1.5 py-0.2 rounded bg-blue-200/70 dark:bg-blue-800/60 text-[10px] font-mono">3</kbd>
                    </span>
                    <span className="text-[10px] sm:text-[11px] opacity-85">7天<span className="hidden sm:inline">后检验</span></span>
                  </button>

                  {/* 4: 轻松秒杀 */}
                  <button
                    type="button"
                    onClick={() => {
                      handleSessionRate(currentWord.id, 4);
                      showToast('已标记：轻松秒杀（14天后归档）');
                    }}
                    className="min-h-[50px] p-2 sm:p-3 rounded-xl sm:rounded-2xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 dark:text-emerald-200 transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 hover:scale-[1.02] active:scale-[0.96] shadow-2xs"
                  >
                    <span className="text-[11px] sm:text-xs font-bold flex items-center gap-1 whitespace-nowrap">
                      <span className="sm:hidden">秒杀</span>
                      <span className="hidden sm:inline">轻松秒杀</span>
                      <kbd className="hidden sm:inline px-1.5 py-0.2 rounded bg-emerald-200/70 dark:bg-emerald-800/60 text-[10px] font-mono">4</kbd>
                    </span>
                    <span className="text-[10px] sm:text-[11px] opacity-85">14天<span className="hidden sm:inline">后归档</span></span>
                  </button>
                </div>
                )}
              </div>
            </motion.div>

            {/* 底部复习进度与快捷键提示 */}
            <div className="flex flex-wrap items-center justify-between text-xs text-on-surface-variant gap-3 mt-4 px-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span>当前进展:</span>
                <div className="w-28 sm:w-36 h-2 rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${Math.min(100, (Object.keys(sessionResults).length / Math.max(1, sessionWords.length)) * 100)}%` }}
                  ></div>
                </div>
                <span className="font-mono font-semibold">
                  {Object.keys(sessionResults).length} / {sessionWords.length}
                </span>
                {comboCount >= 3 && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold font-mono animate-in zoom-in-95 duration-150">
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">local_fire_department</span>
                    <span>连胜 {comboCount} 词</span>
                  </span>
                )}
                <span className="text-outline-variant hidden sm:inline" aria-hidden="true">·</span>
                <span className="text-secondary font-semibold">
                  总体掌握率: {retentionRate}%
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-outline">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">keyboard</span>
                <span>快捷键：Space 翻面 · 1/2/3/4 评级 · ←/→ 切词</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
            <span className="material-symbols-outlined text-5xl text-outline-variant mb-3">auto_stories</span>
            <h3 className="text-base font-semibold text-on-surface">当前分类暂无生词</h3>
            <p className="text-xs text-on-surface-variant mt-1">您可以点击左下角「AI 智能导入词汇」或新建词单开始背诵</p>
            <button
              type="button"
              onClick={() => setIsAiModalOpen(true)}
              className="mt-4 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover transition-all cursor-pointer shadow-xs"
            >
              智能导入词汇
            </button>
          </div>
        )}
      </section>

      {/* AI 智能生词提取弹窗 */}
      <AnimatePresence>
        {isAiModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs"
            onMouseDown={(e) => { if (e.target === e.currentTarget) setIsAiModalOpen(false); }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="vocab-ai-modal-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-xl bg-surface-container-lowest rounded-3xl p-6 shadow-2xl border border-surface-container flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-surface-container">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center" aria-hidden="true">
                    <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
                  </span>
                  <div>
                    <h3 id="vocab-ai-modal-title" className="text-sm font-bold text-on-surface">智能提取词汇 (AI 分析)</h3>
                    <p className="text-[11px] text-on-surface-variant">粘贴考研英语阅读真题或长难句，AI 将自动分析提取核心难词、真题语境与联想词根</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="关闭弹窗"
                  onClick={() => setIsAiModalOpen(false)}
                  className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  输入英文阅读文本、长难句或词汇清单：
                </label>
                <textarea
                  value={aiInputText}
                  onChange={(e) => setAiInputText(e.target.value)}
                  placeholder="例如：Fame on digital platforms has become notoriously ephemeral, where today's algorithmic darling can be entirely forgotten..."
                  rows={6}
                  className="w-full p-3 rounded-xl border border-outline-variant/60 focus:border-primary focus:ring-1 focus:ring-primary text-xs bg-surface-container-low text-on-surface outline-none resize-none leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-on-surface-variant">
                  导入目标：<strong className="text-primary">{activeFolder.name}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAiModalOpen(false)}
                    className="px-3.5 py-1.5 rounded-xl border border-outline-variant/60 text-xs font-semibold hover:bg-surface-container text-on-surface-variant cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={isAiAnalyzing || !aiInputText.trim()}
                    onClick={handleAiExtract}
                    className="px-4 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover disabled:opacity-50 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    {isAiAnalyzing ? (
                      <>
                        <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                        <span>AI 深度解析中...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                        <span>开始智能分析提取</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 新建词单文件夹弹窗 */}
      <AnimatePresence>
        {isNewFolderModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs"
            onMouseDown={(e) => { if (e.target === e.currentTarget) setIsNewFolderModalOpen(false); }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="vocab-new-folder-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-sm bg-surface-container-lowest rounded-3xl p-6 shadow-2xl border border-surface-container flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-surface-container">
                <h3 id="vocab-new-folder-title" className="text-sm font-bold text-on-surface">新建词单文件夹</h3>
                <button
                  type="button"
                  aria-label="关闭弹窗"
                  onClick={() => setIsNewFolderModalOpen(false)}
                  className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">文件夹名称：</label>
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="如：2025考研英语 核心冲刺"
                  className="w-full p-2.5 rounded-xl border border-outline-variant/60 focus:border-primary focus:ring-1 focus:ring-primary text-xs bg-surface-container-low text-on-surface outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewFolderModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-outline-variant/60 text-xs font-semibold hover:bg-surface-container text-on-surface-variant cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={!newFolderName.trim()}
                  onClick={() => {
                    addFolder(newFolderName);
                    setNewFolderName('');
                    setIsNewFolderModalOpen(false);
                    showToast('已成功新建词单文件夹！');
                  }}
                  className="px-4 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover disabled:opacity-50 transition-all cursor-pointer shadow-xs"
                >
                  确定创建
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

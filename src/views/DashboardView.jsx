import React, { useMemo, useEffect, useState, useRef } from 'react';
import { motion } from 'motion/react';
import { authFetch, getToken } from '../utils/auth';
import { BOOK_COVER_THEMES, getThemeForSubject, LEGACY_DEMO_BOOK_IDS, normalizeCourseBook } from '../data/subjectBooks';
import { getLeitnerBoxSummary } from '../utils/mistakeEbbinghaus';
import { useVocabularyStore } from '../stores/useVocabularyStore';
import { isWordDueForReview } from '../utils/vocabSchedule';
import { loadVocabAchievements } from '../utils/vocabAchievements';
import {
  buildMosaicWeeks,
  getCountdownDaysLeft,
  getQuoteDayKey,
  loadCheckinData,
  loadExamCountdown,
  performDailyCheckin,
  saveExamCountdown
} from '../utils/userProgress';
import { playCorrectChime, playPaperSlideSound } from '../utils/tactileSound';
import { showAppToast } from '../utils/toast';
import CelebrationBurst from '../components/CelebrationBurst';

const FALLBACK_DESK_QUOTE = '慢慢来，比较快。今天搞定一个小目标，就已经赢过昨天的自己啦。';
const QUOTE_STORAGE_KEY = 'examcraft_daily_quote_v1';

function resolveBookTheme(book) {
  const key = book?.theme || getThemeForSubject(book?.subject);
  return BOOK_COVER_THEMES[key] || BOOK_COVER_THEMES.indigo;
}

const TOKEN_DAY_FORMATTER = new Intl.DateTimeFormat('zh-CN', { timeZone: 'UTC', month: 'long', day: 'numeric' });
const LEGACY_DEMO_BOOK_SET = new Set(LEGACY_DEMO_BOOK_IDS);

function getGreetingByHour() {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了';
  if (hour < 12) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function loadCourseBooks() {
  try {
    const raw = localStorage.getItem('examcraft_subject_books_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((b) => b && !LEGACY_DEMO_BOOK_SET.has(b.id))
      .map(normalizeCourseBook);
  } catch {
    return [];
  }
}

function getBookProgress(book) {
  const chapters = Array.isArray(book?.chapters) ? book.chapters : [];
  let total = 0;
  let done = 0;
  chapters.forEach((ch) => {
    const topics = Array.isArray(ch?.topics) ? ch.topics : [];
    total += topics.length;
    done += topics.filter((tp) => tp?.completed || tp?.mastery === 'mastered').length;
  });
  return { done, total, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
}

function getBookMarkerLabel(book) {
  if (book?.bookmark?.label) return { type: 'bookmark', label: `书签 ${book.bookmark.label}`, title: book.bookmark.topicTitle || '' };
  if (book?.lastRead?.label) return { type: 'lastRead', label: `续读 ${book.lastRead.label}`, title: book.lastRead.topicTitle || '' };
  return null;
}

export default function DashboardView({ onNavigate, papers = [], onStartExam, currentUser = null }) {
  const isAdmin = currentUser?.role === 'admin';
  const [modelStatus, setModelStatus] = useState(null);
  const [books, setBooks] = useState(loadCourseBooks);
  const [vocabAchieve, setVocabAchieve] = useState(loadVocabAchievements);
  const [checkin, setCheckin] = useState(loadCheckinData);
  const [mosaic, setMosaic] = useState(() => buildMosaicWeeks(36));
  const mosaicScrollRef = useRef(null);
  const [countdown, setCountdown] = useState(loadExamCountdown);
  const [isEditingCountdown, setIsEditingCountdown] = useState(false);
  const [draftCountdownTitle, setDraftCountdownTitle] = useState('');
  const [draftCountdownDate, setDraftCountdownDate] = useState('');
  const [checkinBurst, setCheckinBurst] = useState({ key: 0, origin: null });
  const [dailyQuote, setDailyQuote] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(QUOTE_STORAGE_KEY) || 'null');
      if (saved?.dayKey === getQuoteDayKey() && saved?.text) return saved;
    } catch {}
    return { dayKey: getQuoteDayKey(), text: FALLBACK_DESK_QUOTE, mood: '解压' };
  });

  // 每日凌晨 04:00 刷新一次书桌小纸条（同日命中缓存不重复请求）
  useEffect(() => {
    const dayKey = getQuoteDayKey();
    if (dailyQuote?.dayKey === dayKey && dailyQuote?.fetched) return;
    let cancelled = false;
    fetch('/api/model/daily-quote')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (cancelled || !payload?.success || !payload?.text) return;
        const entry = { dayKey: payload.dayKey || dayKey, text: payload.text, mood: payload.mood || '励志', fetched: true };
        setDailyQuote(entry);
        try { localStorage.setItem(QUOTE_STORAGE_KEY, JSON.stringify(entry)); } catch {}
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const handleDailyCheckin = (e) => {
    const { alreadyChecked, data } = performDailyCheckin();
    setCheckin(data);
    setMosaic(buildMosaicWeeks(36));
    if (alreadyChecked) {
      showAppToast({ type: 'info', title: '今天已经打过卡啦', message: `已连续坚持 ${data.streakDays} 天，明天继续～` });
      return;
    }
    playCorrectChime(Math.min(5, data.streakDays));
    const rect = e?.currentTarget?.getBoundingClientRect?.();
    setCheckinBurst({
      key: Date.now(),
      origin: rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null
    });
    showAppToast({
      type: 'achievement',
      title: `今日打卡成功 · 连续 ${data.streakDays} 天`,
      message: '获得经验 +15 XP，继续保持好节奏！',
      duration: 4500
    });
  };

  const daysLeft = getCountdownDaysLeft(countdown.targetDate);

  // Pull real vocab progress & inbox count straight from Zustand store
  const vocabWords = useVocabularyStore((s) => s.words);
  const vocabStudyStats = useVocabularyStore((s) => s.studyStats);
  const vocabStudyPlan = useVocabularyStore((s) => s.studyPlan);
  const loadCoreWords = useVocabularyStore((s) => s.loadCoreWords);
  const setVocabCategory = useVocabularyStore((s) => s.setActiveCategory);

  useEffect(() => {
    loadCoreWords();
  }, [loadCoreWords]);

  // 窄屏自动滚动到最右侧，优先展示今天和最近的学习足迹
  useEffect(() => {
    const el = mosaicScrollRef.current;
    if (!el) return;
    if (el.scrollWidth > el.clientWidth) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [mosaic]);

  useEffect(() => {
    const onBooksUpdated = () => setBooks(loadCourseBooks());
    const onAchieveUpdated = () => {
      setVocabAchieve(loadVocabAchievements());
      setCheckin(loadCheckinData());
      setMosaic(buildMosaicWeeks(36));
    };
    const onProgressUpdated = () => {
      setCheckin(loadCheckinData());
      setMosaic(buildMosaicWeeks(36));
      setCountdown(loadExamCountdown());
    };
    window.addEventListener('examcraft-subject-books-updated', onBooksUpdated);
    window.addEventListener('examcraft-vocab-achievements-updated', onAchieveUpdated);
    window.addEventListener('examcraft-user-progress-updated', onProgressUpdated);
    return () => {
      window.removeEventListener('examcraft-subject-books-updated', onBooksUpdated);
      window.removeEventListener('examcraft-vocab-achievements-updated', onAchieveUpdated);
      window.removeEventListener('examcraft-user-progress-updated', onProgressUpdated);
    };
  }, []);

  // Only poll model status when admin needs the token/wallet card
  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    let pending = false;
    const refresh = () => {
      if (pending) return;
      pending = true;
      const req = getToken() ? authFetch('/api/model/status') : fetch('/api/model/status');
      req
        .then((res) => res.json())
        .then((data) => { if (active && data.success) setModelStatus(data); })
        .catch(() => {})
        .finally(() => { pending = false; });
    };
    refresh();
    const id = window.setInterval(refresh, 15_000);
    window.addEventListener('examcraft-model-config-updated', refresh);
    return () => {
      active = false;
      window.clearInterval(id);
      window.removeEventListener('examcraft-model-config-updated', refresh);
    };
  }, [isAdmin]);

  const submissions = useMemo(() => {
    try {
      const raw = localStorage.getItem('examcraft_submissions');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, []);

  const savedHistoryCount = useMemo(
    () => submissions.filter((s) => Boolean(s?.savedToHistory)).length,
    [submissions]
  );

  const notebookItems = useMemo(() => {
    try {
      const raw = localStorage.getItem('examcraft_notebook_data');
      const parsed = raw ? JSON.parse(raw) : {};
      return Array.isArray(parsed?.items) ? parsed.items : [];
    } catch {
      return [];
    }
  }, []);

  const mistakeSummary = useMemo(() => getLeitnerBoxSummary(notebookItems), [notebookItems]);

  const vocabSummary = useMemo(() => {
    const dailyTarget = vocabStudyPlan?.dailyTarget || 30;
    const todayReviewed = vocabStudyStats?.todayReviewed || 0;
    const inboxCount = (vocabWords || []).filter((w) => w.tags?.includes('inbox_temp')).length;
    const dueCount = (vocabWords || []).filter((w) => isWordDueForReview(w)).length;
    const percent = Math.min(100, Math.round((todayReviewed / Math.max(1, dailyTarget)) * 100));
    return { dailyTarget, todayReviewed, inboxCount, dueCount, percent };
  }, [vocabWords, vocabStudyPlan, vocabStudyStats]);

  // Prioritize the book with the most recent reading activity (bookmark or lastRead), then first book
  const sortedBooks = useMemo(() => {
    return [...books].sort((a, b) => {
      const ta = Math.max(Number(a?.lastRead?.updatedAt) || 0, Number(a?.bookmark?.updatedAt) || 0);
      const tb = Math.max(Number(b?.lastRead?.updatedAt) || 0, Number(b?.bookmark?.updatedAt) || 0);
      return tb - ta;
    });
  }, [books]);

  const primaryBook = sortedBooks[0] || null;
  const primaryBookProgress = useMemo(() => (primaryBook ? getBookProgress(primaryBook) : null), [primaryBook]);
  const primaryBookMarker = useMemo(() => (primaryBook ? getBookMarkerLabel(primaryBook) : null), [primaryBook]);

  // Sort papers so sealed/in-progress come first
  const priorityPapers = useMemo(() => {
    const rank = (p) => (p?.status === '已封卷' ? 0 : p?.status === '考试中' ? 1 : 2);
    return [...(papers || [])].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  }, [papers]);

  const sealedCount = useMemo(
    () => (papers || []).filter((p) => p?.status === '已封卷' || p?.status === '考试中').length,
    [papers]
  );

  // Admin token calendar helpers
  const calendarData = modelStatus?.recentDays || [];
  const calendarWeeks = useMemo(() => {
    if (calendarData.length === 0) return [];
    const firstWeekday = (new Date(`${calendarData[0].date}T00:00:00Z`).getUTCDay() + 6) % 7;
    const cells = [...Array(firstWeekday).fill(null), ...calendarData];
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }, [calendarData]);
  const tokenValues = calendarData.map((d) => Number(d.tokens) || 0).filter((t) => t > 0).sort((a, b) => a - b);
  const tokenThresholds = [0.25, 0.5, 0.75].map((r) => tokenValues[Math.floor((tokenValues.length - 1) * r)] || 0);
  const yearTokens = calendarData.reduce((acc, d) => acc + (Number(d.tokens) || 0), 0);
  const activeDays = calendarData.filter((d) => Number(d.tokens) > 0).length;

  const openBook = (book, { videoTab = false } = {}) => {
    playPaperSlideSound();
    try {
      if (book?.id) sessionStorage.setItem('examcraft_active_course_book_id', book.id);
      if (videoTab) sessionStorage.setItem('examcraft_course_mobile_tab', 'video');
      else sessionStorage.removeItem('examcraft_course_mobile_tab');
    } catch {}
    onNavigate?.('courses');
  };

  const openVocabCategory = (categoryKey) => {
    setVocabCategory(categoryKey);
    onNavigate?.('vocabulary');
  };

  const displayName = currentUser?.nickname || currentUser?.username || '同学';
  const greeting = getGreetingByHour();

  return (
    <div className="flex min-w-0 flex-col w-full pb-20 lg:pb-10">
      <div className="w-full min-w-0 max-w-[1360px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-7 space-y-4 sm:space-y-6">
        {/* 1. Calm Personal Study Desk Greeting Bar */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[20px] sm:text-[26px] font-bold tracking-tight text-on-surface leading-tight truncate">
              {greeting}，{displayName}
            </h1>
            <p className="text-xs sm:text-[13px] text-on-surface-variant mt-0.5 flex items-center gap-2 truncate">
              {currentUser?.targetExam ? (
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0" aria-hidden="true" />
                  <span className="truncate">{currentUser.targetExam}</span>
                </span>
              ) : (
                <span>刷书 · 互动视频课 · 背单词 · 刷卷复盘</span>
              )}
            </p>
          </div>

          {/* Mobile compact CTA */}
          <button
            type="button"
            onClick={() => onNavigate?.('exam-generator')}
            className="sm:hidden shrink-0 inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-primary text-on-primary text-xs font-semibold shadow-xs active:scale-95 transition cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add_circle</span>
            <span>组卷</span>
          </button>

          {/* Desktop subtle quick pills */}
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate?.('courses')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface-container-lowest hover:bg-surface-container border border-outline-variant/35 text-xs font-medium text-on-surface transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">auto_stories</span>
              <span>书架</span>
            </button>
            <button
              type="button"
              onClick={() => openVocabCategory('ebbinghaus_due')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface-container-lowest hover:bg-surface-container border border-outline-variant/35 text-xs font-medium text-on-surface transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px] text-secondary" aria-hidden="true">style</span>
              <span>背单词</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('question-bank')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface-container-lowest hover:bg-surface-container border border-outline-variant/35 text-xs font-medium text-on-surface transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px] text-rose-500" aria-hidden="true">warning</span>
              <span>错题本</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('exam-generator')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold shadow-xs transition-all active:scale-[0.98] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add_circle</span>
              <span>智能组卷</span>
            </button>
          </div>
        </header>

        <CelebrationBurst triggerKey={checkinBurst.key} origin={checkinBurst.origin} variant="burst" />

        {/* 1.5 Daily 04:00 Quote Note */}
        <div className="px-3.5 sm:px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-50/90 via-surface-container-lowest to-primary/[0.04] dark:from-amber-950/25 dark:via-surface-container-lowest dark:to-primary/[0.06] border border-amber-500/20 flex items-center gap-2.5 text-xs sm:text-[13px] text-on-surface-variant">
          <span className="material-symbols-outlined text-[16px] text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true">tips_and_updates</span>
          <span className="leading-snug flex-1 min-w-0">{dailyQuote.text}</span>
          <span className="hidden sm:inline shrink-0 px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10px] font-mono">
            {dailyQuote.mood || '每日一签'}
          </span>
        </div>

        {/* 1.8 Exam Countdown + Simple Check-in & Mosaic Heatmap Row */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-stretch">
          {/* Exam Countdown Card */}
          <div className={`lg:col-span-4 rounded-2xl sm:rounded-3xl border shadow-sm p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors ${
            checkin.checkedToday
              ? 'bg-gradient-to-br from-primary/[0.06] via-surface-container-lowest to-emerald-500/[0.06] border-emerald-500/25'
              : 'bg-gradient-to-br from-primary/[0.08] via-surface-container-lowest to-surface-container-lowest border-outline-variant/35'
          }`}>
            {!isEditingCountdown ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-semibold min-w-0">
                    <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">schedule</span>
                    <span className="truncate">{countdown.title}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftCountdownTitle(countdown.title);
                      setDraftCountdownDate(countdown.targetDate);
                      setIsEditingCountdown(true);
                    }}
                    title="自定义倒计时"
                    aria-label="修改倒计时目标"
                    className="w-8 h-8 rounded-xl hover:bg-surface-container text-on-surface-variant flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                  </button>
                </div>

                {/* Centered Countdown Focal Block */}
                <div className="flex-1 flex flex-col justify-center py-2 space-y-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex items-baseline gap-2 min-w-0">
                      {daysLeft === null ? (
                        <span className="text-2xl font-bold text-on-surface">设置日期</span>
                      ) : daysLeft > 0 ? (
                        <>
                          <span className="text-xs text-on-surface-variant shrink-0">还有</span>
                          <span className="text-[48px] sm:text-[56px] font-black font-mono tabular-nums leading-none tracking-tight text-primary">
                            {daysLeft}
                          </span>
                          <span className="text-sm font-semibold text-on-surface-variant shrink-0">天</span>
                        </>
                      ) : daysLeft === 0 ? (
                        <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">就是今天！稳住发挥</span>
                      ) : (
                        <span className="text-xl font-bold text-secondary">已过 {Math.abs(daysLeft)} 天</span>
                      )}
                    </div>
                    {daysLeft !== null && daysLeft > 0 && (
                      <div className="text-right shrink-0 space-y-0.5">
                        <div className="text-[11px] font-mono font-semibold text-on-surface-variant tabular-nums">
                          约 {Math.floor(daysLeft / 7)} 周 {daysLeft % 7} 天
                        </div>
                        <div className="text-[10px] text-outline">
                          {daysLeft <= 365 ? '冲刺倒计时' : '提前蓄力期'}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Subtle Prep Progress Bar */}
                  {daysLeft !== null && daysLeft >= 0 && (() => {
                    const cycleDays = 365;
                    const progressPct = daysLeft >= cycleDays
                      ? 2
                      : Math.min(100, Math.max(2, Math.round(((cycleDays - daysLeft) / cycleDays) * 100)));
                    return (
                      <div className="space-y-1.5">
                        <div className="h-1.5 w-full rounded-full bg-surface-container-highest/80 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-primary via-indigo-400 to-emerald-500 transition-all duration-500"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono text-outline tabular-nums">
                          <span>备考进度 {daysLeft <= cycleDays ? `${progressPct}%` : '蓄力中'}</span>
                          <span>
                            {(() => {
                              const parts = String(countdown.targetDate || '').split('-').map(Number);
                              if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
                              const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(parts[0], parts[1] - 1, parts[2]).getDay()];
                              return `${parts[0]}.${parts[1]}.${parts[2]} · ${wd}`;
                            })()}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-outline-variant/20 text-[11px] text-on-surface-variant font-mono">
                  <span className="truncate flex items-center gap-1.5 font-sans">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${checkin.checkedToday ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    <span>{checkin.checkedToday ? '今日已签到 +15 XP' : '签个到开启专注'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleDailyCheckin}
                    className={`font-sans shrink-0 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                      checkin.checkedToday
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-primary hover:bg-primary-container text-on-primary shadow-2xs'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {checkin.checkedToday ? 'check_circle' : 'verified'}
                    </span>
                    <span>{checkin.checkedToday ? '今日已打卡' : '今日打卡'}</span>
                  </button>
                </div>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const saved = saveExamCountdown({ title: draftCountdownTitle, targetDate: draftCountdownDate });
                  setCountdown(saved);
                  setIsEditingCountdown(false);
                }}
                className="space-y-2.5"
              >
                <div className="text-xs font-bold text-on-surface">设置考试倒计时</div>
                <input
                  type="text"
                  value={draftCountdownTitle}
                  onChange={(e) => setDraftCountdownTitle(e.target.value)}
                  placeholder="如：2027 考研初试"
                  maxLength={28}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface-container-low border border-outline-variant/40 text-xs text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <input
                  type="date"
                  value={draftCountdownDate}
                  onChange={(e) => setDraftCountdownDate(e.target.value)}
                  required
                  className="w-full h-9 px-2.5 rounded-xl bg-surface-container-low border border-outline-variant/40 text-xs text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsEditingCountdown(false)}
                    className="px-3 py-1 rounded-lg bg-surface-container text-xs text-on-surface-variant cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                  >
                    保存
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Check-in Mosaic Heatmap Card */}
          <div className="lg:col-span-8 rounded-2xl sm:rounded-3xl bg-surface-container-lowest border border-outline-variant/35 shadow-sm p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400" aria-hidden="true">calendar_today</span>
                <h2 className="text-xs sm:text-[13px] font-bold text-on-surface">打卡马赛克</h2>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10.5px] font-mono font-bold">
                  连续 {checkin.streakDays} 天
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10.5px] text-outline">
                <span className="tabular-nums">手动打卡 <strong className="text-on-surface-variant font-mono">{checkin.totalCheckinDays}</strong> 天 · 活跃 <strong className="text-on-surface-variant font-mono">{mosaic.activeDays}</strong> 天</span>
                <span className="hidden sm:inline opacity-40">·</span>
                <span className="hidden sm:inline">少</span>
                <div className="hidden sm:flex items-center gap-0.5">
                  {['bg-surface-container-high', 'bg-emerald-200 dark:bg-emerald-950/80', 'bg-emerald-400 dark:bg-emerald-800', 'bg-emerald-500 dark:bg-emerald-600', 'bg-emerald-700 dark:bg-emerald-400'].map((c) => (
                    <span key={c} className={`w-2.5 h-2.5 rounded-[3px] ${c}`} />
                  ))}
                </div>
                <span className="hidden sm:inline">多</span>
              </div>
            </div>

            <div
              ref={mosaicScrollRef}
              className="overflow-x-auto scrollbar-none px-0.5 py-0.5"
            >
              <div className="w-full min-w-[560px] flex gap-2">
                {/* Weekday Axis */}
                <div className="flex flex-col shrink-0 pt-[18px] justify-between text-[9.5px] text-outline/80 font-mono leading-none select-none w-4">
                  <span>一</span>
                  <span>三</span>
                  <span>五</span>
                  <span>日</span>
                </div>

                {/* Full-width Fluid Heatmap Columns */}
                <div className="flex-1 min-w-0 grid gap-[3px] sm:gap-[4px]" style={{ gridTemplateColumns: `repeat(${mosaic.weeks.length}, minmax(0, 1fr))` }}>
                  {mosaic.weeks.map((week, wi) => (
                    <div key={`wk-${wi}`} className="flex flex-col gap-[3px] sm:gap-[4px] min-w-0">
                      <span className="h-[14px] text-[9.5px] leading-[14px] font-mono text-outline/85 whitespace-nowrap overflow-visible">
                        {week.monthLabel}
                      </span>
                      {week.days.map((cell, di) => {
                        if (!cell) {
                          return <span key={`empty-${wi}-${di}`} className="w-full aspect-square rounded-[3px]" aria-hidden="true" />;
                        }
                        const shades = [
                          'bg-surface-container-high/80 border-outline-variant/20',
                          'bg-emerald-200 border-emerald-300/60 dark:bg-emerald-950 dark:border-emerald-800/70',
                          'bg-emerald-400 border-emerald-500/50 dark:bg-emerald-800 dark:border-emerald-700',
                          'bg-emerald-500 border-emerald-600/50 dark:bg-emerald-600 dark:border-emerald-500',
                          'bg-emerald-700 border-emerald-800/60 dark:bg-emerald-400 dark:border-emerald-300'
                        ];
                        return (
                          <span
                            key={cell.key}
                            title={`${cell.label} · ${cell.summary}`}
                            className={`w-full aspect-square rounded-[3px] border transition-colors ${shades[cell.level]} ${cell.isToday ? 'ring-2 ring-primary/80 ring-offset-1 ring-offset-surface-container-lowest z-10' : ''}`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[10.5px] text-outline flex items-center justify-between gap-2">
              <span>近 36 周学习足迹（融合书桌打卡、背单词与交卷记录），悬停方块查看当天明细。</span>
              <span className="sm:hidden shrink-0 font-mono text-[10px]">← 左右滑动</span>
            </p>
          </div>
        </section>

        {/* 2. Main Bento Row: Primary "Continue Learning" Card (2/3) + Today's Checklist (1/3) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* Left Hero Bento: Continue Learning */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="lg:col-span-7 xl:col-span-8 relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-surface-container-lowest via-surface-container-lowest to-primary/[0.06] dark:from-surface-container-lowest dark:via-surface-container-lowest dark:to-primary/[0.12] border border-outline-variant/35 shadow-sm p-5 sm:p-7 flex flex-col justify-between gap-5"
          >
            {/* Ambient corner glow */}
            <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />

            {primaryBook ? (
              <>
                <div className="relative z-10 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-2.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-semibold">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">menu_book</span>
                        <span>继续学习 · {primaryBook.subject}</span>
                      </span>
                      {primaryBookMarker && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold ${
                          primaryBookMarker.type === 'bookmark'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-surface-container text-on-surface-variant'
                        }`}>
                          <span className={`material-symbols-outlined text-[12px] ${primaryBookMarker.type === 'bookmark' ? 'material-symbols-fill' : ''}`} aria-hidden="true">
                            {primaryBookMarker.type === 'bookmark' ? 'bookmark' : 'history'}
                          </span>
                          <span>{primaryBookMarker.label}</span>
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-xl sm:text-[26px] font-bold tracking-tight text-on-surface leading-snug line-clamp-2">
                        《{primaryBook.title}》
                      </h2>
                      <p className="text-xs sm:text-sm text-on-surface-variant truncate">
                        {primaryBookMarker?.title
                          ? `上次停在：${primaryBookMarker.title}`
                          : (primaryBook.subtitle || '点击即可回到书页大纲与配套互动视频课堂')}
                      </p>
                    </div>

                    <div className="pt-1 max-w-md space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-on-surface-variant">
                        <span>学习进度</span>
                        <span className="tabular-nums font-semibold text-on-surface">
                          {primaryBookProgress.done} / {primaryBookProgress.total} 节 · {primaryBookProgress.percent}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-500"
                          style={{ width: `${primaryBookProgress.percent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Mini decorative hardcover thumbnail on tablet/desktop */}
                  <button
                    type="button"
                    onClick={() => openBook(primaryBook)}
                    className={`hidden sm:flex shrink-0 w-[96px] h-[128px] rounded-xl bg-gradient-to-br ${resolveBookTheme(primaryBook).coverClass} p-3 flex-col justify-between text-white shadow-lg border border-white/15 hover:-translate-y-0.5 transition-transform cursor-pointer relative overflow-hidden`}
                    title={`打开《${primaryBook.title}》`}
                  >
                    <div className="absolute left-0 top-0 bottom-0 w-2 bg-black/20" aria-hidden="true" />
                    <span className="text-[10px] font-mono opacity-85 truncate pl-1">{primaryBook.subject}</span>
                    <span className="text-[12px] font-bold leading-snug line-clamp-3 text-left pl-1">{primaryBook.title}</span>
                    <span className="material-symbols-outlined text-[16px] text-amber-200 self-end">auto_stories</span>
                  </button>
                </div>

                {/* Primary Actions: thumb-friendly on mobile */}
                <div className="relative z-10 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openBook(primaryBook)}
                    className="h-11 sm:h-10 px-4 sm:px-5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">menu_book</span>
                    <span>继续刷书</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openBook(primaryBook, { videoTab: true })}
                    className="h-11 sm:h-10 px-4 sm:px-5 rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/40 text-on-surface text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">play_circle</span>
                    <span>看互动课堂</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('courses')}
                    className="hidden sm:inline-flex items-center gap-1 px-2.5 h-10 text-xs font-medium text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    <span>全部 {books.length} 本书册</span>
                    <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                  </button>
                </div>
              </>
            ) : (
              /* Clean onboarding when user has no books yet */
              <div className="relative z-10 flex flex-col justify-between gap-5 my-auto py-2">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-semibold">
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">auto_awesome</span>
                    <span>开始你的学习书桌</span>
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
                    放上第一本课程书册，或导入真题开练
                  </h2>
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-xl leading-relaxed">
                    自习室支持 AI 联网生成标准教材大纲与互动视频课堂；考场支持 1:1 还原真题 PDF 与随题草稿推导。
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate?.('courses')}
                    className="h-11 sm:h-10 px-4 sm:px-5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">library_add</span>
                    <span>去建课程书</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('exam-generator')}
                    className="h-11 sm:h-10 px-4 sm:px-5 rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/40 text-on-surface text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-primary">add_circle</span>
                    <span>智能组卷</span>
                  </button>
                </div>
              </div>
            )}
          </motion.div>

          {/* Right Bento (PC): Today's Checklist */}
          <div className="hidden lg:flex lg:col-span-5 xl:col-span-4 rounded-3xl bg-surface-container-lowest border border-outline-variant/35 shadow-sm p-6 flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">task_alt</span>
                <h2 className="text-[15px] font-bold text-on-surface">今日清单</h2>
              </div>
              <span className="text-[11px] font-mono text-outline">每日清零</span>
            </div>

            <div className="space-y-2.5 flex-1 flex flex-col justify-center">
              {/* Item 1: Vocab */}
              <button
                type="button"
                onClick={() => openVocabCategory('ebbinghaus_due')}
                className="w-full p-3.5 rounded-2xl bg-surface-container-low/80 hover:bg-surface-container border border-outline-variant/25 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-secondary/12 text-secondary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">style</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                        <span>背单词</span>
                        {vocabAchieve.streakDays > 0 && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-mono font-bold">
                            连续{vocabAchieve.streakDays}天
                          </span>
                        )}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-secondary">
                        {vocabSummary.todayReviewed} / {vocabSummary.dailyTarget}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-surface-container-high overflow-hidden">
                      <div
                        className="h-full rounded-full bg-secondary transition-all duration-300"
                        style={{ width: `${vocabSummary.percent}%` }}
                      />
                    </div>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[18px] text-outline group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0">
                  chevron_right
                </span>
              </button>

              {/* Item 2: Mistakes due */}
              <button
                type="button"
                onClick={() => onNavigate?.('question-bank')}
                className="w-full p-3.5 rounded-2xl bg-surface-container-low/80 hover:bg-surface-container border border-outline-variant/25 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">alarm_on</span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-on-surface">错题复盘</div>
                    <div className="text-[11px] text-on-surface-variant truncate tabular-nums">
                      {mistakeSummary.dueCount > 0
                        ? `今日待重做 ${mistakeSummary.dueCount} 题`
                        : (notebookItems.length > 0 ? '今日待重做已清零' : '暂无收录错题')}
                    </div>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[18px] text-outline group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0">
                  chevron_right
                </span>
              </button>

              {/* Item 3: Temp vocab inbox */}
              <button
                type="button"
                onClick={() => openVocabCategory('inbox_temp')}
                className="w-full p-3.5 rounded-2xl bg-surface-container-low/80 hover:bg-surface-container border border-outline-variant/25 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">inbox</span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-on-surface">临时生词箱</div>
                    <div className="text-[11px] text-on-surface-variant truncate tabular-nums">
                      {vocabSummary.inboxCount > 0
                        ? `${vocabSummary.inboxCount} 个例句生词待整理`
                        : '查到的例句生词会收在这里'}
                    </div>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[18px] text-outline group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0">
                  chevron_right
                </span>
              </button>
            </div>
          </div>

          {/* Mobile 2x2 Quick Action Grid (Thumb-first, replaces stacked checklist) */}
          <div className="lg:hidden grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => openVocabCategory('ebbinghaus_due')}
              className="p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant/35 shadow-2xs text-left flex flex-col justify-between gap-2 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span className="w-8 h-8 rounded-xl bg-secondary/12 text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">style</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-secondary">
                  {vocabSummary.todayReviewed}/{vocabSummary.dailyTarget}
                </span>
              </div>
              <div>
                <div className="text-[13px] font-bold text-on-surface flex items-center gap-1">
                  <span>背单词</span>
                  {vocabAchieve.streakDays > 0 && (
                    <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 font-bold">·{vocabAchieve.streakDays}天</span>
                  )}
                </div>
                <div className="text-[11px] text-on-surface-variant truncate">待复习 {vocabSummary.dueCount} 词</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate?.('question-bank')}
              className="p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant/35 shadow-2xs text-left flex flex-col justify-between gap-2 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span className="w-8 h-8 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">alarm_on</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-rose-600 dark:text-rose-400">
                  {mistakeSummary.dueCount}
                </span>
              </div>
              <div>
                <div className="text-[13px] font-bold text-on-surface">错题复盘</div>
                <div className="text-[11px] text-on-surface-variant truncate">
                  {mistakeSummary.dueCount > 0 ? `今日待重做 ${mistakeSummary.dueCount} 题` : '今日已清零'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate?.('paper-library')}
              className="p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant/35 shadow-2xs text-left flex flex-col justify-between gap-2 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">description</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  {sealedCount > 0 ? `${sealedCount} 待续` : papers.length}
                </span>
              </div>
              <div>
                <div className="text-[13px] font-bold text-on-surface">刷卷子</div>
                <div className="text-[11px] text-on-surface-variant truncate">共 {papers.length} 份试卷</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => openVocabCategory('inbox_temp')}
              className="p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant/35 shadow-2xs text-left flex flex-col justify-between gap-2 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span className="w-8 h-8 rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">inbox</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  {vocabSummary.inboxCount}
                </span>
              </div>
              <div>
                <div className="text-[13px] font-bold text-on-surface">临时生词箱</div>
                <div className="text-[11px] text-on-surface-variant truncate">
                  {vocabSummary.inboxCount > 0 ? '待移入或移除' : '暂无待整理'}
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* 3. Secondary Bento Row: Recent Papers & Bookshelf Preview */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* Exam Papers & Sealed Sessions */}
          <div className="lg:col-span-7 rounded-2xl sm:rounded-3xl bg-surface-container-lowest border border-outline-variant/35 shadow-sm p-4 sm:p-6 flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">assignment</span>
                <h2 className="text-[15px] font-bold text-on-surface">考场与待续试卷</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate?.('paper-library')}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                全部试卷 →
              </button>
            </div>

            {priorityPapers.length === 0 ? (
              <div className="py-8 px-4 rounded-2xl bg-surface-container-low/60 border border-dashed border-outline-variant/35 text-center space-y-2.5 my-auto">
                <span className="material-symbols-outlined text-[30px] text-outline" aria-hidden="true">description</span>
                <p className="text-xs text-on-surface-variant">还没有导入或生成的试卷</p>
                <button
                  type="button"
                  onClick={() => onNavigate?.('exam-generator')}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">add_circle</span>
                  <span>创建第一份试卷</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {priorityPapers.map((paper) => {
                  const isSealed = paper.status === '已封卷';
                  const isOngoing = paper.status === '考试中';
                  return (
                    <div
                      key={paper.id}
                      className="p-3 sm:p-3.5 rounded-2xl bg-surface-container-low/75 hover:bg-surface-container border border-outline-variant/25 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            isSealed
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : isOngoing
                                ? 'bg-primary/12 text-primary'
                                : 'bg-surface-container-highest text-on-surface-variant'
                          }`}>
                            {isSealed && <span className="material-symbols-outlined text-[11px]">lock</span>}
                            <span>{isSealed ? '已封卷' : isOngoing ? '考试中' : (paper.subject || paper.source || '试卷')}</span>
                          </span>
                          <h3 className="text-[13px] sm:text-sm font-semibold text-on-surface truncate">
                            {paper.title}
                          </h3>
                        </div>
                        <p className="text-[11px] text-on-surface-variant tabular-nums truncate">
                          {paper.questionCount} 题 · 满分 {paper.totalScore} 分 · {paper.secondsLeft !== undefined ? `剩 ~${Math.ceil(paper.secondsLeft / 60)} 分钟` : `建议 ${paper.duration} 分钟`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartExam?.(paper)}
                        className={`shrink-0 h-9 px-3.5 rounded-xl text-xs font-semibold text-white transition-all active:scale-95 cursor-pointer ${
                          isSealed
                            ? 'bg-amber-500 hover:bg-amber-600'
                            : 'bg-primary hover:bg-primary-container'
                        }`}
                      >
                        {isSealed ? '启封继续' : isOngoing ? '继续' : '开考'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bookshelf Mini Preview */}
          <div className="lg:col-span-5 rounded-2xl sm:rounded-3xl bg-surface-container-lowest border border-outline-variant/35 shadow-sm p-4 sm:p-6 flex flex-col justify-between gap-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">auto_stories</span>
                <h2 className="text-[15px] font-bold text-on-surface">最近常看</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate?.('courses')}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                去书架 ({books.length}) →
              </button>
            </div>

            {sortedBooks.length === 0 ? (
              <div className="py-8 px-4 rounded-2xl bg-surface-container-low/60 border border-dashed border-outline-variant/35 text-center space-y-2 my-auto">
                <span className="material-symbols-outlined text-[30px] text-outline">menu_book</span>
                <p className="text-xs text-on-surface-variant">书架还没有课程书册</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 my-auto">
                {sortedBooks.slice(0, 3).map((book) => {
                  const theme = resolveBookTheme(book);
                  const marker = getBookMarkerLabel(book);
                  const prog = getBookProgress(book);
                  return (
                    <button
                      key={book.id}
                      type="button"
                      onClick={() => openBook(book)}
                      className={`group relative rounded-xl bg-gradient-to-br ${theme.coverClass} p-2.5 sm:p-3 aspect-[3/4] flex flex-col justify-between text-left text-white shadow-md border border-white/10 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer overflow-hidden`}
                    >
                      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-black/20" aria-hidden="true" />
                      <span className="text-[10px] font-mono opacity-85 truncate pl-1">{book.subject}</span>
                      <div className="pl-1 space-y-1">
                        <div className="text-[11px] sm:text-xs font-bold leading-snug line-clamp-3">
                          {book.title}
                        </div>
                      </div>
                      <div className="pl-1 flex items-center justify-between gap-1 text-[9.5px] font-mono text-amber-200/95">
                        <span className="truncate">
                          {marker ? marker.label : `${prog.percent}%`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-2.5 border-t border-outline-variant/20 flex items-center justify-between text-xs text-on-surface-variant">
              <button
                type="button"
                onClick={() => onNavigate?.('paper-library')}
                className="inline-flex items-center gap-1.5 hover:text-primary transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] text-emerald-600 dark:text-emerald-400">bookmark_added</span>
                <span className="tabular-nums">已存历史档案 {savedHistoryCount} 条</span>
              </button>
              <span className="font-mono text-[11px] text-outline tabular-nums">
                累计交卷 {submissions.length} 次
              </span>
            </div>
          </div>
        </section>

        {/* 4. Admin-Only Platform AI Usage & Token Calendar */}
        {isAdmin && (
          <section className="min-w-0 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-4 sm:p-6 shadow-xs" aria-label="管理员用量监控">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[19px] text-primary">monitoring</span>
                <h2 className="text-sm font-bold text-on-surface">平台 AI 用量与钱包（管理员）</h2>
              </div>
              <button type="button" onClick={() => onNavigate?.('admin')} className="text-xs text-primary hover:underline cursor-pointer">
                管理后台 →
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 lg:grid-cols-5 gap-2">
              {[
                ['今日 Token', modelStatus?.today ? Number(modelStatus.today.tokens || 0).toLocaleString() : '—'],
                ['今日输入/输出', modelStatus?.today ? `${Number(modelStatus.today.inputTokens || 0).toLocaleString()} / ${Number(modelStatus.today.outputTokens || 0).toLocaleString()}` : '—'],
                ['今日估算', modelStatus?.today?.pricedCalls ? `¥${Number(modelStatus.today.estimatedCostCny || 0).toFixed(4)}` : '—'],
                ['累计 Token', modelStatus?.allTime ? Number(modelStatus.allTime.tokens || 0).toLocaleString() : '—'],
                ['DeepSeek 钱包', modelStatus?.balance?.balances?.find((i) => i.currency === 'CNY')
                  ? `¥${modelStatus.balance.balances.find((i) => i.currency === 'CNY').totalBalance.toFixed(2)}`
                  : (modelStatus?.balanceError || '—')]
              ].map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-xl bg-surface-container-low px-3 py-2">
                  <p className="truncate text-[11px] text-on-surface-variant">{label}</p>
                  <p className="mt-0.5 truncate font-mono text-xs sm:text-sm font-bold text-on-surface tabular-nums">{value}</p>
                </div>
              ))}
            </div>
            {calendarWeeks.length > 0 && (
              <div className="mt-4 pt-3 border-t border-outline-variant/20 overflow-x-auto pb-1">
                <div className="flex items-center justify-between mb-2 text-[11px] text-on-surface-variant">
                  <span>近一年 Token 日历 · {yearTokens.toLocaleString()} tokens / {activeDays} 天</span>
                </div>
                <div className="min-w-[760px]">
                  <div className="grid grid-flow-col grid-rows-7 auto-cols-[12px] gap-[3px]">
                    {calendarWeeks.flatMap((week, wi) => week.map((day, di) => {
                      if (!day) return <span key={`e-${wi}-${di}`} className="h-3 w-3" aria-hidden="true" />;
                      const tokens = Number(day.tokens) || 0;
                      const level = tokens === 0 ? 0 : tokens <= tokenThresholds[0] ? 1 : tokens <= tokenThresholds[1] ? 2 : tokens <= tokenThresholds[2] ? 3 : 4;
                      const shades = ['bg-surface-container-high', 'bg-emerald-200 dark:bg-emerald-950/80', 'bg-emerald-400 dark:bg-emerald-800', 'bg-emerald-600 dark:bg-emerald-600', 'bg-emerald-800 dark:bg-emerald-400'];
                      const dateLabel = TOKEN_DAY_FORMATTER.format(new Date(`${day.date}T00:00:00Z`));
                      return <span key={day.date} className={`h-3 w-3 rounded-[3px] border border-outline-variant/30 ${shades[level]}`} title={`${dateLabel} · ${tokens.toLocaleString()} tokens`} />;
                    }))}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

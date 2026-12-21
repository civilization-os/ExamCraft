import { loadVocabAchievements } from './vocabAchievements';

export const CHECKIN_STORAGE_KEY = 'examcraft_daily_checkin_v1';
export const COUNTDOWN_STORAGE_KEY = 'examcraft_exam_countdown_v1';

export const BADGE_CATEGORIES = [
  { id: 'all', label: '全部' },
  { id: 'unlocked', label: '已解锁' },
  { id: 'vocab', label: '背词' },
  { id: 'checkin', label: '打卡' },
  { id: 'course', label: '刷书' },
  { id: 'exam', label: '考练' },
  { id: 'mistake', label: '错题' },
  { id: 'easter', label: '彩蛋' }
];

export const LEVEL_TIERS = [
  { level: 1, title: '启程学子', minXp: 0 },
  { level: 2, title: '勤学书童', minXp: 200 },
  { level: 3, title: '研途新星', minXp: 500 },
  { level: 4, title: '稳步前行', minXp: 1000 },
  { level: 5, title: '破题能手', minXp: 1800 },
  { level: 6, title: '融会贯通', minXp: 2800 },
  { level: 7, title: '考场老将', minXp: 4200 },
  { level: 8, title: '学科达人', minXp: 6000 },
  { level: 9, title: '高分冲刺', minXp: 8500 },
  { level: 10, title: '上岸学神', minXp: 12000 }
];

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function getLocalDateKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getQuoteDayKey(dateObj = new Date()) {
  // 每日凌晨 04:00 换新一句话
  const shifted = new Date(dateObj);
  if (shifted.getHours() < 4) {
    shifted.setDate(shifted.getDate() - 1);
  }
  return getLocalDateKey(shifted);
}

// ============================================================
// 1. 考试倒计时本地存储
// ============================================================
export function loadExamCountdown() {
  const saved = safeReadJson(COUNTDOWN_STORAGE_KEY, null);
  if (saved && saved.targetDate) {
    return {
      title: String(saved.title || '2027 考研初试').trim(),
      targetDate: String(saved.targetDate)
    };
  }
  // 默认指向下一个 12 月 20 日左右的考研周六
  const now = new Date();
  let year = now.getFullYear();
  if (now.getMonth() === 11 && now.getDate() >= 20) year += 1;
  return {
    title: `${year + 1} 考研初试`,
    targetDate: `${year}-12-19`
  };
}

export function saveExamCountdown({ title, targetDate }) {
  const clean = {
    title: String(title || '目标考试').trim().slice(0, 28),
    targetDate: String(targetDate || '').slice(0, 10)
  };
  try {
    localStorage.setItem(COUNTDOWN_STORAGE_KEY, JSON.stringify(clean));
  } catch {}
  return clean;
}

export function getCountdownDaysLeft(targetDateStr, now = new Date()) {
  if (!targetDateStr) return null;
  const parts = String(targetDateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

// ============================================================
// 2. 书桌简单打卡与马赛克热力墙
// ============================================================
export function loadCheckinData() {
  const raw = safeReadJson(CHECKIN_STORAGE_KEY, {});
  const days = raw?.days && typeof raw.days === 'object' ? raw.days : {};
  const todayKey = getLocalDateKey();
  const checkedToday = Boolean(days[todayKey]);

  // 计算连续打卡天数（书桌打卡或当日背词完成均算连续）
  const vocabAch = loadVocabAchievements();
  const isActive = (k) => Boolean(days[k] || vocabAch.historyDays?.[k]?.reviewed > 0 || vocabAch.historyDays?.[k]?.completedSession);
  const cursor = new Date();
  if (!isActive(todayKey)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  if (isActive(getLocalDateKey(cursor))) {
    while (isActive(getLocalDateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
      if (streak > 3660) break;
    }
  }
  return {
    days,
    checkedToday,
    totalCheckinDays: Object.keys(days).length,
    streakDays: streak
  };
}

export function performDailyCheckin() {
  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const current = safeReadJson(CHECKIN_STORAGE_KEY, {});
  const days = current?.days && typeof current.days === 'object' ? { ...current.days } : {};
  const alreadyChecked = Boolean(days[todayKey]);
  if (!alreadyChecked) {
    days[todayKey] = { at: now.toISOString(), hour: now.getHours() };
    try {
      localStorage.setItem(CHECKIN_STORAGE_KEY, JSON.stringify({ days }));
      window.dispatchEvent(new CustomEvent('examcraft-user-progress-updated'));
    } catch {}
  }
  return { alreadyChecked, data: loadCheckinData() };
}

export function buildMosaicWeeks(weeksCount = 36) {
  const checkin = safeReadJson(CHECKIN_STORAGE_KEY, {})?.days || {};
  const vocabHistory = loadVocabAchievements().historyDays || {};
  const submissions = safeReadJson('examcraft_submissions', []);
  const subDayCount = {};
  if (Array.isArray(submissions)) {
    submissions.forEach((s) => {
      const m = String(s?.submitTime || '').match(/(\d{4})-(\d{2})-(\d{2})/);
      if (m) {
        const key = `${m[1]}-${m[2]}-${m[3]}`;
        subDayCount[key] = (subDayCount[key] || 0) + 1;
      }
    });
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = getLocalDateKey(today);
  // Align end column to Sunday so every row is Mon..Sun cleanly
  const weekday = (today.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const totalCells = weeksCount * 7;
  const start = new Date(today);
  start.setDate(today.getDate() - (totalCells - 1 - (6 - weekday)));

  const weeks = [];
  let lastMonth = -1;
  let activeDays = 0;
  for (let w = 0; w < weeksCount; w += 1) {
    const col = [];
    const colStart = new Date(start);
    colStart.setDate(start.getDate() + w * 7);
    const colMonth = colStart.getMonth();
    const showMonthLabel = colMonth !== lastMonth && (w > 0 || colStart.getDate() <= 7);
    const monthLabel = showMonthLabel ? `${colMonth + 1}月` : '';
    if (colMonth !== lastMonth) lastMonth = colMonth;

    for (let d = 0; d < 7; d += 1) {
      const cellDate = new Date(start);
      cellDate.setDate(start.getDate() + w * 7 + d);
      if (cellDate > today) {
        col.push(null);
        continue;
      }
      const key = getLocalDateKey(cellDate);
      const hasCheckin = Boolean(checkin[key]);
      const vocabReviewed = Number(vocabHistory[key]?.reviewed) || 0;
      const vocabGoal = Boolean(vocabHistory[key]?.goalMet);
      const subs = subDayCount[key] || 0;
      const score = (hasCheckin ? 1 : 0) + (vocabReviewed > 0 ? 1 : 0) + (vocabGoal ? 1 : 0) + Math.min(2, subs);
      const level = score === 0 ? 0 : Math.min(4, score);
      if (level > 0) activeDays += 1;
      const parts = [];
      if (hasCheckin) parts.push('已打卡');
      if (vocabReviewed > 0) parts.push(`背词 ${vocabReviewed}`);
      if (subs > 0) parts.push(`交卷 ${subs}`);
      col.push({
        key,
        label: `${cellDate.getMonth() + 1}月${cellDate.getDate()}日`,
        isToday: key === todayKey,
        level,
        summary: parts.length > 0 ? parts.join(' · ') : '暂无记录'
      });
    }
    weeks.push({ monthLabel, days: col });
  }
  return { weeks, activeDays };
}

// ============================================================
// 3. 120 枚结构化成就勋章库（覆盖背词 / 打卡 / 刷书 / 考练与分数 / 错题 / 彩蛋）
// ============================================================
const ACCENTS = {
  indigo: 'from-indigo-500/20 to-blue-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-400/35',
  emerald: 'from-emerald-500/20 to-teal-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-400/40',
  amber: 'from-amber-500/20 to-orange-500/10 text-amber-700 dark:text-amber-300 border-amber-400/40',
  rose: 'from-rose-500/20 to-pink-500/10 text-rose-700 dark:text-rose-300 border-rose-400/35',
  purple: 'from-purple-500/20 to-fuchsia-500/10 text-purple-700 dark:text-purple-300 border-purple-400/35',
  cyan: 'from-cyan-500/20 to-sky-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-400/35'
};

function makeSeries(prefix, category, icon, accent, titleFn, descFn, thresholds, metricFn) {
  return thresholds.map((target, idx) => ({
    id: `${prefix}_${target}`,
    category,
    title: titleFn(target, idx),
    desc: descFn(target, idx),
    icon,
    accent,
    check: (m) => metricFn(m) >= target
  }));
}

export const ALL_BADGE_DEFINITIONS = [
  // 背词：连胜天数 (11)
  ...makeSeries(
    'v_streak', 'vocab', 'local_fire_department', ACCENTS.amber,
    (n) => (n === 1 ? '词汇初燃' : n === 3 ? '三日连读' : n === 7 ? '一周稳扎' : `连读 ${n} 天`),
    (n) => `连续背词打卡 ${n} 天`,
    [1, 3, 7, 14, 21, 30, 50, 60, 100, 180, 365],
    (m) => m.vocabStreak
  ),
  // 背词：完成小组数 (12)
  ...makeSeries(
    'v_sess', 'vocab', 'flag', ACCENTS.indigo,
    (n) => (n === 1 ? '破冰启程' : `研词 ${n} 组`),
    (n) => `累计完成 ${n} 组背词`,
    [1, 3, 5, 10, 20, 30, 50, 75, 100, 150, 200, 365],
    (m) => m.sessionsCompleted
  ),
  // 背词：累计斩词数 (12)
  ...makeSeries(
    'v_master', 'vocab', 'military_tech', ACCENTS.emerald,
    (n) => (n === 100 ? '百词斩获' : n === 1000 ? '千词积淀' : `斩词 ${n}`),
    (n) => `累计掌握 ${n} 个单词`,
    [10, 30, 50, 100, 200, 300, 500, 800, 1000, 1500, 2000, 3000],
    (m) => m.masteredWords
  ),
  // 背词：最高连胜 (10)
  ...makeSeries(
    'v_combo', 'vocab', 'bolt', ACCENTS.amber,
    (n) => `连胜 ${n} 词`,
    (n) => `单轮答题最高连胜 ${n} 词`,
    [3, 5, 8, 10, 15, 20, 25, 30, 40, 50],
    (m) => m.maxCombo
  ),
  // 背词：临时生词箱整理 (6)
  ...makeSeries(
    'v_inbox', 'vocab', 'auto_awesome', ACCENTS.purple,
    (n) => (n === 1 ? '例句淘金' : `淘金 ${n} 词`),
    (n) => `从临时生词箱整理 ${n} 词入词表`,
    [1, 5, 10, 20, 50, 100],
    (m) => m.inboxOrganizedCount
  ),
  // 书桌打卡：连胜 (8)
  ...makeSeries(
    'c_streak', 'checkin', 'verified', ACCENTS.emerald,
    (n) => `打卡 ${n} 连击`,
    (n) => `书桌连续打卡 ${n} 天`,
    [1, 3, 7, 14, 21, 30, 60, 100],
    (m) => m.checkinStreak
  ),
  // 书桌打卡：累计 (4)
  ...makeSeries(
    'c_total', 'checkin', 'calendar_today', ACCENTS.cyan,
    (n) => `累计打卡 ${n} 天`,
    (n) => `在书桌累计打卡满 ${n} 天`,
    [5, 15, 30, 60],
    (m) => m.totalCheckinDays
  ),
  // 刷书课程小节 (12)
  ...makeSeries(
    'b_lesson', 'course', 'auto_stories', ACCENTS.cyan,
    (n) => (n === 1 ? '开卷有益' : n === 10 ? '书山行者' : `精读 ${n} 节`),
    (n) => `课程书册累计学完 ${n} 个小节`,
    [1, 3, 5, 10, 15, 20, 30, 50, 80, 100, 150, 200],
    (m) => m.completedLessons
  ),
  // 模考交卷 (9)
  ...makeSeries(
    'e_sub', 'exam', 'edit_note', ACCENTS.indigo,
    (n) => (n === 1 ? '初试锋芒' : n === 5 ? '五卷成钢' : `模考 ${n} 次`),
    (n) => `累计完成 ${n} 次模考交卷`,
    [1, 2, 3, 5, 10, 15, 20, 30, 50],
    (m) => m.submissionCount
  ),
  // 试卷库收藏 (3)
  ...makeSeries(
    'e_paper', 'exam', 'description', ACCENTS.purple,
    (n) => `藏卷 ${n} 份`,
    (n) => `试卷库累计收录 ${n} 份试卷`,
    [1, 3, 10],
    (m) => m.paperCount
  ),
  // 考试分数与正确率 (12) -> 总计 120 枚！
  { id: 'e_pct_60', category: 'exam', title: '顺利及格', desc: '单次模考得分率达到 60%', icon: 'check_circle', accent: ACCENTS.emerald, check: (m) => m.bestScorePct >= 60 },
  { id: 'e_pct_70', category: 'exam', title: '稳居上游', desc: '单次模考得分率达到 70%', icon: 'trending_up', accent: ACCENTS.cyan, check: (m) => m.bestScorePct >= 70 },
  { id: 'e_pct_80', category: 'exam', title: '八十高分', desc: '单次模考得分率达到 80%', icon: 'workspace_premium', accent: ACCENTS.indigo, check: (m) => m.bestScorePct >= 80 },
  { id: 'e_pct_85', category: 'exam', title: '尖子水准', desc: '单次模考得分率达到 85%', icon: 'grade', accent: ACCENTS.amber, check: (m) => m.bestScorePct >= 85 },
  { id: 'e_pct_90', category: 'exam', title: '九十卓越', desc: '单次模考得分率达到 90%', icon: 'military_tech', accent: ACCENTS.amber, check: (m) => m.bestScorePct >= 90 },
  { id: 'e_pct_95', category: 'exam', title: '逼近满分', desc: '单次模考得分率达到 95%', icon: 'diamond', accent: ACCENTS.purple, check: (m) => m.bestScorePct >= 95 },
  { id: 'e_pct_100', category: 'exam', title: '满分王者', desc: '单次模考取得 100% 满分', icon: 'emoji_events', accent: ACCENTS.amber, check: (m) => m.perfectCount >= 1 },
  { id: 'e_acc_80', category: 'exam', title: '弹无虚发', desc: '单次客观题正确率达到 80%', icon: 'target', accent: ACCENTS.rose, check: (m) => m.bestAccuracy >= 80 },
  { id: 'e_acc_100', category: 'exam', title: '客观全对', desc: '单次客观题正确率达到 100%', icon: 'verified', accent: ACCENTS.emerald, check: (m) => m.bestAccuracy >= 100 },
  { id: 'e_pass_5', category: 'exam', title: '五战皆捷', desc: '累计 5 次模考得分率 ≥ 60%', icon: 'shield', accent: ACCENTS.cyan, check: (m) => m.countPass60 >= 5 },
  { id: 'e_high80_3', category: 'exam', title: '连破八十', desc: '累计 3 次模考得分率 ≥ 80%', icon: 'bolt', accent: ACCENTS.indigo, check: (m) => m.countHigh80 >= 3 },
  { id: 'e_high90_3', category: 'exam', title: '学霸常态', desc: '累计 3 次模考得分率 ≥ 90%', icon: 'local_fire_department', accent: ACCENTS.rose, check: (m) => m.countHigh90 >= 3 },
  // 错题复盘 (10)
  ...makeSeries(
    'm_cnt', 'mistake', 'shield', ACCENTS.rose,
    (n) => (n === 10 ? '错题克星' : `错题 ${n} 题`),
    (n) => `错题本收录/巩固满 ${n} 题`,
    [1, 3, 5, 10, 20, 30, 50, 80, 100, 150],
    (m) => m.mistakeCount
  ),
  // 彩蛋与等级系列 (11) -> 总计 108 枚！
  { id: 'early_or_night', category: 'easter', title: '朝夕伴学', desc: '早 6–9 点或晚 22 点后背词', icon: 'wb_twilight', accent: ACCENTS.purple, check: (m) => Boolean(m.legacyUnlocked.early_or_night) },
  { id: 'zero_due', category: 'easter', title: '清零强迫症', desc: '待复习单词队列全部清空', icon: 'task_alt', accent: ACCENTS.emerald, check: (m) => Boolean(m.legacyUnlocked.zero_due) },
  { id: 'saved_hist_1', category: 'easter', title: '珍藏战绩', desc: '手动保存至少 1 份历史档案', icon: 'bookmark_added', accent: ACCENTS.amber, check: (m) => m.savedHistoryCount >= 1 },
  { id: 'books_3', category: 'easter', title: '初具规模', desc: '书架拥有至少 3 本课程书', icon: 'menu_book', accent: ACCENTS.cyan, check: (m) => m.bookCount >= 3 },
  { id: 'custom_avatar', category: 'easter', title: '个性登场', desc: '更换过个性化或上传头像', icon: 'account_circle', accent: ACCENTS.rose, check: (m) => m.hasCustomAvatar },
  { id: 'all_rounder', category: 'easter', title: '全能学霸', desc: '同时完成刷书、背词与交卷', icon: 'workspace_premium', accent: ACCENTS.amber, check: (m) => m.completedLessons >= 1 && m.sessionsCompleted >= 1 && m.submissionCount >= 1 },
  { id: 'lvl_2', category: 'easter', title: 'Lv.2 新程', desc: '达到等级 Lv.2', icon: 'star', accent: ACCENTS.indigo, check: (m) => m.levelPreview >= 2 },
  { id: 'lvl_5', category: 'easter', title: 'Lv.5 进阶', desc: '达到等级 Lv.5', icon: 'star', accent: ACCENTS.emerald, check: (m) => m.levelPreview >= 5 },
  { id: 'lvl_10', category: 'easter', title: 'Lv.10 学神', desc: '达到等级 Lv.10', icon: 'diamond', accent: ACCENTS.amber, check: (m) => m.levelPreview >= 10 },
  { id: 'lvl_15', category: 'easter', title: 'Lv.15 传奇', desc: '突破 Lv.15', icon: 'diamond', accent: ACCENTS.purple, check: (m) => m.levelPreview >= 15 },
  { id: 'lvl_20', category: 'easter', title: 'Lv.20 宗师', desc: '突破 Lv.20', icon: 'diamond', accent: ACCENTS.rose, check: (m) => m.levelPreview >= 20 }
];

export function resolveLevelFromXp(xp = 0) {
  const safeXp = Math.max(0, Math.round(Number(xp) || 0));
  const lastTier = LEVEL_TIERS[LEVEL_TIERS.length - 1];
  const POST_CAP_STEP = 4000;

  let level;
  let title;
  let currentMinXp;
  let nextMinXp;

  if (safeXp >= lastTier.minXp) {
    const extraLevels = Math.floor((safeXp - lastTier.minXp) / POST_CAP_STEP);
    level = lastTier.level + extraLevels;
    title = extraLevels > 0 ? `${lastTier.title} · 巅峰` : lastTier.title;
    currentMinXp = lastTier.minXp + extraLevels * POST_CAP_STEP;
    nextMinXp = currentMinXp + POST_CAP_STEP;
  } else {
    let current = LEVEL_TIERS[0];
    let next = LEVEL_TIERS[1] || null;
    for (let i = 0; i < LEVEL_TIERS.length; i += 1) {
      if (safeXp >= LEVEL_TIERS[i].minXp) {
        current = LEVEL_TIERS[i];
        next = LEVEL_TIERS[i + 1] || null;
      }
    }
    level = current.level;
    title = current.title;
    currentMinXp = current.minXp;
    nextMinXp = next ? next.minXp : lastTier.minXp + POST_CAP_STEP;
  }

  const intoLevel = safeXp - currentMinXp;
  const span = Math.max(1, nextMinXp - currentMinXp);
  const progressPct = Math.min(100, Math.round((intoLevel / span) * 100));
  return { level, title, xp: safeXp, currentMinXp, nextMinXp, progressPct, isMax: false };
}

export function computeUserProgress() {
  const papers = safeReadJson('examcraft_papers', []);
  const submissions = safeReadJson('examcraft_submissions', []);
  const notebook = safeReadJson('examcraft_notebook_data', { items: [] });
  const books = safeReadJson('examcraft_subject_books_v1', []);
  const vocabWords = safeReadJson('examcraft_vocab_data', []);
  const storedUser = safeReadJson('examcraft_user', null);
  const vocabAch = loadVocabAchievements();
  const checkin = loadCheckinData();

  const paperCount = Array.isArray(papers) ? papers.length : 0;
  const submissionList = Array.isArray(submissions) ? submissions : [];
  const submissionCount = submissionList.length;
  const savedHistoryCount = submissionList.filter((s) => s?.savedToHistory).length;
  const mistakeCount = Array.isArray(notebook?.items) ? notebook.items.length : 0;
  const bookCount = Array.isArray(books) ? books.length : 0;

  // 考试分数与客观题正确率统计
  let bestScorePct = 0;
  let bestAccuracy = 0;
  let countPass60 = 0;
  let countHigh80 = 0;
  let countHigh90 = 0;
  let perfectCount = 0;
  submissionList.forEach((s) => {
    const rawScore = Number(s?.score) || 0;
    const totalScore = Number(s?.totalScore)
      || (Array.isArray(s?.questions) ? s.questions.reduce((sum, q) => sum + (Number(q?.score) || 0), 0) : 0);
    if (totalScore > 0) {
      const pct = (rawScore / totalScore) * 100;
      if (pct > bestScorePct) bestScorePct = pct;
      if (pct >= 60) countPass60 += 1;
      if (pct >= 80) countHigh80 += 1;
      if (pct >= 90) countHigh90 += 1;
      if (pct >= 100) perfectCount += 1;
    }
    const acc = Number(s?.accuracy) || 0;
    if (acc > bestAccuracy) bestAccuracy = acc;
  });

  let completedLessons = 0;
  if (Array.isArray(books)) {
    books.forEach((b) => {
      (Array.isArray(b?.chapters) ? b.chapters : []).forEach((ch) => {
        (Array.isArray(ch?.topics) ? ch.topics : []).forEach((tp) => {
          if (tp?.completed || tp?.mastery === 'mastered') completedLessons += 1;
        });
      });
    });
  }

  const masteredWords = Array.isArray(vocabWords)
    ? vocabWords.filter((w) => w?.mastered || w?.tags?.includes('mastered')).length
    : 0;

  const baseXp =
    vocabAch.sessionsCompleted * 40 +
    masteredWords * 5 +
    Math.max(vocabAch.streakDays, checkin.streakDays) * 20 +
    checkin.totalCheckinDays * 15 +
    completedLessons * 15 +
    submissionCount * 50 +
    mistakeCount * 10;

  const metrics = {
    vocabStreak: vocabAch.streakDays,
    sessionsCompleted: vocabAch.sessionsCompleted,
    masteredWords,
    maxCombo: vocabAch.maxCombo,
    inboxOrganizedCount: vocabAch.inboxOrganizedCount,
    checkinStreak: checkin.streakDays,
    totalCheckinDays: checkin.totalCheckinDays,
    completedLessons,
    submissionCount,
    savedHistoryCount,
    paperCount,
    bestScorePct,
    bestAccuracy,
    countPass60,
    countHigh80,
    countHigh90,
    perfectCount,
    mistakeCount,
    bookCount,
    hasCustomAvatar: Boolean(storedUser?.avatar && storedUser.avatar !== 'scholar'),
    legacyUnlocked: vocabAch.unlockedAt || {},
    levelPreview: resolveLevelFromXp(baseXp).level
  };

  // 先判定非等级勋章 -> 加勋章经验 -> 再计算最终等级与等级勋章
  const prelimUnlocked = ALL_BADGE_DEFINITIONS.filter((b) => !b.id.startsWith('lvl_') && b.check(metrics)).length;
  const finalLevelInfo = resolveLevelFromXp(baseXp + prelimUnlocked * 30);
  metrics.levelPreview = finalLevelInfo.level;

  const allBadges = ALL_BADGE_DEFINITIONS.map((b) => ({
    ...b,
    unlocked: Boolean(b.check(metrics))
  }));
  const unlockedCount = allBadges.filter((b) => b.unlocked).length;
  const finalLevel = resolveLevelFromXp(baseXp + unlockedCount * 30);

  return {
    ...finalLevel,
    badges: allBadges,
    unlockedCount,
    totalBadges: allBadges.length,
    streakDays: Math.max(vocabAch.streakDays, checkin.streakDays),
    checkin,
    stats: {
      papers: paperCount,
      submissions: submissionCount,
      mistakes: mistakeCount,
      lessons: completedLessons,
      masteredWords,
      sessionsCompleted: vocabAch.sessionsCompleted
    }
  };
}

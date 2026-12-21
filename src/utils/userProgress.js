import { VOCAB_BADGE_DEFINITIONS, loadVocabAchievements } from './vocabAchievements';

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

export const CROSS_MODULE_BADGES = [
  {
    id: 'first_exam',
    title: '初试锋芒',
    desc: '完成首次模考交卷',
    icon: 'edit_note',
    accent: 'from-blue-500/20 to-indigo-500/10 text-blue-700 dark:text-blue-300 border-blue-400/35'
  },
  {
    id: 'book_10_lessons',
    title: '书山行者',
    desc: '学完 ≥ 10 个课程小节',
    icon: 'auto_stories',
    accent: 'from-emerald-500/20 to-teal-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-400/35'
  },
  {
    id: 'mistake_10',
    title: '错题克星',
    desc: '收录或巩固 ≥ 10 道错题',
    icon: 'shield',
    accent: 'from-rose-500/20 to-orange-500/10 text-rose-700 dark:text-rose-300 border-rose-400/35'
  },
  {
    id: 'exam_5',
    title: '五卷成钢',
    desc: '累计完成 ≥ 5 次模考交卷',
    icon: 'military_tech',
    accent: 'from-amber-500/20 to-yellow-500/10 text-amber-700 dark:text-amber-300 border-amber-400/40'
  }
];

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function resolveLevelFromXp(xp = 0) {
  const safeXp = Math.max(0, Math.round(Number(xp) || 0));
  const lastTier = LEVEL_TIERS[LEVEL_TIERS.length - 1];
  const POST_CAP_STEP = 4000; // Lv.10 之后每 +4000 XP 升一级，不设上限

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

  return {
    level,
    title,
    xp: safeXp,
    currentMinXp,
    nextMinXp,
    progressPct,
    isMax: false
  };
}

/**
 * 汇总全站真实学习行为，计算经验值（XP）、等级与 12 枚全站勋章
 */
export function computeUserProgress() {
  const papers = safeReadJson('examcraft_papers', []);
  const submissions = safeReadJson('examcraft_submissions', []);
  const notebook = safeReadJson('examcraft_notebook_data', { items: [] });
  const books = safeReadJson('examcraft_subject_books_v1', []);
  const vocabWords = safeReadJson('examcraft_vocab_data', []);
  const vocabAch = loadVocabAchievements();

  const paperCount = Array.isArray(papers) ? papers.length : 0;
  const submissionCount = Array.isArray(submissions) ? submissions.length : 0;
  const mistakeCount = Array.isArray(notebook?.items) ? notebook.items.length : 0;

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

  const unlockedMap = { ...(vocabAch.unlockedAt || {}) };
  if (submissionCount >= 1) unlockedMap.first_exam = unlockedMap.first_exam || '已达成';
  if (completedLessons >= 10) unlockedMap.book_10_lessons = unlockedMap.book_10_lessons || '已达成';
  if (mistakeCount >= 10) unlockedMap.mistake_10 = unlockedMap.mistake_10 || '已达成';
  if (submissionCount >= 5) unlockedMap.exam_5 = unlockedMap.exam_5 || '已达成';

  const allBadges = [...VOCAB_BADGE_DEFINITIONS, ...CROSS_MODULE_BADGES].map((badge) => ({
    ...badge,
    unlocked: Boolean(unlockedMap[badge.id]),
    unlockedLabel: unlockedMap[badge.id] || ''
  }));
  const unlockedCount = allBadges.filter((b) => b.unlocked).length;

  const xp =
    vocabAch.sessionsCompleted * 40 +
    masteredWords * 5 +
    vocabAch.streakDays * 20 +
    completedLessons * 15 +
    submissionCount * 50 +
    mistakeCount * 10 +
    unlockedCount * 30;

  const levelInfo = resolveLevelFromXp(xp);

  return {
    ...levelInfo,
    badges: allBadges,
    unlockedCount,
    totalBadges: allBadges.length,
    streakDays: vocabAch.streakDays,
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

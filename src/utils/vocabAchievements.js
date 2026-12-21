const ACHIEVEMENTS_STORAGE_KEY = 'examcraft_vocab_achievements_v1';

export const VOCAB_BADGE_DEFINITIONS = [
  {
    id: 'first_session',
    title: '破冰启程',
    desc: '完成第 1 组背词',
    icon: 'flag',
    accent: 'from-sky-500/20 to-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-400/35'
  },
  {
    id: 'streak_3',
    title: '三日连读',
    desc: '连续背词 3 天',
    icon: 'local_fire_department',
    accent: 'from-amber-500/20 to-orange-500/10 text-amber-700 dark:text-amber-300 border-amber-400/40'
  },
  {
    id: 'streak_7',
    title: '一周稳扎',
    desc: '连续背词 7 天',
    icon: 'workspace_premium',
    accent: 'from-orange-500/20 to-rose-500/10 text-orange-700 dark:text-orange-300 border-orange-400/40'
  },
  {
    id: 'mastered_100',
    title: '百词斩获',
    desc: '累计掌握 ≥ 100 词',
    icon: 'military_tech',
    accent: 'from-emerald-500/20 to-teal-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-400/40'
  },
  {
    id: 'inbox_picker',
    title: '例句淘金',
    desc: '从临时生词箱整理入词表',
    icon: 'auto_awesome',
    accent: 'from-indigo-500/20 to-violet-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-400/40'
  },
  {
    id: 'zero_due',
    title: '清零强迫症',
    desc: '待复习队列全部清空',
    icon: 'task_alt',
    accent: 'from-teal-500/20 to-emerald-500/10 text-teal-700 dark:text-teal-300 border-teal-400/40'
  },
  {
    id: 'early_or_night',
    title: '朝夕伴学',
    desc: '早 6–9 点或晚 22 点后背词',
    icon: 'wb_twilight',
    accent: 'from-purple-500/20 to-fuchsia-500/10 text-purple-700 dark:text-purple-300 border-purple-400/40'
  },
  {
    id: 'mastered_1000',
    title: '千词积淀',
    desc: '累计掌握 ≥ 1000 词',
    icon: 'diamond',
    accent: 'from-amber-400/25 to-yellow-500/10 text-amber-800 dark:text-amber-200 border-amber-500/45'
  }
];

function getTodayKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayKey(dateObj = new Date()) {
  const prev = new Date(dateObj);
  prev.setDate(prev.getDate() - 1);
  return getTodayKey(prev);
}

export function computeStreakFromHistory(historyDays = {}, now = new Date()) {
  const todayKey = getTodayKey(now);
  const yesterdayKey = getYesterdayKey(now);
  const isDone = (k) => Boolean(historyDays?.[k]?.reviewed > 0 || historyDays?.[k]?.completedSession);
  if (!isDone(todayKey) && !isDone(yesterdayKey)) return 0;
  let streak = 0;
  const cursor = new Date(now);
  if (!isDone(todayKey)) cursor.setDate(cursor.getDate() - 1);
  while (isDone(getTodayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
    if (streak > 3660) break;
  }
  return streak;
}

export function loadVocabAchievements() {
  const fallback = {
    historyDays: {},
    sessionsCompleted: 0,
    maxCombo: 0,
    inboxOrganizedCount: 0,
    unlockedAt: {}
  };
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return { ...fallback, streakDays: 0 };
    const parsed = JSON.parse(raw);
    const merged = {
      historyDays: parsed?.historyDays && typeof parsed.historyDays === 'object' ? parsed.historyDays : {},
      sessionsCompleted: Math.max(0, Number(parsed?.sessionsCompleted) || 0),
      maxCombo: Math.max(0, Number(parsed?.maxCombo) || 0),
      inboxOrganizedCount: Math.max(0, Number(parsed?.inboxOrganizedCount) || 0),
      unlockedAt: parsed?.unlockedAt && typeof parsed.unlockedAt === 'object' ? parsed.unlockedAt : {}
    };
    return { ...merged, streakDays: computeStreakFromHistory(merged.historyDays) };
  } catch {
    return { ...fallback, streakDays: 0 };
  }
}

function saveVocabAchievements(data) {
  const clean = {
    historyDays: data.historyDays || {},
    sessionsCompleted: data.sessionsCompleted || 0,
    maxCombo: data.maxCombo || 0,
    inboxOrganizedCount: data.inboxOrganizedCount || 0,
    unlockedAt: data.unlockedAt || {}
  };
  try {
    localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(clean));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('examcraft-vocab-achievements-updated'));
    }
  } catch {}
  return { ...clean, streakDays: computeStreakFromHistory(clean.historyDays) };
}

export function recordVocabSessionComplete({ count = 0, maxCombo = 0, masteredTotal = 0, dueRemaining = 0, goalMet = false } = {}) {
  const now = new Date();
  const todayKey = getTodayKey(now);
  const hour = now.getHours();
  const current = loadVocabAchievements();
  const prevDay = current.historyDays[todayKey] || { reviewed: 0, completedSession: false, goalMet: false };

  const nextHistory = {
    ...current.historyDays,
    [todayKey]: {
      reviewed: (Number(prevDay.reviewed) || 0) + Math.max(0, Number(count) || 0),
      completedSession: true,
      goalMet: Boolean(prevDay.goalMet || goalMet)
    }
  };
  const nextSessions = current.sessionsCompleted + 1;
  const nextMaxCombo = Math.max(current.maxCombo, Number(maxCombo) || 0);
  const nextStreak = computeStreakFromHistory(nextHistory, now);
  const unlockedAt = { ...current.unlockedAt };
  const newlyUnlocked = [];

  const maybeUnlock = (id, condition) => {
    if (condition && !unlockedAt[id]) {
      unlockedAt[id] = todayKey;
      const def = VOCAB_BADGE_DEFINITIONS.find((b) => b.id === id);
      if (def) newlyUnlocked.push(def);
    }
  };

  maybeUnlock('first_session', nextSessions >= 1);
  maybeUnlock('streak_3', nextStreak >= 3);
  maybeUnlock('streak_7', nextStreak >= 7);
  maybeUnlock('mastered_100', masteredTotal >= 100);
  maybeUnlock('mastered_1000', masteredTotal >= 1000);
  maybeUnlock('zero_due', dueRemaining === 0 && count > 0);
  maybeUnlock('early_or_night', (hour >= 6 && hour < 9) || hour >= 22 || hour < 5);

  const saved = saveVocabAchievements({
    ...current,
    historyDays: nextHistory,
    sessionsCompleted: nextSessions,
    maxCombo: nextMaxCombo,
    unlockedAt
  });
  return { state: saved, newlyUnlocked };
}

export function recordInboxOrganized() {
  const todayKey = getTodayKey();
  const current = loadVocabAchievements();
  const unlockedAt = { ...current.unlockedAt };
  let newlyUnlocked = [];
  if (!unlockedAt.inbox_picker) {
    unlockedAt.inbox_picker = todayKey;
    const def = VOCAB_BADGE_DEFINITIONS.find((b) => b.id === 'inbox_picker');
    if (def) newlyUnlocked = [def];
  }
  const saved = saveVocabAchievements({
    ...current,
    inboxOrganizedCount: current.inboxOrganizedCount + 1,
    unlockedAt
  });
  return { state: saved, newlyUnlocked };
}

export function getLast14DaysStrip(historyDays = {}, now = new Date()) {
  const items = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = getTodayKey(d);
    const entry = historyDays?.[key] || null;
    items.push({
      key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      isToday: i === 0,
      active: Boolean(entry?.reviewed > 0 || entry?.completedSession),
      goalMet: Boolean(entry?.goalMet)
    });
  }
  return items;
}

export const EBBINGHAUS_STAGES = [
  {
    level: 1,
    intervalDays: 1,
    shortLabel: '1天重做',
    title: '仍不会 / 思路卡壳',
    boxTitle: '第 1 格 · 1天急救区',
    hint: '明天立即复现',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700/50',
    stampColor: 'border-rose-600 text-rose-700 dark:text-rose-300'
  },
  {
    level: 2,
    intervalDays: 3,
    shortLabel: '3天巩固',
    title: '模糊犹豫 / 需看解析',
    boxTitle: '第 2 格 · 3天巩固区',
    hint: '3天后再次检验',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700/50',
    stampColor: 'border-amber-600 text-amber-800 dark:text-amber-300'
  },
  {
    level: 3,
    intervalDays: 7,
    shortLabel: '7天检验',
    title: '基本掌握 / 独立做出',
    boxTitle: '第 3 格 · 7天强化区',
    hint: '7天后防遗忘回测',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700/50',
    stampColor: 'border-sky-600 text-sky-800 dark:text-sky-300'
  },
  {
    level: 4,
    intervalDays: 14,
    shortLabel: '14天斩题',
    title: '彻底斩题 / 举一反三',
    boxTitle: '第 4 格 · 14天已斩题',
    hint: '归档至已掌握',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700/50',
    stampColor: 'border-emerald-600 text-emerald-800 dark:text-emerald-300'
  }
];

export function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateStr(dateStr, days) {
  const [y, m, d] = String(dateStr || getTodayDateStr()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + (Number(days) || 0));
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysBetween(fromStr, toStr) {
  if (!fromStr || !toStr) return 0;
  const [y1, m1, d1] = String(fromStr).split('-').map(Number);
  const [y2, m2, d2] = String(toStr).split('-').map(Number);
  const t1 = new Date(y1, (m1 || 1) - 1, d1 || 1).getTime();
  const t2 = new Date(y2, (m2 || 1) - 1, d2 || 1).getTime();
  return Math.round((t2 - t1) / 86400000);
}

export function isMistakeDue(item, todayStr = getTodayDateStr()) {
  if (!item) return false;
  if (item.mastered && !item.nextReviewAt) return false;
  if (!item.nextReviewAt) return item.isCorrect !== true || item.ebbinghausStage != null;
  return String(item.nextReviewAt) <= String(todayStr);
}

export function getMistakeStageInfo(item, todayStr = getTodayDateStr()) {
  const rawStage = Number(item?.ebbinghausStage);
  const stage = item?.mastered
    ? 4
    : (rawStage >= 1 && rawStage <= 4 ? rawStage : 1);
  const stageMeta = EBBINGHAUS_STAGES.find((s) => s.level === stage) || EBBINGHAUS_STAGES[0];
  const due = isMistakeDue(item, todayStr);
  const daysUntilDue = item?.nextReviewAt ? diffDaysBetween(todayStr, item.nextReviewAt) : 0;

  return {
    stage,
    stageMeta,
    isDue: due,
    daysUntilDue,
    dueLabel: due
      ? (daysUntilDue < 0 ? `已逾期 ${Math.abs(daysUntilDue)} 天` : '今日待重做')
      : `${daysUntilDue} 天后复习`
  };
}

export function applyEbbinghausRating(item, ratingLevel, todayStr = getTodayDateStr()) {
  const level = Math.min(4, Math.max(1, Number(ratingLevel) || 1));
  const stageMeta = EBBINGHAUS_STAGES.find((s) => s.level === level) || EBBINGHAUS_STAGES[0];
  const isMastered = level === 4;
  const nextReviewAt = addDaysToDateStr(todayStr, stageMeta.intervalDays);

  return {
    ...item,
    ebbinghausStage: level,
    mastered: isMastered,
    masteryLevel: isMastered ? 'mastered' : level >= 2 ? 'reviewing' : 'weak',
    reviewCount: (Number(item?.reviewCount) || 0) + 1,
    lastReviewedAt: todayStr,
    nextReviewAt,
    lastRatingLevel: level
  };
}

export function getLeitnerBoxSummary(items = [], todayStr = getTodayDateStr()) {
  const boxCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const dueItems = [];

  items.forEach((item) => {
    const info = getMistakeStageInfo(item, todayStr);
    boxCounts[info.stage] = (boxCounts[info.stage] || 0) + 1;
    if (info.isDue) {
      dueItems.push({ item, info });
    }
  });

  dueItems.sort((a, b) => {
    if (a.info.stage !== b.info.stage) return a.info.stage - b.info.stage;
    if (a.info.daysUntilDue !== b.info.daysUntilDue) return a.info.daysUntilDue - b.info.daysUntilDue;
    return (Number(b.item.score) || 0) - (Number(a.item.score) || 0);
  });

  return {
    boxCounts,
    dueItems: dueItems.map((d) => d.item),
    dueCount: dueItems.length,
    masteredCount: boxCounts[4] || 0
  };
}

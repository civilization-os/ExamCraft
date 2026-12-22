export function getLocalDateKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey, days = 0) {
  const parts = String(dateKey || getLocalDateKey()).split('-').map(Number);
  const base = parts.length === 3 && !parts.some(Number.isNaN)
    ? new Date(parts[0], parts[1] - 1, parts[2])
    : new Date();
  base.setDate(base.getDate() + (Number(days) || 0));
  return getLocalDateKey(base);
}

const INTERVAL_DAYS = {
  1: 1,
  2: 3,
  3: 7,
  4: 14
};

export function computeNextReview(ratingLevel, now = new Date()) {
  const level = Math.min(4, Math.max(1, Number(ratingLevel) || 1));
  const todayKey = getLocalDateKey(now);
  const intervalDays = INTERVAL_DAYS[level] || 1;
  return {
    stage: level,
    mastered: level === 4,
    lastReviewedAt: todayKey,
    nextReviewAt: addDaysToDateKey(todayKey, intervalDays)
  };
}

export function isWordInbox(word) {
  return Boolean(word?.tags?.includes('inbox_temp'));
}

export function isWordMastered(word) {
  return Boolean(word?.mastered || word?.tags?.includes('mastered'));
}

export function isWordDueForReview(word, todayKey = getLocalDateKey()) {
  if (!word || isWordInbox(word)) return false;
  if (typeof word.nextReviewAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(word.nextReviewAt)) {
    return word.nextReviewAt <= todayKey;
  }
  if (isWordMastered(word)) return false;
  // 兼容旧数据：仅把真正复习过的词（reviewCount > 0）算作待复习，
  // 避免词库出厂自带 ebbinghaus_due 标签的新词全部被误判为“到期复习词”。
  return (Number(word.reviewCount) || 0) > 0;
}

export function isWordNew(word) {
  if (!word || isWordInbox(word) || isWordMastered(word)) return false;
  if (typeof word.nextReviewAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(word.nextReviewAt)) {
    return false;
  }
  return (Number(word.reviewCount) || 0) === 0;
}

export function calculateRetentionRate(words = []) {
  const studyable = (Array.isArray(words) ? words : []).filter((w) => !isWordInbox(w));
  if (studyable.length === 0) return 0;
  const mastered = studyable.filter(isWordMastered).length;
  return Math.round((mastered / studyable.length) * 1000) / 10;
}

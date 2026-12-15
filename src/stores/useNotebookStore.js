import { create } from 'zustand';
import { apiSaveNotebook, getToken } from '../utils/auth';
import { applyEbbinghausRating, getTodayDateStr } from '../utils/mistakeEbbinghaus';

const STORAGE_KEY_NOTEBOOK = 'examcraft_notebook_data';
const STORAGE_KEY_MISTAKE_REVIEW_STATS = 'examcraft_mistake_review_stats';

function readLocalNotebook() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NOTEBOOK);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) return parsed;
    }
  } catch {}
  return { items: [] };
}

function readReviewStats() {
  const today = getTodayDateStr();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MISTAKE_REVIEW_STATS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.date === today && Array.isArray(parsed.reviewedIds)) {
        return { date: today, reviewedIds: parsed.reviewedIds, todayCount: parsed.reviewedIds.length };
      }
    }
  } catch {}
  return { date: today, reviewedIds: [], todayCount: 0 };
}

export const useNotebookStore = create((set, get) => ({
  notebook: readLocalNotebook(),
  reviewStats: readReviewStats(),
  isLoading: false,

  setNotebook: (notebookData) => {
    const safeData = notebookData && Array.isArray(notebookData.items) ? notebookData : { items: [] };
    set({ notebook: safeData });
    try {
      localStorage.setItem(STORAGE_KEY_NOTEBOOK, JSON.stringify(safeData));
    } catch {}
  },

  saveNotebook: async (notebookData, isCloudUser = false) => {
    const safeData = notebookData && Array.isArray(notebookData.items) ? notebookData : { items: [] };
    set({ notebook: safeData });
    try {
      localStorage.setItem(STORAGE_KEY_NOTEBOOK, JSON.stringify(safeData));
    } catch {}

    if (isCloudUser || getToken()) {
      try {
        await apiSaveNotebook(safeData);
      } catch (err) {
        console.warn('[useNotebookStore] Cloud save notebook error:', err.message);
      }
    }
  },

  addMistakeItem: async (item, isCloudUser = false) => {
    if (!item || !item.id) return;
    const current = get().notebook;
    const items = Array.isArray(current.items) ? current.items : [];
    const existsIndex = items.findIndex((i) => i.id === item.id);
    let nextItems;
    if (existsIndex >= 0) {
      nextItems = [...items];
      nextItems[existsIndex] = item;
    } else {
      nextItems = [item, ...items];
    }
    const nextNotebook = { ...current, items: nextItems };
    await get().saveNotebook(nextNotebook, isCloudUser);
  },

  removeMistakeItem: async (itemId, isCloudUser = false) => {
    if (!itemId) return;
    const current = get().notebook;
    const items = Array.isArray(current.items) ? current.items : [];
    const nextItems = items.filter((i) => i.id !== itemId);
    const nextNotebook = { ...current, items: nextItems };
    await get().saveNotebook(nextNotebook, isCloudUser);
  },

  updateMasteryLevel: async (itemId, masteryLevel, isCloudUser = false) => {
    if (!itemId) return;
    const current = get().notebook;
    const items = Array.isArray(current.items) ? current.items : [];
    const nextItems = items.map((i) => (i.id === itemId ? { ...i, masteryLevel } : i));
    const nextNotebook = { ...current, items: nextItems };
    await get().saveNotebook(nextNotebook, isCloudUser);
  },

  rateMistakeReview: async (itemId, ratingLevel, isCloudUser = false) => {
    if (!itemId) return null;
    const today = getTodayDateStr();
    const current = get().notebook;
    const items = Array.isArray(current.items) ? current.items : [];
    let ratedItem = null;

    const nextItems = items.map((item) => {
      if (item.id !== itemId) return item;
      ratedItem = applyEbbinghausRating(item, ratingLevel, today);
      return ratedItem;
    });

    const prevStats = get().reviewStats;
    const prevIds = prevStats?.date === today && Array.isArray(prevStats.reviewedIds)
      ? prevStats.reviewedIds
      : [];
    const nextIds = prevIds.includes(itemId) ? prevIds : [...prevIds, itemId];
    const nextStats = { date: today, reviewedIds: nextIds, todayCount: nextIds.length };

    set({ reviewStats: nextStats });
    try {
      localStorage.setItem(STORAGE_KEY_MISTAKE_REVIEW_STATS, JSON.stringify(nextStats));
    } catch {}

    await get().saveNotebook({ ...current, items: nextItems }, isCloudUser);
    return ratedItem;
  }
}));

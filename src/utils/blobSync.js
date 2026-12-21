import { authFetch, getToken } from './auth';

/**
 * 客户端本地存储上云同步（最小可用版）：
 * 把白名单里的 localStorage key 以「原始字符串整包」形式同步到账号，
 * 换设备 / 清缓存后可拉回，不改变各业务模块现有的读写方式。
 *
 * 冲突策略：按 key 逐条 last-write-wins（updatedAt 大者胜）。
 * 首次同步（本地没有同步记录）时以云端为准，与 papers/submissions 等既有通道保持一致。
 *
 * 已由服务端 /api/user/{papers,submissions,notebook,subjects,exam-session} 同步的数据、
 * 会话凭据、草稿纸位图、AI 查词缓存都不在此列，避免两套通道互相覆盖。
 */

// 精确匹配的同步 key
export const SYNC_BLOB_KEYS = [
  // 界面与考试偏好
  'examcraft_theme_preference',
  'examcraft_tactile_sound',
  'examcraft_ambient_sound_mode',
  'examcraft_ambient_sound_volume',
  'examcraft_exam_reminder_enabled',
  'examcraft_exam_reminder_minutes',
  'examcraft_exam_second_reminder_enabled',
  'examcraft_exam_second_reminder_minutes',
  'examcraft_exam_reminder_sound',
  'examcraft_exam_default_layout',
  'examcraft_exam_show_answers_default',
  'examcraft_exam_split_ratio',
  'examcraft_exam_paper_texture',
  'examcraft_scratchpad_opacity',
  'examcraft_scratchpad_agent_tone',
  'examcraft_vocab_lookup_mode',
  'examcraft_remember_device',
  // 学习内容
  'examcraft_subject_books_v1',
  'examcraft_vocab_data',
  'examcraft_vocab_folders',
  'examcraft_study_stats',
  'examcraft_vocab_plan',
  'examcraft_vocab_achievements_v1',
  'examcraft_daily_checkin_v1',
  'examcraft_exam_countdown_v1',
  'examcraft_generator_session'
];

// 按前缀匹配的同步 key（每卷 / 每题独立存储）
export const SYNC_BLOB_PREFIXES = [
  'examcraft_question_marks_',
  'examcraft_marked_vocab_'
];

// 明确排除：这些 key 已有独立云通道或属于设备本地状态
const BLOCKED_KEYS = new Set([
  'examcraft_token',
  'examcraft_current_user',
  'examcraft_guest_mode',
  'examcraft_guest_profile',
  'examcraft_papers',
  'examcraft_active_paper',
  'examcraft_local_backup_papers',
  'examcraft_submissions',
  'examcraft_active_submission',
  'examcraft_notebook_data',
  'examcraft_custom_subjects',
  'examcraft_mistake_review_stats'
]);

const BLOCKED_PREFIXES = [
  'examcraft_answers_',
  'examcraft_session_',
  'examcraft_scratchpad_canvas',
  'examcraft_scratchpad_default',
  'examcraft_word_ai_'
];

const META_STORAGE_KEY = 'examcraft_blob_sync_meta_v1';
const SCAN_INTERVAL_MS = 6000;
const REMOTE_CHECK_EVERY = 3;
const PUSH_DEBOUNCE_MS = 1200;

let scanTimer = null;
let pushTimer = null;
let pollCount = 0;
let busy = false;
const snapshot = new Map();
const pendingKeys = new Set();

export function isSyncedBlobKey(key) {
  if (!key || typeof key !== 'string') return false;
  if (BLOCKED_KEYS.has(key)) return false;
  if (BLOCKED_PREFIXES.some((prefix) => key.startsWith(prefix))) return false;
  if (SYNC_BLOB_KEYS.includes(key)) return true;
  return SYNC_BLOB_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function readLocal(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readMeta() {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeMeta(meta) {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {}
}

function setMetaUpdatedAt(key, updatedAt) {
  const meta = readMeta();
  meta[key] = updatedAt;
  writeMeta(meta);
}

function collectLocalSyncedKeys() {
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (isSyncedBlobKey(key)) keys.push(key);
    }
  } catch {}
  return keys;
}

function applyCloudValue(key, value) {
  try {
    if (typeof value === 'string') {
      localStorage.setItem(key, value);
      snapshot.set(key, value);
      if (key === 'examcraft_vocab_achievements_v1') {
        window.dispatchEvent(new CustomEvent('examcraft-vocab-achievements-updated'));
      } else if (key === 'examcraft_daily_checkin_v1' || key === 'examcraft_exam_countdown_v1') {
        window.dispatchEvent(new CustomEvent('examcraft-user-progress-updated'));
      }
    }
  } catch (err) {
    console.warn(`[blobSync] 应用云端数据失败 (${key}):`, err);
  }
}

function markDirty(key) {
  pendingKeys.add(key);
  setMetaUpdatedAt(key, Date.now());
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void flushPending();
  }, PUSH_DEBOUNCE_MS);
}

async function flushPending(useKeepalive = false) {
  if (!getToken() || pendingKeys.size === 0) return;
  const keys = Array.from(pendingKeys);
  pendingKeys.clear();

  const meta = readMeta();
  const blobs = {};
  keys.forEach((key) => {
    const value = readLocal(key);
    if (value === null) return;
    blobs[key] = { value, updatedAt: Number(meta[key]) || Date.now() };
  });
  if (Object.keys(blobs).length === 0) return;

  try {
    const res = await authFetch('/api/user/blobs', {
      method: 'POST',
      body: { blobs },
      keepalive: useKeepalive
    });
    const data = await res.json();
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || `推送失败 (${res.status})`);
    }
    // 云端更更新的条目：回退本地
    if (data.rejectedBlobs && typeof data.rejectedBlobs === 'object') {
      Object.entries(data.rejectedBlobs).forEach(([key, blob]) => {
        applyCloudValue(key, blob?.value);
        setMetaUpdatedAt(key, Number(blob?.updatedAt) || Date.now());
      });
    }
  } catch (err) {
    console.warn('[blobSync] 推送本地数据失败:', err);
    // 失败了把 key 放回去，下一轮扫描会重试
    keys.forEach((key) => pendingKeys.add(key));
  }
}

/** 首次同步：与云端逐 key 对齐 */
async function syncInitial() {
  if (!getToken() || busy) return;
  busy = true;
  try {
    const res = await authFetch('/api/user/blobs');
    const data = await res.json();
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || `拉取失败 (${res.status})`);
    }

    const cloudBlobs = data.blobs && typeof data.blobs === 'object' ? data.blobs : {};
    const meta = readMeta();
    const keys = new Set([...collectLocalSyncedKeys(), ...Object.keys(cloudBlobs)]);
    const toPush = {};

    keys.forEach((key) => {
      if (!isSyncedBlobKey(key)) return;
      const localValue = readLocal(key);
      const cloudBlob = cloudBlobs[key];
      const localUpdatedAt = Number(meta[key]) || 0;

      if (cloudBlob && typeof cloudBlob.value === 'string') {
        const cloudUpdatedAt = Number(cloudBlob.updatedAt) || 0;
        if (localValue === cloudBlob.value) {
          meta[key] = Math.max(localUpdatedAt, cloudUpdatedAt) || localUpdatedAt;
          snapshot.set(key, localValue);
          return;
        }
        if (localUpdatedAt > cloudUpdatedAt) {
          // 本设备有更新的修改 → 推上去
          toPush[key] = { value: localValue, updatedAt: localUpdatedAt };
          snapshot.set(key, localValue);
          return;
        }
        // 云端更新（含首次同步）→ 应用云端
        applyCloudValue(key, cloudBlob.value);
        meta[key] = cloudUpdatedAt || Date.now();
        return;
      }

      if (localValue !== null) {
        // 云端还没有这条，本地上传
        const now = Date.now();
        toPush[key] = { value: localValue, updatedAt: localUpdatedAt || now };
        meta[key] = localUpdatedAt || now;
        snapshot.set(key, localValue);
      }
    });

    writeMeta(meta);

    if (Object.keys(toPush).length > 0) {
      const pushRes = await authFetch('/api/user/blobs', {
        method: 'POST',
        body: { blobs: toPush }
      });
      const pushData = await pushRes.json().catch(() => ({}));
      if (!pushRes.ok || !pushData?.success) {
        console.warn('[blobSync] 首次上传失败:', pushData?.error || pushRes.status);
      }
    }
  } catch (err) {
    console.warn('[blobSync] 首次同步失败:', err);
  } finally {
    busy = false;
  }
}

/** 轻量探测云端是否有更新（只看 updatedAt） */
async function checkRemoteMeta() {
  if (!getToken() || busy) return;
  try {
    const res = await authFetch('/api/user/blobs?meta=1');
    const data = await res.json();
    if (!res.ok || !data?.success) return;
    const remoteMeta = data.meta && typeof data.meta === 'object' ? data.meta : {};
    const meta = readMeta();
    const staleKeys = Object.entries(remoteMeta)
      .filter(([key, updatedAt]) => isSyncedBlobKey(key)
        && Number(updatedAt) > (Number(meta[key]) || 0)
        && !pendingKeys.has(key))
      .map(([key]) => key);
    if (staleKeys.length === 0) return;
    await pullBlobs(staleKeys);
  } catch {}
}

async function pullBlobs(targetKeys) {
  if (!getToken() || busy) return;
  busy = true;
  try {
    const res = await authFetch('/api/user/blobs');
    const data = await res.json();
    if (!res.ok || !data?.success) return;
    const cloudBlobs = data.blobs && typeof data.blobs === 'object' ? data.blobs : {};
    const meta = readMeta();
    targetKeys.forEach((key) => {
      const blob = cloudBlobs[key];
      if (!blob || typeof blob.value !== 'string') return;
      applyCloudValue(key, blob.value);
      meta[key] = Number(blob.updatedAt) || Date.now();
    });
    writeMeta(meta);
    try {
      window.dispatchEvent(new CustomEvent('examcraft-blob-synced', { detail: { keys: targetKeys } }));
    } catch {}
  } catch (err) {
    console.warn('[blobSync] 拉取云端更新失败:', err);
  } finally {
    busy = false;
  }
}

/** 扫描本地变化（白名单 key 的值与上次快照不一致即视为脏数据） */
function scanLocalChanges() {
  if (!getToken()) return;
  const keys = collectLocalSyncedKeys();
  keys.forEach((key) => {
    const value = readLocal(key);
    const previous = snapshot.get(key);
    if (previous === undefined) {
      snapshot.set(key, value);
      return;
    }
    if (value !== previous) {
      snapshot.set(key, value);
      markDirty(key);
    }
  });
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    void flushPending(true);
  }
}

function handleBeforeUnload() {
  void flushPending(true);
}

export function startBlobSync() {
  if (typeof window === 'undefined' || scanTimer) return;
  snapshot.clear();
  collectLocalSyncedKeys().forEach((key) => snapshot.set(key, readLocal(key)));
  void syncInitial();
  scanTimer = setInterval(() => {
    scanLocalChanges();
    pollCount += 1;
    if (pollCount % REMOTE_CHECK_EVERY === 0) {
      void checkRemoteMeta();
    }
  }, SCAN_INTERVAL_MS);
  window.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('beforeunload', handleBeforeUnload);
}

export function stopBlobSync() {
  if (scanTimer) {
    clearInterval(scanTimer);
    scanTimer = null;
  }
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  pendingKeys.clear();
  snapshot.clear();
  try {
    window.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('beforeunload', handleBeforeUnload);
  } catch {}
}

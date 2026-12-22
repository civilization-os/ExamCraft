import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { showAppToast } from '../../utils/toast';

const GLOBAL_CONFIG_KEY = 'examcraft_openmaic_config_v1';
const TOPIC_BINDINGS_KEY = 'examcraft_openmaic_bindings_v1';
const FALLBACK_LOCAL_URL = 'http://127.0.0.1:3001';

const STEP_LABELS = {
  queued: '已加入生成队列…',
  initializing: '正在准备本节教材上下文…',
  researching: '正在梳理知识脉络与重点…',
  generating_outlines: '正在规划分幕教学大纲…',
  generating_scenes: '正在生成多角色讲解、语音与板书…',
  generating_media: '正在合成语音与课堂资源…',
  completed: '互动课堂已生成！',
  failed: '生成失败'
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function normalizeBaseUrl(raw) {
  const val = String(raw || '').trim().replace(/\/+$/, '');
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  return `http://${val}`;
}

function isLocalhostHost(hostname = '') {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

function readStoredOverrideBaseUrl() {
  const stored = normalizeBaseUrl(readJson(GLOBAL_CONFIG_KEY, {}).baseUrl);
  if (!stored) return '';
  // 公网访问时忽略历史上自动保存的本地默认值 127.0.0.1:3001，改为尊重服务端 OPENMAIC_BASE_URL
  if (typeof window !== 'undefined' && !isLocalhostHost(window.location.hostname)) {
    try {
      const h = new URL(stored).hostname;
      if (isLocalhostHost(h)) return '';
    } catch {}
  }
  return stored;
}

export function buildOpenMaicPrompt({ subject, bookTitle, chapterTitle, topic }) {
  const title = topic?.title || '本节知识点';
  const focus = topic?.focusPoint ? `\n核心要点：${topic.focusPoint}` : '';
  const pitfall = topic?.commonPitfall ? `\n易错辨析：${topic.commonPitfall}` : '';
  const why = topic?.whyNeeded ? `\n引入背景：${topic.whyNeeded}` : '';
  return [
    `请为「${subject || '综合学科'} · ${bookTitle || '课程'} · ${chapterTitle || ''}」中的小节【${title}】生成一节结构清晰、适合自学的互动视频课堂。`,
    '要求：',
    '1. 使用「主讲老师 + 提问同学 + 点评助教」多角色互动讲解，配合动态板书、公式推导与图解；',
    '2. 先用生活中的直观问题引入，再给出严谨定义与关键公式/机制；',
    '3. 重点剖析常见易错点，并穿插 2~3 道随堂互动选择题与即时点评；',
    '4. 语言简洁清晰，适合备考复习二刷，控制为 4~6 幕紧凑精讲。',
    '核对定义域、量词、边界与符号，逐题独立验算。若资料有误请纠正。参考本节讲义：',
    topic?.definition?.slice(0,1800),
    why,
    focus,
    pitfall
  ]
    .filter(Boolean)
    .join('\n');
}

function simpleStableHash(input) {
  const str = String(input || '');
  let h1 = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h1 ^= str.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(36);
}

/**
 * 为「交卷诊断报告」和「错题手账」生成跨模块一致的视频绑定 Key，
 * 确保同一道题在报告页生成后，进入错题本直接秒开、不重复生成不重复花钱。
 */
export function buildMistakeVideoKey(item) {
  if (item?.videoKey) return String(item.videoKey);
  const rawPrompt = String(item?.fullPrompt || item?.prompt || item?.title || '').replace(/\s+/g, ' ').trim();
  const rawAnswer = String(item?.standardAnswer || '').replace(/\s+/g, ' ').trim();
  const sig = `${rawPrompt.slice(0, 220)}::${rawAnswer.slice(0, 60)}`;
  return `mistake::q-${simpleStableHash(sig)}`;
}

export function buildMistakeOpenMaicPrompt({
  source = '',
  subject = '',
  weakPoint = '',
  prompt = '',
  options = [],
  userAnswer = '',
  standardAnswer = '',
  analysis = '',
  aiInsight = ''
}) {
  const optText = Array.isArray(options) && options.length > 0
    ? `\n选项：\n${options.map((opt, idx) => (typeof opt === 'string' ? `${String.fromCharCode(65 + idx)}. ${opt}` : `${opt?.key || opt?.label || String.fromCharCode(65 + idx)}. ${opt?.text || opt?.content || ''}`)).join('\n')}`
    : '';
  const wrongLabel = String(userAnswer || '').trim() || '未作答';
  const refAnalysis = [aiInsight, analysis].filter(Boolean).join('\n').slice(0, 600);
  return [
    '请为下面这道考题/错题生成一节 **3 幕紧凑型「错题精讲互动视频课堂」**（用于考后复盘，切忌泛泛重讲整章教材）：',
    subject ? `学科：${subject}` : '',
    source ? `来源试卷：${source}` : '',
    weakPoint ? `关联考点：${weakPoint}` : '',
    `原题题干：${String(prompt || '').trim()}`,
    optText,
    `考生实际作答：${wrongLabel}`,
    standardAnswer ? `标准答案：${standardAnswer}` : '',
    refAnalysis ? `参考解析与诊断：\n${refAnalysis}` : '',
    '',
    '硬性结构要求（严格控制为 3 幕）：',
    '1. 第 1 幕「错因解剖」：用「提问同学」还原考生可能的错误思路或遗漏条件，直接点破「考生作答」具体错在哪一步；若考生答对，则点出本题最容易踩的陷阱。',
    '2. 第 2 幕「正解板书推导」：主讲老师用清晰分步板书推导出标准答案（规范 LaTeX 公式或代码），标出关键踩分点，并给出一句考场避坑口诀。',
    '3. 第 3 幕「同型变式检验」：围绕同一考点出 1 道同型变式选择题（附即时答案与点评），当场检验是否真会而非只看懂答案。'
  ]
    .filter((line) => line !== '')
    .join('\n');
}

function extractClassroomId(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) return '';
  const match = text.match(/\/classroom\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  if (/^[a-zA-Z0-9_-]{4,}$/.test(text) && !text.includes('://') && !text.includes('/')) return text;
  return '';
}

function stripHtml(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function getSceneTypeLabel(type) {
  if (type === 'slide') return '幻灯片';
  if (type === 'quiz') return '随堂测验';
  if (type === 'interactive' || type === 'simulation') return '互动演示';
  return type ? String(type) : '课堂';
}

function normalizeLatexBlock(raw) {
  const cleaned = String(raw || '').trim().replace(/^\$\$|\$\$$/g, '').trim();
  return cleaned;
}

function extractTableFromElement(el) {
  const rows = Array.isArray(el?.data) ? el.data : [];
  if (rows.length < 2) return null;
  const parsed = rows
    .map((row) =>
      Array.isArray(row)
        ? row.map((cell) => stripHtml(cell?.text || cell?.content || '').replace(/\n+/g, ' '))
        : []
    )
    .filter((row) => row.some(Boolean));
  if (parsed.length < 2) return null;
  return { headers: parsed[0], rows: parsed.slice(1) };
}

export function extractSceneDigest(scene, idx = 0) {
  const title = stripHtml(scene?.title || scene?.name || '') || `第 ${idx + 1} 幕`;
  const type = String(scene?.type || 'slide');
  const typeLabel = getSceneTypeLabel(type);
  const id = String(scene?.id || `scene-${idx}`);
  const order = Number(scene?.order) || idx + 1;

  const actions = Array.isArray(scene?.actions) ? scene.actions : [];
  const speeches = actions
    .filter((a) => a?.type === 'speech' && typeof a.text === 'string' && a.text.trim())
    .map((a) => ({
      text: a.text.trim(),
      voiced: Boolean(a.audioId)
    }));

  const elements = Array.isArray(scene?.content?.canvas?.elements) ? scene.content.canvas.elements : [];
  const boardPoints = [];
  const seenPoints = new Set();
  const normTitle = title.replace(/\s+/g, '').toLowerCase();

  const formulas = [];
  const seenFormulas = new Set();
  const tables = [];

  elements.forEach((el) => {
    if (!el) return;
    if (el.type === 'text' && el.content) {
      const lines = stripHtml(el.content).split('\n');
      lines.forEach((line) => {
        const cleaned = line.replace(/^[•·\-*]\s*/, '').replace(/\s+/g, ' ').trim();
        if (!cleaned || cleaned.length < 2) return;
        const norm = cleaned.replace(/\s+/g, '').toLowerCase();
        if (norm === normTitle || norm.startsWith(normTitle) && cleaned.length <= title.length + 24 && /^[a-z0-9\s\-_·]+$/i.test(cleaned.slice(title.length).trim())) {
          return;
        }
        if (seenPoints.has(norm)) return;
        seenPoints.add(norm);
        boardPoints.push(cleaned);
      });
    } else if (el.type === 'latex' && el.latex) {
      const formula = normalizeLatexBlock(el.latex);
      if (formula && !seenFormulas.has(formula)) {
        seenFormulas.add(formula);
        formulas.push(formula);
      }
    } else if (el.type === 'table') {
      const tbl = extractTableFromElement(el);
      if (tbl) tables.push(tbl);
    }
  });

  const rawQuestions = Array.isArray(scene?.content?.questions) ? scene.content.questions : [];
  const questions = rawQuestions.map((q, qIdx) => {
    const stem = stripHtml(q?.question || q?.prompt || q?.title || '');
    const options = Array.isArray(q?.options)
      ? q.options.map((opt) => ({
          value: String(opt?.value ?? ''),
          label: stripHtml(opt?.label || opt?.text || '')
        }))
      : [];
    const answerArr = Array.isArray(q?.answer)
      ? q.answer.map(String)
      : q?.answer
        ? [String(q.answer)]
        : [];
    const analysis = stripHtml(q?.analysis || q?.explanation || '');
    return {
      id: String(q?.id || `q-${qIdx}`),
      type: String(q?.type || 'single'),
      stem,
      options,
      answer: answerArr,
      analysis,
      points: Number(q?.points) || 0
    };
  });

  return {
    id,
    order,
    title,
    type,
    typeLabel,
    speeches,
    voicedCount: speeches.filter((s) => s.voiced).length,
    boardPoints: boardPoints.slice(0, 12),
    formulas: formulas.slice(0, 6),
    tables: tables.slice(0, 2),
    questions
  };
}

export function formatSingleSceneToMarkdown(scene, idx = 0) {
  const d = extractSceneDigest(scene, idx);
  const lines = [`### ${d.order}. ${d.title}（${d.typeLabel}）`];

  if (d.boardPoints.length > 0) {
    lines.push('**板书要点**');
    d.boardPoints.slice(0, 8).forEach((pt) => {
      lines.push(`- ${pt}`);
    });
  }

  if (d.formulas.length > 0) {
    d.formulas.forEach((fm) => {
      lines.push(`$$\n${fm}\n$$`);
    });
  }

  d.tables.forEach((tbl) => {
    const headerLine = `| ${tbl.headers.join(' | ')} |`;
    const sepLine = `| ${tbl.headers.map(() => '---').join(' | ')} |`;
    const bodyLines = tbl.rows.map((r) => `| ${r.join(' | ')} |`);
    lines.push(['', headerLine, sepLine, ...bodyLines, ''].join('\n'));
  });

  if (d.questions.length > 0) {
    lines.push('**随堂互动测验**');
    d.questions.forEach((q, qIdx) => {
      lines.push(`${qIdx + 1}. **${q.stem || '随堂练习题'}**`);
      if (q.options.length > 0) {
        q.options.forEach((opt) => {
          lines.push(`   - ${opt.value}. ${opt.label}`);
        });
      }
      if (q.answer.length > 0) {
        lines.push(`   - **答案**：${q.answer.join('、')}`);
      }
      if (q.analysis) {
        lines.push(`   - **解析**：${q.analysis}`);
      }
    });
  }

  if (d.speeches.length > 0) {
    const first = d.speeches[0].text;
    const last = d.speeches.length > 1 ? d.speeches[d.speeches.length - 1].text : '';
    const snippet = first.length > 140 ? `${first.slice(0, 140)}…` : first;
    lines.push(`> **讲解摘录**：${snippet}`);
    if (last && last !== first) {
      const lastSnippet = last.length > 140 ? `${last.slice(0, 140)}…` : last;
      lines.push(`> **本幕收束**：${lastSnippet}`);
    }
  }

  if (lines.length === 1) {
    lines.push('- （本幕为可视化演示画面，可点击「跳至此幕」回看）');
  }

  return lines.join('\n');
}

export function formatScenesToMarkdown(topicTitle, scenesPayload) {
  const scenes = Array.isArray(scenesPayload?.scenes)
    ? scenesPayload.scenes
    : Array.isArray(scenesPayload)
      ? scenesPayload
      : [];
  const lines = [`## 互动课堂讲稿与板书 · ${topicTitle || '本节内容'}`];
  if (scenes.length === 0) {
    lines.push('- （已同步课堂链接，可在上方课堂中回看各幕详细板书）');
    return lines.join('\n');
  }
  scenes.forEach((scene, idx) => {
    lines.push('');
    lines.push(formatSingleSceneToMarkdown(scene, idx));
  });
  return lines.join('\n');
}

async function pushBindingToServer(topicKey, binding) {
  try {
    await fetch('/api/openmaic/bindings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topicKey,
        binding: binding
          ? {
              classroomId: binding.classroomId || '',
              url: binding.url || '',
              classroomTitle: binding.classroomTitle || '',
              scenesCount: binding.scenesCount || 0,
              pendingJobId: binding.pendingJobId || '',
              resumableJobId: binding.resumableJobId || ''
            }
          : null
      })
    });
  } catch {
    // 后端暂不可用时静默降级为本地持久化
  }
}

export function removeLocalOpenMaicBindings({ topicKeys = [], topicPrefixes = [] } = {}) {
  try {
    const keySet = new Set((topicKeys || []).map((k) => String(k || '').trim()).filter(Boolean));
    const prefixes = (topicPrefixes || []).map((p) => String(p || '').trim()).filter(Boolean);
    const current = readJson(TOPIC_BINDINGS_KEY, {});
    let changed = false;
    for (const k of Object.keys(current)) {
      if (keySet.has(k) || prefixes.some((prefix) => k.startsWith(prefix))) {
        delete current[k];
        changed = true;
      }
    }
    if (changed) {
      localStorage.setItem(TOPIC_BINDINGS_KEY, JSON.stringify(current));
    }
    return changed;
  } catch {
    return false;
  }
}

export function buildPaperReviewVideoKey({ paperId = '', submissionId = '', paperTitle = '' }) {
  if (paperId) return `paper-review::${paperId}`;
  if (submissionId) return `paper-review::sub-${submissionId}`;
  return `paper-review::t-${simpleStableHash(String(paperTitle || '').trim())}`;
}

export function buildPaperReviewOpenMaicPrompt({
  paperTitle = '本套试卷',
  subject = '',
  score = 0,
  totalScore = 100,
  accuracy = 0,
  questions = []
}) {
  const qs = Array.isArray(questions) ? questions : [];
  const wrongOrBlank = qs.filter((q) => q?.isCorrect !== true && q?.gradingStatus !== 'manual-review');
  const focusList = (wrongOrBlank.length > 0 ? wrongOrBlank : qs).slice(0, 6);
  const weakPoints = [...new Set(focusList.map((q) => String(q?.weakPoint || '').trim()).filter(Boolean))];
  const summaryLines = focusList.map((q, idx) => {
    const stem = String(q?.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 110);
    const ans = String(q?.userAnswer || '').trim() || '未作答';
    const std = String(q?.standardAnswer || '').trim();
    const note = String(q?.aiInsight || q?.analysis || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return `${idx + 1}. [第${q?.num || idx + 1}题 · ${q?.type || '试题'}] ${stem}\n   - 考生作答：${ans}${std ? ` ｜ 标答：${std}` : ''}${note ? `\n   - 诊断要点：${note}` : ''}`;
  });
  return [
    `请为试卷《${paperTitle}》生成一节 **4~6 幕「整卷讲评复盘互动视频课堂」**（用于考后整体复盘与提分）：`,
    subject ? `学科：${subject}` : '',
    `成绩概览：得分 ${score} / ${totalScore} 分，客观题正确率 ${accuracy}%，共 ${qs.length} 题（重点需复盘 ${wrongOrBlank.length} 题）`,
    weakPoints.length > 0 ? `高频薄弱考点：${weakPoints.join('、')}` : '',
    '',
    '重点讲评题目：',
    summaryLines.join('\n'),
    '',
    '硬性结构要求：',
    '1. 第 1 幕「整卷得失诊断」：概括本次得分情况、失分集中点与优先级复盘顺序；',
    '2. 第 2~4 幕「核心错题逐题拆解」：用多角色互动（老师+提问同学+助教点评）把上述最关键的失分题讲透，点破典型误区与板书关键步骤；',
    '3. 最后 1 幕「考场防坑清单与 1 道综合微测」：提炼 3 条可立即执行的复习/应试策略，并附 1 道综合巩固选择题与即时解析。'
  ]
    .filter((line) => line !== '')
    .join('\n');
}

export default function OpenMaicClassroomCard({
  bookId,
  subject,
  bookTitle,
  chapterTitle,
  topic,
  bindingKeyOverride = '',
  customPrompt = '',
  cardTitle = '互动视频课堂',
  cardDescription = '',
  defaultExpanded = false,
  compactMode = false,
  mobileFitHeight = false,
  syncNotesLabel = '板书入笔记',
  targetScene = null, wide=false, onSceneChange, onClassQuiz,
  onMetaChange,
  onBindingChange,
  onScenesLoaded,
  onSyncNotes
}) {
  const topicKey = bindingKeyOverride || `${bookId || 'book'}::${topic?.id || topic?.title || 'topic'}`;

  const [overrideBaseUrl, setOverrideBaseUrl] = useState(() => readStoredOverrideBaseUrl());
  const [serverPublicUrl, setServerPublicUrl] = useState('');
  const [draftBaseUrl, setDraftBaseUrl] = useState(() => readStoredOverrideBaseUrl());
  // 默认留空走同源白名单代理（/classroom/:id），只有用户显式填写或服务端配置 OPENMAIC_PUBLIC_URL 时才跨源嵌入
  const embedOrigin = overrideBaseUrl || serverPublicUrl || '';
  const baseUrl = embedOrigin || (typeof window !== 'undefined' ? window.location.origin : FALLBACK_LOCAL_URL);
  const apiQuery = useCallback(
    (target = overrideBaseUrl) => (target ? `?baseUrl=${encodeURIComponent(normalizeBaseUrl(target))}` : ''),
    [overrideBaseUrl]
  );
  const [bindings, setBindings] = useState(() => readJson(TOPIC_BINDINGS_KEY, {}));

  const currentBinding = bindings[topicKey] || {};
  const [draftTopicUrl, setDraftTopicUrl] = useState(currentBinding.classroomId || currentBinding.url || '');

  const [isExpanded, setIsExpanded] = useState(Boolean(defaultExpanded));
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isTheater, setIsTheater] = useState(false);
  const [isChildRotated, setIsChildRotated] = useState(false);
  const [theaterSpacerHeight, setTheaterSpacerHeight] = useState(0);
  const [serverStatus, setServerStatus] = useState('idle');
  const [existingStages, setExistingStages] = useState([]);
  const [isLoadingStages, setIsLoadingStages] = useState(false);
  const [isStartingGen, setIsStartingGen] = useState(false);
  const [isSyncingNotes, setIsSyncingNotes] = useState(false);
  const [jobState, setJobState] = useState(null);
  const [genError, setGenError] = useState('');
  const [htmlObjectUrl, setHtmlObjectUrl] = useState('');
  const [activeSource, setActiveSource] = useState('auto');
  const [iframeReloadKey, setIframeReloadKey] = useState(0);
  const [jumpSceneId, setJumpSceneId] = useState('');
  const [cachedScenes, setCachedScenes] = useState({ classroomId: '', scenes: [] });

  const fileInputRef = useRef(null);
  const pollTimerRef = useRef(null);
  const cardSectionRef = useRef(null);
  const iframeRef = useRef(null);
  const bridge = useRef(null);
  const loadedScenesClassroomRef = useRef('');

  // 初始化时拉取后端持久化绑定，并把本地已有绑定回写后端，实现跨浏览器同步
  useEffect(() => {
    let cancelled = false;
    fetch('/api/openmaic/bindings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (cancelled || !payload?.success || !payload?.bindings) return;
        const serverBindings = payload.bindings;
        setBindings((localPrev) => {
          const merged = { ...serverBindings };
          for (const [key, localVal] of Object.entries(localPrev)) {
            const serverVal = serverBindings[key];
            if (!serverVal && localVal?.classroomId) {
              merged[key] = localVal;
              pushBindingToServer(key, localVal);
            } else if (serverVal && localVal?.htmlContent) {
              merged[key] = { ...serverVal, htmlContent: localVal.htmlContent, htmlName: localVal.htmlName };
            }
          }
          try {
            localStorage.setItem(TOPIC_BINDINGS_KEY, JSON.stringify(merged));
          } catch {}
          return merged;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // 接收 OpenMAIC iframe 内「横屏全屏 / 退出横屏」联动消息（iPhone 上整屏横屏铺满 100dvh×100dvw，无顶底栏遮挡）
  useEffect(() => {
    const onMessage = (event) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.type !== 'examcraft:theater') return;
      if (event.data.active) {
        if (cardSectionRef.current) {
          setTheaterSpacerHeight(cardSectionRef.current.getBoundingClientRect().height);
        }
        setIsChildRotated(Boolean(event.data.rotatedLandscape));
        setIsTheater(true);
      } else {
        setIsChildRotated(false);
        setIsTheater(false);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // 按 Esc 退出页内全屏，并标记 body 样式让全屏层脱离祖先 transform 陷阱、遮盖顶底导航（不重挂载 iframe，不丢播放进度）
  useEffect(() => {
    if (!isTheater) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsTheater(false);
        setIsChildRotated(false);
        iframeRef.current?.contentWindow?.postMessage({ type: 'examcraft:exit-landscape' }, '*');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('classroom-theater-open');
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('classroom-theater-open');
    };
  }, [isTheater]);

  const classroomId = useMemo(
    () => currentBinding.classroomId || extractClassroomId(currentBinding.url || ''),
    [currentBinding.classroomId, currentBinding.url]
  );

  // 仅嵌入具体核心课堂 /classroom/<id>（默认同源代理路径），绝不默认嵌套 OpenMAIC 首页
  const effectiveClassroomUrl = useMemo(() => {
    const rawUrl = String(currentBinding.url || '').trim();
    if (classroomId) return embedOrigin ? `${embedOrigin}/classroom/${classroomId}` : `/classroom/${classroomId}`;
    if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
      const cleaned = rawUrl.replace(/\/+$/, '');
      if (cleaned !== baseUrl) return cleaned;
    }
    return '';
  }, [embedOrigin, baseUrl, classroomId, currentBinding.url]);

  const embeddedClassroomUrl = useMemo(() => {
    if (!effectiveClassroomUrl) return '';
    const params = [];
    if (jumpSceneId) params.push(`scene=${encodeURIComponent(jumpSceneId)}`);
    params.push('embed=1');
    const sep = effectiveClassroomUrl.includes('?') ? '&' : '?';
    return `${effectiveClassroomUrl}${sep}${params.join('&')}`;
  }, [effectiveClassroomUrl, jumpSceneId]);

  useEffect(()=>{
    function receive(e){
      if(!iframeRef.current || e.source!==iframeRef.current.contentWindow || e.origin!==window.location.origin)return;
      const msg=e.data;
      if(msg?.type==='examcraft:scene' && typeof msg.id==='string' && typeof msg.title==='string'){
        bridge.current=e.source;
        onSceneChange?.({id:msg.id,title:msg.title});
      }
      if(msg?.type==='examcraft:result' && typeof msg.id==='string' && typeof msg.sceneId==='string' && Array.isArray(msg.missed)){
        const missed=msg.missed.filter(q=>['question','explanation','solution','response'].every(k=>typeof q?.[k]==='string'));
        onClassQuiz?.({source:'课堂',id:msg.id,sceneId:msg.sceneId,score:msg.score,missed});
      }
    }
    window.addEventListener('message',receive);
    return ()=>window.removeEventListener('message',receive);
  },[onSceneChange,onClassQuiz]);

  useEffect(()=>{
    if(!isExpanded) onSceneChange?.(null);
  },[isExpanded,onSceneChange]);
  const hasBoundClassroom = Boolean(effectiveClassroomUrl);
  const hasOfflineHtml = Boolean(currentBinding.htmlContent && htmlObjectUrl);
  const activeJobId = currentBinding.pendingJobId || '';
  const resumableJobId = currentBinding.resumableJobId || '';

  const resolvedMode =
    activeSource === 'html' && hasOfflineHtml
      ? 'html'
      : activeSource === 'live'
        ? 'live'
        : hasBoundClassroom
          ? 'live'
          : hasOfflineHtml
            ? 'html'
            : 'live';

  const generatedPrompt = useMemo(
    () => (customPrompt && customPrompt.trim() ? customPrompt : buildOpenMaicPrompt({ subject, bookTitle, chapterTitle, topic })),
    [customPrompt, subject, bookTitle, chapterTitle, topic]
  );

  const updateCurrentBinding = useCallback(
    (patch, { removeKeys = [], syncServer = true } = {}) => {
      setBindings((prev) => {
        const nextItem = { ...(prev[topicKey] || {}), ...patch, updatedAt: Date.now() };
        removeKeys.forEach((k) => {
          delete nextItem[k];
        });
        const next = { ...prev, [topicKey]: nextItem };
        try {
          localStorage.setItem(TOPIC_BINDINGS_KEY, JSON.stringify(next));
        } catch {
          if (patch.htmlContent) {
            showAppToast({
              type: 'warning',
              title: '本地存储空间不足',
              message: '该离线课件体积较大，本次会话仍可正常播放。'
            });
          }
        }
        if (syncServer) {
          const hasRemoteMeta = Boolean(nextItem.classroomId || nextItem.url || nextItem.pendingJobId || nextItem.resumableJobId);
          pushBindingToServer(topicKey, hasRemoteMeta ? nextItem : null);
        }
        if (typeof onBindingChange === 'function') {
          onBindingChange({ topicKey, classroomId: nextItem.classroomId || '', binding: nextItem });
        }
        return next;
      });
    },
    [topicKey, onBindingChange]
  );

  useEffect(() => {
    setDraftTopicUrl(bindings[topicKey]?.classroomId || bindings[topicKey]?.url || '');
    setActiveSource('auto');
    setGenError('');
    setJobState(null);
    setIsPickerOpen(false);
    setJumpSceneId('');
  }, [topicKey]);

  // 切换绑定课堂时清除跳转幕锚点
  useEffect(() => {
    setJumpSceneId('');
  }, [classroomId]);

  // 接收右侧「课堂讲稿」面板发来的跳幕指令
  useEffect(() => {
    if (!targetScene?.sceneId) return;
    setIsExpanded(true);
    setActiveSource('live');
    if(bridge.current && bridge.current===iframeRef.current?.contentWindow){
      bridge.current.postMessage({type:'examcraft:jump',id:targetScene.sceneId},window.location.origin);
    }else{
      setJumpSceneId(targetScene.sceneId);
      setIframeReloadKey((k) => k + 1);
    }
    requestAnimationFrame(() => {
      cardSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [targetScene?.sceneId, targetScene?.nonce]);

  // 静默拉取当前绑定课堂的全部场景（板书、讲解语音、随堂测验），供「课堂讲稿」与「板书入笔记」复用
  useEffect(() => {
    if (!classroomId) {
      loadedScenesClassroomRef.current = '';
      setCachedScenes({ classroomId: '', scenes: [] });
      if (typeof onScenesLoaded === 'function') {
        onScenesLoaded({ classroomId: '', scenes: [], loading: false });
      }
      return undefined;
    }
    const cacheKey = `${overrideBaseUrl || 'server'}::${classroomId}`;
    if (loadedScenesClassroomRef.current === cacheKey) {
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();
    if (typeof onScenesLoaded === 'function') {
      onScenesLoaded({ classroomId, scenes: [], loading: true });
    }
    fetch(`/api/openmaic/stages/${encodeURIComponent(classroomId)}/scenes${apiQuery()}`, {
      cache: 'no-store',
      signal: controller.signal
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (cancelled) return;
        const scenes = Array.isArray(payload?.data?.scenes)
          ? payload.data.scenes
          : Array.isArray(payload?.data)
            ? payload.data
            : [];
        loadedScenesClassroomRef.current = cacheKey;
        setCachedScenes({ classroomId, scenes });
        if (typeof onScenesLoaded === 'function') {
          onScenesLoaded({ classroomId, scenes, loading: false });
        }
      })
      .catch((err) => {
        if (cancelled || err?.name === 'AbortError') return;
        loadedScenesClassroomRef.current = '';
        if (typeof onScenesLoaded === 'function') {
          onScenesLoaded({ classroomId, scenes: [], loading: false });
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [classroomId, overrideBaseUrl, apiQuery, onScenesLoaded]);

  // 离线 .html Blob URL
  useEffect(() => {
    const htmlContent = currentBinding.htmlContent || '';
    if (!htmlContent) {
      setHtmlObjectUrl('');
      return undefined;
    }
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setHtmlObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [currentBinding.htmlContent]);

  const checkServer = useCallback(
    async (targetUrl = overrideBaseUrl) => {
      setServerStatus('checking');
      try {
        const res = await fetch(`/api/openmaic/health${apiQuery(targetUrl)}`, {
          cache: 'no-store'
        });
        const payload = await res.json().catch(() => ({}));
        setServerPublicUrl(payload?.publicUrl ? normalizeBaseUrl(payload.publicUrl) : '');
        const isOnline = Boolean(res.ok && payload?.online);
        setServerStatus(isOnline ? 'online' : 'offline');
        return isOnline;
      } catch {
        setServerStatus('offline');
        return false;
      }
    },
    [overrideBaseUrl, apiQuery]
  );

  // 启动时轻量探测一次服务端 OPENMAIC_PUBLIC_URL 与在线状态（不再强制用 127.0.0.1:3001 覆盖服务端配置）
  useEffect(() => {
    if (serverStatus === 'idle') {
      checkServer(overrideBaseUrl);
    }
  }, [serverStatus, overrideBaseUrl, checkServer]);

  // 轮询后台生成任务，完成后自动直嵌 /classroom/<id>
  useEffect(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (!activeJobId) return undefined;

    let cancelled = false;
    let consecutiveErrors = 0;
    const MAX_TRANSIENT_ERRORS = 12;

    const scheduleRetry = (msg) => {
      consecutiveErrors += 1;
      if (consecutiveErrors > MAX_TRANSIENT_ERRORS) {
        setGenError(msg || '多次重连查询进度失败，可点击「从断点继续」接着跑，或「绑定已有课堂」查看是否已完成。');
        updateCurrentBinding({ pendingJobId: '', resumableJobId: activeJobId });
        return;
      }
      setGenError(`课堂服务繁忙，正在自动重连查询进度…（${consecutiveErrors}/${MAX_TRANSIENT_ERRORS}）`);
      const delay = Math.min(8000, 3500 + consecutiveErrors * 700);
      pollTimerRef.current = setTimeout(pollOnce, delay);
    };

    const pollOnce = async () => {
      try {
        const res = await fetch(
          `/api/openmaic/jobs/${encodeURIComponent(activeJobId)}${apiQuery()}`,
          { cache: 'no-store' }
        );
        const payload = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok || !payload?.success || !payload?.data) {
          const isTransient =
            Boolean(payload?.retryable) ||
            [408, 429, 502, 503, 504].includes(res.status);
          if (isTransient) {
            scheduleRetry(payload?.error);
            return;
          }
          setGenError(payload?.error || '查询课堂生成进度失败');
          updateCurrentBinding({ pendingJobId: '' });
          return;
        }
        if (consecutiveErrors > 0) {
          consecutiveErrors = 0;
          setGenError('');
        }
        const job = payload.data;
        setJobState(job);
        setServerStatus('online');

        if (job.status === 'succeeded' && job.result?.classroomId) {
          updateCurrentBinding({
            classroomId: job.result.classroomId,
            url: `${baseUrl}/classroom/${job.result.classroomId}`,
            scenesCount: job.result.scenesCount || 0,
            pendingJobId: '',
            resumableJobId: ''
          });
          setDraftTopicUrl(job.result.classroomId);
          setActiveSource('live');
          setIsExpanded(true);
          setIframeReloadKey((k) => k + 1);
          showAppToast({
            type: 'success',
            title: '本节有声互动课堂已生成！',
            message: `共 ${job.result.scenesCount || '多'} 幕内容，已自动切入核心课堂播放器。`
          });
          return;
        }

        if (job.status === 'failed' || job.done) {
          setGenError(job.error || '课堂生成在某一步暂停了，可点击「从断点继续」接着生成（不重复消耗已完成幕次）。');
          updateCurrentBinding({ pendingJobId: '', resumableJobId: activeJobId });
          return;
        }

        pollTimerRef.current = setTimeout(pollOnce, Math.min(4000, Math.max(2000, Number(job.pollIntervalMs) || 3000)));
      } catch {
        if (!cancelled) scheduleRetry();
      }
    };

    pollOnce();
    return () => {
      cancelled = true;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, [activeJobId, baseUrl, apiQuery, updateCurrentBinding]);

  // 同步元数据给右栏三件套
  useEffect(() => {
    if (typeof onMetaChange === 'function') {
      onMetaChange({
        topicKey,
        baseUrl,
        classroomId,
        effectiveLiveUrl: effectiveClassroomUrl,
        serverStatus,
        hasOfflineHtml,
        offlineName: currentBinding.htmlName || '',
        hasBoundUrl: hasBoundClassroom,
        isGenerating: Boolean(activeJobId)
      });
    }
  }, [topicKey, baseUrl, classroomId, effectiveClassroomUrl, serverStatus, hasOfflineHtml, currentBinding.htmlName, hasBoundClassroom, activeJobId, onMetaChange]);

  const handleStartGenerate = async () => {
    setGenError('');
    setIsExpanded(true);
    setIsStartingGen(true);
    try {
      const bodyPayload = { requirement: generatedPrompt };
      if (overrideBaseUrl) bodyPayload.baseUrl = overrideBaseUrl;
      const res = await fetch('/api/openmaic/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload)
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.success || !payload?.data?.jobId) {
        throw new Error(payload?.error || `提交生成任务失败 (${res.status})`);
      }
      setJobState(payload.data);
      setServerStatus('online');
      updateCurrentBinding({ pendingJobId: payload.data.jobId, resumableJobId: '' });
      showAppToast({
        type: 'info',
        title: '已启动 OpenMAIC 有声课堂生成',
        message: '已启用 DeepSeek TTS 语音讲解，完成后将自动播放。'
      });
    } catch (err) {
      setGenError(err?.message || '无法启动课堂生成');
      showAppToast({ type: 'error', title: '课堂生成失败', message: err?.message || '请检查 OpenMAIC 服务状态。' });
    } finally {
      setIsStartingGen(false);
    }
  };

  const handleResumeGenerate = async () => {
    if (!resumableJobId) return;
    setGenError('');
    setIsExpanded(true);
    setIsStartingGen(true);
    try {
      const bodyPayload = { commandId: `ec-retry-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
      if (overrideBaseUrl) bodyPayload.baseUrl = overrideBaseUrl;
      const res = await fetch(`/api/openmaic/jobs/${encodeURIComponent(resumableJobId)}/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload)
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.success) {
        if (res.status === 404 || res.status === 409) {
          updateCurrentBinding({ resumableJobId: '' });
        }
        throw new Error(payload?.error || `断点续跑失败 (${res.status})`);
      }
      setServerStatus('online');
      updateCurrentBinding({ pendingJobId: resumableJobId, resumableJobId: '' });
      showAppToast({
        type: 'info',
        title: '已从断点继续生成',
        message: '已完成的大纲与幕次将直接复用，不会重复消耗额度。'
      });
    } catch (err) {
      setGenError(err?.message || '无法从断点继续，可尝试重新生成');
      showAppToast({ type: 'error', title: '断点续跑失败', message: err?.message || '可尝试重新生成本节课堂。' });
    } finally {
      setIsStartingGen(false);
    }
  };

  const handleLoadExistingStages = async () => {
    setIsPickerOpen((prev) => !prev);
    if (isPickerOpen) return;
    setIsLoadingStages(true);
    try {
      const res = await fetch(`/api/openmaic/stages${apiQuery()}`, { cache: 'no-store' });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.success) {
        throw new Error(payload?.error || '读取已有课堂列表失败');
      }
      setServerStatus('online');
      setExistingStages(Array.isArray(payload.stages) ? payload.stages : []);
    } catch (err) {
      showAppToast({ type: 'warning', title: '读取失败', message: err?.message || '请确认 OpenMAIC 服务正在运行。' });
    } finally {
      setIsLoadingStages(false);
    }
  };

  const handleBindStage = (stage) => {
    const id = stage?.id || stage?.stageId;
    if (!id) return;
    updateCurrentBinding({
      classroomId: id,
      url: `${baseUrl}/classroom/${id}`,
      classroomTitle: stage?.name || stage?.title || '',
      pendingJobId: ''
    });
    setDraftTopicUrl(id);
    setActiveSource('live');
    setIsPickerOpen(false);
    setIsExpanded(true);
    setIframeReloadKey((k) => k + 1);
    showAppToast({ type: 'success', title: '已绑定本节核心课堂', message: stage?.name || stage?.title || id });
  };

  const handleUnbindClassroom = () => {
    updateCurrentBinding({}, { removeKeys: ['classroomId', 'url', 'classroomTitle', 'pendingJobId', 'resumableJobId', 'scenesCount'] });
    setDraftTopicUrl('');
    setJobState(null);
    setGenError('');
    showAppToast({ type: 'info', title: '已解绑本节课堂' });
  };

  const handleSyncBoardToNotes = async () => {
    if (!classroomId) {
      showAppToast({ type: 'info', title: '请先绑定或生成本节课堂' });
      return;
    }
    setIsSyncingNotes(true);
    try {
      let scenes = cachedScenes.classroomId === classroomId ? cachedScenes.scenes : [];
      if (!scenes.length) {
        const res = await fetch(
          `/api/openmaic/stages/${encodeURIComponent(classroomId)}/scenes${apiQuery()}`,
          { cache: 'no-store' }
        );
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.success) {
          throw new Error(payload?.error || '读取课堂场景失败');
        }
        scenes = Array.isArray(payload?.data?.scenes)
          ? payload.data.scenes
          : Array.isArray(payload?.data)
            ? payload.data
            : [];
        setCachedScenes({ classroomId, scenes });
        if (typeof onScenesLoaded === 'function') {
          onScenesLoaded({ classroomId, scenes, loading: false });
        }
      }
      const md = formatScenesToMarkdown(topic?.title, { scenes });
      if (typeof onSyncNotes === 'function') onSyncNotes(md);
      else await navigator.clipboard.writeText(md);
      showAppToast({
        type: 'success',
        title: '已同步课堂讲稿与板书',
        message: onSyncNotes ? '已提取板书要点、公式与测验解析写入右侧笔记。' : '已复制到剪贴板。'
      });
    } catch (err) {
      showAppToast({ type: 'error', title: '同步失败', message: err?.message || '请稍后重试。' });
    } finally {
      setIsSyncingNotes(false);
    }
  };

  const handleSaveConfig = () => {
    const normalized = normalizeBaseUrl(draftBaseUrl);
    setOverrideBaseUrl(normalized);
    setDraftBaseUrl(normalized);
    try {
      localStorage.setItem(GLOBAL_CONFIG_KEY, JSON.stringify({ baseUrl: normalized }));
    } catch {}
    const effectiveOrigin = normalized || serverPublicUrl || '';
    const trimmed = draftTopicUrl.trim();
    const extracted = extractClassroomId(trimmed);
    updateCurrentBinding({
      classroomId: extracted || '',
      url: extracted ? (effectiveOrigin ? `${effectiveOrigin}/classroom/${extracted}` : `/classroom/${extracted}`) : trimmed
    });
    setIsSettingsOpen(false);
    setIframeReloadKey((k) => k + 1);
    setServerStatus('idle');
    showAppToast({
      type: 'success',
      title: '已保存课堂连接配置',
      message: normalized ? `自定义服务地址：${normalized}` : '已恢复自动使用服务端 OPENMAIC_BASE_URL 配置。'
    });
    if (isExpanded) checkServer(normalized);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      showAppToast({ type: 'success', title: '已复制本节课堂生成提示词' });
    } catch {
      showAppToast({ type: 'warning', title: '复制失败', message: '请检查剪贴板权限。' });
    }
  };

  const handleUploadHtml = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.html?$/i.test(file.name)) {
      showAppToast({ type: 'warning', title: '文件格式不支持', message: '请选择 OpenMAIC 导出的单文件 .html 课件。' });
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      showAppToast({ type: 'warning', title: '文件过大', message: '建议导入 4.5MB 以内的单文件 HTML 课件。' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content) return;
      updateCurrentBinding({ htmlContent: content, htmlName: file.name }, { syncServer: false });
      setActiveSource('html');
      setIsExpanded(true);
      showAppToast({ type: 'success', title: '已嵌入离线互动课件', message: file.name });
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleClearHtml = () => {
    updateCurrentBinding({}, { removeKeys: ['htmlContent', 'htmlName'], syncServer: false });
    setActiveSource('live');
    showAppToast({ type: 'info', title: '已移除本节离线课件' });
  };

  const progressPct = Math.max(0, Math.min(100, Number(jobState?.progress) || (isStartingGen ? 4 : 0)));
  const statusMeta = activeJobId || isStartingGen
    ? { label: `生成中 ${progressPct}%`, dot: 'bg-amber-500 animate-pulse', text: 'text-amber-700 dark:text-amber-300' }
    : hasBoundClassroom && resolvedMode === 'live'
      ? { label: '已就绪', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' }
      : hasOfflineHtml && resolvedMode === 'html'
        ? { label: '离线课件', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' }
        : serverStatus === 'offline'
          ? { label: '服务未启动', dot: 'bg-rose-400', text: 'text-rose-700 dark:text-rose-300' }
          : { label: '待生成', dot: 'bg-primary/60', text: 'text-slate-500 dark:text-slate-400' };

  const exitTheater = useCallback(() => {
    setIsTheater(false);
    if (isChildRotated) {
      setIsChildRotated(false);
      iframeRef.current?.contentWindow?.postMessage({ type: 'examcraft:exit-landscape' }, '*');
    }
  }, [isChildRotated]);

  const toggleTheater = useCallback(() => {
    setIsTheater((prev) => {
      if (!prev && cardSectionRef.current) {
        setTheaterSpacerHeight(cardSectionRef.current.getBoundingClientRect().height);
      }
      if (prev && isChildRotated) {
        setIsChildRotated(false);
        iframeRef.current?.contentWindow?.postMessage({ type: 'examcraft:exit-landscape' }, '*');
      }
      return !prev;
    });
  }, [isChildRotated]);

  const cardNode = (
    <>
      {isTheater && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[115] bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={exitTheater}
          aria-hidden="true"
        />,
        document.body
      )}

      {isTheater && (
        <div
          style={{ height: theaterSpacerHeight > 0 ? `${theaterSpacerHeight}px` : undefined }}
          className={`rounded-xl border border-dashed border-primary/30 bg-primary/5 px-4 py-3 text-[12px] text-primary flex items-start justify-between ${theaterSpacerHeight > 0 ? '' : 'min-h-[540px]'}`}
        >
          <span>正在页内全屏播放「{topic?.title || '本节互动课堂'}」…</span>
          <button
            type="button"
            onClick={exitTheater}
            className="px-2.5 py-1 rounded-md bg-primary text-on-primary text-[11.5px] font-semibold cursor-pointer"
          >
            退出全屏
          </button>
        </div>
      )}

      <section
        ref={cardSectionRef}
        aria-label="OpenMAIC 互动视频课堂"
        className={`bg-[#fbf8ef] dark:bg-slate-800/60 shadow-2xs overflow-hidden transition-[box-shadow,border-color] ${
          isTheater
            ? `openmaic-theater-active fixed inset-0 !m-0 h-[100dvh] rounded-none border-0 ${isChildRotated ? 'p-0' : 'pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'} sm:inset-5 sm:h-auto sm:rounded-xl sm:border sm:border-white/20 sm:pt-0 sm:pb-0 z-[120] flex flex-col shadow-2xl`
            : 'rounded-xl border border-amber-900/15 dark:border-slate-700/80'
        }`}
      >
        <input ref={fileInputRef} type="file" accept=".html,.htm" className="hidden" onChange={handleUploadHtml} />

        {/* Single-line clean editorial header bar (hidden on mobile rotated full-bleed landscape so video owns 100% of screen) */}
        <div
          className={`bg-[#f4efe1]/95 dark:bg-slate-800/95 border-b border-amber-900/10 dark:border-slate-700 items-center justify-between gap-2 shrink-0 ${
            isTheater
              ? `${isChildRotated ? 'hidden sm:flex' : 'flex'} px-2.5 sm:px-4 py-1.5 sm:py-2.5 flex-nowrap`
              : 'flex px-3.5 sm:px-4 py-2.5 flex-wrap'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (isTheater) setIsTheater(false);
                else setIsExpanded((prev) => !prev);
              }}
              className={`w-8 h-8 rounded-lg bg-primary text-on-primary items-center justify-center shadow-2xs hover:bg-primary-hover transition-colors cursor-pointer shrink-0 ${
                isTheater ? 'hidden sm:flex' : 'flex'
              }`}
              aria-label={isExpanded ? '收起互动视频课堂' : '播放互动视频课堂'}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isExpanded ? 'pause' : 'play_arrow'}
              </span>
            </button>
            <div className={`min-w-0 flex items-center gap-1.5 sm:gap-2 ${isTheater ? 'flex-nowrap' : 'flex-wrap'}`}>
              <h2 className="text-[13px] sm:text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                {isTheater ? (
                  <>
                    <span className="sm:hidden">{topic?.title || cardTitle}</span>
                    <span className="hidden sm:inline">{cardTitle}</span>
                  </>
                ) : (
                  cardTitle
                )}
              </h2>
              <span className={`px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono text-[10px] font-semibold shrink-0 ${isTheater ? 'hidden sm:inline-block' : ''}`}>
                OpenMAIC
              </span>
              <span className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${statusMeta.text}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                <span className={isTheater ? 'hidden sm:inline' : ''}>{statusMeta.label}</span>
              </span>
            </div>
          </div>

          <div className={`flex items-center gap-1 shrink-0 ${isTheater ? 'flex-nowrap' : 'flex-wrap'}`}>
            {hasBoundClassroom && isExpanded && (
              <>
                <button
                  type="button"
                  disabled={isSyncingNotes}
                  onClick={handleSyncBoardToNotes}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                  title="把本节互动课堂各幕摘要写入右侧课堂笔记"
                >
                  <span className="material-symbols-outlined text-[15px]">edit_note</span>
                  <span className="hidden md:inline">{isSyncingNotes ? '同步中' : syncNotesLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartGenerate}
                  disabled={isStartingGen || Boolean(activeJobId)}
                  className={`items-center justify-center w-7 h-7 rounded-md text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40 ${
                    isTheater ? 'hidden sm:inline-flex' : 'inline-flex'
                  }`}
                  title="用最新语音模型重新生成本节课堂"
                >
                  <span className="material-symbols-outlined text-[16px]">autorenew</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIframeReloadKey((k) => k + 1)}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  title="刷新播放器"
                >
                  <span className="material-symbols-outlined text-[16px]">refresh</span>
                </button>
                {!isTheater && (
                  <button
                    type="button"
                    onClick={toggleTheater}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10"
                    title="页内全屏播放"
                  >
                    <span className="material-symbols-outlined text-[16px]">fullscreen</span>
                  </button>
                )}
                {embedOrigin && (
                  <a
                    href={effectiveClassroomUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
                    title="在新标签页打开"
                  >
                    <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                  </a>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => setIsSettingsOpen((prev) => !prev)}
              className={`items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
                isTheater ? 'hidden sm:inline-flex' : 'inline-flex'
              } ${
                isSettingsOpen
                  ? 'bg-primary/15 text-primary'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              aria-label="课堂连接设置"
              title="服务地址 / 手动绑定课堂 ID / 离线课件"
            >
              <span className="material-symbols-outlined text-[16px]">tune</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isTheater) exitTheater();
                else setIsExpanded((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 rounded-lg text-[11.5px] font-semibold bg-primary hover:bg-primary-hover text-on-primary transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">
                {isTheater ? 'close_fullscreen' : isExpanded ? 'unfold_less' : 'smart_display'}
              </span>
              <span>
                {isTheater ? (
                  <>
                    <span className="sm:hidden">退出</span>
                    <span className="hidden sm:inline">退出全屏</span>
                  </>
                ) : isExpanded ? '收起' : hasBoundClassroom || hasOfflineHtml ? '播放' : '打开'}
              </span>
            </button>
          </div>
        </div>

        {/* Settings panel */}
        <AnimatePresence initial={false}>
          {isSettingsOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden border-b border-amber-900/10 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 shrink-0"
            >
              <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-200 block">OpenMAIC 服务地址</span>
                  <input
                    type="url"
                    value={draftBaseUrl}
                    onChange={(e) => setDraftBaseUrl(e.target.value)}
                    placeholder="留空自动使用服务端 OPENMAIC_BASE_URL"
                    className="w-full px-3 py-1.5 rounded-lg border border-outline-variant/50 bg-white dark:bg-slate-800 text-on-surface font-mono text-[12px] focus:outline-none focus:border-primary"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-200 block">本节专属课堂 ID / 链接</span>
                  <input
                    type="text"
                    value={draftTopicUrl}
                    onChange={(e) => setDraftTopicUrl(e.target.value)}
                    placeholder="粘贴 classroom/<id> 或课堂 ID"
                    className="w-full px-3 py-1.5 rounded-lg border border-outline-variant/50 bg-white dark:bg-slate-800 text-on-surface font-mono text-[12px] focus:outline-none focus:border-primary"
                  />
                </label>
                <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="px-2.5 py-1 rounded-md text-[11.5px] font-medium text-slate-600 dark:text-slate-300 hover:bg-surface-container cursor-pointer"
                    >
                      复制提示词
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-md text-[11.5px] font-medium text-slate-600 dark:text-slate-300 hover:bg-surface-container cursor-pointer"
                    >
                      导入 .html
                    </button>
                    {hasOfflineHtml && (
                      <button
                        type="button"
                        onClick={handleClearHtml}
                        className="px-2.5 py-1 rounded-md text-[11.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        移除离线课件
                      </button>
                    )}
                    {hasBoundClassroom && (
                      <button
                        type="button"
                        onClick={handleUnbindClassroom}
                        className="px-2.5 py-1 rounded-md text-[11.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        解绑课堂
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen(false)}
                      className="px-3 py-1 rounded-lg border border-outline-variant/40 text-on-surface-variant hover:bg-surface-container cursor-pointer"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveConfig}
                      className="px-3.5 py-1 rounded-lg bg-primary text-on-primary font-semibold hover:bg-primary-hover cursor-pointer"
                    >
                      保存
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Expandable content area — no fixed aspect-video clipping on cover! */}
        {isExpanded && (
          <div className={isTheater ? 'flex-1 flex flex-col min-h-0' : 'w-full'}>
            {/* Optional switcher only when BOTH offline html & live classroom exist */}
            {hasOfflineHtml && hasBoundClassroom && (
              <div className="px-3.5 py-1.5 bg-[#f8f4ea] dark:bg-slate-900/60 border-b border-amber-900/10 dark:border-slate-700 flex items-center gap-1.5 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveSource('live')}
                  className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                    resolvedMode === 'live' ? 'bg-primary text-on-primary' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  实时核心课堂
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSource('html')}
                  className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                    resolvedMode === 'html' ? 'bg-primary text-on-primary' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  离线课件
                </button>
              </div>
            )}

            {resolvedMode === 'html' && hasOfflineHtml && !activeJobId ? (
              <div className={isTheater ? 'flex-1 min-h-0 bg-white' : wide ? 'w-full h-[74dvh] min-h-[440px] bg-white' : (compactMode ? 'w-full h-[460px] bg-white' : (mobileFitHeight ? 'w-full h-[calc(100dvh-275px)] min-h-[420px] max-h-[600px] sm:h-[540px] sm:max-h-none bg-white' : 'w-full h-[500px] sm:h-[540px] bg-white'))}>
                <iframe
                  title={`OpenMAIC 离线互动课件 - ${topic?.title || ''}`}
                  src={htmlObjectUrl}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
                  allow="autoplay; microphone; fullscreen"
                  className="w-full h-full border-0 bg-white block"
                />
              </div>
            ) : activeJobId || isStartingGen ? (
              <div className={`w-full px-6 flex flex-col items-center justify-center text-center bg-gradient-to-b from-[#172038] to-[#0f1626] text-slate-100 ${isTheater ? 'flex-1 min-h-0' : 'py-12'}`}>
                <div className="w-12 h-12 rounded-2xl bg-primary/30 border border-primary/40 flex items-center justify-center text-white mb-4">
                  <span className="material-symbols-outlined text-[26px] animate-spin">progress_activity</span>
                </div>
                <h3 className="text-[15.5px] font-semibold">
                  正在为「{topic?.title || '本节'}」生成有声互动课堂
                </h3>
                <p className="text-[12.5px] text-slate-300 mt-2">
                  {STEP_LABELS[jobState?.step] || '正在连接 OpenMAIC 编排引擎…'}
                  {jobState?.totalScenes > 0 ? `（${jobState.scenesGenerated || 0} / ${jobState.totalScenes} 幕）` : ''}
                </p>
                <div className="w-full max-w-md h-2 rounded-full bg-white/10 overflow-hidden mt-5">
                  <div
                    className="h-full bg-gradient-to-r from-blue-400 to-indigo-400 rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(5, progressPct)}%` }}
                  />
                </div>
                <p className="text-[11px] font-mono text-slate-400 mt-2.5">
                  已完成 {progressPct}% · 可以继续阅读，生成完成后自动进入课堂
                </p>
                {genError && (
                  <p className="text-[11.5px] text-amber-300 mt-2 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30">
                    {genError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleUnbindClassroom}
                  className="mt-4 px-3 py-1 rounded-lg text-[11.5px] text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  取消等待
                </button>
              </div>
            ) : hasBoundClassroom && resolvedMode === 'live' ? (
              <div className={isTheater ? 'flex-1 min-h-0 bg-white' : wide ? 'w-full h-[74dvh] min-h-[440px] bg-white' : (compactMode ? 'w-full h-[460px] bg-white' : (mobileFitHeight ? 'w-full h-[calc(100dvh-275px)] min-h-[420px] max-h-[600px] sm:h-[540px] sm:max-h-none xl:h-[580px] bg-white' : 'w-full h-[500px] sm:h-[540px] xl:h-[580px] bg-white'))}>
                <iframe
                  ref={iframeRef}
                  key={`${embeddedClassroomUrl}-${iframeReloadKey}`}
                  title={`OpenMAIC 核心互动课堂 - ${topic?.title || ''}`}
                  src={embeddedClassroomUrl}
                  allow="autoplay; microphone; clipboard-write; fullscreen"
                  className="w-full h-full border-0 bg-white block"
                />
              </div>
            ) : (
              <div className={`w-full px-6 flex flex-col items-center justify-center text-center bg-gradient-to-b from-[#17223b] via-[#131b30] to-[#0e1526] text-slate-100 ${isTheater ? 'flex-1 min-h-0 overflow-y-auto' : 'py-9'}`}>
                <div className="w-12 h-12 rounded-2xl bg-primary/25 border border-primary/40 flex items-center justify-center text-white mb-3.5 shadow-lg">
                  <span className="material-symbols-outlined text-[26px]">smart_display</span>
                </div>
                <h3 className="text-[16px] font-semibold tracking-tight">
                  {topic?.title || cardTitle} · {cardTitle}
                </h3>
                <p className="text-[12.5px] text-slate-300 max-w-md mt-2 leading-relaxed">
                  {cardDescription || (
                    <>
                      根据本节教材自动生成多角色语音讲解、动态板书与随堂互动，生成后<strong>直接嵌入核心课堂播放器</strong>。
                    </>
                  )}
                </p>

                {genError && (
                  <div className="mt-3 px-3.5 py-2 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[12px] max-w-lg">
                    {genError}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {resumableJobId && (
                    <button
                      type="button"
                      disabled={isStartingGen}
                      onClick={handleResumeGenerate}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12.5px] font-semibold shadow-md cursor-pointer transition-all disabled:opacity-50"
                      title="从 OpenMAIC 数据库检查点继续上一次暂停的任务，不重烧已完成幕次"
                    >
                      <span className="material-symbols-outlined text-[17px]">play_circle</span>
                      <span>{isStartingGen ? '正在恢复…' : '从断点继续'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isStartingGen}
                    onClick={handleStartGenerate}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold shadow-md cursor-pointer transition-all disabled:opacity-50 ${
                      resumableJobId
                        ? 'bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15'
                        : 'bg-primary hover:bg-primary-hover text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[17px]">auto_awesome</span>
                    <span>{isStartingGen ? '正在启动…' : (resumableJobId ? '从头重新生成' : '一键生成有声课堂')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadExistingStages}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15 text-[12px] font-medium cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">playlist_play</span>
                    <span>绑定已有课堂</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15 text-[12px] font-medium cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">upload_file</span>
                    <span>导入 .html</span>
                  </button>
                </div>

                {isPickerOpen && (
                  <div className="mt-4 w-full max-w-md rounded-xl bg-slate-900/95 border border-white/15 p-2.5 text-left shadow-xl max-h-44 overflow-y-auto">
                    {isLoadingStages ? (
                      <div className="text-[12px] text-slate-400 text-center py-3">正在读取 OpenMAIC 已有课堂…</div>
                    ) : existingStages.length === 0 ? (
                      <div className="text-[12px] text-slate-400 text-center py-3">
                        暂无已生成课堂，点上方「一键生成有声课堂」即可创建。
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {existingStages.map((st) => {
                          const stId = st?.id || st?.stageId;
                          return (
                            <button
                              key={stId}
                              type="button"
                              onClick={() => handleBindStage(st)}
                              className="w-full px-3 py-2 rounded-lg hover:bg-white/10 flex items-center justify-between gap-2 text-[12px] text-slate-100 cursor-pointer transition-colors"
                            >
                              <span className="truncate font-medium">{st?.name || st?.title || stId}</span>
                              <span className="text-[11px] font-mono text-blue-300 shrink-0">嵌入 →</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {serverStatus === 'offline' && (
                  <p className="mt-3 text-[11px] text-amber-300/90">
                    无法连接 OpenMAIC。请检查课堂服务{embedOrigin || "及本地代理"}，启动后重试。现有讲义仍可阅读。
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );

  // 始终在同一个 DOM 父节点内就地切换 fixed 全屏样式，绝不通过 Portal 搬移 <section>/<iframe>，
  // 从而彻底避免放大/缩小窗口时 iframe 被卸载重载、丢失当前幕次与语音播放进度！
  return cardNode;
}

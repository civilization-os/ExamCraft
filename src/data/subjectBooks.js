export const BOOK_COVER_THEMES = {
  indigo: {
    name: '深靛典藏',
    coverClass: 'from-[#283593] via-[#1e2973] to-[#141b4d]',
    spineClass: 'bg-[#121842]',
    accentText: 'text-amber-200',
    ribbonClass: 'bg-amber-400'
  },
  emerald: {
    name: '墨绿精装',
    coverClass: 'from-[#065f46] via-[#064e3b] to-[#022c22]',
    spineClass: 'bg-[#02241c]',
    accentText: 'text-emerald-200',
    ribbonClass: 'bg-amber-300'
  },
  crimson: {
    name: '绛红典籍',
    coverClass: 'from-[#9f1239] via-[#881337] to-[#4c0519]',
    spineClass: 'bg-[#3b0413]',
    accentText: 'text-rose-100',
    ribbonClass: 'bg-amber-300'
  },
  cyan: {
    name: '藏青工科',
    coverClass: 'from-[#0e7490] via-[#155e75] to-[#083344]',
    spineClass: 'bg-[#062633]',
    accentText: 'text-cyan-100',
    ribbonClass: 'bg-amber-400'
  },
  amber: {
    name: '棕金手账',
    coverClass: 'from-[#92400e] via-[#78350f] to-[#451a03]',
    spineClass: 'bg-[#361402]',
    accentText: 'text-amber-100',
    ribbonClass: 'bg-rose-400'
  },
  purple: {
    name: '紫檀专著',
    coverClass: 'from-[#6b21a8] via-[#581c87] to-[#3b0764]',
    spineClass: 'bg-[#2c054c]',
    accentText: 'text-purple-100',
    ribbonClass: 'bg-amber-300'
  }
};

export const DEFAULT_TEXTBOOK_BY_SUBJECT = {
  数学: '同济大学《高等数学（第八版）》 / 《工程数学·线性代数》',
  '408': '严蔚敏《数据结构（C语言版）》 / 汤小丹《计算机操作系统》 / 唐朔飞《计算机组成原理》',
  英语: '考研英语考纲标准语法与长难句分析体系',
  政治: '教育部统编《马克思主义基本原理》《中国近现代史纲要》',
  管理类联考: '管理类联考数学与逻辑标准考纲教材'
};

export function getThemeForSubject(subject) {
  switch (subject) {
    case '数学':
      return 'indigo';
    case '英语':
      return 'emerald';
    case '政治':
      return 'crimson';
    case '408':
      return 'cyan';
    case '管理类联考':
      return 'amber';
    default:
      return 'purple';
  }
}

export function getSuggestedTextbookForSubject(subject) {
  return DEFAULT_TEXTBOOK_BY_SUBJECT[subject] || `${subject || '本学科'}公认标准经典教材`;
}

function normalizePrerequisites(rawPrereq) {
  if (Array.isArray(rawPrereq)) {
    return rawPrereq.map((s) => String(s || '').trim()).filter(Boolean);
  }
  if (typeof rawPrereq === 'string' && rawPrereq.trim()) {
    return rawPrereq
      .split(/[、，,;；\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

// 旧版内置的示例科目书本 ID（Demo 数据已清理）。
// 仅用于把用户本地 localStorage 里残留的示例书本剔除干净。
export const LEGACY_DEMO_BOOK_IDS = [
  'book-math-calculus',
  'book-math-linalg',
  'book-408-ds',
  'book-408-os',
  'book-english-reading',
  'book-politics-core'
];

// 书架不再内置任何示例书本：所有书目都由用户新建或经 AI 生成。
export function normalizeCourseBook(book) {
  if (!book || typeof book !== 'object') return book;

  const chapters = Array.isArray(book.chapters) ? book.chapters : [];
  return {
    ...book,
    referenceTextbook: book.referenceTextbook || getSuggestedTextbookForSubject(book.subject),
    theme: book.theme || getThemeForSubject(book.subject),
    chapters: chapters.map((ch, idx) => {
      const existingTopics = Array.isArray(ch.topics) ? ch.topics : [];
      const chapterTags = Array.isArray(ch.tags)
        ? Array.from(new Set(ch.tags.map((t) => String(t || '').trim()).filter(Boolean)))
        : [];
      const normalizedTopics = existingTopics.length > 0
        ? existingTopics.map((topic, tIdx) => {
            const brief = String(topic.brief || '').trim();
            const definition = String(topic.definition || '').trim();
            const whyNeeded = String(topic.whyNeeded || '').trim();
            const prerequisites = normalizePrerequisites(topic.prerequisites);
            const rawMastery = String(topic.mastery || '').trim();
            const mastery = ['mastered', 'fuzzy', 'hard', 'none'].includes(rawMastery)
              ? rawMastery
              : topic.completed
                ? 'mastered'
                : 'none';
            return {
              ...topic,
              id: topic.id || `${ch.id || `ch-${idx}`}-t-${tIdx}`,
              title: topic.title || `${idx + 1}.${tIdx + 1} 核心概念`,
              brief,
              focusPoint: topic.focusPoint || '',
              commonPitfall: topic.commonPitfall || '',
              plainIntuition: topic.plainIntuition || '',
              labPreset: topic.labPreset || '',
              visualSpec: topic.visualSpec || null,
              definition,
              whyNeeded,
              prerequisites,
              derivationSteps: Array.isArray(topic.derivationSteps) && topic.derivationSteps.length > 0
                ? topic.derivationSteps
                : [],
              examMethods: Array.isArray(topic.examMethods) && topic.examMethods.length > 0
                ? topic.examMethods
                : [],
              workedExample: topic.workedExample || null,
              quickCheck: topic.quickCheck || null,
              keyPoints: topic.keyPoints || definition || brief,
              notes: typeof topic.notes === 'string' ? topic.notes : '',
              tutorHistory: Array.isArray(topic.tutorHistory) ? topic.tutorHistory : [],
              mastery,
              completed: mastery === 'mastered'
            };
          })
        : [
            {
              id: `${ch.id || `ch-${idx}`}-t-0`,
              title: `${idx + 1}.1 核心概念与定义梳理`,
              definition: ch.summary && ch.summary !== '待补充具体学习内容'
                ? ch.summary
                : '请梳理本章节核心概念的严谨定义与边界条件。',
              whyNeeded: '明确该概念产生的历史/工程/数学动机，理解为何不能只停留在前序方法。',
              prerequisites: ['前置基础概念'],
              notes: '',
              mastery: 'none',
              completed: false
            }
          ];

      return {
        id: ch.id || `ch-${idx}`,
        title: ch.title || `第 ${idx + 1} 章`,
        tags: chapterTags,
        summary: ch.summary || '按标准教材章节演进顺序理解概念定义、引入动机与前置依赖。',
        estimatedMinutes: Number(ch.estimatedMinutes) || 45,
        topics: normalizedTopics
      };
    })
  };
}

export function buildChaptersFromLines(linesText, baseId = Date.now()) {
  const lines = String(linesText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const safeLines = lines.length > 0
    ? lines
    : ['第一章 基础概念与理论起点', '第二章 核心方法与定律推导', '第三章 综合应用与体系深化'];

  return safeLines.map((line, idx) => ({
    id: `ch-${baseId}-${idx}`,
    title: line,
    summary: `参考标准教材逻辑围绕「${line}」按概念定义、引入动机与前置依赖逐节推进。`,
    estimatedMinutes: 45,
    topics: [
      {
        id: `topic-${baseId}-${idx}-0`,
        title: `${idx + 1}.1 核心概念与严格定义`,
        definition: `梳理「${line}」涉及的标准定义、适用条件与基本表达。`,
        whyNeeded: '明确引入该核心概念所解决的局限或本质矛盾。',
        prerequisites: ['本学科前序基础知识'],
        notes: '',
        completed: false
      }
    ]
  }));
}

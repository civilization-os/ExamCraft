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

const COURSE_BOOKS_STORAGE_KEY = 'examcraft_subject_books_v1';

export function normalizeCourseQuiz(quiz, fallbackMeta = {}) {
  if (!quiz || typeof quiz !== 'object') return null;
  const scope = ['topic', 'chapter', 'midterm', 'final'].includes(quiz.quizScope)
    ? quiz.quizScope
    : (fallbackMeta.quizScope || 'topic');
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  return {
    ...quiz,
    id: quiz.id || `book-quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    isCourseQuiz: true,
    quizScope: scope,
    quizMeta: {
      ...(fallbackMeta || {}),
      ...(quiz.quizMeta || {})
    },
    questions,
    questionCount: questions.length || Number(quiz.questionCount) || 0,
    totalScore: Number(quiz.totalScore) || questions.reduce((s, q) => s + (Number(q?.score) || 5), 0),
    duration: Number(quiz.duration) || (scope === 'final' ? 90 : scope === 'midterm' ? 60 : scope === 'chapter' ? 35 : 20),
    attemptCount: Number(quiz.attemptCount) || 0,
    lastScore: quiz.lastScore != null ? Number(quiz.lastScore) : null,
    lastAccuracy: quiz.lastAccuracy != null ? Number(quiz.lastAccuracy) : null,
    latestSubmissionId: quiz.latestSubmissionId || '',
    copiedToLibraryPaperId: quiz.copiedToLibraryPaperId || '',
    createdAt: Number(quiz.createdAt) || Date.now()
  };
}

function readStoredBooksRaw() {
  try {
    const raw = localStorage.getItem(COURSE_BOOKS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredBooksRaw(booksList) {
  try {
    localStorage.setItem(COURSE_BOOKS_STORAGE_KEY, JSON.stringify(booksList));
    window.dispatchEvent(new CustomEvent('examcraft-subject-books-updated', { detail: booksList }));
  } catch {}
}

function mapQuizzesInBook(book, mapper) {
  return {
    ...book,
    exams: (Array.isArray(book.exams) ? book.exams : []).map(mapper).filter(Boolean),
    chapters: (Array.isArray(book.chapters) ? book.chapters : []).map((ch) => ({
      ...ch,
      quizzes: (Array.isArray(ch.quizzes) ? ch.quizzes : []).map(mapper).filter(Boolean),
      topics: (Array.isArray(ch.topics) ? ch.topics : []).map((tp) => ({
        ...tp,
        quizzes: (Array.isArray(tp.quizzes) ? tp.quizzes : []).map(mapper).filter(Boolean)
      }))
    }))
  };
}

export function updateBookQuizPaperInStorage(updatedQuiz) {
  if (!updatedQuiz?.id) return;
  const list = readStoredBooksRaw();
  let changed = false;
  const next = list.map((book) => {
    const mapped = mapQuizzesInBook(book, (q) => {
      if (q.id === updatedQuiz.id) {
        changed = true;
        return normalizeCourseQuiz({ ...q, ...updatedQuiz }, q.quizMeta);
      }
      return q;
    });
    return mapped;
  });
  if (changed) writeStoredBooksRaw(next);
}

export function saveBookQuizResultInStorage({ paper, submission }) {
  if (!paper?.id || !submission) return;
  const list = readStoredBooksRaw();
  let changed = false;
  const next = list.map((book) =>
    mapQuizzesInBook(book, (q) => {
      if (q.id !== paper.id) return q;
      changed = true;
      return normalizeCourseQuiz(
        {
          ...q,
          lastScore: Number(submission.score) || 0,
          lastAccuracy: Number(submission.accuracy) || 0,
          attemptCount: (Number(q.attemptCount) || 0) + 1,
          latestSubmissionId: submission.id || q.latestSubmissionId || '',
          status: '已完成',
          lastSubmittedAt: Date.now()
        },
        q.quizMeta
      );
    })
  );
  if (changed) writeStoredBooksRaw(next);
}

export function markBookQuizCopiedInStorage({ quizId, libraryPaperId }) {
  if (!quizId || !libraryPaperId) return;
  const list = readStoredBooksRaw();
  let changed = false;
  const next = list.map((book) =>
    mapQuizzesInBook(book, (q) => {
      if (q.id !== quizId) return q;
      changed = true;
      return { ...q, copiedToLibraryPaperId: libraryPaperId };
    })
  );
  if (changed) writeStoredBooksRaw(next);
}

// 书架不再内置任何示例书本：所有书目都由用户新建或经 AI 生成。
export function normalizeCourseBook(book) {
  if (!book || typeof book !== 'object') return book;

  const chapters = Array.isArray(book.chapters) ? book.chapters : [];
  const bookExams = (Array.isArray(book.exams) ? book.exams : [])
    .map((qz) => normalizeCourseQuiz(qz, { bookId: book.id, bookTitle: book.title, subject: book.subject }))
    .filter(Boolean);
  return {
    ...book,
    referenceTextbook: book.referenceTextbook || getSuggestedTextbookForSubject(book.subject),
    theme: book.theme || getThemeForSubject(book.subject),
    exams: bookExams,
    chapters: chapters.map((ch, idx) => {
      const existingTopics = Array.isArray(ch.topics) ? ch.topics : [];
      const chapterTags = Array.isArray(ch.tags)
        ? Array.from(new Set(ch.tags.map((t) => String(t || '').trim()).filter(Boolean)))
        : [];
      const chapterQuizzes = (Array.isArray(ch.quizzes) ? ch.quizzes : [])
        .map((qz) =>
          normalizeCourseQuiz(qz, {
            bookId: book.id,
            bookTitle: book.title,
            subject: book.subject,
            chapterId: ch.id || `ch-${idx}`,
            chapterTitle: ch.title || `第 ${idx + 1} 章`,
            quizScope: 'chapter'
          })
        )
        .filter(Boolean);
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
              videoStudyGuide: topic.videoStudyGuide || '',
              memoryHook: topic.memoryHook || '',
              comparisonTable: topic.comparisonTable || null,
              videoAlignedClassroomId: topic.videoAlignedClassroomId || '',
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
              quizzes: (Array.isArray(topic.quizzes) ? topic.quizzes : [])
                .map((qz) =>
                  normalizeCourseQuiz(qz, {
                    bookId: book.id,
                    bookTitle: book.title,
                    subject: book.subject,
                    chapterId: ch.id || `ch-${idx}`,
                    chapterTitle: ch.title || `第 ${idx + 1} 章`,
                    topicId: topic.id || `${ch.id || `ch-${idx}`}-t-${tIdx}`,
                    topicTitle: topic.title || `${idx + 1}.${tIdx + 1} 核心概念`,
                    quizScope: 'topic'
                  })
                )
                .filter(Boolean),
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
        quizzes: chapterQuizzes,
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

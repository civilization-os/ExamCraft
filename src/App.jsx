import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import Header from './components/Header';
import { getActiveRoomByPath } from './config/navigation';
import { APP_VERSION } from './config/version';
const DashboardView = lazy(() => import('./views/DashboardView'));
const CoursesView = lazy(() => import('./views/CoursesView'));
const ExamGeneratorView = lazy(() => import('./views/ExamGeneratorView'));
const PaperLibraryView = lazy(() => import('./views/PaperLibraryView'));
const ExamRoomView = lazy(() => import('./views/ExamRoomView'));
const ExamResultReportView = lazy(() => import('./views/ExamResultReportView'));
const MistakeNotebookView = lazy(() => import('./views/MistakeNotebookView'));
const VocabularyFlashcardsView = lazy(() => import('./views/VocabularyFlashcardsView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const AdminConsoleView = lazy(() => import('./views/AdminConsoleView'));
const AuthView = lazy(() => import('./views/AuthView'));
import UserProfileModal from './components/UserProfileModal';
import GlobalToastHost from './components/GlobalToastHost';
import ErrorBoundary from './components/ErrorBoundary';
import { showAppToast } from './utils/toast';
import {
  getToken,
  clearToken,
  getStoredUser,
  apiGetCurrentUser,
  apiSyncUserData,
  apiSavePaper,
  apiDeletePaper,
  apiSaveSubmission,
  apiSaveNotebook,
  apiSaveSubjects,
  apiMigrateLocalData,
  apiSaveExamSession
} from './utils/auth';
import { deduplicateQuestions } from './utils/questionTypes';
import { inferPaperSubject } from './utils/paperSubject';
import { mergeAnswersSmartly } from './stores/useExamSessionStore';
import { startBlobSync, stopBlobSync } from './utils/blobSync';
import { DEFAULT_TEST_MATH_PAPER, DEFAULT_MOCK_PAPERS } from './data/mockPapers';
import {
  markBookQuizCopiedInStorage,
  saveBookQuizResultInStorage,
  updateBookQuizPaperInStorage
} from './data/subjectBooks';
import { removeLocalOpenMaicBindings } from './components/tactile/OpenMaicClassroomCard';

const isUncopiedCourseQuiz = (p) =>
  Boolean(p && !p.copiedFromCourseQuiz && (p.isCourseQuiz || p.sourceType === 'ai-drill' || String(p.id || '').startsWith('paper-drill-')));

const APP_PATHS = new Set(['dashboard', 'courses', 'exam-generator', 'paper-library', 'question-bank', 'vocabulary', 'settings', 'admin', 'exam-room', 'exam-result', 'login']);

function getPathFromLocation() {
  const hashPath = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  if (APP_PATHS.has(hashPath)) return hashPath;
  if (!getStoredUser() && localStorage.getItem('examcraft_guest_mode') !== 'true') {
    return 'login';
  }
  return 'dashboard';
}

function readStoredObject(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

function syncCloudExamSessions(examSessions, papersList = []) {
  if (!examSessions || typeof examSessions !== 'object') return;
  let papers = papersList;
  if (!Array.isArray(papers) || papers.length === 0) {
    try {
      const raw = localStorage.getItem('examcraft_papers');
      if (raw) papers = JSON.parse(raw);
    } catch {}
  }
  const paperMap = new Map();
  if (Array.isArray(papers)) {
    papers.forEach((p) => { if (p?.id) paperMap.set(String(p.id), p); });
  }

  Object.entries(examSessions).forEach(([paperId, session]) => {
    if (!session || !Array.isArray(session.answers)) return;
    try {
      const localAnswersRaw = localStorage.getItem(`examcraft_answers_${paperId}`);
      const localAnswers = localAnswersRaw ? JSON.parse(localAnswersRaw) : [];
      const localSessionRaw = localStorage.getItem(`examcraft_session_${paperId}`);
      const localSession = localSessionRaw ? JSON.parse(localSessionRaw) : {};
      const localTime = Number(localSession?.updatedAt) || 0;
      const cloudTime = Number(session.updatedAt) || 0;

      const matchedPaper = paperMap.get(String(paperId));
      const baseQuestions = Array.isArray(matchedPaper?.questions) && matchedPaper.questions.length > 0
        ? matchedPaper.questions
        : [];

      // 题级智能无损合并：以试卷原题为骨架对齐，绝不允许题干或选项丢失
      const { merged, shouldPushToCloud } = mergeAnswersSmartly(
        baseQuestions,
        localAnswers,
        session.answers,
        localTime,
        cloudTime
      );

      // 合并标记题号
      const localMarksRaw = localStorage.getItem(`examcraft_question_marks_${paperId}`);
      const localMarks = localMarksRaw ? JSON.parse(localMarksRaw) : [];
      const mergedMarks = Array.isArray(session.markedQuestionKeys) && session.markedQuestionKeys.length > 0
        ? Array.from(new Set([...(Array.isArray(localMarks) ? localMarks : []), ...session.markedQuestionKeys]))
        : (Array.isArray(localMarks) ? localMarks : []);

      // 单向封卷权威法则（Irreversible Seal Priority）：
      const isSealed = session.status === '已封卷' || localSession.status === '已封卷';
      const finalStatus = isSealed ? '已封卷' : (session.status || localSession.status || '考试中');
      const finalSealedAt = isSealed ? (session.sealedAt || localSession.sealedAt || new Date().toISOString()) : '';

      localStorage.setItem(`examcraft_answers_${paperId}`, JSON.stringify(merged));
      localStorage.setItem(`examcraft_question_marks_${paperId}`, JSON.stringify(mergedMarks));
      localStorage.setItem(`examcraft_session_${paperId}`, JSON.stringify({
        secondsLeft: typeof session.secondsLeft === 'number'
          ? (typeof localSession.secondsLeft === 'number' ? Math.min(localSession.secondsLeft, session.secondsLeft) : session.secondsLeft)
          : localSession.secondsLeft,
        currentQIndex: typeof session.currentQIndex === 'number' ? session.currentQIndex : (localSession.currentQIndex || 0),
        status: finalStatus,
        sealedAt: finalSealedAt,
        updatedAt: Math.max(cloudTime, localTime, Date.now())
      }));

      // 若处于封卷状态，联动更新本地 examcraft_papers 列表，确保大厅卡片与考场即时闭环
      if (isSealed) {
        try {
          const rawPapers = localStorage.getItem('examcraft_papers');
          if (rawPapers) {
            const list = JSON.parse(rawPapers);
            let changed = false;
            const updatedList = list.map((p) => {
              if (p.id === paperId && p.status !== '已封卷') {
                changed = true;
                return { ...p, status: '已封卷', sealedAt: finalSealedAt, secondsLeft: session.secondsLeft ?? p.secondsLeft };
              }
              return p;
            });
            if (changed) localStorage.setItem('examcraft_papers', JSON.stringify(updatedList));
          }
        } catch {}
      }

      // 如果本地作答更完整（例如电脑端刷新时拉取，发现本地答题卡更全），立即异步回推云端补全
      if (shouldPushToCloud && getToken()) {
        apiSaveExamSession({
          paperId,
          answers: merged,
          markedQuestionKeys: mergedMarks,
          secondsLeft: session.secondsLeft ?? localSession.secondsLeft,
          currentQIndex: session.currentQIndex ?? localSession.currentQIndex,
          status: finalStatus,
          sealedAt: finalSealedAt
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('Sync exam session failed for paper:', paperId, e);
    }
  });
}

// Helper to automatically purge legacy hardcoded mock items from user's localStorage
function purgeLegacyMockData() {
  const legacyPaperIds = new Set([
    'paper-math-2024a',
    'paper-ode-04',
    'paper-math-kaoyan-2023',
    'paper-linalg-matrix',
    'sample-math-2024a',
    'sample-kaoyan-2026',
    'sample-english-2026'
  ]);
  const legacySubIds = new Set(['sub-2024a-v1', 'sub-2024a-v2']);
  const legacyMistakeIds = new Set(['m-1', 'm-2', 'm-3']);

  try {
    const rawPapers = localStorage.getItem('examcraft_papers');
    if (rawPapers) {
      const parsed = JSON.parse(rawPapers);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((p) => !legacyPaperIds.has(p.id) && !isUncopiedCourseQuiz(p));
        localStorage.setItem('examcraft_papers', JSON.stringify(cleaned));
      }
    }
  } catch {}

  try {
    const rawSubs = localStorage.getItem('examcraft_submissions');
    if (rawSubs) {
      const parsed = JSON.parse(rawSubs);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((s) => !legacySubIds.has(s.id) && !legacyPaperIds.has(s.paperId));
        localStorage.setItem('examcraft_submissions', JSON.stringify(cleaned));
      }
    }
  } catch {}

  try {
    const rawNotebook = localStorage.getItem('examcraft_notebook_data');
    if (rawNotebook) {
      const parsed = JSON.parse(rawNotebook);
      if (parsed && Array.isArray(parsed.items)) {
        parsed.items = parsed.items.filter((i) => !legacyMistakeIds.has(i.id));
        localStorage.setItem('examcraft_notebook_data', JSON.stringify(parsed));
      }
    }
  } catch {}
}

purgeLegacyMockData();

export default function App() {
  const [currentPath, setCurrentPathState] = useState(getPathFromLocation);
  const [isReadingCourseBook, setIsReadingCourseBook] = useState(false);
  const [currentUser, setCurrentUser] = useState(getStoredUser);
  const [isGuestMode, setIsGuestMode] = useState(() => localStorage.getItem('examcraft_guest_mode') === 'true');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [migrationNotice, setMigrationNotice] = useState(null);
  const [isMigrating, setIsMigrating] = useState(false);

  useEffect(() => {
    const handleProfileUpdated = () => {
      setCurrentUser(getStoredUser());
    };
    window.addEventListener('examcraft-profile-updated', handleProfileUpdated);
    return () => window.removeEventListener('examcraft-profile-updated', handleProfileUpdated);
  }, []);

  const [papers, setPapers] = useState(() => {
    try {
      const raw = localStorage.getItem('examcraft_papers');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const filtered = parsed.filter((p) => !isUncopiedCourseQuiz(p));
          const hasMathMock = filtered.some((p) => p.id === DEFAULT_TEST_MATH_PAPER.id);
          const fullList = hasMathMock ? filtered : [DEFAULT_TEST_MATH_PAPER, ...filtered];
          return fullList.map((p) => {
            const clean = Array.isArray(p.questions) ? deduplicateQuestions(p.questions, p.title) : [];
            return {
              ...p,
              subject: p.subject || inferPaperSubject(p),
              questions: clean,
              questionCount: clean.length
            };
          });
        }
      }
    } catch {}
    try {
      localStorage.setItem('examcraft_papers', JSON.stringify(DEFAULT_MOCK_PAPERS));
    } catch {}
    return DEFAULT_MOCK_PAPERS;
  });
  const [activePaper, setActivePaper] = useState(() => {
    const stored = readStoredObject('examcraft_active_paper');
    const target = stored || DEFAULT_TEST_MATH_PAPER;
    const clean = Array.isArray(target.questions) ? deduplicateQuestions(target.questions, target.title) : [];
    return {
      ...target,
      subject: target.subject || inferPaperSubject(target),
      questions: clean,
      questionCount: clean.length
    };
  });
  const [questions, setQuestions] = useState(() => (activePaper?.questions || DEFAULT_TEST_MATH_PAPER.questions));
  const [activeSubmission, setActiveSubmission] = useState(() => readStoredObject('examcraft_active_submission'));

  // Initialize session and sync cloud data on load
  useEffect(() => {
    let isMounted = true;
    const initSession = async () => {
      const token = getToken();
      if (!token) return;
      try {
        const user = await apiGetCurrentUser();
        if (!isMounted) return;
        if (user) {
          setCurrentUser(user);
          startBlobSync();
          const cloudData = await apiSyncUserData();
          if (!isMounted) return;
          if (cloudData && Array.isArray(cloudData.papers)) {
            cloudData.papers
              .filter((p) => isUncopiedCourseQuiz(p))
              .forEach((p) => apiDeletePaper(p.id).catch(() => {}));
            const cleanPapers = cloudData.papers
              .filter((p) => !isUncopiedCourseQuiz(p))
              .map((p) => {
                const clean = Array.isArray(p.questions) ? deduplicateQuestions(p.questions, p.title) : [];
                return {
                  ...p,
                  subject: p.subject || inferPaperSubject(p),
                  questions: clean,
                  questionCount: clean.length
                };
              });
            setPapers(cleanPapers);
            localStorage.setItem('examcraft_papers', JSON.stringify(cleanPapers));
            if (Array.isArray(cloudData.submissions)) {
              localStorage.setItem('examcraft_submissions', JSON.stringify(cloudData.submissions));
            }
            if (cloudData.notebook) {
              localStorage.setItem('examcraft_notebook_data', JSON.stringify(cloudData.notebook));
            }
            if (Array.isArray(cloudData.subjects)) {
              localStorage.setItem('examcraft_custom_subjects', JSON.stringify(cloudData.subjects));
            }
            if (cloudData.examSessions) {
              syncCloudExamSessions(cloudData.examSessions, cleanPapers);
              if (activePaper?.id && cloudData.examSessions[activePaper.id]) {
                const activeSession = cloudData.examSessions[activePaper.id];
                if (activeSession.status === '已封卷') {
                  setActivePaper((prev) => (prev ? { ...prev, status: '已封卷', sealedAt: activeSession.sealedAt || prev.sealedAt } : null));
                }
              }
            }

            // Check if there are local unmigrated papers from guest sessions
            const serverPaperIds = new Set(cleanPapers.map((p) => p.id));
            const rawBackup = localStorage.getItem('examcraft_local_backup_papers');
            if (rawBackup) {
              const localBackup = JSON.parse(rawBackup);
              const unmigrated = (Array.isArray(localBackup) ? localBackup : []).filter((p) => !serverPaperIds.has(p.id));
              if (unmigrated.length > 0) {
                setMigrationNotice({ count: unmigrated.length });
              }
            }
          }
        } else {
          setCurrentUser(null);
        }
      } catch (err) {
        console.warn('[App] Session init warning:', err);
      }
    };

    initSession();

    // Listen for external updates (e.g. from notebook view or subject classification)
    const onNotebookUpdated = (e) => {
      if (currentUser && e.detail) {
        apiSaveNotebook(e.detail).catch(() => {});
      }
    };
    const onSubjectsUpdated = (e) => {
      if (currentUser && e.detail) {
        apiSaveSubjects(e.detail).catch(() => {});
      }
    };
    window.addEventListener('examcraft-notebook-updated', onNotebookUpdated);
    window.addEventListener('examcraft-subjects-updated', onSubjectsUpdated);

    return () => {
      isMounted = false;
      window.removeEventListener('examcraft-notebook-updated', onNotebookUpdated);
      window.removeEventListener('examcraft-subjects-updated', onSubjectsUpdated);
    };
  }, [currentUser?.id]);

  const setCurrentPath = useCallback((path) => {
    const nextPath = APP_PATHS.has(path) ? path : 'exam-generator';
    if (nextPath !== 'courses') {
      setIsReadingCourseBook(false);
    }
    const nextHash = `#/${nextPath}`;
    if (window.location.hash !== nextHash) window.history.pushState({ path: nextPath }, '', nextHash);
    setCurrentPathState(nextPath);
  }, []);

  useEffect(() => {
    const syncPath = () => setCurrentPathState(getPathFromLocation());
    window.addEventListener('popstate', syncPath);
    window.addEventListener('hashchange', syncPath);
    const locationPath = getPathFromLocation();
    if (window.location.hash !== `#/${locationPath}`) {
      window.history.replaceState({ path: locationPath }, '', `#/${locationPath}`);
    }
    return () => {
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener('hashchange', syncPath);
    };
  }, []);

  useEffect(() => {
    if (currentPath === 'exam-room' && (!activePaper || !Array.isArray(activePaper.questions))) {
      setCurrentPath('paper-library');
    }
    if (currentPath === 'exam-result' && !activeSubmission) {
      setCurrentPath('paper-library');
    }
  }, [currentPath, activePaper, activeSubmission, setCurrentPath]);

  useEffect(() => {
    try {
      if (activePaper) localStorage.setItem('examcraft_active_paper', JSON.stringify(activePaper));
      else localStorage.removeItem('examcraft_active_paper');
    } catch {}
  }, [activePaper]);

  useEffect(() => {
    try {
      if (activeSubmission) localStorage.setItem('examcraft_active_submission', JSON.stringify(activeSubmission));
      else localStorage.removeItem('examcraft_active_submission');
    } catch {}
  }, [activeSubmission]);

  const handleAuthSuccess = async (user) => {
    setCurrentUser(user);
    setIsGuestMode(false);
    localStorage.removeItem('examcraft_guest_mode');
    setCurrentPath('dashboard');
    startBlobSync();

    try {
      const cloudData = await apiSyncUserData();
      (Array.isArray(cloudData.papers) ? cloudData.papers : [])
        .filter((p) => isUncopiedCourseQuiz(p))
        .forEach((p) => apiDeletePaper(p.id).catch(() => {}));
      const cleanPapers = (Array.isArray(cloudData.papers) ? cloudData.papers : [])
        .filter((p) => !isUncopiedCourseQuiz(p))
        .map((p) => {
          const clean = Array.isArray(p.questions) ? deduplicateQuestions(p.questions, p.title) : [];
          return {
            ...p,
            subject: p.subject || inferPaperSubject(p),
            questions: clean,
            questionCount: clean.length
          };
        });
      setPapers(cleanPapers);
      localStorage.setItem('examcraft_papers', JSON.stringify(cleanPapers));
      if (Array.isArray(cloudData.submissions)) {
        localStorage.setItem('examcraft_submissions', JSON.stringify(cloudData.submissions));
      }
      if (cloudData.notebook) {
        localStorage.setItem('examcraft_notebook_data', JSON.stringify(cloudData.notebook));
      }
      if (Array.isArray(cloudData.subjects)) {
        localStorage.setItem('examcraft_custom_subjects', JSON.stringify(cloudData.subjects));
      }
      if (cloudData.examSessions) {
        syncCloudExamSessions(cloudData.examSessions, cleanPapers);
      }

      // Check for local backup papers to offer migration
      const serverPaperIds = new Set(cleanPapers.map((p) => p.id));
      const rawBackup = localStorage.getItem('examcraft_local_backup_papers') || localStorage.getItem('examcraft_papers');
      if (rawBackup) {
        const localBackup = JSON.parse(rawBackup);
        const unmigrated = (Array.isArray(localBackup) ? localBackup : []).filter((p) => !serverPaperIds.has(p.id));
        if (unmigrated.length > 0) {
          setMigrationNotice({ count: unmigrated.length });
        }
      }
    } catch (err) {
      console.warn('Sync after auth failed:', err);
    }
  };

  const handleGuestMode = () => {
    setIsGuestMode(true);
    localStorage.setItem('examcraft_guest_mode', 'true');
    setCurrentPath('dashboard');
  };

  const handleLogout = () => {
    stopBlobSync();
    clearToken();
    setCurrentUser(null);
    setIsGuestMode(false);
    try {
      const staticKeys = [
        'examcraft_guest_mode',
        'examcraft_papers',
        'examcraft_submissions',
        'examcraft_notebook_data',
        'examcraft_custom_subjects',
        'examcraft_active_paper',
        'examcraft_vocab_data',
        'examcraft_vocab_folders',
        'examcraft_study_stats',
        'examcraft_vocab_plan'
      ];
      staticKeys.forEach((k) => localStorage.removeItem(k));
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('examcraft_answers_') || key.startsWith('examcraft_session_'))) {
          localStorage.removeItem(key);
        }
      }
    } catch {}
    setPapers([]);
    setActivePaper(null);
    setActiveSubmission(null);
    setCurrentPath('login');
  };

  const handleMigrateLocal = async () => {
    if (!currentUser) return;
    setIsMigrating(true);
    try {
      const localPapers = JSON.parse(localStorage.getItem('examcraft_papers') || '[]');
      const localSubs = JSON.parse(localStorage.getItem('examcraft_submissions') || '[]');
      const localNotebook = JSON.parse(localStorage.getItem('examcraft_notebook_data') || '{"items":[]}');
      const localSubjects = JSON.parse(localStorage.getItem('examcraft_custom_subjects') || '[]');

      await apiMigrateLocalData({
        papers: localPapers,
        submissions: localSubs,
        notebook: localNotebook,
        subjects: localSubjects
      });

      localStorage.removeItem('examcraft_local_backup_papers');
      setMigrationNotice(null);

      const refreshed = await apiSyncUserData();
      if (refreshed && Array.isArray(refreshed.papers)) {
        const clean = refreshed.papers.map((p) => ({
          ...p,
          subject: p.subject || inferPaperSubject(p),
          questions: deduplicateQuestions(p.questions || [], p.title),
          questionCount: (p.questions || []).length
        }));
        setPapers(clean);
        localStorage.setItem('examcraft_papers', JSON.stringify(clean));
      }
      showAppToast({ type: 'success', title: '云端同步完成', message: '本地离线试卷与作答数据已合并到账号。' });
    } catch (err) {
      showAppToast({ type: 'error', title: '数据迁移失败', message: err.message || '请稍后重试' });
    } finally {
      setIsMigrating(false);
    }
  };

  const handleSavePaper = (paper, navigateToLibrary = false) => {
    if (!paper) return;
    if (isUncopiedCourseQuiz(paper)) {
      updateBookQuizPaperInStorage(paper);
      if (activePaper?.id === paper.id) {
        setActivePaper((prev) => (prev ? { ...prev, ...paper } : paper));
      }
      return;
    }
    const cleanQuestions = Array.isArray(paper.questions)
      ? deduplicateQuestions(paper.questions, paper.title)
      : [];
    const normalizedPaper = {
      ...paper,
      subject: paper.subject || inferPaperSubject(paper),
      questions: cleanQuestions,
      questionCount: cleanQuestions.length
    };
    setPapers((prev) => {
      const existsIndex = prev.findIndex((p) => p.id === normalizedPaper.id);
      let next;
      if (existsIndex >= 0) {
        next = [...prev];
        next[existsIndex] = normalizedPaper;
      } else {
        next = [normalizedPaper, ...prev];
      }
      try {
        localStorage.setItem('examcraft_papers', JSON.stringify(next));
        if (!currentUser) {
          localStorage.setItem('examcraft_local_backup_papers', JSON.stringify(next));
        }
      } catch {}
      return next;
    });

    if (currentUser) {
      apiSavePaper(normalizedPaper).catch((err) => console.warn('Cloud save error:', err));
    }

    if (navigateToLibrary) {
      setCurrentPath('paper-library');
    }
  };

  const handleDeletePaper = (paper, options = {}) => {
    if (!paper?.id) return;
    const deleteVideos = options.deleteVideos !== false;
    const nextPapers = papers.filter((item) => item.id !== paper.id);
    setPapers(nextPapers);
    try {
      localStorage.setItem('examcraft_papers', JSON.stringify(nextPapers));
      localStorage.removeItem(`examcraft_answers_${paper.id}`);
      localStorage.removeItem(`examcraft_question_marks_${paper.id}`);
      (paper.questions || []).forEach((question, index) => {
        const key = question?.id || `q_${question?.num || index}`;
        const textKey = `examcraft_scratchpad_${paper.id}_${key}`;
        const canvasKey = `examcraft_scratchpad_canvas_${paper.id}_${key}`;
        [textKey, canvasKey, `${canvasKey}_elements`, `${canvasKey}_recovery`].forEach((storageKey) => {
          localStorage.removeItem(storageKey);
        });
      });
    } catch {}

    const isLinkedSubmission = (submission) =>
      submission.paperId === paper.id || (!submission.paperId && submission.paperTitle === paper.title);
    let submissionIds = [];
    try {
      const rawSubmissions = localStorage.getItem('examcraft_submissions');
      if (rawSubmissions) {
        const savedSubmissions = JSON.parse(rawSubmissions);
        if (Array.isArray(savedSubmissions)) {
          submissionIds = savedSubmissions
            .filter((item) => isLinkedSubmission(item) && item?.id)
            .map((item) => String(item.id));
          localStorage.setItem('examcraft_submissions', JSON.stringify(savedSubmissions.filter((item) => !isLinkedSubmission(item))));
        }
      }
    } catch {}

    if (deleteVideos) {
      const topicKeys = [
        `paper-review::${paper.id}`,
        ...submissionIds.map((sid) => `paper-review::sub-${sid}`)
      ];
      removeLocalOpenMaicBindings({ topicKeys });
    }

    if (currentUser) {
      apiDeletePaper(paper.id, { deleteVideos, submissionIds })
        .then((res) => {
          const cleanup = res?.videoCleanup;
          if (cleanup?.failedStageIds?.length > 0) {
            showAppToast({
              type: 'warning',
              title: '试卷已删，部分远端视频待清理',
              message: `${cleanup.failedStageIds.length} 个 OpenMAIC 课堂暂未响应（请确认服务在线）。`
            });
          } else if (cleanup?.deletedStageIds?.length > 0) {
            showAppToast({
              type: 'info',
              title: `已级联删除 ${cleanup.deletedStageIds.length} 个整卷讲评视频`,
              message: '错题本共享的单题精讲视频已保留。'
            });
          }
        })
        .catch((err) => console.warn('Cloud delete error:', err));
    }

    if (activePaper?.id === paper.id) {
      setActivePaper(null);
      setQuestions([]);
      try { localStorage.removeItem(`examcraft_active_paper`); } catch {}
    }
    if (activeSubmission && isLinkedSubmission(activeSubmission)) setActiveSubmission(null);
  };

  const handleStartExam = (paper) => {
    if (!paper) {
      setCurrentPath('exam-generator');
      return;
    }
    const cleanQuestions = Array.isArray(paper.questions)
      ? deduplicateQuestions(paper.questions, paper.title)
      : [];
    const isBookQuiz = Boolean(paper.isCourseQuiz || paper.sourceType === 'ai-drill');
    const updatedPaper = {
      ...paper,
      isCourseQuiz: isBookQuiz,
      questions: cleanQuestions,
      questionCount: cleanQuestions.length,
      status: paper.status === '已封卷' ? '已封卷' : '考试中'
    };
    setActivePaper(updatedPaper);
    if (isBookQuiz) {
      updateBookQuizPaperInStorage(updatedPaper);
    } else {
      handleSavePaper(updatedPaper, false);
    }
    setQuestions(cleanQuestions);
    setCurrentPath('exam-room');
  };

  const handleSubmitExam = (submission) => {
    const isBookQuiz = Boolean(activePaper?.isCourseQuiz || activePaper?.sourceType === 'ai-drill');
    const enrichedSubmission = submission
      ? {
          ...submission,
          isCourseQuiz: isBookQuiz,
          quizScope: activePaper?.quizScope || submission.quizScope || '',
          quizMeta: activePaper?.quizMeta || submission.quizMeta || null
        }
      : submission;
    setActiveSubmission(enrichedSubmission);
    if (isBookQuiz && activePaper && enrichedSubmission) {
      saveBookQuizResultInStorage({ paper: activePaper, submission: enrichedSubmission });
    }
    if (currentUser && enrichedSubmission) {
      apiSaveSubmission(enrichedSubmission).catch((err) => console.warn('Cloud submission sync failed:', err));
    }
    setCurrentPath('exam-result');
  };

  const handleCopyCourseQuizToLibrary = (quizPaper) => {
    const targetQuiz = quizPaper || activePaper;
    if (!targetQuiz) return null;
    if (targetQuiz.copiedToLibraryPaperId && papers.some((p) => p.id === targetQuiz.copiedToLibraryPaperId)) {
      showAppToast({
        type: 'info',
        title: '试卷库已存在副本',
        message: `《${targetQuiz.title}》已拷贝在标准试卷库中。`
      });
      return targetQuiz.copiedToLibraryPaperId;
    }
    const copyId = `paper-copy-${Date.now()}`;
    const cleanQuestions = Array.isArray(targetQuiz.questions)
      ? deduplicateQuestions(targetQuiz.questions, targetQuiz.title)
      : [];
    const libraryCopy = {
      ...targetQuiz,
      id: copyId,
      isCourseQuiz: false,
      copiedFromCourseQuiz: true,
      source: targetQuiz.quizMeta?.bookTitle
        ? `课本迁移 · 《${targetQuiz.quizMeta.bookTitle}》`
        : (targetQuiz.source || '自习室随书测验'),
      sourceType: 'course-copy',
      date: '刚刚',
      status: '未作答',
      questions: cleanQuestions,
      questionCount: cleanQuestions.length
    };
    delete libraryCopy.latestSubmissionId;
    delete libraryCopy.copiedToLibraryPaperId;
    handleSavePaper(libraryCopy, false);
    markBookQuizCopiedInStorage({ quizId: targetQuiz.id, libraryPaperId: copyId });
    if (activePaper?.id === targetQuiz.id) {
      setActivePaper((prev) => (prev ? { ...prev, copiedToLibraryPaperId: copyId } : prev));
    }
    showAppToast({
      type: 'success',
      title: '已复制到标准试卷库',
      message: `《${libraryCopy.title}》已独立保存至「档案室 · 试卷库」。`
    });
    return copyId;
  };

  const handleViewSubmissionById = (submissionId) => {
    if (!submissionId) return;
    try {
      const raw = localStorage.getItem('examcraft_submissions');
      const list = raw ? JSON.parse(raw) : [];
      const found = Array.isArray(list) ? list.find((s) => s.id === submissionId) : null;
      if (found) {
        handleViewSubmission(found);
        return;
      }
    } catch {}
    showAppToast({ type: 'info', title: '未找到历史作答报告', message: '你可以重新作答一次以生成最新诊断报告。' });
  };

  const handleViewSubmission = (submission) => {
    setActiveSubmission(submission);
    // Also sync activePaper if found
    const matchPaper = papers.find(p => p.id === submission.paperId || p.title === submission.paperTitle);
    if (matchPaper) setActivePaper(matchPaper);
    setCurrentPath('exam-result');
  };

  const handleUpdateSubmission = (updatedSubmission) => {
    setActiveSubmission(updatedSubmission);
    try {
      const raw = localStorage.getItem('examcraft_submissions');
      const submissions = raw ? JSON.parse(raw) : [];
      const exists = submissions.some((item) => item.id === updatedSubmission.id);
      const nextList = exists
        ? submissions.map((item) => (item.id === updatedSubmission.id ? updatedSubmission : item))
        : [updatedSubmission, ...submissions];
      localStorage.setItem('examcraft_submissions', JSON.stringify(nextList));
    } catch (error) {
      console.warn('Could not update saved submission:', error);
    }
    if (getToken()) {
      apiSaveSubmission(updatedSubmission).catch((err) => {
        console.warn('Could not sync updated submission to cloud:', err?.message || err);
      });
    }
  };

  const handleStartExamWithMistakes = (collectionTitle, sourceItems = []) => {
    const examQuestions = sourceItems.map((item, index) => ({
      id: `review-${item.id || Date.now()}-${index}`,
      num: index + 1,
      type: item.type || '解答题',
      score: Number(item.score) || 5,
      prompt: item.fullPrompt || item.title || `复练题 ${index + 1}`,
      mathExpression: item.formula || '',
      options: Array.isArray(item.options) ? item.options : [],
      standardAnswer: item.standardAnswer || '',
      analysis: item.analysis || item.aiInsight || ''
    }));
    if (!examQuestions.length) return;
    const totalScore = examQuestions.reduce((sum, q) => sum + q.score, 0);
    const mistakePaper = {
      id: 'mistake-exam-' + Date.now(),
      title: `《${collectionTitle} · 错题专项靶向重练卷》`,
      source: '错题本复练',
      sourceType: 'custom',
      date: '刚刚',
      questionCount: examQuestions.length,
      totalScore,
      duration: Math.max(10, examQuestions.length * 5),
      difficulty: 5,
      tags: ['#错题复练', '#标准答案核对'],
      status: '未作答'
    };
    setActivePaper(mistakePaper);
    setQuestions(examQuestions);
    setCurrentPath('exam-room');
  };

  const isFullScreenMode = currentPath === 'exam-room' || currentPath === 'exam-result' || currentPath === 'login';

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [currentPath]);

  return (
    <MotionConfig reducedMotion="user">
      <GlobalToastHost />
      <div className="min-h-dvh bg-background text-on-surface flex flex-col font-sans selection:bg-primary-fixed selection:text-primary">
      <a
        href="#main-content"
        className="skip-link"
      >
        跳到主内容
      </a>
      {/* Top Header - hidden during full focus exam room, result review, or login page */}
      {!isFullScreenMode && (
        <Header
          currentPath={currentPath}
          setCurrentPath={setCurrentPath}
          onOpenExam={() => handleStartExam(activePaper || papers[0])}
          currentUser={currentUser}
          onOpenAuth={() => setCurrentPath('login')}
          onLogout={handleLogout}
          onTriggerMigrate={handleMigrateLocal}
          onOpenProfile={() => setIsProfileModalOpen(true)}
        />
      )}

      {/* 个人中心与头像选择档案模态框 */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        currentUser={currentUser}
        onUserUpdated={(updated) => {
          if (updated) setCurrentUser(updated);
          else setCurrentUser(getStoredUser());
        }}
      />

      {/* Cloud Migration Notification Banner */}
      {!isFullScreenMode && migrationNotice && (
        <div className="bg-primary-container/20 border-b border-primary/20 px-4 py-2.5 text-xs flex items-center justify-between text-on-surface mt-14 animate-fade-in">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-primary">cloud_upload</span>
            <span>
              检测到本地浏览器有 <strong>{migrationNotice.count}</strong> 套离线试卷尚未同步到云端账号。
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isMigrating}
              onClick={handleMigrateLocal}
              className="px-3 py-1 rounded-lg bg-primary text-on-primary font-semibold hover:bg-primary-hover transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1 shadow-xs"
            >
              {isMigrating && <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>}
              <span>{isMigrating ? '正在同步...' : '立即同步到云端'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMigrationNotice(null)}
              className="text-on-surface-variant hover:text-on-surface p-1 rounded hover:bg-surface-container transition-colors cursor-pointer"
              title="稍后提醒"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Container */}
      <main id="main-content" tabIndex={-1} className={`flex-1 flex flex-col focus:outline-none ${!isFullScreenMode ? (migrationNotice ? 'pb-16 lg:pb-0' : 'pt-14 pb-16 lg:pb-0') : ''}`}>
        {/* Secondary Room Capsule Sub-Navigation Bar (自习室 / 档案室) — 阅读单本教材时隐去以免顶栏双层套娃 */}
        {!isFullScreenMode && !(currentPath === 'courses' && isReadingCourseBook) && (() => {
          const activeRoom = getActiveRoomByPath(currentPath);
          if (!activeRoom || activeRoom.subItems.length === 0) return null;
          return (
            <div className="w-full border-b border-outline-variant/25 bg-surface-container-lowest/75 backdrop-blur-xs">
              <div className="max-w-[1440px] mx-auto px-3 sm:px-margin-desktop py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                  <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">{activeRoom.icon}</span>
                  <span className="font-semibold text-on-surface">{activeRoom.label}</span>
                  <span className="hidden sm:inline text-outline-variant">/</span>
                  <span className="hidden sm:inline font-mono text-[11px]">{activeRoom.subtitle}</span>
                </div>
                <nav aria-label={`${activeRoom.label}子导航`} className="flex items-center gap-1 bg-surface-container-low p-1 rounded-full border border-outline-variant/25">
                  {activeRoom.subItems.map((sub) => {
                    const isSubActive = currentPath === sub.path;
                    return (
                      <button
                        key={sub.path}
                        type="button"
                        onClick={() => setCurrentPath(sub.path)}
                        aria-current={isSubActive ? 'page' : undefined}
                        className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                          isSubActive ? 'text-primary font-semibold' : 'text-on-surface-variant hover:text-on-surface hover:bg-on-surface/[0.05]'
                        }`}
                        title={sub.desc}
                      >
                        {isSubActive && (
                          <motion.div
                            layoutId={`activeSubRoomTab-${activeRoom.key}`}
                            className="absolute inset-0 bg-surface-container-lowest rounded-full shadow-xs border border-primary/20"
                            transition={{ type: 'spring', bounce: 0.14, duration: 0.28 }}
                          />
                        )}
                        <span className={`relative z-10 material-symbols-outlined text-[16px] ${isSubActive ? 'material-symbols-fill' : ''}`} aria-hidden="true">{sub.icon}</span>
                        <span className="relative z-10">{sub.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>
          );
        })()}
        <ErrorBoundary key={currentPath} onResetHome={() => setCurrentPath('dashboard')}>
        <Suspense
          fallback={
            <div className="flex min-h-[50vh] items-center justify-center">
              <div className="flex items-center gap-2.5 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest px-5 py-3 text-sm font-medium text-on-surface-variant shadow-xs">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span>页面加载中...</span>
              </div>
            </div>
          }
        >
        {currentPath === 'login' && (
          <AuthView
            onSuccess={handleAuthSuccess}
            onGuest={handleGuestMode}
            onBack={() => setCurrentPath('dashboard')}
            allowBack={Boolean(currentUser || isGuestMode)}
          />
        )}

        {currentPath === 'dashboard' && (
          <DashboardView
            papers={papers}
            currentUser={currentUser}
            onNavigate={setCurrentPath}
            onStartExam={handleStartExam}
          />
        )}

        {currentPath === 'courses' && (
          <CoursesView
            onBookActiveChange={setIsReadingCourseBook}
            onStartExam={handleStartExam}
            onCopyQuizToLibrary={handleCopyCourseQuizToLibrary}
            onViewSubmissionById={handleViewSubmissionById}
          />
        )}

        {currentPath === 'exam-generator' && (
          <ExamGeneratorView
            papers={papers}
            onStartExam={handleStartExam}
            onSavePaper={handleSavePaper}
            onNavigate={setCurrentPath}
          />
        )}

        {currentPath === 'paper-library' && (
          <PaperLibraryView
            papers={papers}
            onSavePaper={handleSavePaper}
            onStartExam={handleStartExam}
            onDeletePaper={handleDeletePaper}
            onNavigate={setCurrentPath}
            onViewSubmission={handleViewSubmission}
          />
        )}

        {currentPath === 'question-bank' && (
          <MistakeNotebookView
            onStartExamWithMistakes={handleStartExamWithMistakes}
          />
        )}

        {currentPath === 'vocabulary' && (
          <VocabularyFlashcardsView
            onNavigate={setCurrentPath}
          />
        )}

        {currentPath === 'settings' && (
          <SettingsView
            currentUser={currentUser}
            onNavigate={setCurrentPath}
            onOpenAuth={() => setCurrentPath('login')}
          />
        )}

        {currentPath === 'admin' && (
          <AdminConsoleView
            currentUser={currentUser}
            onNavigate={setCurrentPath}
            onOpenAuth={() => setCurrentPath('login')}
          />
        )}

        {currentPath === 'exam-room' && (
          <ExamRoomView
            activePaper={activePaper}
            questions={questions}
            onExit={() => setCurrentPath(activePaper?.isCourseQuiz ? 'courses' : 'paper-library')}
            onGoToGenerator={() => setCurrentPath('exam-generator')}
            onOpenMistakes={() => setCurrentPath('question-bank')}
            onSubmitExam={handleSubmitExam}
            onUpdatePaper={handleSavePaper}
          />
        )}

        {currentPath === 'exam-result' && (
          <ExamResultReportView
            submission={activeSubmission}
            onUpdateSubmission={handleUpdateSubmission}
            onBackToLibrary={() => setCurrentPath(activeSubmission?.isCourseQuiz || activePaper?.isCourseQuiz ? 'courses' : 'paper-library')}
            onCopyToLibrary={(activeSubmission?.isCourseQuiz || activePaper?.isCourseQuiz) ? () => handleCopyCourseQuizToLibrary(activePaper) : null}
            alreadyCopiedToLibrary={Boolean(activePaper?.copiedToLibraryPaperId)}
            onRetakeExam={() => {
              if (activePaper) handleStartExam(activePaper);
              else setCurrentPath('paper-library');
            }}
            onOpenNotebook={() => setCurrentPath('question-bank')}
            onOpenVocabulary={() => setCurrentPath('vocabulary')}
          />
        )}
        </Suspense>
        </ErrorBoundary>
      </main>

      {!isFullScreenMode && !isReadingCourseBook && (
        <footer className="mt-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 lg:pb-6 border-t border-outline-variant/25 text-center">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-on-surface-variant/75 leading-relaxed">
            <span className="font-mono">ExamCraft AI {APP_VERSION}</span>
            <span className="opacity-40" aria-hidden="true">·</span>
            <a
              href="https://github.com/civilization-os/ExamCraft/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
              className="hover:text-primary transition-colors underline decoration-transparent hover:decoration-primary/40 underline-offset-2"
            >
              MIT License
            </a>
            <span className="opacity-40" aria-hidden="true">·</span>
            <span>
              互动视频课堂集成自{' '}
              <a
                href="https://github.com/THU-MAIC/OpenMAIC"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-on-surface-variant hover:text-primary transition-colors underline decoration-outline-variant/50 hover:decoration-primary/60 underline-offset-2"
              >
                THU-MAIC / OpenMAIC
              </a>
              （MIT），<span className="whitespace-nowrap">诚挚致谢开源社区</span>
            </span>
          </div>
        </footer>
      )}

      {!isFullScreenMode && (
        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-outline-variant/35 bg-surface-container-lowest/96 px-1.5 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] m3-surface-2 backdrop-blur-md lg:hidden" aria-label="移动端主导航">
          {[
            { path: 'dashboard', activePaths: ['dashboard'], label: '书桌', icon: 'desk' },
            { path: 'courses', activePaths: ['courses', 'vocabulary', 'question-bank'], label: '自习室', icon: 'menu_book' },
            { path: 'paper-library', activePaths: ['paper-library', 'exam-generator'], label: '档案室', icon: 'shelves' },
            { path: 'exam-room', activePaths: ['exam-room', 'exam-result'], label: '考场', icon: 'edit_document', isExam: true },
            { path: 'settings', activePaths: ['settings', 'admin'], label: '设置', icon: 'tune' }
          ].map((item) => {
            const active = item.activePaths.includes(currentPath);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => (item.isExam ? handleStartExam(activePaper || papers[0]) : setCurrentPath(item.path))}
                aria-current={active ? 'page' : undefined}
                className={`group flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium transition-colors cursor-pointer ${active ? 'text-primary font-semibold' : 'text-on-surface-variant hover:text-on-surface'}`}
              >
                <span className={`relative flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active ? '' : 'group-hover:bg-on-surface/[0.06]'}`}>
                  {active && (
                    <motion.span
                      layoutId="activeMobileNavPill"
                      className="absolute inset-0 rounded-full bg-primary/[0.14]"
                      transition={{ type: 'spring', bounce: 0.14, duration: 0.28 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className={`relative z-10 material-symbols-outlined text-[20px] ${active ? 'material-symbols-fill' : ''}`} aria-hidden="true">{item.icon}</span>
                </span>
                <span className="leading-none">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
    </MotionConfig>
  );
}


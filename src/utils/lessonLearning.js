export const sections = {
  导读: [
    'focusPoint',
    'commonPitfall',
    'memoryHook',
    'whyNeeded',
    'plainIntuition',
    'prerequisites',
    'videoStudyGuide',
  ],
  定义: ['definition', 'comparisonTable'],
  推导: ['derivationSteps', 'extension', 'visualSpec'],
  例题: ['examMethods', 'workedExample'],
  练习: ['quickCheck', 'practice'],
};
export const fields = Object.values(sections).flat();
export function lessonPlan(title, subject = '') {
  const rules = [
    [/定理|证明|判别法/, '定理', '列全假设、结论，逐步证明并给出缺少条件时的反例'],
    [/概念|定义|性质/, '概念', '先给正例和反例，再给必要条件、充分条件和边界'],
    [/计算|积分|求导|行列式|消元|求解/, '计算', '给出适用条件、步骤、验算和另一种解法'],
    [/算法|排序|查找|遍历|数据结构/, '算法', '手工跟踪输入、状态和输出，给出不变量与时间空间复杂度'],
    [/词汇|单词|历史|政治|背诵/, '记忆', '按线索分组，辨析近义项并设计间隔回忆任务'],
    [/原理|机制|操作系统|网络|组成原理/, '原理', '按触发、状态变化、结果展开，解释失效情形'],
  ];
  const pick = (text) => rules.find(([re]) => re.test(String(text).replace(/计算机/g, '')));
  const [, kind, guide] = pick(title) || pick(subject) || rules[1];
  return { kind, guide };
}
export function snapshot(topic) {
  return Object.fromEntries(
    [...fields, 'videoAlignedClassroomId'].map((key) => [
      key,
      topic[key] ?? (key === 'videoAlignedClassroomId' ? '' : null),
    ]),
  );
}
export function revise(topic, draft, scope, at = Date.now()) {
  const local = Object.hasOwn(sections, scope);
  const changes = Object.fromEntries(
    (local ? sections[scope] : fields).filter((k) => draft[k] !== undefined).map((k) => [k, draft[k]]),
  );
  if (!local) changes.videoAlignedClassroomId = draft.videoAlignedClassroomId || '';
  return {
    ...changes,
    lessonVersions: [{ at, scope, data: snapshot(topic) }, ...(topic.lessonVersions || [])].slice(0, 3),
  };
}
export function validCheck(q) {
  return (
    typeof q?.question === 'string' &&
    !!q.question.trim() &&
    Array.isArray(q.options) &&
    q.options.length >= 2 &&
    q.options.every((x) => typeof x === 'string' && x.trim()) &&
    new Set(q.options.map((x) => x.trim())).size === q.options.length &&
    Number.isInteger(q.answerIndex) &&
    q.answerIndex >= 0 &&
    q.answerIndex < q.options.length
  );
}
export function addResult(topic, result) {
  const history = topic.studyResults || [];
  if (
    !Number.isFinite(result.score) ||
    result.score < 0 ||
    result.score > 100 ||
    (result.id && history.some((x) => x.id === result.id))
  )
    return {};
  return { studyResults: [{ at: Date.now(), ...result }, ...history].slice(0, 30) };
}
export function quizAttemptPatch(quiz, submission, now = Date.now()) {
  const id = submission.id || '';
  const score = Number(submission.accuracy) || 0;
  const previous =
    quiz.attemptHistory ||
    (quiz.lastAccuracy != null && quiz.attemptCount > 0
      ? [
          {
            id: quiz.latestSubmissionId,
            score: quiz.lastAccuracy,
            at: quiz.lastSubmittedAt || quiz.createdAt,
          },
        ]
      : []);
  const duplicate = id && previous.some((r) => r.id === id);
  const history = [{ id, score, at: now }, ...previous.filter((r) => !id || r.id !== id)].slice(0, 30);
  return {
    attemptHistory: history,
    attemptCount: (Number(quiz.attemptCount) || 0) + (duplicate ? 0 : 1),
    lastAccuracy: score,
    lastSubmittedAt: now,
    latestSubmissionId: id,
  };
}
export function results(topic) {
  return [
    ...(topic.studyResults || []),
    ...(topic.quizzes || [])
      .filter((q) => q.lastAccuracy != null && q.attemptCount > 0)
      .flatMap((q) =>
        (q.attemptHistory?.length
          ? q.attemptHistory
          : [{ score: q.lastAccuracy, at: q.lastSubmittedAt || q.createdAt }]
        ).map((r) => ({
          ...r,
          source: q.quizMeta?.quizScope === 'chapter' ? '章测' : '节测',
          label: q.title,
        })),
      ),
  ].sort((a, b) => b.at - a.at);
}
export function learningPath(chapters) {
  return chapters
    .flatMap((ch, c) => {
      const exam = results(ch)[0];
      return ch.topics.map((t, i) => {
        const latest = results(t)[0];
        const due = Date.now() - (latest?.at || 0) > 7 * 86400000;
        const [rank, reason] =
          latest?.score < 70
            ? [0, latest.source + ' ' + latest.score + '% · 复盘错因']
            : t.mastery === 'hard'
              ? [1, '标为困难 · 回看推导']
              : t.mastery === 'fuzzy'
                ? [2, '记忆模糊 · 再做例题']
                : exam?.score < 70 && !latest && !t.completed
                  ? [3, '章测 ' + exam.score + '% · 排查薄弱点']
                  : !latest && !t.completed
                    ? [4, '尚未检测 · 做一道自测']
                    : latest && due
                      ? [4, '已超过一周 · 做一次回忆练习']
                      : !t.completed
                        ? [5, '已练习 · 确认掌握程度']
                        : [6, '已掌握 · 巩固回顾'];
        return { c, i, title: t.title, reason, rank, at: latest?.at || 0 };
      });
    })
    .sort((a, b) => a.rank - b.rank || a.at - b.at);
}

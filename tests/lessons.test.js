import { quizAttemptPatch } from '../src/utils/lessonLearning.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCourseBook } from '../src/data/subjectBooks.js';
import {
  addResult,
  lessonPlan,
  learningPath,
  results,
  revise,
  snapshot,
  validCheck,
} from '../src/utils/lessonLearning.js';
import { validateLesson } from '../lesson-validation.js';

const question = (question) => ({
  question,
  options: ['1', '2'],
  answerIndex: 1,
  explanation: '计算得 2',
});
const quiz = { quickCheck: question('自测'), practice: ['基础', '应用', '挑战'].map(question) };
test('按学科和知识点选择讲法', () => {
  const cases = ['函数概念', '中值定理', '定积分', '排序', '操作系统', '政治'];
  assert.deepEqual(
    cases.map((t) => lessonPlan(t).kind),
    ['概念', '定理', '计算', '算法', '原理', '记忆'],
  );
  assert.equal(lessonPlan('分组交换', '计算机网络').kind, '原理');
  assert.equal(lessonPlan('中值定理', '计算机').kind, '定理');
});
test('局部重写限制字段并校验公式', () => {
  const definition = '$x^2$ 与 $$\\frac{1}{x}$$';
  assert.deepEqual(validateLesson({ definition, notes: '禁止覆盖', comparisonTable: null }, '定义'), {
    definition,
    comparisonTable: null,
  });
  for (const invalid of ['$x', '$$x$', '$\\frac{1}{$', '$\\badcommand$'])
    assert.throws(() => validateLesson({ definition: invalid }, '定义'));
});
test('不擅自修正越界、空选项和重复选项', () => {
  for (const answerIndex of [null, undefined, -1, 2, 0.5, '1'])
    assert.equal(validCheck({ ...quiz.quickCheck, answerIndex }), false);
  for (const options of [['a', ' a'], ['', 'b'], ['a']])
    assert.equal(validCheck({ ...quiz.quickCheck, options }), false);
});
test('分层练习要有三个不同的问题和解析', () => {
  assert.deepEqual(validateLesson(quiz, '练习'), quiz);
  for (const practice of [[], quiz.practice.slice(1), [...quiz.practice.slice(1), quiz.quickCheck]])
    assert.throws(() => validateLesson({ ...quiz, practice }, '练习'));
});
test('版本回退不覆盖笔记、掌握度与练习历史', () => {
  const t = {
    id: 'one',
    title: '函数',
    definition: '原定义',
    notes: '原笔记',
    mastery: 'hard',
    ...quiz,
  };
  const next = {
    ...t,
    ...revise(t, { definition: '新定义', notes: '错误', quickCheck: null }, '定义', 1),
  };
  assert.equal(next.notes, t.notes);
  assert.equal(next.quickCheck, t.quickCheck);
  const saved = { ...next, notes: '新笔记', ...addResult(next, { score: 80 }) };
  const restored = { ...saved, ...revise(saved, next.lessonVersions[0].data, '整节', 2) };
  assert.deepEqual(snapshot(restored), snapshot(t));
  assert.equal(restored.notes, '新笔记');
  assert.equal(restored.studyResults.length, 1);
  assert.equal(restored.mastery, t.mastery);
  assert.equal(restored.lessonVersions[0].data.definition, '新定义');
});
test('书架保存后保留标记、批注、历史快照和练习记录，限制历史长度', () => {
  let topic = { id: 't', title: '概念', clips: [{ text: '批注' }] };
  for (let i = 0; i < 40; i++)
    topic = {
      ...topic,
      ...revise(topic, { definition: String(i) }, '定义', i),
      ...addResult(topic, { id: String(i), score: 80 }),
    };
  const book = normalizeCourseBook(
    JSON.parse(
      JSON.stringify({ title: '测试', starred: true, pinned: true, chapters: [{ topics: [topic] }] }),
    ),
  );
  assert.ok(book.starred && book.pinned);
  const t = book.chapters[0].topics[0];
  assert.equal(t.lessonVersions.length, 3);
  assert.equal(t.studyResults.length, 30);
  assert.deepEqual(t.clips, topic.clips);
});
test('课堂重复回传只记一次，非法成绩被丢弃', () => {
  const r = { id: 'a/1/2', score: 0, source: '课堂' };
  const topic = addResult({}, r);
  assert.deepEqual(addResult(topic, r), {});
  for (const score of [101, -1, NaN, null]) assert.deepEqual(addResult(topic, { score }), {});
  assert.equal(results(topic)[0].score, 0);
});
test('学习路径合并自测、课堂、节测和章测，优先最近失分，不代改标记', () => {
  const topic = {
    title: '已学',
    mastery: 'mastered',
    completed: true,
    studyResults: [{ source: '课堂', score: 100, at: 1 }],
    quizzes: [{ attemptCount: 1, lastAccuracy: 0, lastSubmittedAt: 2 }],
  };
  const chapters = [
    { topics: [{ title: '未学' }] },
    {
      quizzes: [{ attemptCount: 1, lastAccuracy: 30, quizMeta: { quizScope: 'chapter' } }],
      topics: [topic, { title: '查漏' }],
    },
  ];
  assert.deepEqual(
    learningPath(chapters).map((x) => x.title),
    ['已学', '查漏', '未学'],
  );
  topic.studyResults.push({ source: '自测', score: 100, at: 3 });
  assert.equal(learningPath(chapters)[0].title, '查漏');
  assert.equal(topic.mastery, 'mastered');
});

test('章测重复上报不增加次数，重考保留上次成绩，并兼容旧记录', () => {
  let quiz = {
    quizMeta: { quizScope: 'chapter' },
    latestSubmissionId: 'a',
    lastSubmittedAt: 1,
    lastAccuracy: 60,
    attemptCount: 1,
  };
  for (const [id, accuracy, at] of [
    ['a', 65, 2],
    ['b', 88, 3],
    ['b', 90, 4],
  ]) {
    quiz = { ...quiz, ...quizAttemptPatch(quiz, { id, accuracy }, at) };
  }
  assert.equal(quiz.attemptCount, 2);
  assert.deepEqual(
    results({ quizzes: [quiz] }).map((r) => [r.source, r.score]),
    [
      ['章测', 90],
      ['章测', 65],
    ],
  );
});

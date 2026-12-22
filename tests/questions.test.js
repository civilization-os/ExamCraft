import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { deduplicateQuestions as clean } from '../src/utils/questionTypes.js';
import { hydrateQuestionsWithAnswers as restore, mergeAnswersSmartly as merge } from '../src/stores/useExamSessionStore.js';

const paper = [
  { id: 'a', num: '01', section: 'I', prompt: 'First' },
  { id: 'b', num: '1', section: 'II', prompt: 'Second' }
];
const answers = paper.map(({ id, num }, i) => ({ id, num, userAnswer: 'AB'[i], updatedAt: 10 }));
const values = rows => rows.map(q => q.userAnswer);

test('compound numbers remain distinct from integers', () => {
  const qs = clean([{id:'x', num:'1.1'}, {id:'y', num:'11'}]);
  assert.deepEqual(qs.map(q => q.num), ['1.1','11']);
  assert.deepEqual(values(restore(qs, [{num:'1.1', userAnswer:'A'}])), ['A','']);
});

test('section numbering can restart, even with reused IDs', () => {
  const qs = clean(paper.map(q => ({...q, id:1})));
  assert.equal(new Set(qs.map(q => String(q.id))).size, 2);
  assert.deepEqual(clean(qs), qs);
});

test('duplicate imports enrich the original without changing its ID', () => {
  const [q] = paper;
  const result = clean([q, {...q, num:'1', standardAnswer:'A', options:['a','b']}]);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'a');
  assert.equal(result[0].standardAnswer, 'A');
});

test('reordered answers with repeated numbers follow IDs', () => {
  assert.deepEqual(values(restore(paper, [...answers].reverse())), ['A','B']);
  assert.deepEqual(values(restore(paper, [answers[1]])), ['','B']);
});

test('legacy answers use section, unique padded number or anonymous position', () => {
  assert.deepEqual(values(restore(paper, [{num:1, section:'II', userAnswer:'B'}])), ['','B']);
  assert.deepEqual(values(restore(paper, [{num:1,userAnswer:'?'}])), ['','']);
  assert.deepEqual(values(restore([paper[0]], [{num:1,userAnswer:'A'}])), ['A']);
  assert.deepEqual(values(restore(paper, [{userAnswer:'A'},{userAnswer:'B'}])), ['A','B']);
});

test('ID cannot override a conflicting number', () => {
  assert.deepEqual(values(restore([paper[0]], [{id:'a',num:2,userAnswer:'X'}])), ['']);
});

test('cloud merge applies edits and explicit clears to just one question', () => {
  const cloud = [{...answers[1],userAnswer:'C',updatedAt:20}];
  assert.deepEqual(values(merge(paper,answers,cloud,10,20).merged), ['A','C']);
  assert.deepEqual(values(merge(paper,answers,[{...cloud[0],userAnswer:''}],10,20).merged), ['A','']);
});

test('server preserves other answers on partial writes against a saved paper', async t => {
  const dir = mkdtempSync(join(process.cwd(), 'examcraft-test-'));
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = previous;
    rmSync(dir, {recursive:true, force:true});
  });
  const storage = await import('../user-storage.js');
  storage.saveUserPaper('u_123456789abc', {id:'p',questions:paper});
  const save = rows => storage.saveUserExamSession('u_123456789abc', {paperId:'p',answers:rows});
  const read = () => storage.getUserExamSession('u_123456789abc','p').answers;
  save(answers);
  save([{...answers[1], userAnswer:'C',updatedAt:20}]);
  assert.deepEqual(values(read()), ['A','C']);
  save([{...answers[1], userAnswer:'',updatedAt:30}]);
  assert.deepEqual(values(read()), ['A','']);
  save(answers);
  assert.deepEqual(values(read()), ['A','']);
});

test('reserved IDs, distinct prompts and passages survive repeated normalization', () => {
  const qs = clean([
    {num: 1, prompt:'First'},
    {num: 1, prompt:'Second'},
    {num: 1, prompt:'Second', passageGroupId:'other'},
    {num: 2, id:'q_1', prompt:'Last'}
  ]);
  assert.equal(qs.length, 4);
  assert.equal(qs[3].id, 'q_1');
  assert.equal(new Set(qs.map(q => q.id)).size, 4);
  assert.deepEqual(clean(qs), qs);
});

test('reordered repeated IDs are disambiguated by section', () => {
  const rows = paper.map((q, i) => ({...q, id:1, userAnswer:'AB'[i]}));
  const base = clean(rows.map(({userAnswer, ...q}) => q));
  assert.deepEqual(values(restore(base, rows.reverse())), ['A','B']);
});

test('unchanged blank heartbeat cannot erase an answer or replace the prompt', () => {
  const blank = [{id:'a',num:'01',prompt:'stale',userAnswer:''}];
  const result = merge(paper, answers, blank, 10, 100);
  assert.deepEqual(values(result.merged), ['A','B']);
  assert.equal(result.merged[0].prompt, 'First');
  assert.equal(result.localFilledCount, 2);
  assert.equal(result.cloudFilledCount, 0);
});

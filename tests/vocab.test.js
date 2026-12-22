import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToDateKey,
  calculateRetentionRate,
  computeNextReview,
  getLocalDateKey,
  isWordDueForReview,
  isWordNew
} from '../src/utils/vocabSchedule.js';

test('本地日期格式化在凌晨时段不回退到前一天（修复 UTC 跨天错乱）', () => {
  const earlyMorningLocal = new Date(2026, 11, 23, 2, 15, 0);
  assert.equal(getLocalDateKey(earlyMorningLocal), '2026-12-23');
  assert.equal(addDaysToDateKey('2026-12-23', 1), '2026-12-24');
  assert.equal(addDaysToDateKey('2026-12-30', 3), '2027-01-02');
});

test('出厂带 ebbinghaus_due 标签但从未背过的新词不会被误判为到期复习词', () => {
  const untouchedCore = { id: '1', tags: ['kaoyan_core', 'ebbinghaus_due'], mastered: false, reviewCount: 0 };
  assert.equal(isWordDueForReview(untouchedCore, '2026-12-23'), false);
  assert.equal(isWordNew(untouchedCore), true);

  const reviewedBefore = { id: '2', tags: ['kaoyan_core', 'ebbinghaus_due'], mastered: false, reviewCount: 2 };
  assert.equal(isWordDueForReview(reviewedBefore, '2026-12-23'), true);
  assert.equal(isWordNew(reviewedBefore), false);
});

test('艾宾浩斯排期按 1/3/7/14 天计算并只在到期日后才算待复习', () => {
  const now = new Date(2026, 11, 23, 2, 0, 0);
  const s1 = computeNextReview(1, now);
  const s2 = computeNextReview(2, now);
  const s3 = computeNextReview(3, now);
  const s4 = computeNextReview(4, now);
  assert.equal(s1.nextReviewAt, '2026-12-24');
  assert.equal(s2.nextReviewAt, '2026-12-26');
  assert.equal(s3.nextReviewAt, '2026-12-30');
  assert.equal(s4.nextReviewAt, '2027-01-06');
  assert.equal(s4.mastered, true);

  const scheduled = { id: '3', mastered: false, tags: ['ebbinghaus_due'], nextReviewAt: s3.nextReviewAt, reviewCount: 1 };
  assert.equal(isWordDueForReview(scheduled, '2026-12-23'), false);
  assert.equal(isWordDueForReview(scheduled, '2026-12-29'), false);
  assert.equal(isWordDueForReview(scheduled, '2026-12-30'), true);
  assert.equal(isWordNew(scheduled), false);

  const masteredScheduled = { id: '4', mastered: true, tags: ['mastered'], nextReviewAt: s4.nextReviewAt, reviewCount: 1 };
  assert.equal(isWordDueForReview(masteredScheduled, '2027-01-05'), false);
  assert.equal(isWordDueForReview(masteredScheduled, '2027-01-06'), true);
});

test('记忆留存率排除临时生词箱，避免未分拣生词拉低总体掌握率', () => {
  const words = [
    { id: '1', mastered: true, tags: ['mastered'] },
    { id: '2', mastered: false, tags: ['kaoyan_core'] },
    { id: '3', mastered: false, tags: ['inbox_temp'] },
    { id: '4', mastered: false, tags: ['inbox_temp'] }
  ];
  assert.equal(calculateRetentionRate(words), 50);
});

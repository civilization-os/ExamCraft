import katex from 'katex';
import { sections, validCheck } from './src/utils/lessonLearning.js';
export function validateLesson(data, scope) {
  const chosen = Object.hasOwn(sections, scope) ? sections[scope] : Object.values(sections).flat();
  const draft = Object.fromEntries(chosen.map((k) => [k, data[k]]));
  for (const k of [
    'definition',
    'derivationSteps',
    'workedExample',
    'quickCheck',
    'practice',
    'focusPoint',
  ].filter((key) => chosen.includes(key))) {
    if (!draft[k] || (Array.isArray(draft[k]) && !draft[k].length))
      throw Error('讲义缺少必要内容 ' + k + '，请重试');
  }
  if (draft.workedExample && !(draft.workedExample.problem && draft.workedExample.analysis))
    throw Error('例题缺少题干或解析');
  if (draft.quickCheck && (!validCheck(draft.quickCheck) || !draft.quickCheck.explanation))
    throw Error('自测题选项、解析或答案序号无效');
  if (draft.practice) {
    const questions = [draft.quickCheck, ...draft.practice];
    if (
      draft.practice.length !== 3 ||
      questions.some((q) => !validCheck(q) || !q.explanation) ||
      new Set(questions.map((q) => q.question.replace(/\s/g, ''))).size !== 4
    )
      throw Error('分层练习不完整、重复或答案无效');
  }
  function verify(v) {
    if (typeof v === 'string') {
      const text = v.replace(/\x60[^\x60]*\x60/g, '').replace(/\\\$/g, '');
      if (
        text
          .replace(/(\${1,2})([^$]+?)\1/g, (_, mark, expr) => {
            try {
              katex.renderToString(expr, { throwOnError: true, strict: 'ignore', maxExpand: 500 });
            } catch {
              throw Error('公式排版校验失败 ' + expr.slice(0, 60));
            }
            return '';
          })
          .includes('$')
      )
        throw Error('公式分隔符不成对，请重试');
    } else if (v && typeof v === 'object') Object.values(v).forEach(verify);
  }
  verify(draft);
  return draft;
}

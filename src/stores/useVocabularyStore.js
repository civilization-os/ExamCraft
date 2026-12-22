import { create } from 'zustand';
import {
  addDaysToDateKey,
  calculateRetentionRate,
  computeNextReview,
  getLocalDateKey,
  isWordDueForReview,
  isWordInbox,
  isWordMastered,
  isWordNew
} from '../utils/vocabSchedule.js';

const STORAGE_KEY_VOCAB = 'examcraft_vocab_data';
const STORAGE_KEY_FOLDERS = 'examcraft_vocab_folders';
const STORAGE_KEY_STUDY_STATS = 'examcraft_study_stats';
const STORAGE_KEY_STUDY_PLAN = 'examcraft_vocab_plan';

function readStoredStudyPlan() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STUDY_PLAN);
    if (raw) {
      const parsed = JSON.parse(raw);
      const dailyTarget = Math.min(200, Math.max(5, Number(parsed.dailyTarget) || 30));
      return { dailyTarget };
    }
  } catch {}
  return { dailyTarget: 30 };
}

function getTodayStr() {
  return getLocalDateKey();
}

function readStoredStudyStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STUDY_STATS);
    if (raw) {
      const parsed = JSON.parse(raw);
      // 如果不是今天的数据，重置今日完成数
      if (parsed.date !== getTodayStr()) {
        return { todayReviewed: 0, reviewedIds: [], date: getTodayStr() };
      }
      const reviewedIds = Array.isArray(parsed.reviewedIds) ? parsed.reviewedIds : [];
      return { todayReviewed: reviewedIds.length, reviewedIds, date: getTodayStr() };
    }
  } catch {}
  return { todayReviewed: 0, reviewedIds: [], date: getTodayStr() };
}

export const INITIAL_FOLDERS = [
  {
    id: 'folder-default',
    name: '默认生词本',
    isDefault: true,
    createdAt: '2026-10-01'
  },
  {
    id: 'folder-2024-en1',
    name: '2024英语一 强化冲刺',
    isDefault: false,
    createdAt: '2026-10-15'
  }
];

export const INITIAL_WORDS = [
  {
    id: 'vocab-ephemeral',
    word: 'ephemeral',
    phoneticUk: "/ɪ'fem.ər.əl/",
    phoneticUs: "/ə'fem.ər.əl/",
    pos: 'adj.',
    definition: '短暂的，转瞬即逝的；朝生暮死的',
    examFrequency: 5,
    examFrequencyCount: 8,
    examSource: '2021真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due', 'ai_extracted'],
    contextSlice: {
      source: '考研英语一 2021 阅读理解 Text 2',
      difficulty: 3,
      sentence: "Fame on digital platforms has become notoriously ephemeral, where today's algorithmic darling can be entirely forgotten by next week's trending cycle.",
      highlightWord: 'ephemeral',
      translation: '数字平台上的名声已变得出了名地转瞬即逝，今日被算法青睐的宠儿在下周的流行热潮中就可能被彻底遗忘。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: '词根剖析: epi- (在...之上/只持续) + hemer- (日、天，如 hemerocallis 萱草花/一日百合) + -al (形容词后缀) → 字面含义“只存活一天的” → 引申为短暂的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: [
        'transient: 多指暂住的、旅居的或匆匆即逝的状态。',
        'fleeting: 偏感性修辞，强调时光飞逝 (e.g. fleeting glimpse)。',
        'evanescent: 逐渐消散、若有若无的 (文学性高频)。'
      ]
    },
    ebbinghausStage: 1, // 1: 1天后, 2: 3天后, 3: 7天后, 4: 14天后 (已掌握)
    mastered: false,
    reviewCount: 2,
    lastReviewedAt: '2026-10-25'
  },
  {
    id: 'vocab-paradoxical',
    word: 'paradoxical',
    phoneticUk: "/ˌpær.əˈdɒk.sɪ.kəl/",
    phoneticUs: "/ˌper.əˈdɑːk.sɪ.kəl/",
    pos: 'adj.',
    definition: '自相矛盾的；似非而是的，荒谬而真实的',
    examFrequency: 5,
    examFrequencyCount: 9,
    examSource: '2022真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2022 阅读理解 Text 1',
      difficulty: 4,
      sentence: "It seems paradoxical that while hyper-connectivity was promised to liberate remote workers, it has instead entrenched an expectation of perpetual availability.",
      highlightWord: 'paradoxical',
      translation: '看起来自相矛盾的是：高度互联原本许诺让远程工作者获得解放，结果反而固化了一种时刻待命的严苛预期。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: '词根剖析: para- (相反、偏离) + dox (观点、思想，同 orthodox 正统的) + -ical → 偏离常理但蕴含深意的主张 → 自相矛盾的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: [
        'contradictory: 逻辑上互不相容、正反对立的。',
        'inconsistent: 前后不一致的、缺乏连贯性的。',
        'oxymoronic: 修辞学上的矛盾修饰法 (如 deafening silence)。'
      ]
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 3,
    lastReviewedAt: '2026-10-25'
  },
  {
    id: 'vocab-vulnerable',
    word: 'vulnerable',
    phoneticUk: "/ˈvʌl.nər.ə.bəl/",
    phoneticUs: "/ˈvʌl.nɚ.ə.bəl/",
    pos: 'adj.',
    definition: '易受伤害的，脆弱的；有弱点的',
    examFrequency: 5,
    examFrequencyCount: 11,
    examSource: '2020真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due', 'ai_extracted'],
    contextSlice: {
      source: '考研英语一 2020 完形填空',
      difficulty: 3,
      sentence: "Aging infrastructure leaves metropolitan transport grids exceptionally vulnerable to extreme meteorological disruptions.",
      highlightWord: 'vulnerable',
      translation: '日益老化的基础设施让大都市的交通网络在极端气象灾害面前显得格外脆弱。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: '词根剖析: vulner- (伤口，来自拉丁语 vulnus) + -able (能够被...的) → 容易被砍伤打伤的 → 脆弱易损的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: [
        'fragile: 物理结构上易碎、易折断的 (如 porcelain)。',
        'susceptible: 对疾病、诱惑或外界心理影响极度敏感脆弱的。',
        'precarious: 根基不稳、充满不确定性危险的 (生计/局势)。'
      ]
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 4,
    lastReviewedAt: '2026-10-24'
  },
  {
    id: 'vocab-ambiguity',
    word: 'ambiguity',
    phoneticUk: "/ˌæm.bɪˈɡjuː.ə.ti/",
    phoneticUs: "/ˌæm.bəˈɡjuː.ə.t̬i/",
    pos: 'n.',
    definition: '模棱两可，含糊不清；不明确的词语或表达',
    examFrequency: 4,
    examFrequencyCount: 7,
    examSource: '2019真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core'],
    contextSlice: {
      source: '考研英语一 2019 阅读理解 Text 3',
      difficulty: 4,
      sentence: "Legislative deliberate ambiguity allows regulatory agencies leeway to tailor nuanced policies without requiring repeated statutory rewrites.",
      highlightWord: 'ambiguity',
      translation: '立法层面上蓄意的模棱两可，使监管机构有裁量空间来制定因时制宜的精细政策，而无需频繁修改法律条文。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: '词根剖析: ambi- (两边，同 ambidextrous 双手灵巧的) + agere (驱动、引申为含义流向) + -ity (名词后缀) → 指向两边的歧义 → 模棱两可。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: [
        'obscurity: 因深奥、难懂或黑暗而导致的不清晰。',
        'equivocation: 存心使用含糊字眼以误导他人的辞令。',
        'vagueness: 缺乏细节、轮廓笼统不分明。'
      ]
    },
    ebbinghausStage: 3,
    mastered: false,
    reviewCount: 5,
    lastReviewedAt: '2026-10-20'
  },
  {
    id: 'vocab-pragmatic',
    word: 'pragmatic',
    phoneticUk: "/præɡˈmæt.ɪk/",
    phoneticUs: "/præɡˈmæt̬.ɪk/",
    pos: 'adj.',
    definition: '务实的，讲求实效的，重实用而非理论的',
    examFrequency: 4,
    examFrequencyCount: 6,
    examSource: '2023真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'mastered'],
    contextSlice: {
      source: '考研英语一 2023 翻译题 Text',
      difficulty: 3,
      sentence: "Scientific pioneers often strike a pragmatic compromise between pure theoretical elegance and engineering feasibility.",
      highlightWord: 'pragmatic',
      translation: '科学先驱者往往在纯粹的理论优美性与工程可行性之间达成务实的妥协。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: '词根剖析: pragma (希腊语行为、做事实践，同 practice) + -atic → 关注实际操作结果的 → 实用主义的、务实的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: [
        'utilitarian: 功利主义的，强调效用最大化的。',
        'empirical: 基于实际观察与实验而非先验推理的。',
        'feasible: 方案在技术或资源上行得通的。'
      ]
    },
    ebbinghausStage: 4,
    mastered: true,
    reviewCount: 7,
    lastReviewedAt: '2026-10-18'
  },
  {
    id: 'vocab-ubiquitous',
    word: 'ubiquitous',
    phoneticUk: "/juːˈbɪk.wɪ.təs/",
    phoneticUs: "/juːˈbɪk.wə.t̬əs/",
    pos: 'adj.',
    definition: '无所不在的，普遍存在的',
    examFrequency: 5,
    examFrequencyCount: 10,
    examSource: '2024真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2024 新题型',
      difficulty: 3,
      sentence: "Microplastics have turned into a ubiquitous contaminant, detected everywhere from arctic glaciers to deep-sea abyssal trenches.",
      highlightWord: 'ubiquitous',
      translation: '微塑料已演变为一种无所不在的污染物，从北极冰川到万米深海海沟均检测出其踪迹。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: '词根剖析: ubi (拉丁语何处、到处) + -que (每一个) + -ous (形容词后缀) → 到处都有的 → 无所不在的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: [
        'omnipresent: 带有神学神圣色彩的“无处不在”。',
        'pervasive: 具渗透性、蔓延扩散于各角落的 (如 pervasive influence)。',
        'prevalent: 某时期或群体中极为流行盛行的。'
      ]
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 2,
    lastReviewedAt: '2026-10-25'
  },
  {
    id: 'vocab-mitigate',
    word: 'mitigate',
    phoneticUk: "/ˈmɪt.ɪ.ɡeɪt/",
    phoneticUs: "/ˈmɪt̬.ə.ɡeɪt/",
    pos: 'v.',
    definition: '缓和，减轻，使……不那么严重',
    examFrequency: 5,
    examFrequencyCount: 9,
    examSource: '2023真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2023 阅读理解 Text 3',
      difficulty: 3,
      sentence: "Urban green corridors help mitigate the heat-island effect while improving residents' mental resilience.",
      highlightWord: 'mitigate',
      translation: '城市绿化走廊有助于缓解热岛效应，同时提升居民的心理韧性。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: '词根 miti-（温和、柔软，同 mild）+ -gate（动词后缀）→ 使变得温和 → 缓和，减轻。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['alleviate: 多指减轻痛苦、压力或贫困', 'assuage: 缓和焦虑、怒气或饥渴等主观感受', 'curb: 侧重于控制、抑制不良趋势']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-exacerbate',
    word: 'exacerbate',
    phoneticUk: "/ɪɡˈzæs.ə.beɪt/",
    phoneticUs: "/ɪɡˈzæs.ɚ.beɪt/",
    pos: 'v.',
    definition: '使恶化，使加剧，激怒',
    examFrequency: 5,
    examFrequencyCount: 8,
    examSource: '2022真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2022 阅读理解 Text 4',
      difficulty: 4,
      sentence: "Unchecked algorithmic echo chambers can exacerbate social polarization across generational divides.",
      highlightWord: 'exacerbate',
      translation: '不受约束的算法信息茧房会加剧代际鸿沟之间的社会极化。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'ex-（加强）+ acerb（尖锐、酸苦，同 acrid）+ -ate → 使更加尖锐苦涩 → 使恶化。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['aggravate: 最常用的“使病情或局势恶化”', 'deteriorate: 不及物为主，指自身逐步变坏', 'intensify: 增强程度或激烈度（中性偏多）']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-scrutinize',
    word: 'scrutinize',
    phoneticUk: "/ˈskruː.tɪ.naɪz/",
    phoneticUs: "/ˈskruː.t̬ən.aɪz/",
    pos: 'v.',
    definition: '仔细检查，细看，审视',
    examFrequency: 4,
    examFrequencyCount: 7,
    examSource: '2021真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2021 阅读理解 Text 1',
      difficulty: 3,
      sentence: "Regulators vowed to scrutinize cross-border data transfers under stricter privacy frameworks.",
      highlightWord: 'scrutinize',
      translation: '监管机构誓言将在更严格的隐私框架下仔细审查跨境数据传输。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'scrut-（拉丁语“翻找垃圾堆”）+ -ize → 像翻找细节一样去查 → 仔细审查。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['inspect: 侧重官方视察或安全检查', 'examine: 通用词，指检查、检验或诊察', 'probe: 深入探究、调查隐情']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-incentive',
    word: 'incentive',
    phoneticUk: "/ɪnˈsen.tɪv/",
    phoneticUs: "/ɪnˈsen.t̬ɪv/",
    pos: 'n.',
    definition: '激励，刺激，动机；奖励',
    examFrequency: 5,
    examFrequencyCount: 12,
    examSource: '2024真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语二 2024 阅读理解 Text 2',
      difficulty: 3,
      sentence: "Without clear financial incentives, small enterprises rarely invest heavily in green transition.",
      highlightWord: 'incentive',
      translation: '如果没有明确的财政激励，中小企业很少会在绿色转型上投入重金。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'in-（进入）+ cent（唱、激发，同 chant）+ -ive → 唱起战歌激励士气 → 激励，动机。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['stimulus: 生理或经济上的刺激物', 'motive: 做某事的内在动机', 'inducement: 带有利益诱导性质的动因']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-resilient',
    word: 'resilient',
    phoneticUk: "/rɪˈzɪl.i.ənt/",
    phoneticUs: "/rɪˈzɪl.jənt/",
    pos: 'adj.',
    definition: '有弹性的，有韧性的；能迅速恢复的',
    examFrequency: 4,
    examFrequencyCount: 7,
    examSource: '2023真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2023 阅读理解 Text 2',
      difficulty: 3,
      sentence: "Diversified supply chains proved far more resilient when confronted with sudden geopolitical shocks.",
      highlightWord: 'resilient',
      translation: '在面对突发的地缘政治冲击时，多元化的供应链表现出了更强的韧性。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 're-（向回）+ sil（跳，同 salient）+ -ient → 压下去还能跳回来 → 有弹性的、有韧性的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['flexible: 侧重灵活可变通', 'robust: 强壮的、系统健壮不易崩溃的', 'tenacious: 顽强执着、不肯放弃的']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-undermine',
    word: 'undermine',
    phoneticUk: "/ˌʌn.dəˈmaɪn/",
    phoneticUs: "/ˌʌn.dɚˈmaɪn/",
    pos: 'v.',
    definition: '逐渐削弱，暗中破坏，动摇……的基础',
    examFrequency: 5,
    examFrequencyCount: 11,
    examSource: '2022真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2022 阅读理解 Text 3',
      difficulty: 3,
      sentence: "Persistent misinformation campaigns can quietly undermine public trust in scientific consensus.",
      highlightWord: 'undermine',
      translation: '持续的虚假信息传播会悄然动摇公众对科学共识的信任。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'under-（在下面）+ mine（挖矿、挖地道）→ 在城墙下面挖地道 → 暗中破坏、动摇根基。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['erode: 像流水侵蚀岩石一样逐步削弱', 'sabotage: 蓄意破坏设备或计划', 'compromise: 因妥协而损害（声誉/安全）']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-advocate',
    word: 'advocate',
    phoneticUk: "/ˈæd.və.keɪt/",
    phoneticUs: "/ˈæd.və.keɪt/",
    pos: 'v./n.',
    definition: '提倡，拥护，鼓吹；拥护者，辩护律师',
    examFrequency: 5,
    examFrequencyCount: 13,
    examSource: '2020真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2020 阅读理解 Text 1',
      difficulty: 3,
      sentence: "Many urbanists advocate pedestrian-only zones to revitalize historic downtown districts.",
      highlightWord: 'advocate',
      translation: '许多城市规划师提倡设立纯步行区，以重振历史悠久的市中心街区。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'ad-（去）+ voc（声音、喊，同 vocal）+ -ate → 站出来为之发声 → 提倡，拥护。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['champion: 像卫士一样大力捍卫或支持', 'endorse: 公开背书、赞同', 'propose: 提出建议或方案']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-skeptical',
    word: 'skeptical',
    phoneticUk: "/ˈskep.tɪ.kəl/",
    phoneticUs: "/ˈskep.tɪ.kəl/",
    pos: 'adj.',
    definition: '持怀疑态度的，不轻信的',
    examFrequency: 5,
    examFrequencyCount: 10,
    examSource: '2023真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2023 阅读理解 Text 1',
      difficulty: 3,
      sentence: "Economists remain skeptical that short-term subsidies alone can solve structural labor shortages.",
      highlightWord: 'skeptical',
      translation: '经济学家对仅靠短期补贴就能解决结构性劳动力短缺仍持怀疑态度。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'skept-（观察、审视，同 scope）+ -ical → 凡事都要审视一番才信 → 怀疑的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['dubious: 拿不准、觉得可疑的', 'cynical: 愤世嫉俗、不相信人性善意的', 'suspicious: 带有猜疑、戒备心理的']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-plausible',
    word: 'plausible',
    phoneticUk: "/ˈplɔː.zə.bəl/",
    phoneticUs: "/ˈplɑː.zə.bəl/",
    pos: 'adj.',
    definition: '看似合理的，有道理的；花言巧语的',
    examFrequency: 4,
    examFrequencyCount: 7,
    examSource: '2021真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2021 完形填空',
      difficulty: 3,
      sentence: "The committee offered a plausible explanation for the delay, though critics demanded raw audit logs.",
      highlightWord: 'plausible',
      translation: '委员会对延误给出了一个看似合理的解释，但批评者要求查看原始审计日志。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'plaus（鼓掌，同 applaud）+ -ible → 让人想鼓掌叫好的 → 貌似合理、说得通的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['credible: 可信的、有据可查的', 'feasible: 行动上可行的', 'specious: 似是而非、表面合理实则荒谬的']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-unprecedented',
    word: 'unprecedented',
    phoneticUk: "/ʌnˈpres.ɪ.den.tɪd/",
    phoneticUs: "/ʌnˈpres.ə.den.t̬ɪd/",
    pos: 'adj.',
    definition: '史无前例的，空前的，前所未有的',
    examFrequency: 5,
    examFrequencyCount: 9,
    examSource: '2022真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语二 2022 阅读理解 Text 1',
      difficulty: 3,
      sentence: "Remote collaboration tools experienced unprecedented adoption during the global shift to hybrid work.",
      highlightWord: 'unprecedented',
      translation: '在全球转向混合办公期间，远程协作工具迎来了史无前例的普及。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'un-（没有）+ pre-（在前面）+ ced（走）+ -ent + -ed → 前面没人走过的 → 史无前例的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['unparalleled: 无与伦比、无可匹敌的', 'novel: 新颖的、以前未曾见过的', 'historic: 具有重大历史意义的']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-consensus',
    word: 'consensus',
    phoneticUk: "/kənˈsen.səs/",
    phoneticUs: "/kənˈsen.səs/",
    pos: 'n.',
    definition: '共识，一致意见',
    examFrequency: 5,
    examFrequencyCount: 10,
    examSource: '2024真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2024 阅读理解 Text 4',
      difficulty: 3,
      sentence: "Despite heated debate on implementation details, a broad consensus emerged around AI safety standards.",
      highlightWord: 'consensus',
      translation: '尽管在实施细节上存在激烈争论，但围绕人工智能安全标准已形成广泛共识。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'con-（共同）+ sens（感觉、想法，同 sense）+ -us → 大家的想法一致 → 共识。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['unanimity: 全体一致（程度比 consensus 更绝对）', 'compromise: 各退一步达成的妥协', 'accord: 正式协议或意见一致']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-discrepancy',
    word: 'discrepancy',
    phoneticUk: "/dɪˈskrep.ən.si/",
    phoneticUs: "/dɪˈskrep.ən.si/",
    pos: 'n.',
    definition: '差异，不一致，不符（尤指数据或说法之间）',
    examFrequency: 4,
    examFrequencyCount: 6,
    examSource: '2020真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2020 阅读理解 Text 3',
      difficulty: 4,
      sentence: "Auditors flagged a glaring discrepancy between reported emissions and satellite sensor readings.",
      highlightWord: 'discrepancy',
      translation: '审计人员指出了申报排放量与卫星传感器读数之间存在明显不符。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'dis-（分开）+ crep（发出声音、裂响）+ -ancy → 声音不和谐、各唱各的调 → 差异，不符。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['divergence: 路线或观点的分歧、偏离', 'disparity: 强调地位、收入等悬殊的不平等', 'contradiction: 逻辑上的直接矛盾']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-obsolete',
    word: 'obsolete',
    phoneticUk: "/ˌɒb.səlˈiːt/",
    phoneticUs: "/ˌɑːb.səlˈiːt/",
    pos: 'adj.',
    definition: '过时的，被淘汰的，废弃的',
    examFrequency: 4,
    examFrequencyCount: 7,
    examSource: '2021真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语二 2021 阅读理解 Text 3',
      difficulty: 3,
      sentence: "Rapid advances in cloud-native tooling have rendered many legacy desktop workflows obsolete.",
      highlightWord: 'obsolete',
      translation: '云原生工具的飞速发展使许多传统的桌面工作流变得过时。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'ob-（离开）+ sol（习惯使用）+ -ete → 离开日常使用习惯 → 过时的，淘汰的。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['outdated: 单纯指时间或款式上老旧', 'archaic: 古老得近乎文物级别的', 'redundant: 多余的、被裁撤的']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  },
  {
    id: 'vocab-perpetuate',
    word: 'perpetuate',
    phoneticUk: "/pəˈpetʃ.u.eɪt/",
    phoneticUs: "/pɚˈpetʃ.u.eɪt/",
    pos: 'v.',
    definition: '使永久化，使延续，使长存（常指不良现象）',
    examFrequency: 4,
    examFrequencyCount: 6,
    examSource: '2022真题源词',
    folderId: 'folder-default',
    tags: ['kaoyan_core', 'ebbinghaus_due'],
    contextSlice: {
      source: '考研英语一 2022 阅读理解 Text 2',
      difficulty: 4,
      sentence: "Biased training datasets risk perpetuating historical inequalities under the guise of objectivity.",
      highlightWord: 'perpetuate',
      translation: '带有偏见的训练数据集可能会打着客观的幌子，使历史上的不平等长期延续下去。'
    },
    morphologyMnemonic: {
      title: '构词与联想记忆',
      analysis: 'per-（贯穿到底）+ pet（追求、前往）+ -uate → 一直延续到底 → 使永久化。'
    },
    synonymsComparison: {
      title: '考研同义替换高频辨析',
      items: ['sustain: 维持、支撑使不中断', 'prolong: 拉长某事持续的时间', 'preserve: 保护使免受破坏']
    },
    ebbinghausStage: 1,
    mastered: false,
    reviewCount: 0,
    lastReviewedAt: null
  }
];

const existingWordSet = new Set(INITIAL_WORDS.map((w) => w.word.toLowerCase()));
export const ALL_INITIAL_WORDS = [...INITIAL_WORDS];

function readStoredVocab() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VOCAB);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingIds = new Set(parsed.map((w) => w.id));
        const missing = ALL_INITIAL_WORDS.filter((w) => !existingIds.has(w.id));
        if (missing.length > 0) {
          const merged = [...parsed, ...missing];
          try {
            localStorage.setItem(STORAGE_KEY_VOCAB, JSON.stringify(merged));
          } catch {}
          return merged;
        }
        return parsed;
      }
    }
  } catch {}
  return ALL_INITIAL_WORDS;
}

let coreWordsLoadPromise = null;

function readStoredFolders() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FOLDERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return INITIAL_FOLDERS;
}

export const useVocabularyStore = create((set, get) => ({
  words: readStoredVocab(),
  folders: readStoredFolders(),
  activeFolderId: 'folder-default',
  activeCategory: 'all', // 'all', 'ebbinghaus_due', 'kaoyan_core', 'ai_extracted', 'mastered'
  currentIndex: 0,
  isReviewMode: false,
  coreWordsLoaded: false,
  isLoadingCoreWords: false,
  studyStats: readStoredStudyStats(),
  studyPlan: readStoredStudyPlan(),

  loadCoreWords: async () => {
    const state = get();
    if (state.coreWordsLoaded) return;
    if (coreWordsLoadPromise) return coreWordsLoadPromise;

    set({ isLoadingCoreWords: true });
    coreWordsLoadPromise = (async () => {
      try {
        const mod = await import('../data/kaoyanCoreWords.json');
        const list = Array.isArray(mod.default) ? mod.default : [];
        const currentWords = get().words;
        const existingWordLowerSet = new Set(currentWords.map((w) => (w.word || '').toLowerCase()).filter(Boolean));
        const existingIds = new Set(currentWords.map((w) => w.id));
        const missing = list.filter((w) => {
          const lower = (w.word || '').toLowerCase();
          return lower && !existingWordLowerSet.has(lower) && !existingIds.has(w.id);
        });
        if (missing.length > 0) {
          const merged = [...currentWords, ...missing];
          set({ words: merged, coreWordsLoaded: true, isLoadingCoreWords: false });
          try {
            localStorage.setItem(STORAGE_KEY_VOCAB, JSON.stringify(merged));
          } catch {}
        } else {
          set({ coreWordsLoaded: true, isLoadingCoreWords: false });
        }
      } catch {
        set({ isLoadingCoreWords: false });
      } finally {
        coreWordsLoadPromise = null;
      }
    })();
    return coreWordsLoadPromise;
  },

  setDailyTarget: (target) => {
    const dailyTarget = Math.min(200, Math.max(5, Number(target) || 30));
    const nextPlan = { ...get().studyPlan, dailyTarget };
    set({ studyPlan: nextPlan });
    try {
      localStorage.setItem(STORAGE_KEY_STUDY_PLAN, JSON.stringify(nextPlan));
    } catch {}
  },

  setActiveFolder: (folderId) => {
    set({ activeFolderId: folderId, currentIndex: 0 });
  },

  setActiveCategory: (cat) => {
    set({ activeCategory: cat, currentIndex: 0 });
  },

  setCurrentIndex: (idx) => {
    set({ currentIndex: idx });
  },

  nextCard: () => {
    const { currentIndex, getFilteredWords } = get();
    const list = getFilteredWords();
    if (list.length === 0) return;
    set({ currentIndex: (currentIndex + 1) % list.length });
  },

  prevCard: () => {
    const { currentIndex, getFilteredWords } = get();
    const list = getFilteredWords();
    if (list.length === 0) return;
    set({ currentIndex: (currentIndex - 1 + list.length) % list.length });
  },

  // 艾宾浩斯 4 级反馈评分
  // 1: 完全忘记 (1天后复现)
  // 2: 模糊犹豫 (3天后巩固)
  // 3: 基本掌握 (7天后检验)
  // 4: 轻松秒杀 (14天后归档/掌握)
  rateWord: (wordId, ratingLevel) => {
    const { words, studyStats, nextCard } = get();
    const nowStr = getLocalDateKey();
    const schedule = computeNextReview(ratingLevel);

    const updated = words.map((w) => {
      if (w.id !== wordId) return w;

      let tags = Array.isArray(w.tags) ? [...w.tags] : [];
      if (schedule.mastered) {
        if (!tags.includes('mastered')) tags.push('mastered');
        tags = tags.filter((t) => t !== 'ebbinghaus_due');
      } else {
        tags = tags.filter((t) => t !== 'mastered');
        if (!tags.includes('ebbinghaus_due')) tags.push('ebbinghaus_due');
      }

      return {
        ...w,
        ebbinghausStage: schedule.stage,
        mastered: schedule.mastered,
        reviewCount: (w.reviewCount || 0) + 1,
        lastReviewedAt: schedule.lastReviewedAt,
        nextReviewAt: schedule.nextReviewAt,
        tags
      };
    });

    const prevIds = Array.isArray(studyStats.reviewedIds) && studyStats.date === nowStr
      ? studyStats.reviewedIds
      : [];
    const nextIds = prevIds.includes(wordId) ? prevIds : [...prevIds, wordId];

    const newStats = {
      ...studyStats,
      reviewedIds: nextIds,
      todayReviewed: nextIds.length,
      date: nowStr
    };

    set({ words: updated, studyStats: newStats });
    try {
      localStorage.setItem(STORAGE_KEY_VOCAB, JSON.stringify(updated));
      localStorage.setItem(STORAGE_KEY_STUDY_STATS, JSON.stringify(newStats));
    } catch {}

    // 自动切到下一张
    nextCard();
  },

  addFolder: (name) => {
    if (!name || !name.trim()) return;
    const { folders } = get();
    const newFolder = {
      id: `folder-${Date.now()}`,
      name: name.trim(),
      count: 0,
      isDefault: false,
      createdAt: getLocalDateKey()
    };
    const nextFolders = [...folders, newFolder];
    set({ folders: nextFolders, activeFolderId: newFolder.id });
    try {
      localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(nextFolders));
    } catch {}
  },

  addWords: (newWordsList, targetFolderId) => {
    if (!Array.isArray(newWordsList) || newWordsList.length === 0) return;
    const { words, folders, activeFolderId } = get();
    const destFolder = targetFolderId || activeFolderId || 'folder-default';

    let addedCount = 0;
    const currentWordsMap = new Map();
    words.forEach((w) => currentWordsMap.set((w.word || '').toLowerCase(), w));

    const nextWords = [...words];

    newWordsList.forEach((item, idx) => {
      const lower = (item.word || '').trim().toLowerCase();
      if (!lower) return;

      const existingIndex = nextWords.findIndex(
        (w) => (w.word || '').toLowerCase() === lower && (w.folderId === destFolder || !targetFolderId)
      );

      const wordPayload = {
        id: `vocab-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        word: item.word || '',
        phoneticUk: item.phoneticUk || item.phonetic || '',
        phoneticUs: item.phoneticUs || item.phonetic || '',
        pos: item.pos || 'n.',
        definition: item.definition || '',
        examFrequency: item.examFrequency || 4,
        examFrequencyCount: item.examFrequencyCount || 5,
        examSource: item.examSource || 'AI智能提取',
        folderId: destFolder,
        tags: Array.isArray(item.tags) && item.tags.length > 0
          ? item.tags
          : ['kaoyan_core', 'ebbinghaus_due', 'ai_extracted'],
        contextSlice: item.contextSlice || {
          source: '真题切片与语境例句',
          difficulty: 3,
          sentence: item.sentence || '',
          highlightWord: item.word || '',
          translation: item.translation || ''
        },
        morphologyMnemonic: item.morphologyMnemonic || {
          title: '构词与联想记忆',
          analysis: item.mnemonic || '词根构词分析与自然联想拓展。'
        },
        synonymsComparison: item.synonymsComparison || {
          title: '考研同义替换高频辨析',
          items: Array.isArray(item.synonyms) ? item.synonyms : ['近义词替换分析整理中']
        },
        ebbinghausStage: 1,
        mastered: false,
        reviewCount: 0,
        lastReviewedAt: null
      };

      if (existingIndex >= 0) {
        // Upsert: preserve progress, update context and definition
        const old = nextWords[existingIndex];
        nextWords[existingIndex] = {
          ...old,
          definition: wordPayload.definition || old.definition,
          phoneticUk: wordPayload.phoneticUk || old.phoneticUk,
          phoneticUs: wordPayload.phoneticUs || old.phoneticUs,
          contextSlice: wordPayload.contextSlice.sentence ? wordPayload.contextSlice : old.contextSlice,
          morphologyMnemonic: wordPayload.morphologyMnemonic.analysis ? wordPayload.morphologyMnemonic : old.morphologyMnemonic,
          synonymsComparison: wordPayload.synonymsComparison.items?.length ? wordPayload.synonymsComparison : old.synonymsComparison
        };
      } else {
        nextWords.unshift(wordPayload);
        addedCount += 1;
      }
    });

    set({ words: nextWords, folders });
    try {
      localStorage.setItem(STORAGE_KEY_VOCAB, JSON.stringify(nextWords));
    } catch {}
  },

  removeWord: (wordId) => {
    const { words } = get();
    const nextWords = words.filter((w) => w.id !== wordId);
    set({ words: nextWords });
    try {
      localStorage.setItem(STORAGE_KEY_VOCAB, JSON.stringify(nextWords));
    } catch {}
  },

  moveWordToFolder: (wordId, targetFolderId, graduateFromInbox = true) => {
    if (!wordId || !targetFolderId) return;
    const { words } = get();
    const nextWords = words.map((w) => {
      if (w.id !== wordId) return w;
      const baseTags = Array.isArray(w.tags) ? w.tags : [];
      const nextTags = graduateFromInbox
        ? Array.from(new Set([...baseTags.filter((t) => t !== 'inbox_temp'), 'kaoyan_core', 'ebbinghaus_due']))
        : baseTags;
      return { ...w, folderId: targetFolderId, tags: nextTags };
    });
    set({ words: nextWords });
    try {
      localStorage.setItem(STORAGE_KEY_VOCAB, JSON.stringify(nextWords));
    } catch {}
  },

  getFilteredWords: () => {
    const { words, activeFolderId, activeCategory } = get();
    const todayKey = getLocalDateKey();
    return words.filter((w) => {
      // 临时生词箱跨词单全局可见，方便统一分拣或移除
      if (activeCategory === 'inbox_temp') {
        return isWordInbox(w);
      }

      // 其余分类自动排除未分拣的临时生词，避免污染总词库进度
      if (isWordInbox(w)) return false;

      // 文件夹过滤
      if (activeFolderId && activeFolderId !== 'folder-default' && w.folderId !== activeFolderId) {
        return false;
      }

      // 体系分类过滤
      if (activeCategory === 'ebbinghaus_due') {
        return isWordDueForReview(w, todayKey);
      }
      if (activeCategory === 'kaoyan_core') {
        return w.tags?.includes('kaoyan_core');
      }
      if (activeCategory === 'ai_extracted') {
        return w.tags?.includes('ai_extracted');
      }
      if (activeCategory === 'mastered') {
        return isWordMastered(w);
      }
      return true;
    });
  },

  getCategoryCounts: () => {
    const { words, activeFolderId } = get();
    const todayKey = getLocalDateKey();
    const folderWords = words.filter((w) => {
      if (isWordInbox(w)) return false;
      if (activeFolderId === 'folder-default') return true;
      return w.folderId === activeFolderId;
    });

    return {
      all: folderWords.length,
      inbox_temp: words.filter(isWordInbox).length,
      ebbinghaus_due: folderWords.filter((w) => isWordDueForReview(w, todayKey)).length,
      kaoyan_core: folderWords.filter((w) => w.tags?.includes('kaoyan_core')).length,
      ai_extracted: folderWords.filter((w) => w.tags?.includes('ai_extracted')).length,
      mastered: folderWords.filter(isWordMastered).length
    };
  },

  // 动态计算每个文件夹的真实词数（排除临时生词箱；默认生词本与视图范围保持一致）
  getFolderCounts: () => {
    const { words } = get();
    const map = {};
    const studyable = words.filter((w) => !isWordInbox(w));
    studyable.forEach((w) => {
      const fid = w.folderId || 'folder-default';
      map[fid] = (map[fid] || 0) + 1;
    });
    map['folder-default'] = studyable.length;
    return map;
  },

  // 动态计算记忆留存率（排除未整理的临时生词箱，支持按当前词单统计）
  getRetentionRate: (scopeWords) => {
    const list = Array.isArray(scopeWords) ? scopeWords : get().words;
    return calculateRetentionRate(list);
  },

  // 基于每日学习计划生成今日智能背诵队列（真艾宾浩斯到期复习词优先，剩余名额补未学新词）
  getTodayPlanQueue: (sourceWords) => {
    const { words, studyPlan, studyStats, activeCategory, getFilteredWords } = get();
    const todayKey = getLocalDateKey();
    const dailyTarget = studyPlan?.dailyTarget || 30;
    const todayReviewed = studyStats?.date === todayKey ? (studyStats?.todayReviewed || 0) : 0;
    const reviewedSet = new Set(studyStats?.date === todayKey ? (studyStats?.reviewedIds || []) : []);
    const rawBaseList = Array.isArray(sourceWords) ? sourceWords : getFilteredWords();
    // 若在“到期复习”分类下暂无到期词，自动衔接未学新词，确保“开始今日学习”不会空队列
    const baseList = rawBaseList.length > 0
      ? rawBaseList
      : (activeCategory === 'ebbinghaus_due' ? words.filter((w) => !isWordInbox(w) && !isWordMastered(w)) : rawBaseList);

    // 过滤出待学池（非已掌握，除非当前正在查看“已掌握”分类）
    const unmasteredPool = activeCategory === 'mastered'
      ? baseList
      : baseList.filter((w) => !isWordMastered(w));

    const remainingTotal = unmasteredPool.length;
    const remainingToday = Math.max(0, dailyTarget - todayReviewed);
    const isGoalMet = todayReviewed >= dailyTarget;
    const batchSize = isGoalMet ? Math.min(20, dailyTarget) : remainingToday;

    // 排除今日已经背过的词，避免同日重复出现
    const candidates = unmasteredPool.filter((w) => !reviewedSet.has(w.id));
    const pool = candidates.length > 0 ? candidates : unmasteredPool;

    // 区分“真到期复习词”与“从未背过的新词”
    const dueReviewWords = pool
      .filter((w) => isWordDueForReview(w, todayKey))
      .sort((a, b) => {
        const dueA = a.nextReviewAt || '0000-00-00';
        const dueB = b.nextReviewAt || '0000-00-00';
        if (dueA !== dueB) return dueA.localeCompare(dueB);
        return (b.examFrequency || 0) - (a.examFrequency || 0);
      });
    const newWords = pool
      .filter(isWordNew)
      .sort((a, b) => (b.examFrequency || 0) - (a.examFrequency || 0));

    // 当两类词都有时，优先安排最多 50% 到期复习词 + 其余新词；若某类不足则由另一类补齐
    const maxReviewQuota = newWords.length > 0 ? Math.ceil(batchSize * 0.5) : batchSize;
    const pickedReviews = dueReviewWords.slice(0, maxReviewQuota);
    const remainingSlots = Math.max(0, batchSize - pickedReviews.length);
    const pickedNews = newWords.slice(0, remainingSlots);
    const stillLeft = Math.max(0, batchSize - pickedReviews.length - pickedNews.length);
    const extraReviews = stillLeft > 0 ? dueReviewWords.slice(pickedReviews.length, pickedReviews.length + stillLeft) : [];

    // 若筛选后仍有空额（例如“已掌握”复习），从 pool 补齐
    const chosenIds = new Set([...pickedReviews, ...extraReviews, ...pickedNews].map((w) => w.id));
    const fallbackFill = (pickedReviews.length + extraReviews.length + pickedNews.length) < batchSize
      ? pool.filter((w) => !chosenIds.has(w.id)).slice(0, batchSize - chosenIds.size)
      : [];

    const queue = [...pickedReviews, ...extraReviews, ...pickedNews, ...fallbackFill];
    const estimatedDays = remainingTotal > 0 ? Math.ceil(remainingTotal / dailyTarget) : 0;
    const estimatedFinishDate = estimatedDays > 0 ? addDaysToDateKey(todayKey, estimatedDays) : '已完成';

    return {
      queue,
      reviewCount: pickedReviews.length + extraReviews.length,
      newCount: pickedNews.length,
      dailyTarget,
      todayReviewed,
      remainingToday,
      remainingTotal,
      estimatedDays,
      estimatedFinishDate,
      isGoalMet
    };
  }
}));

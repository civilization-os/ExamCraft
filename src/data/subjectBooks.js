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

export const DEFAULT_SUBJECT_BOOKS = [
  {
    id: 'book-math-calculus',
    subject: '数学',
    title: '高等数学核心讲义',
    subtitle: '函数极限 · 微分中值定理 · 积分与微分方程',
    edition: '同济八版标准脉络',
    referenceTextbook: '同济大学《高等数学（第八版）》上/下册',
    theme: 'indigo',
    chapters: [
      {
        id: 'c-1',
        title: '第一章 函数与极限',
        summary: '对应同济《高数》第一章：从常量数学跨入变量数学的基石，用 $\\varepsilon-N$ 与 $\\varepsilon-\\delta$ 语言把“无限逼近”严格化。',
        estimatedMinutes: 65,
        topics: [
          {
            id: 't-1-1',
            title: '1.1 数列与函数的极限定义（$\\varepsilon-N / \\varepsilon-\\delta$ 语言）',
            labPreset: 'limit-epsilon',
            focusPoint: '极限的本质不是“到达终点”，而是“你敢提多小的误差要求 $\\varepsilon$，我就能找到界限 $N$（或邻域 $\\delta$）把后面所有点全部锁死在里面”。',
            commonPitfall: '误把「先给 $\\varepsilon$ 后找 $N$」的顺序搞反，或者以为极限等于函数值（极限只看去心邻域，根本不管 $x_0$ 当点有没有定义！）。',
            definition: '设函数 $f(x)$ 在点 $x_0$ 的某去心邻域内有定义。若存在常数 $A$，对任意给定的正数 $\\varepsilon > 0$，总存在正数 $\\delta > 0$，使得当 $0 < |x - x_0| < \\delta$ 时，恒有 $|f(x) - A| < \\varepsilon$，则称 $\\lim_{x \\to x_0} f(x) = A$。',
            plainIntuition: '想象你和机器加工厂打赌：甲方随便喊一个极苛刻的误差标准 $\\varepsilon$（比如 0.001mm），只要乙方永远能划出一个足够靠近目标的进料区间 $\\delta$（或序号 $N$），让区间里每一件产品都达标，那“无限逼近”就真正站住脚了。',
            whyNeeded: '牛顿与莱布尼茨早期微积分依赖模糊的“无穷小量”，引发了贝克莱悖论（无穷小一会儿当非零作分母，一会儿又当零被舍去）。为了消除逻辑危机，柯西与魏尔斯特拉斯引入静态不等式 $\\varepsilon-\\delta$ 语言，用纯粹的实数逻辑严格刻画动态趋近。',
            prerequisites: ['实数完备性与绝对值不等式', '邻域与去心邻域概念', '函数定义域与局部行为'],
            derivationSteps: [
              { title: '1. 先看痛点：静态公式怎么描述“动起来趋近”？', detail: '日常说“$x$ 越来越接近 $x_0$”没法写进数学证明。必须转换成“距离 $< \\varepsilon$”这种静态不等式。' },
              { title: '2. 关键博弈：为什么是 $\\forall \\varepsilon > 0,\\ \\exists \\delta > 0$？', detail: '$\\varepsilon$ 代表误差挑战，必须**任意小**；$\\delta$ 是随 $\\varepsilon$ 缩小的应对邻域（$\\delta$ 依赖 $\\varepsilon$，通常 $\\varepsilon$ 越小，$\\delta$ 也越小，或数列中 $N$ 越大）。' },
              { title: '3. 易漏条件：为什么写 $0 < |x - x_0| < \\delta$？', detail: '$0 < |x-x_0|$ 专门抠掉了 $x = x_0$ 这一点！因此哪怕函数在 $x_0$ 处没定义或突然跳走，左右两侧只要平滑趋向 $A$，极限依然存在。' }
            ],
            workedExample: {
              problem: '用数列极限思考：已知 $x_n = 1 + \\frac{(-1)^n}{n}$，当要求误差严格小于 $\\varepsilon = 0.05$ 时，至少从第几项往后全部满足 $|x_n - 1| < 0.05$？',
              analysis: '计算 $|x_n - 1| = \\left|\\frac{(-1)^n}{n}\\right| = \\frac{1}{n}$。要使 $\\frac{1}{n} < 0.05 = \\frac{1}{20}$，只需 $n > 20$。因此取 $N = 20$，从第 21 项起所有点全被锁在 $(0.95, 1.05)$ 误差带内。'
            },
            quickCheck: {
              question: '关于极限 $\\lim_{x \\to x_0} f(x) = A$，以下说法正确的是哪一项？',
              options: [
                '函数 $f(x)$ 在 $x_0$ 处必须有定义，否则极限不存在',
                '可以先把 $\\delta$ 固定下来，再去任意调整 $\\varepsilon$',
                '$f(x_0)$ 的取值完全不影响 $\\lim_{x \\to x_0} f(x)$ 是否存在',
                '当 $x$ 越来越接近 $x_0$ 时，$|f(x) - A|$ 必须单调递减'
              ],
              answerIndex: 2,
              explanation: '极限只关心去心邻域 $0 < |x-x_0| < \\delta$ 内的趋势，与 $x_0$ 本身是否有定义或取何值无关；且允许震荡趋近（如 $(-1)^n/n$），无需单调递减。'
            },
            notes: '',
            completed: false
          },
          {
            id: 't-1-2',
            title: '1.2 无穷小比较与泰勒展开精度控制',
            labPreset: 'limit-epsilon',
            focusPoint: '乘除因子用一阶等价无穷小，遇到「加减相消」必须用泰勒展开保留到消不掉的第一项！',
            commonPitfall: '最致命的错误就是在加减法里直接把 $\\sin x - x$ 中的 $\\sin x$ 替换成 $x$，算出假答案 $0$（真实主部是 $-\\frac{1}{6}x^3$！）。',
            definition: '若 $\\lim \\alpha = 0$ 且 $\\lim \\beta = 0$，当 $\\lim \\frac{\\beta}{\\alpha} = 1$ 时称 $\\alpha \\sim \\beta$；若函数在 $x_0$ 有 $n$ 阶导，泰勒公式给出多项式局部逼近：$f(x) = \\sum_{k=0}^n \\frac{f^{(k)}(x_0)}{k!}(x-x_0)^k + o((x-x_0)^n)$。',
            plainIntuition: '两辆车都开往终点（极限为 0），做除法比快慢就像只看一档速度；可一旦做减法比差距，头一档速度正好抵消了，就必须把二阶加速度、三阶急动度（高阶项）全都请出来分高低。',
            whyNeeded: '面对 $\\frac{0}{0}$ 未定式直接代入会彻底失效；而等价无穷小只保留了“一阶近似”，遇到分子分母加减相消时会丢光有效主部，因此需要泰勒展开来精准控制展开阶数。',
            prerequisites: ['函数极限的四则运算性质', '高阶导数计算', '常用麦克劳林展开式'],
            derivationSteps: [
              { title: '1. 记住展开铁律：上下同阶原则', detail: '看分母（或分子）的最低次幂是 $x^k$，加减项就全部泰勒展开到 $o(x^k)$ 为止。' },
              { title: '2. 为什么 $\\sin x - x$ 不能直接等价成 $x - x = 0$？', detail: '$\\sin x = x - \\frac{x^3}{6} + o(x^3)$，一阶项 $x$ 相消后真正决定极限趋势的是三阶项 $-\\frac{1}{6}x^3$。' }
            ],
            workedExample: {
              problem: '求极限 $\\lim_{x \\to 0} \\frac{x - \\sin x}{x^3}$。',
              analysis: '分母是 $x^3$，将 $\\sin x$ 展开到 $x^3$ 阶：$\\sin x = x - \\frac{x^3}{6} + o(x^3)$。代入分子得 $\\frac{\\frac{1}{6}x^3 + o(x^3)}{x^3} \\to \\frac{1}{6}$。'
            },
            quickCheck: {
              question: '当 $x \\to 0$ 时，下列极限计算最安全可靠的方法是？',
              options: [
                '加减运算中直接把 $\\tan x$ 和 $\\sin x$ 都替换成 $x$',
                '分母为 $x^4$ 时，把分子的 $\\cos x$ 泰勒展开到 $x^4$ 项后合并',
                '永远把函数展开到 1 阶即可',
                '只要是 $\\frac{0}{0}$ 型就一定先做洛必达十次'
              ],
              answerIndex: 1,
              explanation: '按照“上下同阶原则”，分母为 $x^4$ 时展开到 $x^4$ 项即可完整保留相消后的有效主部，既不丢失精度也不做多余高阶计算。'
            },
            notes: '',
            completed: false
          },
          {
            id: 't-1-3',
            title: '1.3 函数的连续性与闭区间连续函数性质',
            labPreset: 'limit-epsilon',
            focusPoint: '连续意味着「函数在这一点不跳崖、不断裂」，从而保证了闭区间上必然取到最值、必能跨越零点。',
            commonPitfall: '零点定理必须同时检查「闭区间连续」和「端点异号 $f(a)f(b)<0$」，缺一不可；开区间哪怕连续也未必有最值（如 $1/x$ 在 $(0,1)$ 无界）。',
            definition: '若 $\\lim_{x \\to x_0} f(x) = f(x_0)$，即左极限 = 右极限 = 该点函数值，则称 $f(x)$ 在 $x_0$ 处连续。',
            plainIntuition: '你从海拔 100 米的营地不瞬移地步行到海拔 300 米的山顶，路上必定经过 200 米的等高线（介值定理），而且整趟路必然有最高点和最低点（最值定理）。',
            whyNeeded: '连续性排除了跳跃与无穷大断崖，是微积分中一切存在性定理（求方程根、中值定理构造）得以成立的最底层保障。',
            prerequisites: ['左极限与右极限概念', '间断点第一类/第二类分类', '闭区间实数集基本性质'],
            notes: '',
            completed: false
          }
        ]
      },
      {
        id: 'c-2',
        title: '第二、三章 导数、微分与中值定理',
        summary: '对应同济《高数》第二至三章：从瞬时变化率到线性局部近似，再用中值定理打通“局部导数”与“整体函数性态”的桥梁。',
        estimatedMinutes: 75,
        topics: [
          {
            id: 't-2-1',
            title: '2.1 导数与微分的本质：以直代曲的线性化',
            labPreset: 'derivative-tangent',
            focusPoint: '导数是“瞬时变化率的数值”，微分是“用切线增量 $\\mathrm{d}y = f\'(x_0)\\Delta x$ 近似代替曲线真实增量 $\\Delta y$”，两者误差比 $\\Delta x$ 更小一个量级。',
            commonPitfall: '一元函数里“可导 $\\iff$ 可微”，但“在 $x_0$ 处连续”只是必要条件而非充分条件（例如 $y=|x|$ 在 $x=0$ 连续却有尖角，不可导！）。',
            definition: '导数 $f\'(x_0) = \\lim_{\\Delta x \\to 0} \\frac{f(x_0+\\Delta x)-f(x_0)}{\\Delta x}$；若增量可表为 $\\Delta y = A\\Delta x + o(\\Delta x)$，则称可微，线性主部 $\\mathrm{d}y = A\\Delta x$ 称为函数的微分。',
            plainIntuition: '用放大镜把一条平滑曲线放大一万倍，它在局部看起来几乎就是一条直线段——微分就是用这条直线切线的增量去估算曲线变化，省时又可控。',
            whyNeeded: '平均变化率无法刻画非匀速运动在某一时刻的瞬时速度；而非线性函数在局部极其复杂，微分的引入将局部曲线用切线替代，开启了工程与物理中最核心的线性近似思想。',
            prerequisites: ['极限定义与 $\\frac{0}{0}$ 极限计算', '直线斜率与切线几何意义', '无穷小阶的概念'],
            notes: '',
            completed: false
          },
          {
            id: 't-2-2',
            title: '2.2 微分中值定理（罗尔、拉格朗日、柯西）',
            labPreset: 'derivative-tangent',
            focusPoint: '中值定理是连接「全局端点增量 $f(b)-f(a)$」与「内部某一点切线斜率 $f\'(\\xi)$」的唯一桥梁。',
            commonPitfall: '验证罗尔定理时经常忘记写「在 $[a,b]$ 连续、在 $(a,b)$ 可导」；其实它们共同的源头只是“光滑山峰在最高点处切线水平”。',
            definition: '拉格朗日中值定理：若 $f(x)$ 在 $[a,b]$ 连续、在 $(a,b)$ 可导，则至少存在一点 $\\xi \\in (a,b)$，使 $f(b) - f(a) = f\'(\\xi)(b - a)$。',
            plainIntuition: '两小时开车走完 200 公里（平均时速 100 km/h），途中哪怕一会儿快一会儿慢，仪表盘瞬时速度在某个瞬间一定刚好指到过 100 km/h！',
            whyNeeded: '导数只能看某一个点的局部倾斜度，凭局部信息如何严格证明函数整体一定单调、或者 $f(b)>f(a)$？中值定理就是把局部导数性质“推向全局”的翻译器。',
            prerequisites: ['闭区间连续函数最值定理', '费马引理（极值点必要条件）', '罗尔定理与辅助函数构造'],
            notes: '',
            completed: false
          }
        ]
      },
      {
        id: 'c-3',
        title: '第四、五章 不定积分与定积分',
        summary: '对应同济《高数》第四至五章：用黎曼和思想求不规则总量，并用牛顿-莱布尼茨公式把求和极限化为求原函数。',
        estimatedMinutes: 75,
        topics: [
          {
            id: 't-3-1',
            title: '3.1 定积分（黎曼和极限）与微积分基本定理',
            labPreset: 'integral-riemann',
            focusPoint: '定积分的物理哲学是「微元法（大化小、以不变代变、积零为整）」，而牛顿-莱布尼茨公式奇迹般地把无穷求和变成了求原函数两头相减！',
            commonPitfall: '使用牛顿-莱布尼茨公式前，若积分区间内有瑕点或原函数分段不连续，直接代入端点会彻底出错！',
            definition: '定积分 $\\int_a^b f(x)\\mathrm{d}x = \\lim_{\\lambda \\to 0} \\sum_{i=1}^n f(\\xi_i)\\Delta x_i$；若 $F\'(x)=f(x)$ 在 $[a,b]$ 连续，则 $\\int_a^b f(x)\\mathrm{d}x = F(b) - F(a)$。',
            plainIntuition: '想知道一段不断变化的加速汽车总共跑了多远：先切成无数个 0.001 秒极短切片，每片里速度几乎恒定（矩形面积），再把所有窄矩形拼起来——而原函数就像里程表，直接拿终点里程减起点里程就完事了！',
            whyNeeded: '面对曲边梯形面积、变力做功等非均匀累加问题，初等乘法公式失效，只能先“分割—近似—求和—取极限”；但硬算黎曼和极限极其繁琐，微积分基本定理打通了微分与积分的互逆关系。',
            prerequisites: ['导数与原函数（不定积分）', '数列的和式极限思想', '变限积分函数求导定理'],
            notes: '',
            completed: false
          }
        ]
      }
    ]
  },
  {
    id: 'book-math-linalg',
    subject: '数学',
    title: '线性代数脉络全书',
    subtitle: '行列式 · 矩阵秩 · 向量空间与特征分解',
    edition: '同济线性代数体系',
    referenceTextbook: '同济大学《工程数学·线性代数（第七版）》',
    theme: 'indigo',
    chapters: [
      {
        id: 'c-la-1',
        title: '第一章至第二章 行列式与矩阵',
        summary: '对应同济《线性代数》第一、二章：用矩阵把多维线性方程组与线性变换编码为单一代数对象。',
        estimatedMinutes: 55,
        topics: [
          {
            id: 't-la-1-1',
            title: '1.1 行列式与矩阵的本质差异',
            labPreset: 'matrix-transform',
            focusPoint: '矩阵本身不是一个数，而是一张「线性变换的操作说明书」；行列式 $|A|$ 才是一个标量数，代表这个变换把空间面积/体积放大了几倍。',
            commonPitfall: '把矩阵加减与行列式拆分混为一谈：$|A+B| \\ne |A|+|B|$，矩阵乘法更是不满足交换律 $AB \\ne BA$！',
            definition: '矩阵 $A_{m\\times n}$ 是由 $m\\times n$ 个数排成的数表；$n$ 阶行列式 $|A|$ 是一个标量数，几何上表示线性变换对 $n$ 维有向体积的缩放倍数（$|A|=0$ 说明空间被压扁降维、不可逆）。',
            plainIntuition: '矩阵就像一只给空间做拉伸旋转的“黑盒机器”，行列式则是衡量这台机器会不会把立体盒子压成纸片（体积变 0 导致信息丢失、回不去了）的检测仪。',
            whyNeeded: '求解一元方程只需标量除法，但处理上千个联立方程时逐一消元不仅凌乱且难以抽象结构。引入矩阵将方程组写成 $Ax=b$，引入行列式快速判定可逆性。',
            prerequisites: ['二元/三元线性方程组消元法', '排列与逆序数概念'],
            notes: '',
            completed: false
          },
          {
            id: 't-la-1-2',
            title: '1.2 矩阵的秩与初等变换',
            labPreset: 'matrix-transform',
            focusPoint: '秩 $r(A)$ 就是矩阵里「真正互不冗余、独当一面的有效方程/维度个数」，初等变换则是剥掉冗余伪装的“X光机”。',
            commonPitfall: '做初等行变换求秩或解方程时，千万不能顺手混用列变换——求非齐次方程组解只能做初等行变换！',
            definition: '矩阵 $A$ 中非零子式的最高阶数称为矩阵的秩 $r(A)$；初等变换不改变矩阵的秩。',
            plainIntuition: '给你 10 条线索，结果有 7 条是前 3 条绕着弯重复说的话，那真正有用的信息量其实只有 3（秩 = 3）。',
            whyNeeded: '方程表面行数再多，只要彼此线性相关就提供不了新约束。必须引入秩提取真实自由度与有效约束数。',
            prerequisites: ['行列式按行展开与非零子式', '逆矩阵定义'],
            notes: '',
            completed: false
          }
        ]
      },
      {
        id: 'c-la-2',
        title: '第三章至第五章 向量、方程组与特征值',
        summary: '对应同济《线性代数》第三至五章：打通几何空间、解集合与对角化降维解耦的核心工具链。',
        estimatedMinutes: 65,
        topics: [
          {
            id: 't-la-2-1',
            title: '2.1 特征值与特征向量（矩阵相似对角化）',
            labPreset: 'matrix-transform',
            focusPoint: '特征向量是在矩阵变换中「方向死活不转、只发生纯粹伸缩」的黄金坐标轴，找到它们就能把耦合高维系统瞬间拆解成独立标量问题。',
            commonPitfall: '求特征向量时忘了“特征向量必须是非零向量”，且 $n$ 阶矩阵不一定总能对角化（必须凑够 $n$ 个线性无关特征向量）。',
            definition: '设 $A$ 为 $n$ 阶矩阵，若存在数 $\\lambda$ 及非零向量 $\\alpha$ 使 $A\\alpha = \\lambda\\alpha$，则称 $\\lambda$ 为特征值，$\\alpha$ 为对应特征向量。',
            plainIntuition: '一般矩阵变换会把物体又拧又拉；但在几个特定方向上，物体只被拉长或缩短 $\\lambda$ 倍而完全不偏转。顺着这几根不动轴建坐标系，复杂的矩阵瞬间退化成对角线数字！',
            whyNeeded: '计算 $A^{100}$ 或解耦合微分方程组极度困难；一旦找到特征基完成对角化 $P^{-1}AP=\\Lambda$，复杂的多维耦合瞬间退化为相互独立的标量乘法。',
            prerequisites: ['齐次线性方程组基础解系', '向量线性无关与基变换', '矩阵相似关系'],
            notes: '',
            completed: false
          }
        ]
      }
    ]
  },
  {
    id: 'book-408-ds',
    subject: '408',
    title: '408 数据结构与算法',
    subtitle: '线性结构 · 树与图 · 查找排序与复杂度',
    edition: '严蔚敏教材体系',
    referenceTextbook: '严蔚敏《数据结构（C语言版）》',
    theme: 'cyan',
    chapters: [
      {
        id: 'c-ds-1',
        title: '第一章至第三章 绪论、线性表、栈与队列',
        summary: '对应严蔚敏《数据结构》前四章：理解逻辑结构与物理存储的权衡，掌握受限线性结构的应用模型。',
        estimatedMinutes: 55,
        topics: [
          {
            id: 't-ds-1-1',
            title: '1.1 顺序表与链表的存储结构权衡',
            labPreset: 'ds-structure',
            focusPoint: '没有“绝对更好”的数据结构，只有时空权衡：顺序表靠连续地址实现 $O(1)$ 随机定位，链表靠指针串联实现 $O(1)$ 插入删除。',
            commonPitfall: '很多同学误以为“链表插入永远是 $O(1)$”——其实如果只给了位序 `i` 而没给前置指针，先从头找到第 `i-1` 个节点依然需要 $O(n)$！',
            definition: '顺序表用物理地址连续的存储单元存放元素；链表通过指针域串联任意物理位置的节点。',
            plainIntuition: '顺序表像电影院连号座位，想找第 8 排 6 座一秒算清在哪，但中间硬加一个人后面一整排都得往右挪；链表像寻宝接龙，每个人手里攥着下个人的纸条，插队只需改两张纸条，但找第 8 个人必须从第 1 个问过去。',
            whyNeeded: '业务场景既需要高频随机查询，又需要频繁增删，单一内存布局无法兼顾，必须引入两种物理实现对照权衡。',
            prerequisites: ['C 语言数组内存连续分配与指针', '时间复杂度大 $O$ 渐进符号'],
            notes: '',
            completed: false
          },
          {
            id: 't-ds-1-2',
            title: '1.2 栈（LIFO）与循环队列（FIFO）',
            labPreset: 'ds-structure',
            focusPoint: '“受限”不是缺陷，而是为了用结构约束消除人为误操作；循环队列用取模运算彻底解决顺序存储“假溢出”。',
            commonPitfall: '循环队列判满条件 `(rear + 1) % MaxSize == front` 默认会浪费一个空存储单元，计算当前元素个数务必写 `(rear - front + MaxSize) % MaxSize`。',
            definition: '栈仅在栈顶做后进先出（LIFO）操作；队列一端入、一端出（FIFO）。',
            plainIntuition: '栈像羽毛球筒，最后塞进去的球一定最先拿出来（天然匹配函数调用与递归返回）；队列像食堂窗口排队，先来先吃。',
            whyNeeded: '自由线性表太灵活，无法直接表达“最近打开必须最先关闭”的递归上下文保存和公平调度语义；顺序队列下标一直右移会产生空间浪费（假溢出），于是改用环形取模。',
            prerequisites: ['线性表的顺序/链式实现', '取模运算（环状下标映射）', '函数调用与递归思想'],
            notes: '',
            completed: false
          }
        ]
      },
      {
        id: 'c-ds-2',
        title: '第五章至第八章 树、图、查找与排序',
        summary: '对应严蔚敏教材后半部分：从一维线性迈向层次化与网状关系建模，把查找与排序效率推进至对数极限。',
        estimatedMinutes: 70,
        topics: [
          {
            id: 't-ds-2-1',
            title: '2.1 平衡二叉树（AVL）与 B 树索引思想',
            labPreset: 'ds-structure',
            focusPoint: '把二分查找的 $O(\\log_2 n)$ 树高从“靠运气”变成“靠旋转强制维持”；B 树则为了让每次磁盘 I/O 读回尽量多关键字而“压扁树高”。',
            commonPitfall: 'AVL 树四种失衡调整中，LR 与 RL 双旋本质上都是把“拐弯的孩子先拉直，再整体转成平衡树”。',
            definition: 'AVL 树任意节点左右子树高度差绝对值 $\\le 1$；B 树是多路平衡查找树，单节点存多关键字并分出多棵子树。',
            plainIntuition: '普通二叉排序树遇到按序插入的数据会歪成一条斜线（查找效率直接退化成慢吞吞的链表）；AVL 就像自平衡不倒翁，一歪超过 1 层就原地旋转矫正；B 树则把“细高大楼”改成“矮胖大厦”，坐电梯（磁盘 I/O）两三层就能直达任意房间。',
            whyNeeded: '普通 BST 会因输入序列有序而退化为 $O(n)$ 链表；外存中磁盘 I/O 比 CPU 比较慢成千上万倍，迫切需要降低树高。',
            prerequisites: ['二叉树遍历与深度计算', '二叉排序树（BST）左小右大性质', '磁盘块 I/O 代价常识'],
            notes: '',
            completed: false
          }
        ]
      }
    ]
  },
  {
    id: 'book-408-os',
    subject: '408',
    title: '408 操作系统精解',
    subtitle: '进程调度 · PV 同步 · 虚拟内存与 I/O',
    edition: '汤小丹教材体系',
    referenceTextbook: '汤小丹《计算机操作系统（第四/五版）》',
    theme: 'cyan',
    chapters: [
      {
        id: 'c-os-1',
        title: '第二章 进程描述、同步与死锁',
        summary: '对应汤小丹《操作系统》第二至三章：把静态程序变成动态并发实体，解决资源竞争与时序混乱。',
        estimatedMinutes: 60,
        topics: [
          {
            id: 't-os-1-1',
            title: '1.1 进程（Process）概念与 PCB 的引入',
            labPreset: 'os-mechanism',
            focusPoint: '「程序」只是硬盘上死的文件，「进程」是跑起来的活实体；没有 PCB 就没有操作系统感知这个进程的抓手。',
            commonPitfall: '千万注意状态转换限制：“就绪态”只能由调度选中变“运行态”，“等待/阻塞态”即使资源到了也只能先回“就绪态”，不能直接跳上 CPU 运行！',
            definition: '进程是程序的一次执行过程，是系统进行资源分配和调度的基本独立单位；PCB 是进程存在的唯一标志。',
            plainIntuition: '菜谱（程序）只有一份，但十位厨师按同一份菜谱炒菜，每个人炒到第几步、占着哪个灶台，全记在各自的“工单卡片（PCB）”上。',
            whyNeeded: '多道并发环境下同一份静态代码会被多个用户同时执行，必须抽象出动态“进程”实体与描述表 PCB 来保存各自的寄存器现场与资源清单。',
            prerequisites: ['程序计数器（PC）与寄存器上下文', '中断机制与 CPU 切换原理'],
            notes: '',
            completed: false
          },
          {
            id: 't-os-1-2',
            title: '1.2 信号量机制与 P / V 原语操作',
            labPreset: 'os-mechanism',
            focusPoint: '信号量 $S$ 大于 0 表示可用资源数，小于 0 时其绝对值恰恰等于正在队列里排队阻塞的进程数；切记“先申同步、再加互斥”，顺序反了必死锁！',
            commonPitfall: '生产者-消费者写反 `P(mutex)` 和 `P(empty)`：如果拿着锁去等空缓冲区，自己挂起却死抓着锁不放，别人永远进不来释放缓冲区——当场死锁！',
            definition: '信号量是带等待队列的整型变量，仅能通过原语 `wait(P)`（先减 1，若 $<0$ 则阻塞）和 `signal(V)`（先加 1，若 $\\le 0$ 则唤醒）访问。',
            plainIntuition: '早期的自旋锁像在厕所门外不停敲门空等（浪费 CPU）；信号量则是领个叫号小票去旁边椅子睡觉（让权等待），里面的人出来按号铃叫醒你！',
            whyNeeded: '硬件忙等待持续白烧 CPU，且难以协调复杂的前驱先后时序；信号量用极简的原子计数 + 阻塞队列统一解决了互斥与同步。',
            prerequisites: ['临界资源与临界区互斥原则', '原语的原子性（关中断实现）', '进程阻塞态与唤醒机制'],
            notes: '',
            completed: false
          }
        ]
      },
      {
        id: 'c-os-2',
        title: '第四章至第五章 内存管理与虚拟存储器',
        summary: '对应汤小丹教材第四至五章：打破物理内存容量天花板，为每个进程隔离出独立连续的地址空间。',
        estimatedMinutes: 55,
        topics: [
          {
            id: 't-os-2-1',
            title: '2.1 分页存储与虚拟内存机制',
            labPreset: 'os-mechanism',
            focusPoint: '分页把连续逻辑地址“切碎塞进零散页框”从而消灭外部碎片；虚拟内存利用“80/20 局部性规律”让 4GB 程序也能在 1GB 物理内存跑起来。',
            commonPitfall: '做地址变换题时，先看页面大小是不是 $2^k$ 字节：页内偏移地址在物理页中原封不动照抄，变的只是前面的「逻辑页号 $\\to$ 物理页框号」！',
            definition: '将进程逻辑地址划分为等长“页”，物理内存划分为等长“页框”，通过页表映射；结合请求调页与置换，按需装入页面即可运行。',
            plainIntuition: '你想看一本 1000 页厚书（大程序），但书桌只有巴掌大（物理内存）。你根本不需要一次把 1000 页全摊在桌上，桌面只放当前翻到的那 10 页，翻到后面再按需从书包（磁盘交换区）拿上桌就行！',
            whyNeeded: '连续分区极易产生无法利用的小碎片，且大程序装不下物理内存就会彻底跑不起来；离散分页 + 按需调页一举突破物理容量与连续性双重枷锁。',
            prerequisites: ['逻辑地址与物理地址重定位', '程序时间/空间局部性原理', 'MMU 硬件与缺页中断'],
            notes: '',
            completed: false
          }
        ]
      }
    ]
  },
  {
    id: 'book-english-reading',
    subject: '英语',
    title: '考研英语长难句与阅读',
    subtitle: '句法树模型 · 修饰剥离 · 命题逻辑',
    edition: '结构化阅读体系',
    referenceTextbook: '考研英语大纲标准语法与真题篇章分析体系',
    theme: 'emerald',
    chapters: [
      {
        id: 'c-en-1',
        title: '第一章 句法主干与从句嵌套体系',
        summary: '用形式化句法树思维拆解 40 词以上英文长难句，区分核心谓语与层层修饰语。',
        estimatedMinutes: 45,
        topics: [
          {
            id: 't-en-1-1',
            title: '1.1 英文长难句“主干 + 修饰扩展”原理',
            focusPoint: '再长的英文句子也只有一个真正的「中心谓语动词」，其余带引导词或非谓语的成分统统都是挂在主干上的修饰插件。',
            commonPitfall: '把过去分词作后置定语（如 `the report published yesterday`）当成整个句子的核心谓语动词，导致主句断错！',
            definition: '任何英文复杂句的底层都可归约为五大基本句型（SV/SVO 等）的组合，多出来的长度主要来自从句、非谓语动词短语、介词短语与同位/插入成分对主干的嵌套修饰。',
            plainIntuition: '把英语长句看成圣诞树：主谓宾是树干，所有定语从句、状语从句、介词短语都是挂在枝干上的彩灯；先砍掉彩灯看清主干在说什么，再把彩灯按箭头挂回对应的词身上！',
            whyNeeded: '逐词顺译英文长句往往读到后面忘记前面主语是谁，因为英语倾向“先抛结论再把修饰条件后置”。引入主干剥离模型后可以精准锁定逻辑归属。',
            prerequisites: ['英语五大基本句型', '谓语动词与非谓语动词形式辨析'],
            notes: '',
            completed: false
          }
        ]
      }
    ]
  },
  {
    id: 'book-politics-core',
    subject: '政治',
    title: '考研政治核心考点精粹',
    subtitle: '马原哲学体系 · 历史演进与理论架构',
    edition: '统编教材脉络',
    referenceTextbook: '教育部统编《马克思主义基本原理》《中国近现代史纲要》',
    theme: 'crimson',
    chapters: [
      {
        id: 'c-po-1',
        title: '第一编 马克思主义基本原理体系',
        summary: '按“物质世界本原—辩证联系发展—认识实践规律—社会历史动力”的公理化逻辑串联考点。',
        estimatedMinutes: 50,
        topics: [
          {
            id: 't-po-1-1',
            title: '1.1 实践的观点与认识论的飞跃机制',
            focusPoint: '「实践」既是认识的唯一来源和动力，也是检验真理的唯一标准；认识不是一次拍板，而是“感性 → 理性 → 实践检验”的螺旋上升。',
            commonPitfall: '选择题高频陷阱：“直接经验和间接经验”只是获取知识的途径，归根到底一切真知都来源于「实践」，不要选成“直接经验比间接经验更重要”！',
            definition: '实践是人类能动地改造世界的社会性的物质活动，具有直接现实性、自觉能动性和社会历史性。',
            plainIntuition: '想知道梨子什么味，自己啃一口才是真正实践；光在脑子里空想一千遍，永远分不清错觉和真理——只有“动手改世界”才能把主观和客观对接上。',
            whyNeeded: '旧唯物主义离开人的实践活动去消极反映客体，导致无法解释认识如何检验真理；引入“实践”作为主客体交互中介，科学回答了认识来源与真理检验标准。',
            prerequisites: ['物质与意识辩证关系', '感性认识与理性认识的区分'],
            notes: '',
            completed: false
          }
        ]
      }
    ]
  }
];

const DEFAULT_BOOKS_BY_ID = new Map(DEFAULT_SUBJECT_BOOKS.map((b) => [b.id, b]));
const DEFAULT_TOPICS_BY_ID = new Map();
DEFAULT_SUBJECT_BOOKS.forEach((b) => {
  (b.chapters || []).forEach((ch) => {
    (ch.topics || []).forEach((t) => {
      DEFAULT_TOPICS_BY_ID.set(t.id, t);
    });
  });
});

function isUntouchedLegacyBook(book) {
  if (!book || !DEFAULT_BOOKS_BY_ID.has(book.id)) return false;
  const chapters = Array.isArray(book.chapters) ? book.chapters : [];
  if (chapters.length === 0) return true;
  return chapters.every((ch) => {
    const hasLegacySummary = !ch.summary || ch.summary === '待补充具体学习内容';
    const topics = Array.isArray(ch.topics) ? ch.topics : [];
    const noUserProgress = topics.every((t) => !t.completed && !(t.notes && t.notes.trim()));
    const isPlaceholderTopic = topics.length === 0 || (topics.length === 1 && /核心概念与基本框架$/.test(topics[0]?.title || ''));
    return hasLegacySummary && noUserProgress && isPlaceholderTopic;
  });
}

export function normalizeCourseBook(book) {
  if (!book || typeof book !== 'object') return book;

  if (isUntouchedLegacyBook(book)) {
    const richDefault = DEFAULT_BOOKS_BY_ID.get(book.id);
    if (richDefault) return richDefault;
  }

  const chapters = Array.isArray(book.chapters) ? book.chapters : [];
  return {
    ...book,
    referenceTextbook: book.referenceTextbook || getSuggestedTextbookForSubject(book.subject),
    theme: book.theme || getThemeForSubject(book.subject),
    chapters: chapters.map((ch, idx) => {
      const existingTopics = Array.isArray(ch.topics) ? ch.topics : [];
      const normalizedTopics = existingTopics.length > 0
        ? existingTopics.map((topic, tIdx) => {
            const presetRich = DEFAULT_TOPICS_BY_ID.get(topic.id);
            const brief = String(topic.brief || '').trim();
            const definition = String(
              topic.definition || presetRich?.definition || ''
            ).trim();
            const whyNeeded = String(
              topic.whyNeeded || presetRich?.whyNeeded || ''
            ).trim();
            const prerequisites = normalizePrerequisites(topic.prerequisites || presetRich?.prerequisites);
            return {
              ...presetRich,
              ...topic,
              id: topic.id || `${ch.id || `ch-${idx}`}-t-${tIdx}`,
              title: topic.title || `${idx + 1}.${tIdx + 1} 核心概念`,
              brief,
              focusPoint: topic.focusPoint || presetRich?.focusPoint || '',
              commonPitfall: topic.commonPitfall || presetRich?.commonPitfall || '',
              plainIntuition: topic.plainIntuition || presetRich?.plainIntuition || '',
              labPreset: topic.labPreset || presetRich?.labPreset || '',
              definition,
              whyNeeded,
              prerequisites,
              derivationSteps: Array.isArray(topic.derivationSteps) && topic.derivationSteps.length > 0
                ? topic.derivationSteps
                : (presetRich?.derivationSteps || []),
              workedExample: topic.workedExample || presetRich?.workedExample || null,
              quickCheck: topic.quickCheck || presetRich?.quickCheck || null,
              keyPoints: topic.keyPoints || definition || brief,
              notes: typeof topic.notes === 'string' ? topic.notes : '',
              completed: Boolean(topic.completed)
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
              completed: false
            }
          ];

      return {
        id: ch.id || `ch-${idx}`,
        title: ch.title || `第 ${idx + 1} 章`,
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

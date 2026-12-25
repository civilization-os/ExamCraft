# ExamCraft AI Workbench (多模态智能组卷与在线考练工作台)

<p align="center">
  <a href="https://github.com/civilization-os/ExamCraft/releases/tag/v2.9.1"><img src="https://img.shields.io/badge/Release-v2.9.1-blue.svg?logo=github" alt="Release v2.9.1"></a>
  <a href="https://github.com/civilization-os/ExamCraft/actions/workflows/docker-publish.yml"><img src="https://github.com/civilization-os/ExamCraft/actions/workflows/docker-publish.yml/badge.svg" alt="Docker 发布状态"></a>
  <a href="https://github.com/users/civilization-os/packages?repo_name=ExamCraft"><img src="https://img.shields.io/badge/GHCR-Docker%20Package-2496ED?logo=docker&logoColor=white" alt="GitHub 容器镜像"></a>
  <a href="https://github.com/civilization-os/ExamCraft/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="开源协议: MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white" alt="Node.js 20+">
  <img src="https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black" alt="React 18">
  <img src="https://img.shields.io/badge/Vite-5.4-646CFF?logo=vite&logoColor=white" alt="Vite 5">
  <img src="https://img.shields.io/badge/KaTeX-0.19-38B2AC" alt="KaTeX 矢量公式排版">
  <a href="https://github.com/civilization-os/ExamCraft/pulls"><img src="https://img.shields.io/badge/PRs-欢迎贡献-brightgreen.svg" alt="欢迎 PR"></a>
</p>

<p align="center">
  <a href="./README.md">English</a> · <b>简体中文</b>
</p>

---

> **ExamCraft AI Workbench** 是基于 **Google Stitch** 原型设计规范与统一大模型调用引擎打造的现代化 Web 智能组卷与在线考练工作台。采用 **Node.js + React + Tailwind CSS** 架构，提供高还原度、全交互沉浸式的考题生成、在线实战模考与考情诊断一体化体验。

---

## 🌟 核心功能特色

### 0.0028 Material Design 3 规范精修、无障碍聚焦与胶囊导航升级 (v2.9.1) 🆕
- **M3 视觉令牌、对比度与动效曲线（`src/index.css`）**：补齐 Material Design 3 层级表面（`.m3-surface-1/2/3`）、交互态层（`.m3-state-layer`）与标准/强调缓动令牌；强化浅/深色 `--ec-outline` 边界对比度，补充 `@media (forced-colors: active)` 高对比度回退、全局 `:focus-visible` 焦点环、`.skip-link` 跳过导航、`text-wrap: balance`、`touch-action: manipulation`、标准滚动条样式、`@media (pointer: coarse)` 触控热区保护以及完整的 `prefers-reduced-motion: reduce` 支持；移除 `.scrollbar-none` 的 `scroll-snap-type: x proximity`，修复移动端 36 周打卡热力墙自动滚动定位到今日的问题。
- **M3 胶囊导航与语义地标（`Header.jsx` / `App.jsx`）**：桌面主导航、子分区导航与移动端底部导航栏全面升级为 M3 胶囊指示器（移动端含 `48×28px` 椭圆选中胶囊 `layoutId="activeMobileNavPill"`、激活态实心图标、`aria-current="page"` 与 `aria-label` 地标），移除重复 `type="button"` 属性并将移动端底栏文字提升至 `11px`。
- **焦点管理、最小字号与键盘可达性（`GlobalToastHost.jsx` / `MobileBottomSheet.jsx` / `DashboardView.jsx` / `VocabularyFlashcardsView.jsx`）**：通知条采用「入慢出快」M3 曲线并支持 `Esc` 关闭；底部抽屉 `MobileBottomSheet` 补齐打开移入与关闭还原焦点逻辑；抬高热力墙坐标/封面微标/顶栏等级徽标最小字号至 `10.5px–11px`；近 14 天背词打卡条升级为语义化可聚焦列表（`<ul>` + `tabIndex={0}` + `aria-label`）。

### 0.0027 讲义速查卡视觉精修、真艾宾浩斯排期、词库总进度条与题号加固 (v2.9.0)
- **讲义视觉层级升级与书架/工具栏精修（`CourseBookPageView.jsx` / `ConceptInteractiveLab.jsx` / `LessonTools.jsx` / `SubjectBookShelfCard.jsx` / `CoursesView.jsx` / `api-router.js`）**：将大段「正式定义」拆为高亮主公式卡 + 对称双栏 **`KEY THEOREMS` 速查卡**（自动标注 **`高频必背`** / **`易错红线`**）；`01` 导入改为轻量左细线引语；「推导脉络」升级垂直时间轴并支持 `展开全部`；「高频题型」强化 `看到信号 / 破题` 层级；升级 AI 讲义 Prompt 治干巴。统一书架 `书架 / 紧凑 / 列表` 与讲义工具栏 Tailwind 样式（去掉 `window.alert/prompt` 与 `zoom: 0.82`），修复 `options?.` 空指针与定时器清理，移除未上线书桌原型并让首页体积回落。
- **真艾宾浩斯背词排期与词库总进度条（`vocabSchedule.js` / `useVocabularyStore.js` / `VocabularyFlashcardsView.jsx` / `DashboardView.jsx` / `tests/vocab.test.js`）**：统一本地日期修复东八区凌晨 `00:00–08:00` 跨天错乱；`rateWord()` 写入真实 `nextReviewAt`（`1/3/7/14` 天）；修复 6,547 个未学核心新词全被误判为「到期复习词」的问题；总掌握率与词单统计排除未整理的临时生词箱；新增 **`词库总进度`** 三段式进度条（已掌握 / 巩固中 / 未学新词）并将「记忆留存率」改为「总体掌握率」。
- **题号防串题加固、单测门禁与 OpenMAIC 桥接（`questionIdentity.js` / `useExamSessionStore.js` / `user-storage.js` / `Dockerfile` / `services/openmaic/` / `scripts/start-local.mjs`）**：统一前后端题号对齐逻辑并接入 **24 条单元测试**（Docker 构建自动运行）；修复内嵌移动端 OpenMAIC 播放按钮遮挡并打通切幕/测验成绩 `postMessage` 回传；修复本地一键启动器缺少根目录 `.env.local` 退出问题。

### 0.0026 考试倒计时、36 周打卡热力墙、120 枚成就、凌晨四点金句与头像裁剪 (v2.8.0)
- **书桌倒计时、一键打卡与 36 周满宽马赛克热力墙（`DashboardView.jsx` / `userProgress.js` / `blobSync.js`）**：支持自定义考试目标与日期，一键「今日打卡」（`+15 XP`、礼花与柔和音效）；热力墙铺满桌面卡片并含星期轴与月份刻度，移动端自动右滚直达今日，融合打卡/背词/交卷记录。同时将 `examcraft_daily_checkin_v1`、`examcraft_exam_countdown_v1`、`examcraft_vocab_achievements_v1` 接入账号云同步白名单，PC 与手机登录同一账号自动互通。
- **每日凌晨 04:00 书桌金句（`api-router.js` / `DashboardView.jsx`）**：新增 `GET /api/model/daily-quote`（UTC+8 凌晨 04:00 换新，全站共用 `data/daily-quote.json` 缓存，无密钥或异常自动回退兜底文案）。
- **120 枚分类成就勋章（含考分成就）与 14 天打卡条优化（`userProgress.js` / `UserProfileModal.jsx` / `VocabularyFlashcardsView.jsx`）**：扩充至 **120 枚**（背词 51、打卡 12、刷书 12、考练 24、错题 10、彩蛋 11），新增 12 枚真实考分与正确率成就（`顺利及格`、`八十高分`、`满分王者`、`客观全对`、`连破八十`、`学霸常态` 等）；桌面端分类标签自动换行不裁切；背词 14 天圆点条改为 **`今` 置左、紧跟 `昨`** 并补足留白防描边裁切。
- **交互式头像裁剪弹窗（`AvatarCropModal.jsx` / `UserProfileModal.jsx`）**：上传照片后弹出圆形预览裁剪窗口（零第三方依赖），支持鼠标/手指拖拽、滑块与滚轮缩放（`1.0x–3.0x`）、边界防露白、重置位置及 1:1 导出 `160×160` WebP/JPEG（≤ 78 KB，拒绝 SVG）。

### 0.0025 四选一选义测验、温润音效礼花与无上限个人成长档案 (v2.7.0)
- **选义测验 + 温润音效 + 礼花爆点（`VocabularyFlashcardsView.jsx` / `tactileSound.js` / `CelebrationBurst.jsx`）**：背单词默认进入**四选一中文释义测验**（支持 `选义测验 | 闪卡自评` 切换与键盘 `1–4`）；修复 `AudioContext.resume()` 异步唤醒吞音问题，重调低通柔化的木琴/毛毡钢琴音效；补全点击位置原地爆开的彩色纸屑礼花（修复切词重播）与完成整组全屏礼花雨。
- **右上角成就通知、无上限经验等级与个人主页（`userProgress.js` / `GlobalToastHost.jsx` / `UserProfileModal.jsx` / `Header.jsx` / `user-storage.js`）**：每日达成与新解锁勋章统一走右上角金色 Message 通知；经验等级取消 `Lv.10` 上限（之后每 `+4,000 XP` 升一级）；个人中心重做为**「成长档案 | 编辑资料」**双分页（内置折叠式「经验规则」、12 枚勋章墙、顶栏 `Lv.X` 徽标），并支持**自定义上传头像**（前端 `<canvas>` 居中裁剪压缩至 `160×160` WebP/JPEG，后端校验 MIME 与体积上限 `80 KB`，无需额外挂载目录）。

### 0.0024 研词成就打卡系统与书桌精装封面修复 (v2.6.0)
- **背单词三层正反馈与成就系统（`vocabAchievements.js` / `VocabularyFlashcardsView.jsx`）**：评分时触发轻触音效、手机震动与 `连胜 N 词` 火苗徽标；完成页升级为旋转盖章打卡卡（`已达成 / 已打卡`）、最高连胜战绩、新解锁勋章条与一键「整理生词箱」入口；词库主页新增**连续打卡天数、近 14 天小圆点条与 8 枚研词勋章墙**（破冰启程 / 三日连读 / 一周稳扎 / 百词斩获 / 例句淘金 / 清零强迫症 / 朝夕伴学 / 千词积淀）。
- **书桌微缩书封修复与打卡联动（`DashboardView.jsx`）**：修复书桌主卡及「最近常看」小书封误取字符串主题名导致渲染纯白底的问题（改为正确解析 `BOOK_COVER_THEMES`）；把真实 `连续 N 天` 打卡进度同步展示在 PC 清单与手机 2×2 宫格。

### 0.0023 今日书桌 Bento 工作台与背词精读增强 (v2.5.0)
- **全新「今日书桌」主页（`DashboardView.jsx` / `CourseBookPageView.jsx`）**：彻底告别旧版静态统计看板，PC 端采用「继续学习主卡（支持书签/续读一键进书页或互动课堂）+ 今日清单（背词进度 / 错题待重做 / 临时生词箱）+ 考场封卷待续 + 最近常看小书封」Bento 布局；手机端重排为首屏续学大按钮 + 2×2 拇指宫格。移除重复的「AI 引擎就绪」横幅，保留管理员专属 Token 热力图。
- **例句朗读、明确退出与防误触查词（`VocabularyFlashcardsView.jsx` / `SentenceWordInspector.jsx` / `useVocabularyStore.js` / `api-router.js`）**：真题例句支持自然语速 `朗读 / 停止`（切词自动停）；学习态补齐显眼 **`← 返回词库`** 按钮与 `Esc` 退出；扩展 `POST /api/model/lookup-word` 输出 **`inContextMeaning`（句内含义）**，支持**桌面悬停 3 秒 / 手机二段点击确认**查词小窗（跳过当前背诵目标词避免剧透），并新增跨词单的 **`临时生词箱`** 分类支持一键 `移入词表` 或 `移除`。

### 0.0022 移动端优先四阶段重构与 PWA 独立壳 (v2.4.0)
- **PWA 桌面图标与独立启动壳（`public/manifest.webmanifest` / `public/sw.js` / `index.html`）**：补齐 `192/512/maskable/apple-touch-icon` 图标与极简壳资源 Service Worker（不拦截 `/api/*` 与 `/classroom/*`），并随浅/深色自动联动手机状态栏 `theme-color`。
- **单屏注册/登录与公共底部抽屉（`AuthView.jsx` / `MobileBottomSheet.jsx`）**：手机端隐藏桌面大型展示轮播，提供 `44px+` 触控输入框与主按钮；新增轻量 `MobileBottomSheet` 统一承接 `< sm` 底部滑出交互。
- **刷书/视频课分段切换（`CourseBookPageView.jsx` / `OpenMaicClassroomCard.jsx` / `CoursesView.jsx` / `SubjectBookShelfCard.jsx`）**：`< lg` 提供 **`精讲正文 | 互动课堂`** 分段切换且通过 CSS 保活 iframe 不丢进度；互动课堂适配手机可视高度防底部导航误触；优化书架横滑与书封章数防遮挡。
- **背单词、错题本、试卷库与考场全面适配（`VocabularyFlashcardsView.jsx` / `MistakeNotebookView.jsx` / `PaperLibraryView.jsx` / `ExamRoomView.jsx` / `ExamResultReportView.jsx`）**：背单词支持左右滑切词与吸底大热区评级栏；错题本与词库筛选收进底部抽屉；试卷库手机默认列表视图且「已存历史」走底部抽屉；优化考场底栏热区并补充报告页移动端「重做」按钮。

### 0.0021 自动续读丝带书签、iPhone 整屏横屏全屏与多端高可用加固 (v2.3.0)
- **书册自动续读与手动丝带书签（`CourseBookPageView.jsx` / `SubjectBookShelfCard.jsx`）**：切小节、滚动正文与返回书架时自动保存阅读位置（按账号经 `blobSync` 上云）；支持在任意小节「夹书签 / 回书签」，目录标示书签图标，书架封面显示 `书签 1.3` / `续读 1.2` 徽标与拉长丝带。
- **移动端真贴边全屏 & 整屏横屏联动（`OpenMaicClassroomCard.jsx` / `PlaybackChromeRoot.tsx` / `index.css`）**：解除 `motion` 祖先 `transform` 陷阱与 `space-y-8` 偏移，全屏时隐藏顶底导航不重载播放进度；iPhone 点播放器右下角「横屏/全屏」图标时通过 `postMessage` 联动铺满 `844×390` 整屏（双向同步退出）。
- **级联删除、断点续跑与讨论区语音（`api-router.js` / `openmaic-embed-proxy.js` / `PaperLibraryView.jsx` / `CoursesView.jsx`）**：删除试卷/书本时可选级联清理 OpenMAIC 视频（共享单题视频自动保护保留）；接入 `POST /api/openmaic/jobs/:jobId/retry` 提供绿色「从断点继续」按钮；放行讨论区 TTS（`POST /api/generate/tts`）与用量统计（`GET /api/usage`，拦截跨站）。
- **生产高可用与 CI 加速（`cloudrun-storage.js` / `docker-compose.yml` / `server.js` / `docker-publish.yml`）**：PostgreSQL 启动加入退避重试解决 Podman DNS 竞态；OpenMAIC 代理请求加自动重试与轮询容错（修复 60% 瞬断中断任务），Compose 增加 `/api/health` 健康检查；缺失 `/assets/*` 返回 `404 no-store` 且前端自动重刷一次；CI 增加 `detect-changes`，未改 `services/openmaic/` 时跳过伴生镜像构建（日常 ~1 分半）。

### 0.0020 整卷讲评视频、视频已保存标识与手动确认历史档案 (v2.2.0)
- **整卷讲评视频（`OpenMaicClassroomCard.jsx` / `ExamResultReportView.jsx`）**：在交卷报告页总分看板下方新增「整卷讲评视频（OpenMAIC）」入口，按整套试卷生成并持久化至 PostgreSQL（`paper-review::...`）；与单题精讲视频（`mistake::q-<hash>`）共用 `/api/openmaic/bindings` 实时同步，收起状态下也会以绿点与「已保存」清晰提示。
- **手动确认保存历史档案（`ExamResultReportView.jsx` / `PaperLibraryView.jsx` / `App.jsx`）**：交卷报告顶部新增「保存历史 / 已存历史」按钮与备注弹窗；试卷库新增「已存历史 (N)」跨全站档案弹窗（涵盖真题卷、组卷与课程随堂测验），单卷历史弹窗支持「已保存历史 | 全部提交」筛选与一键收藏/取消保存；同时修复 `handleUpdateSubmission` 未同步云端 PostgreSQL 的问题。

### 0.0019 错题/题目 3 幕精讲视频（报告 + 错题本共享）与零重载全屏 (v2.1.0)
- **错题精讲视频全链路打通（`OpenMaicClassroomCard.jsx` / `ExamResultReportView.jsx` / `MistakeNotebookView.jsx`）**：支持在交卷诊断报告与错题手账中按需生成 **3 幕紧凑复盘视频**（错因解剖 → 正解板书推导 → 同型变式检验）；基于题目指纹（`buildMistakeVideoKey`）共享 PostgreSQL 绑定，报告页生成后进错题本秒开不重复花钱，并支持一键「板书入解析」。
- **零重载页内全屏放大（`OpenMaicClassroomCard.jsx`）**：移除条件 `createPortal` 重挂载，改为同一 DOM 节点就地切换 `fixed` 全屏样式，放大/缩小不再重置当前幕次与语音播放进度。
- **宽屏返回键隔离与填空光标修正（`CommandBar.tsx` / `ExamRoomView.jsx`）**：隐藏 OpenMAIC 全屏桌面顶栏 `←` 返回按钮，修正填空公式框占位文字与光标重叠问题。

### 0.0018 单端口同源课堂代理、OpenMAIC 内网隔离与自动 TTS 配置模板 (v2.0.3)
- **单端口同源白名单代理（`openmaic-embed-proxy.js` / `server.js` / `vite.config.js`）**：零依赖流式反代仅放行 `/classroom/*`、静态资源及播放/互动必需接口；**彻底屏蔽** OpenMAIC 首页 `/`、`/workbench` 与 `/api/generate-classroom` 等写接口，并拦截浏览器顶层地址栏直开 `/classroom/:id`。
- **OpenMAIC 完全内网化 + 自动挂载配置（`docker-compose.yml` / `configs/openmaic.yml`）**：`openmaic` 不再对公网映射端口（仅 `expose: ["3000"]`），免开额外防火墙、免配 `OPENMAIC_PUBLIC_URL` 与 `ALLOWED_FRAME_ANCESTORS`；挂载无密钥模板 `configs/openmaic.yml` 自动启用 DeepSeek LLM 与 `deepseek-tts`。
- **生成接口鉴权保护（`api-router.js` / `src/main.jsx`）**：为 `POST /api/openmaic/generate` 补上 `requireAuth`，前端自动附加 Bearer Token，防止公网匿名盗刷额度。

### 0.0017 图标字体 99.4% 瘦身防闪烁、OpenMAIC 内外网地址分离与双镜像 CI (v2.0.2)
- **首屏图标极速加载与防 FOUT（`scripts/subset-icons.mjs` / `src/assets/fonts/` / `index.css` / `server.js`）**：基于字体 `GSUB` 表精确子集化 `material-symbols-outlined.woff2`（`3,934.7 KB` → **`23.5 KB`**，235/235 全量匹配并保留 `FILL` 轴），并锁定 `1em × 1em` + `overflow: hidden` 彻底根治首屏 `desk` / `neurology` 英文词闪烁重叠；同时为生产环境 `/assets/*` 增加 1 年 `immutable` 强缓存。
- **修复公网部署 OpenMAIC 硬编码 `127.0.0.1:3001` 覆盖 Bug（`api-router.js` / `OpenMaicClassroomCard.jsx`）**：默认不再传 `?baseUrl=http://127.0.0.1:3001` 覆盖服务端 `OPENMAIC_BASE_URL`；新增 `OPENMAIC_PUBLIC_URL` 区分「容器内网代理地址」与「浏览器 iframe 播放地址」。
- **多容器 Compose 与双镜像 GHCR 发布（`docker-compose.yml` / `.github/workflows/docker-publish.yml`）**：CI 自动并行构建推送 `ghcr.io/civilization-os/examcraft:latest` 与 `ghcr.io/civilization-os/examcraft-openmaic:latest`，云服务器只需 `docker compose pull && docker compose up -d` 即可拉起 `postgres + openmaic + examcraft` 三容器共库编排。

### 0.0016 全局页脚补充 OpenMAIC 开源致谢与许可入口 (v2.0.1)
- **极简开源致谢页脚（`App.jsx`）**：在常规页面底部新增 `ExamCraft AI v2.0.1 · MIT License · 互动视频课堂集成自 THU-MAIC / OpenMAIC（MIT），诚挚致谢开源社区` 致谢栏与直达链接，沉浸考场/登录/教材阅读模式自动隐藏并适配移动端底部导航避让。

### 0.0015 OpenMAIC 有声互动课堂深度融合、双视图讲稿笔记与视频口径对齐 (v2.0.0)
- **内嵌核心互动视频课堂（`services/openmaic` · MIT）**：直接引入 [THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC)（`v1.7.0` / `e381647`）源码并保留原始许可证，作为伴随服务与 ExamCraft 共用同一个 **PostgreSQL 16** 数据库（`ec_kv_store` + OpenMAIC 原生表），通过 `/api/openmaic/*` 服务端代理与绑定同步彻底告别纯浏览器缓存。
- **纯净内嵌播放器与 DeepSeek TTS 语音**：仅嵌入核心课堂路由 `/classroom/:id?embed=1`，支持 Portal 页内全屏（`Esc` 退出）并移除所有易误触的返回首页按钮与左下角 dev 浮标；复用 DeepSeek API Key 开启 `deepseek-tts`（`stella` / `tide` 音色）多角色有声讲解。
- **右栏「我的笔记 | 课堂讲稿」双视图与深链跳幕（`OpenMaicClassroomCard.jsx` / `CourseBookPageView.jsx`）**：升级场景提取引擎，直接解析各幕板书要点、原生 LaTeX 公式、对比表格、随堂测验（题干/选项/答案/解析）及老师讲解逐字稿；支持 **`跳至此幕`**（`?scene=<id>&embed=1` 直达并自动展开播放器）、单幕带出处 **`摘录`** 与 **`全部写入`**。
- **「视频先行」正文动线与公式口径对齐（`api-router.js` / `CourseBookPageView.jsx` / `CoursesView.jsx`）**：重排课程页为「标题 + 精简前置短标签 + `按视频口径重写` → 互动视频 → 配合视频精学 & 秒记心法 → 核心要点 & 易错辨析 → 直观冲突 → 对比速查表 → 正式定义 → 互动图解 / 推导 / 题型 / 例题 / 随堂检验」；重写时自动注入视频各幕摘要，统一 408 / 理科公式下标口径（如 `LOC(a_i)=LOC(a_1)+(i-1)L` 并标注 C 数组 `a[i-1]` 换算），彻底消除复读与口径冲突。
- **全站 UI 与 Prompt 审计修复**：完成考场、草稿纸、错题本、单词本、组卷页、鉴权弹窗、Tailwind 自定义 token 与 `api-router.js` / `scratchpad-agent-engine.js` 的 P0/P1/P2 问题修复。

### 0.0014 填空题作答区视觉精修：答题纸风格输入面板与一体化符号工具栏 (v1.13.4)
- **融掉 MathLive 默认外观（`index.css` / `ExamRoomView.jsx`）**：覆盖 MathLive 自带的系统白色背景、细边框与焦点 outline，文字颜色与光标颜色统一跟随学院墨蓝主题 token，深浅色模式均协调。
- **重做作答区视觉层次**：标题栏增加图标与圆点状态徽章，输入区改为柔和内嵌的答题纸面板（聚焦时主色描边 + 柔光环）；移除 MathLive 中文占位符，改用 HTML 轻量占位提示（「输入答案 · 例如 x > 2」）。
- **符号条与辅助入口精致化**：常用符号改为无边框轻量按键并把分式做成 a/b 分式小图形，「屏幕公式键盘」与输入提示并入底部工具条右侧；「用文字描述」改为虚线轻量入口卡，展开面板统一主色浅底风格。

### 0.0013 填空题作答区体验重构：修复 MathLive 工具栏残留、收敛双模式输入并补齐状态反馈 (v1.13.3)
- **修复公式编辑器内置工具栏图标残留与样式失效（`ExamRoomView.jsx` / `index.css`）**：React 18 会把自定义元素 `<math-field>` 的 `className` 写成 `className` 属性而非 `class`，导致隐藏 MathLive 键盘/菜单按钮与尺寸样式的规则全部未命中；改为全局 `math-field::part(...)` 隐藏内置工具栏，并将主观题公式输入器样式迁至外层容器修复。
- **填空题输入流程收敛为「公式编辑为主 + 文字描述折叠辅助」**：取消对等双 Tab，默认即所见即所得公式区，新增占位提示、常用符号快捷条（√、分式、≤、≥、≠、∈、∪、∩、∞、π）与「屏幕公式键盘」开关；「用文字描述」改为按需展开的辅助面板（示例 chips、自动聚焦、描述草稿与最终答案分离、`Ctrl/Cmd+Enter` 快捷转写）。
- **状态反馈与移动端适配补齐**：新增「已记录 / 未作答」徽章、清空按钮与转写覆盖提示；去掉 MathLive 写死的 `minWidth: 360px`，390px 窄屏不再横向溢出。

### 0.0012 修复考场模式 B「AI 规范代笔」转录结果被清空、公式编辑串扰及空踩分栏占位问题 (v1.13.2)
- **解决点击「AI 规范转录」后右侧预览瞬间被覆盖为空白的核心 Bug**：`handleTriggerAIScribe` 同步答案时连带持久化 `aiTranscription` 与 `stepScores`，防止 `currentQ` 刷新触发 `useEffect` 重置 `scribedLatex`。
- **公式输入器与中文推导彻底解耦**：右侧「排版预览」支持草稿与 AI 转录结果即时渲染；「公式输入器」提供独立 MathLive 拼写区并精准插入 `$...$` / `$$...$$` 到左侧光标处，绝不破坏多行中文步骤，推导工具坞同步改为光标位置插入。
- **清理空踩分栏与冗余按钮**：无踩分点时隐藏空标题，消除大片留白，并提供「复制 LaTeX 源码」与「再次规范整理」。

### 0.0011 考场模式 A 实装：本地手写答卷上传、PDF 逐页栅格化与多模态识图誊录 (v1.13.1)
- **右侧「点击上传手写答题卷 / 选择本地图像」完整落地（`ExamRoomView.jsx` / `examHandwritingOcr.js`）**：支持本地选图、文件拖拽及 `Ctrl+V` 粘贴截图，支持多图与 `PDF`（前端自动栅格化前 4 页并抽取文本层，单文件最大 `20MB`），配备实景缩略图、原图放大、90° 旋转矫正与「去阴影增强」扫描滤镜。
- **手写答卷多模态 OCR 后端接口（`POST /api/model/ocr-exam-answer`）**：兼容 OpenAI / DeepSeek Flash、Gemini Official 与 Anthropic 视觉模型，忠实提取手写公式、积分/矩阵与分步推导为规范 Markdown/LaTeX，坚守「**帮写不帮算**」纪律，绝不代解或修正考生错误。
- **智能安全回填与模式 B 联动**：当前题为空时识图后自动填入并同步预览，已有草稿时不强行覆盖，提供「覆盖填入」「追加到末尾」与「转入模式 B 微调编辑」。

### 0.0010 标准试卷库与随书测验彻底分离：节测 / 章测 / 期中 / 期末直挂课本 (v1.12.1)
- **大卷与随书小测彻底解耦**：自习室生成的节测（挂在 `topic.quizzes`）、章测（挂在 `chapter.quizzes`）、期中/期末考（挂在 `book.exams`）全部独立保存在对应课本内，不再混入「标准试卷库」并自动清理历史未拷贝的练测残留。
- **四级随书测验中心与显式 `COPY 到试卷库`**：在课本新增「随书测验」抽屉与节测卡片，可随时开考/重考、查看历次成绩和上次诊断报告；只有当用户主动点击 **「COPY 到试卷库 / 复制到试卷库」** 时，才复制一份独立副本到标准试卷库。
- **无缝返回原课本**：在随书测验考场退出或交卷看完报告后，直接回到正在学习的原课本，不打断学习上下文。

### 0.0009 自习室完整学习闭环升级：「高频题型 + 遮罩背诵 + 助教持久化 + 一键进考场 / 收错题」(v1.12.0)
- **打通「以学促练 → 进考场 → 错题手账」闭环**：新增 `POST /api/model/generate-course-drill`，在课程页一键针对单小节（4 题）或本章疑难小节（5 题）生成多题型梯度微练卷直接进入考场作答；随堂检验支持一键「收入错题手账」联动艾宾浩斯复习。
- **高频题型套路 + 遮罩背诵自测**：讲义自动拆解常考题型识别信号与切入步骤（`examMethods`）；「正式定义」框支持「遮罩背诵」模糊公式和核心词、悬停/点击核对。
- **所见即所得公式课堂笔记**：`MathMarkdown` 新增 `#/##/###` 标题与引用块渲染，右侧「课堂笔记」默认展示渲染排版后的公式笔记（告别原始 `$...$` / `###` 源码墙），支持一键切回编辑或双击修改。
- **助教永久记忆 + 一键写笔记 + 下一节静默预加载 + 书册改类**：`tutorHistory` 随书本持久化并支持将每条答疑一键写入笔记；阅读当前节 1.8 秒后后台自动预加载下一节；先修概念支持直达本书前文；书架卡片增加编辑按钮可随时修改书本归属科目与封面。

### 0.0008 自习室实体书页排版与全局学院墨蓝视觉升级 (v1.11.4)
- **学院墨蓝与暖纸质感全站升级（`src/index.css` / `Header.jsx`）**：收敛刺眼紫蓝模板色，换用沉稳学院墨蓝（`#1E3A8A`）搭配暖米白纸页层次；精简顶栏导航嵌套胶囊并放宽引擎徽标宽度。
- **物理书桌与教材书页工作台（`CourseBookPageView.jsx` / `ConceptInteractiveLab.jsx`）**：正文区升级为带书页纸边阴影的开放书册页，目录树改用书脊凹槽阴影与象牙白书签高亮（取消整行紫块），统一「核心要点 / 易错辨析」眉批卡、「正式定义」框与网格制图板（同步修复导数交互图 `x₀+Δx` 标签遮挡）。
- **书架木架光影升级（`CoursesView.jsx` / `SubjectBookShelfCard.jsx`）**：精简书架横幅元信息，补充布面微纹理和书架底座投影。

### 0.0007 修复非编程学科误生成函数伪代码与 Prompt 标签泄露 (v1.11.3)
- **按学科隔离精讲 Prompt（`api-router.js`）**：把「`Op()` 代码接口 / 基本操作清单」严格限制在 408 与计算机课程内，数学及基础学科禁止编造 `Continuous()`、`Differential()` 等伪代码，并统一剔除 `首段：`、`正文：` 等元标签泄露。
- **前端历史缓存兜底清洗**：`CourseBookPageView.jsx` 自动去除旧缓存开头的 `首段：` 前缀并避免误高亮 `sin/cos/ln/lim` 等数学记号。

### 0.0006 新建书本名称优先 + 智能归类与自由输入科目 (v1.11.2)
- **首行输入考试名即可**：将「考试 / 课程名称」提至首行并自动聚焦；「归属科目」改掉死板下拉框，支持直接打字输入新科目或点选下方快捷胶囊。
- **防误归类自动识别**：输入 `考研数二`、`408`、`大学物理` 等会自动归入对应学科并切换封面色，新考试名直接输入即可自动入栏。

### 0.0005 彻底消除同章相邻小节重复配图与并发精讲阻塞 (v1.11.1)
- **AI 专属图解优先 + 静态图唯一化**：`inferLabPreset` 优先使用各节 AI 生成的 `visualSpec`，静态交互图只保留在唯一匹配的对比/遍历核心节，不再让 `2.2`、`2.3`、`2.4` 连续三节展示同一张 `顺序表 插入 99`。
- **支持快速连点多小节并发生成**：改用 `explainingTopicIds` 并发队列与函数式状态合并，连点多个小节不阻塞、不互相覆盖。

### 0.0004 三档掌握度标记、章节 Tag 与 AI 按描述生成笔记 (v1.11.0)
- **三档掌握程度标记（`掌握 / 略懂 / 疑难`）**：小节右上角支持一键标记 `掌握`、`略懂`、`疑难`，目录树以绿/琥珀/红圆点区分状态，并支持按 `疑难` / `略懂` 过滤查看重点小节。
- **章节打 Tag 标签与筛选**：在章节行点击 `+ 标签` 即可自由打自定义 Tag 或点选高频预设标签，目录树同步显示 `#Tag` 并支持按标签过滤章节。
- **AI 按描述直接生成章节 / 小节笔记**：在「课堂笔记」新增 `AI 按描述生成笔记`（支持 `本小节 / 整章串联` 切换与一键快捷提示），输入一句话需求即可结合当前章节 Tag、小节掌握度与定义公式生成结构化 Markdown 笔记。

### 0.0003 408 分章交互动图拆分、AI 按节动态图解与矩阵公式修复 (v1.10.3)
- **408 数据结构告别全章同图**：第 1 章（1.2/1.3）保留「顺序表 vs 单链表」，第 2 章（2.1/2.2）配「栈 LIFO / 队列 FIFO 操作动图」，第 3 章（3.1~3.3）配「二叉树先/中/后/层序遍历动图」，第 4 章（4.1/4.2）配「图 BFS / DFS 遍历动图」，「2.4 特殊矩阵压缩存储」不再误触发线代向量图。
- **AI 按小节动态生成专属图解 `visualSpec`**：`explain-course-topic` 与 `DynamicTopicDiagram` 支持 `sequence / compare / flow / graph` 四类动态图解，为 `1.4 线性表应用`、`2.4 特殊矩阵`、`4.3 最小生成树` 等其余小节按本节内容现配结构图。
- **修复 `MathMarkdown` 行内矩阵占位符渲染 Bug**：修正 `$A = \begin{pmatrix}...\end{pmatrix}$` 误输出 `@@@DISPLAYMATH0@@@` 的提取顺序问题。

### 0.0002 修复 408 与数学交互插图跨学科串图问题 (v1.10.2)
- **交互插图跨学科防串图（`ConceptInteractiveLab.jsx`）**：重构 `inferLabPreset`，改为先按小节标题精确匹配并隔离计算机「连续存储 / 连续分配」与数学「极限 / 连续函数」术语，解决 408「线性表的顺序存储」误挂高数 $\varepsilon-N$ 极限收敛图的问题，正确匹配「顺序表 vs 单链表」交互动图。

### 0.0001 修复普通用户课程讲义自动展开与小节兜底重试入口 (v1.10.1)
- **修复普通用户 / 访客模型配置解析**：`CoursesView` 调用 `/api/model/config` 时兼容读取 `res.config || res.model` 并携带账号 Token，彻底解决非管理员打开章节小节时未自动生成完整讲义、只显示单行大纲摘要的问题。
- **小节精讲内联兜底与失败重试**：当自动生成受阻或暂未配置 Key 时，在 `定义` 下方显示轻量引导条和一键展开 / 重试按钮。

### 0.000 手机端课堂适配、结构化教材排版与伴学侧边栏升级 (v1.10.0)
- **手机端课程书架与抽屉式在线课堂**：`CoursesView` 与 `SubjectBookShelfCard` 适配移动端双列书架、横向滑动科目标签与可滚动弹窗；`CourseBookPageView` 在 `< 1024px` 下默认收起目录直达正文，目录改为左侧滑出抽屉、伴学栏改为底部 `78dvh` 半屏抽屉，配合 KaTeX 横向内部滚动防止小屏溢出。
- **「定义」文字墙自动结构化拆分（覆盖数学与 408 计算机课程）**：为 `MathMarkdown` 补齐无序列表解析，新增 `formatStructuredDefinition`（对 LaTeX 公式隔离保护）自动拆分高数四大性质及 408 数据结构 ADT 基本操作清单与 `Op()` 代码签名，并同步优化 `api-router.js` 讲义生成提示词。
- **视觉层级、留白与顶栏收敛**：进入单本教材后隐去外层「自习室」胶囊条消除双层套娃，课堂顶栏改用实底防穿帮；全页收拢为主色蓝 + 单一暖警示色，调整「核心要点 / 易错辨析」等高对比、「定义」分段间距、`先修` 纯文本链接与统一分步推导卡片。
- **伴学侧边栏重构（`AI 助教` & `课堂笔记`）**：双面板共用统一顶栏与上下文胶囊，支持正文划词引用与 `+ 引用公式/段落`；助教区引入自适应 Chip 与 `/ 指令` 快捷菜单；笔记区新增 `H2 / B / ∑ / 引用 / AI 整理` 工具栏、空状态结构化模板、自动保存状态灯、字数统计及导出 Markdown。

### 0.00 PostgreSQL 统一存储、本地数据云同步与纯净科目书架 (v1.9.0)
- **存储底座迁移至 PostgreSQL**：持久化适配层（`cloudrun-storage.js`）由 MySQL 改写为 PostgreSQL（`pg`），沿用 `ec_kv_store` 文档表、启动全量水合、防抖双写与 `STORAGE_DRIVER=json` 本地回退；连接可用 `DATABASE_URL` 或 `PGHOST / PGPORT / PGUSER / PGPASSWORD / PGDATABASE`（`PGSSL` 控制 SSL）。新增 `scripts/import-json-to-pg.mjs`，可幂等把既有 `data/*.json`（含 `data/auth-secret.key`）一次性导入新库。
- **客户端本地数据上云（`/api/user/blobs`）**：课程书架、单词本、界面/考试偏好、卷内题目标记等白名单 localStorage key，登录后以整包形式同步到账号，按 key 做 last-write-wins 合并，并用 `?meta=1` 做轻量增量探测；未登录 / 游客模式仍然纯本地。已由独立云通道同步的 papers / submissions / notebook / subjects / exam_sessions 以及草稿纸位图、AI 查词缓存被明确排除，避免两套通道互相覆盖。
- **科目书架清理内置 Demo 数据**：移除 6 本内置示例教材，浏览器 localStorage 里残留的旧示例书本在加载时自动剔除；「恢复默认书架」入口一并下线。

### 0.0 科目书架三栏在线课堂、联网标准教材大纲与 3D 拟物学习空间 (v1.8.0)
- **物理空间四分导航（`书桌 / 自习室 / 档案室 / 考场`）**：将学习与考试按真实学习空间归类，自习室聚合「课程」「词汇卡盒」「错题手账」，档案室聚合「3D 试卷柜」「制卷工坊」。
- **科目课程书架 & 联网标准教材大纲（DeepSeek Search API + Tavily 双引擎）**：
  - 按科目分架陈列 3D 精装书册，支持新建科目与书本（联网按标准教材生成 / 手动编写目录双模式）；
  - 优先复用平台已配置的 DeepSeek Key 调用官方搜索 API（`POST /v1/tools/search`），并支持在管理后台切换/配置 **Tavily Search API** 与连通测试；生成大纲时先联网检索高校公开课、出版社目录与统考大纲，按真实教材章数自动编排，并在目录底栏保留可点击的 **联网参考来源**。
- **三栏在线课堂工作台（左目录 + 中纯净教材 + 右独立伴学栏）**：
  - 按理科第一性原理组织单节正文（`先修脉络` → `核心要点 / 易错辨析` → `引入背景` → `定义` → `直观理解` → `推导思路` → `例题` → `随堂检验`），点进小节静默自动展开完整讲义与 KaTeX 公式；
  - 内置 `7` 套可手操 SVG 交互插图（$\varepsilon-N$ 极限收敛、导数切线逼近、定积分黎曼和、矩阵特征变换、顺序表/链表插值对比、信号量 P/V 队列、质点矢量运动）；
  - **右侧独立停靠伴学栏**：支持随时打开/收起 **AI 助教** 与 **课堂笔记**，边看教材公式边提问或记笔记，点正文「先修」标签可直接在助教栏补课回顾。
- **现实拟物 3D 学习空间与标准 A4 打印导出**：
  - **试卷库 3D 实景档案书架 + 牛皮纸密封试卷袋**：基于 Three.js 渲染木质立体档案书架、立式卷宗书脊、悬停抽取与牛皮纸袋拆封抽出动画；
  - **错题本精装活页本 + 艾宾浩斯遗忘曲线重做台**：支持 `1天 / 3天 / 7天 / 14天` Leitner 4 格遗忘曲线调度与 3D 活页卡翻面重做；
  - **全真考场拟物升级与 A4 PDF 导出**：暖白印刷考卷与装订密封线、2B 铅笔石墨涂卡填充、3D 黄铜机械秒表与自习室环境白噪音（翻书/细雨/秒表），以及支持单双栏/答案分离末页的 A4 矢量打印导出。

### 0. 设置权限分层与内置管理员、文件优先智能组卷及草稿推理升级 (v1.6.0)
- **内置系统管理员、管理后台 (`#/admin`) 与用户配置收缩 (`#/settings`)**：
  - 内置系统管理员账号 `admin`（可通过环境变量 `EXAMCRAFT_ADMIN_USERNAME` / `EXAMCRAFT_ADMIN_PASSWORD` 定制，默认初始密码 `ExamCraft@Admin2026`），普通注册账号严格锁定为 `user` 角色；
  - 将个人学习设置收缩至 `偏好设置`（主题外观、考场默认布局、答案显隐、草稿助教语气、倒计时提醒与本机缓存），对普通用户与游客完全隐藏 API Key 掩码、`baseURL`、超参、调用流水及官方钱包余额；
  - 新增独立的 `管理员控制台`（`#/admin`），提供模型与密钥路由配置、Token 账单与钱包审计、平台用户角色升降级及管理员直连重置密码能力。
- **智能组卷文件优先统一工作台**：
  - 移除割裂的「文件上传 / 编辑 Markdown 题稿」双 Tab，统一为拖拽/选择文件优先工作台（支持 `.pdf`、`.md`、`.txt`、`.tex`，最大 `25MB`），自动展示文件摘要卡与可折叠「查看 / 微调原文本源码」抽屉；
  - 升级前端 UTF-8 / GB18030 自动编码识别、PDF 基于字高的动态分行与扫描页提醒，并优化后端按题号区间计分、`120s` 大批次超时控制与解答题小问防误拆；
  - 支持 AI 分批并发解析（可控并发 `2`、单批重试、精确费用与 Token 遥测）及 0 Token 纯本地秒速解析，未配置 API Key 时自动引导走本地规则引擎，杜绝裸 LaTeX 标准答案漏渲染。
- **草稿推理 Agent 与交互式演算画板重构**：
  - 将草稿推演 Agent 收敛为受控单工具规划执行循环（SSE 流式推送工具轨迹、公式提取与反作弊思路引导，考试场景拦截直接索要答案并转为分步点拨）；
  - 统一深浅双主题极性切换（`light` / `dark` / `system`）、全局 Toast 通知主机、错误边界兜底与桌面/移动端响应式打磨。

### 0.1 考场英语 AI 智能划词、防剧透双层开关与单词本深度联动 (v1.5.0)
- **防剧透双层开关体系 (Anti-Spoiler Dual-Switch Framework)**：
  - **顶层 Header 全局模式开关**：考场顶栏配置全局查词开关，控制划词时默认是“纯净防剧透只标不查（仅胶囊）”还是“划词默认解析”；
  - **单点卡片随手切换**：词卡支持随时点击 `[ 👁️ 看意思 / 🙈 收起 ]`，自主控制是否提前查看词义；
  - **做题考场模式坚决不剧透句子翻译**：在考场答题阶段彻底剥离整篇长难句中文全译，杜绝题目核心句意被直接剧透，整句精读仅保留至考后评卷复盘；
- **词性与中文释义规范分行排版（词性 - 意思; 自动换行）**：
  - 严格规范多词性条目排版：每个词性独占一行，格式为 `v. - 做记号；标记；评分;`，遇到多个词性（如 `mark` 兼具动词与名词）自动换行；
  - 彻底解除行数截断（取消 `line-clamp-2`），所有考研关键释义完整展开；
  - 结构化整合「词根词缀构词助记」（如 `psycho- 心理 + -logist 专家学者`）与「真题核心搭配」（如 `clinical psychologists 临床心理学家`）；
- **印刷体单引号归一化与所有格智能词形还原 (Lemmatization)**：
  - 自动识别并归一化真题排版中的各类印刷体弯单引号（`’` `‘` \u2019 等）；
  - 划选名词所有格（如 `people’s`、`children’s`）时，自动剥离所有格还原词元原形，精准获取原词音标与字典级释义，并在助记和搭配中兼顾所有格说明；
- **智能视口避让与移动端沉浸适配**：
  - **PC 端避让 Edge 浏览器原生菜单**：默认优先停靠在选区正下方（`placement = 'bottom'`），与 Edge 原生右上角小菜单错开，互不遮挡；
  - **移动端底部抽屉 (Bottom Docked Sheet)**：屏幕 `< 640px` 时自动吸附至屏幕底部居中，绝不遮挡手指选区与文章；
  - **Un-focus 与外部点击秒级关闭**：捕获阶段监听 `pointerdown`、`selectionchange`、`Escape` 键与窗口失焦，点击空白处立即顺滑退场；
- **交卷复盘报告一键 / 部分同步至单词本**：
  - 交卷后，复盘报告页顶部自动浮现【考场真题生词捕获】成果横幅与【📥 同步至生词本】快捷入口；
  - 弹窗支持**一键全选**，或**自由勾选部分生词（部分同步）**；
  - 支持存入“默认生词本”、已有专项生词本或现场新建自定义单词本文件夹；
- **AI 深度补齐释义与艾宾浩斯抗遗忘记忆联动**：
  - 开启 `model_core` AI 深度补齐，结合本次真题语境自动输出双音标、词性、精准释义、真题句子翻译、DeepSeek 词根联想助记与考研同义替换辨析；
  - 同步完成后可直接一键跳转至「背单词」模块，启动艾宾浩斯 4 级抗遗忘复习流。

### 1. 三入口多模态智能组卷工作台 (Triple-Engine Generator)
- **入口一：完整真题 PDF 1:1 原样精确克隆**
  - 支持直接拖曳上传历年期末考试试卷或考研统考真题（`.pdf` / `.docx` / `.tex` / `.md`）。
  - 自适应多模态视觉模型，原位提炼考卷标题、排版规范、分值规则与数学公式，OCR 解析度达 99.8%。
  - 全真还原双栏排版、分值结构（单选、填空、综合解答题占比平衡）与答题卡规范。
- **入口二：自由规格智能生成 (Parameterized Blueprint)**
  - 无需原题模板，自主设定试卷总分（50-150分）、考试时限、题量分布与分值权重。
  - 试题难度梯度三档可调：基础稳固 / 进阶拓展 / 考研冲刺。
  - 一键根据所填参数实时由 AI 生成定制考题大纲并直通考场。
- **入口三：Markdown 题稿即时转卷 (Markdown to Exam)**
  - **分屏即时编辑与渲染**：左侧 Markdown 源码编辑区（带行号、语法小贴士、字符统计），右侧 KaTeX 高保真交互式试卷卡片即时排版渲染。
  - **客户端篇章级轻量切分 (Passage-Aware Chunking)**：
    - 彻底根治 `413 Request Entity Too Large`：解除大文件限制，并在前端秒级提取卷面元数据，按篇章/大题切分成若干轻量任务块。
    - **分批渐进式流式解析**：右侧实时按篇章流式浮现题目，并带有高精度分批进度指示条，彻底杜绝单次生成超出 Token 限制被截断的痛点。
  - **单题就地编辑与 AI 智能重构**：支持就地调整分值、题型、标准答案，内置「规范 LaTeX」、「同考点变式题」、「扩充分步解析踩分点」、「调节难度」等智能指令。
  - **保存与开考双通道**：支持直接「保存到试卷库」归档管理，或「确认并进入全真考场」立即实测。

### 2. 专属防作弊草稿纸工作台 (Interactive Scratchpad) 🆕
- **双区分割物理隔离**：
  - **1. 画图区（左侧）**：专供手绘涂鸦、函数曲线、平面坐标系与几何图形；
  - **2. 写公式区（右侧）**：专供公式推导演算与板书书写，彻底解决写公式误画抛物线与重叠问题。
- **窗口自由拖拽与智能复位**：
  - 按住草稿纸顶部工具栏或专属抓手即可在屏幕任意位置自由移动，绝不遮挡题目；
  - 内置屏幕边界判定防脱出，被移动后提供「一键复位」平滑归位至默认停靠区。
- **无级透视透明度 (30% ~ 100%)**：
  - 支持毛玻璃磨砂半透明无级调节，调低透明度可直接透过草稿纸看到下方的试卷题干与图像，实现“边看题边演算、临摹对比”；
  - 支持一键预设循环切换（`100%` $\to$ `75%` $\to$ `50%`）与偏好持久化记忆。
- **严格恪守防作弊红线**：
  - 快捷公式胶囊 100% 局限于原题已白纸黑字写出的式子与选项参数；
  - 坚决杜绝任何擅自联想的泰勒展开式或等价无穷小外部定理，确保学术诚信。
- **题卷独立持久化**：每一道题均拥有独立的草稿画板存档，切换题目或回看历史记录时完整还原。
- **基于真实 Agent Loop 的自主演算与双向交互 (True Agent Loop Engine)** 🆕：
  - **核心执行循环架构**：全面接入 `@civilization/agent-loop` 真实多轮 ReAct 执行引擎，废弃单次伪请求，具备完整的自主规划、观察、工具调用与结果自省闭环；
  - **草稿纸 5 大标准工具抽象**：
    1. `read_scratchpad`：执行操作前先查阅当前画板的图元结构、最新板书与几何坐标，杜绝覆盖用户手写内容；
    2. `write_math_derivation`：结构化追加/誊写分步算式、公式标签与数学推导；
    3. `draw_geometry_or_plot`：根据数学题意自动生成 2D 几何、3D 空间立体图形及函数曲线图元；
    4. `update_or_substitute`：实现高精度的等量代换、消元变形与局部图元更新；
    5. `delete_or_clear`：按条件精准擦除错误或失效的演算图元；
  - **深度思考与工具折叠面板**：
    - 流式接收并展示模型思考流（`reasoningContent`），采用低饱和度淡色等宽文字，减少视觉干扰；
    - 实时呈现工具调用进度状态徽标（查阅画板、誊写板书、绘制图表等）；
    - 思考阶段默认展开直观反馈，最终总结板书回答时自动优雅折叠，用户可随时一键点击展开/收起；
  - **全链路随时打断机制 (AbortController)**：
    - 支持用户在思考或调用工具的中途随时打断，前端停止按钮、Esc 快捷键与后端 SSE 数据流即时取消；
  - **考研英语艾宾浩斯智能背单词与真题切片研读模块 (v1.4.0)** 🆕：
    - **五维词库体系与文件夹分类管理**：支持「全部生词」、「艾宾浩斯复盘 (待办)」、「考研核心高频」、「AI 错题提取生词」与「已掌握/斩获」动态多维筛选，支持按考研年份及自定义生词文件夹隔离管理；
    - **真题切片与长难句沉浸研读**：深度整合历年考研真题阅读长难句原文语境，关键词高亮标注，并配以考研级权威参考译文与难度评级；
    - **DeepSeek 构词联想与同义词高频辨析**：由 AI 深度剖析词根词缀衍生逻辑（如 `epi-` + `hemer-` + `-al`），并横向对比考研真题常考同义替换（如 `transient`、`fleeting`、`evanescent`）；
    - **英美双音标与真人级语音发音**：集成 Web Speech API，英式 `/ɪ'fem.ər.əl/` 与美式 `/ə'fem.ər.əl/` 一键标准发声；
    - **四级艾宾浩斯科学记忆反馈**：提供「完全忘记 (1天)」、「模糊犹豫 (3天)」、「基本掌握 (7天)」、「轻松秒杀 (14天)」梯度反馈，并支持键盘数字键 `1/2/3/4` 与 `空格` 翻卡秒级盲操；
    - **AI 智能生词提取与 PDF 导出**：支持自由输入考研长难句或文章由 `model_core` 一键智能抽取生词入库，支持导出整套生词解析与闪卡一键打印；
  - **考试倒计时极简轻奢毛玻璃悬浮 HUD (v1.3.0)** 🆕：
    - **避开顶栏黄金定位**：精确定位至 `top-18 right-6`，彻底消除对顶栏钱包、头像与操作菜单的遮挡压迫；
    - **彻底废除全屏黑色模态遮罩与土味粗红边**：摒弃传统弹窗阻断答题的体验与刺眼发光圈，重塑为高透明度毛玻璃悬浮视窗（HUD），外层点击全穿透，做题、涂卡、书写 0% 打断；
    - **遵循 Motion 与 UI Motion Atlas 弹簧动效**：基于 `motion/react` 实现 Spring 物理阻尼微入场、柔和微光指示灯与极细作答进度条；
    - **10秒自动微缩与极简动态岛胶囊 (Minimized Pill)**：无操作 10 秒后平滑折叠为仅 30px 高的极简动态岛胶囊，悬停暂停，点击秒级柔和展开；
  - **AI 全题型智能填充试卷答案与自适应快捷回填 (v1.3.1)** 🆕：
    - **覆盖全卷题型体系**：全面支持**单选/多选题**（字母代码填入）、**填空题**（数值/根式/分式/LaTeX公式填入）、**判断题**（正确/错误标定）以及**主观计算大题**（核心结论与分步推导填入）；
    - **极速答题赋能工具 `fill_exam_answer`**：支持自动识别口述指令（如“选A”、“填入 1/6”、“答案是根号2”、“把结论填到答题卡”），精准调用工具直接回填对应题号答题区；
    - **气泡结论智能胶囊**：对话气泡自适应识别提取推导结论，实时生成「✍️ 一键填入试卷答题区 (选项 A / 1/6 / 正确)」轻量快捷按钮，考生点击即可秒级完成填涂；
  - **考场草稿辅助 Agent（闭卷防作弊模式）vs 错题本助教 Agent 架构分流 (v1.2.8)** 🆕：
    - **考场中 · 极简防泄题红线 (`exam_scratchpad`)**：
      - 正式正名为「考场草稿助手 · 🛡️ 防作弊模式」，**唯一红线：只要保证不主动透露未知的外部公式与题目答案即可**；
      - **彻底消除过度防御与教条指责**：仅在考生直接索求未知公式时输出 1 句简明温和提示，绝不长篇大论训诫；
      - **全面放开已知公式智能代换演算**：草稿板上的公式或题干中的公式均视为合法已知条件。考生发出“把题干公式用已知公式替换”、“代入分子/分母”、“化简整理”时，助手主动执行等量代换与分步整理，绝不死板要求考生逐字口述；
    - **考试后 · 错题本与解析助教 Agent (`notebook_tutor`)**：
      - 预留并接入交卷后复盘与错题本场景的专属名师助教，放开权限全方位讲解求导证明、泰勒级数推导细节、失分陷阱剖析与举一反三变式训练；
  - **公式排版解析器全面修复 (`\quad`、`\sim`、`\left` 与指数分式 `¹ᐟ³`) (v1.2.8)** 🆕：
    - **指数分式高保真美化**：支持将 `(1+x^2)^\frac{1}{3}` 自动识别并优雅呈现为矢量上标 `(1+x²)¹ᐟ³`，彻底解决垂直大分式在基线上断裂错位的问题；
    - **空白符与宏支持**：完美支持 `\quad`（转换为大空格）、`\qquad`、`\enspace`、`\,`，根治排版中 `\quad` 裸露变成单词 `quad` 的缺陷；
    - **防括号误转**：优先剥离 `\left` 与 `\right` 并增加单词边界，彻底消除 `\left(` 误被截断为 `≤ft(` 的历史遗留 Bug；
    - **等价符号美化**：支持 `\sim` 等价无穷小（～）、`\simeq`（≃）及高次方根 `\sqrt[3]{...}` 的高保真字符渲染；
  - **画板图元覆盖自愈与流式风暴斩断 (v1.2.7)** 🆕：
    - **彻底斩断流式风暴**：切断纯文本 delta 和 reasoning delta 重复下发 canvasActions，将动作下发频率优化降低 99.4%；
    - **图元去重自愈引擎 (Sanitizer)**：自动识别并净化因重复下发导致的历史堆叠图元，合并为规范整洁的单一主板书，并彻底解决 294 项图元覆盖重影问题。
  - **聊天框底部实时 Status Bar 性能仪表盘 (v1.2.4)**：
    - **对话轮次 (Turns)**：真实反映会话历史进程（如 `第 1 轮`、`第 2 轮`），彻底废除误导性的内部迭代限制标识；
    - **工具调用统计 (Tool Calls)**：清晰统计本轮执行的工具调用次数（如 `调用: 0 次` / `调用: 1 次`）及详细工具项；
    - **Token 消耗与速度**：动态统计总 Token 消耗及实时生成速率（`tok/s`）；
    - **上下文占用与流式生成动效条 (Context & Live Shimmer)**：将全会话历史、题目与输出纳入上下文精确测算（支持如 `0.8%` 精确百分比），且在助教输出与思考时配备实时微光脉冲流光动效；
  - **遵循 Motion 与 UI Motion Atlas 空间动效重构 (v1.2.1)** 🆕：
    - **消除纵向拥挤堆叠**：将推导语言坞与题干公式参考重构为顶栏轻量药丸胶囊（Pill Switcher），默认收缩不占高度，对话视口空间扩大 80% 以上；
    - **Spring 物理弹簧抽屉 (AnimatePresence)**：点击药丸时平滑下拉展开对应工具坞，再次点击丝滑回弹收缩；
    - **一体化 Command Deck 底座**：将输入框、内嵌微型 Status Bar 与主操作按钮聚合为圆角卡片底座，告别多层割裂堆砌；
    - **DeepSeek / OpenAI 强兼容 Schema 归一化**：彻底解决官方 Function Calling 接口因 `$ref` 导致的 400 校验异常，问候与推导秒级顺畅响应。

### 3. 个人中心与个性化档案系统 (User Profile & Avatar Center) 🆕
- **12 款精美渐变主题头像**：涵盖学者、极客、数理几何、火箭、猫头鹰、锦鲤等高质感头像，点击即时预览；
- **个人档案定制**：支持定制考生昵称、备考目标考试（考研数学、四六级、专升本、自主命题等）及励志座右铭；
- **全场景同步与统计**：
  - 访客（Guest）模式与注册账户全兼容，支持本地持久化与云端保存；
  - 个人中心一键汇聚生成试卷数、实战模考交卷数与错题本积累进度；
- **版本标识全局呈现**：顶栏 Logo 旁、用户下拉菜单及系统设置页统一醒目标注系统发行版本号（当前版本：`v1.3.0`）。

### 4. 专注模式在线答题考场 (Focus Mode Exam Room)
- **多端实时答题持久化同步 (Zustand + Cloud Real-time Debounced Sync)** 🆕：
  - **手机 ⇄ 电脑跨端无缝接续**：彻底解决手机作答、电脑打开试卷空白的痛点。考试期间的每一步作答、选择题填涂、复查标记（`M`键）、倒计时秒数与封卷状态均采用**本地即时渲染 + 700ms 防抖自动同步至云端会话（Exam Sessions）**；
  - **离线安全容灾与断网重连**：当网络波动或离线时，自动切换为本地离线安全缓存，答题卡矩阵标题栏实时展示同步状态微标（`云端同步中` 🔄 / `已云端同步` ☁️ / `离线已存` ⚠️）；
  - **基于时间戳智能合并**：登录或切换设备时，根据最后修改时间戳（`updatedAt`）自动智能合并最新作答记录，换设备立即无缝续考；
  - **现代化分层 Zustand Store 架构**：全项目状态解耦收敛至 `useExamSessionStore`、`usePaperStore`、`useSubmissionStore`、`useNotebookStore`、`useUserStore`，告别零散裸调 `localStorage` 与状态不同步风险。
- **极简顶栏状态监考**：
  - 闭卷监考模式状态指示；
  - **动态颜色渐变倒计时（绿 $\to$ 黄 $\to$ 红）**：倒计时标签随时间进程自动由沉稳绿（>50%）平滑过渡至警示黄（20%~50%）、紧迫红（$\le$20% 或达预警）及脉冲警报红（$\le$5分钟），底栏实时附带微型进度指示条；
  - **专属剩余考时弹窗提醒 (Custom UI MSG)**：
    - 支持在系统设置中自主配置剩余时间提醒阈值（30分 / 15分推荐 / 10分 / 5分 / 任意自定义输入）；
    - 倒计时到达设定阈值时自动弹出专属考场时间提醒窗口，展示剩余时钟、当前答题进度与查漏补缺建议，支持「5分钟后再次提醒」与「本场不再提示」；
    - 顶栏常驻提醒快捷控制菜单，无需退出考场即可就地一键切换阈值或试看弹窗；
    - 内置轻柔考场提示音（Web Audio 原生合成，离线即用零额外资源）；
  - 全局答题卡填涂进度条实时跟踪；
  - 支持考试中与「封卷」暂停状态切换；
  - **一键重置整场考试 (Reset Entire Exam)**：顶栏与答题卡工具栏常驻「重置整卷」按钮，二次确认后一键清空全部题目作答记录、重置所有草稿纸板书图元，并将考试倒计时恢复至初始设定时长，解除封卷无痕重新开考。
- **双模态作答交付（互斥二选一）**：
  - **模式 A · 拍照扫码识图录入**：手机端微信/浏览器扫码拍照草稿纸极速回传，或本地图片拖拽上传。
  - **模式 B · AI 规范代笔排版**：考生自拟速记推导草稿，AI 实时规整转录为 LaTeX 标准数学分步卷面，并自动核对分步赋分标签（+3分、+3分、+4分步骤预估自核）。

### 5. 全真 AI 智能判卷与结果全景复盘报告 (Exam Diagnostics)
- **客观题/主观题全自动判分**：
  - 交卷瞬间启动判题引擎，客观题标准化比对，主观题按关键演算步骤估算得分。
  - **顶部全景考情仪表盘**：得分、满分、正确率、用时、击败同考考生百分比一览无余。
  - **名师深度诊断评语**：攻防透视标签（优势考点 vs 典型失分点）与后续提分建议。
  - **答题卡矩阵快览 (Mini-Map)**：按对错实时着色，点击瞬间平滑滚动定位高亮对应题目。
  - **全卷自由勾选沉淀转题集**：支持将对题作为「典题」收录，错题作为「攻坚项」存入错题本并支持一键衍生变式题。

### 6. 全场景 KaTeX 数学矢量公式排版
- 全站无死角集成 KaTeX 数学渲染引擎；
- 完美渲染高等数学极限、微积分、定积分、矩阵变换（`pmatrix`, `bmatrix`, `vmatrix`）与多行推导。

### 7. 双端与多端实时作答同步与单向封卷闭环 (Multi-Device Sync & Irreversible Sealing) 🆕
- **阅读视口隔离与防弹回保护 (Active Viewport Protection)**：
  - 彻底解耦考生的题号浏览视口（`currentQIndex`）与后台数据水合轮询；
  - 题目断点位置仅在考场首次挂载时恢复一次，前台 3 秒数据同步绝不强行篡改考生当前正在浏览的题目，根除“点到第三题过一会儿自动跳回第二题”的视口弹跳 Bug。
- **防碰撞无损题号权威匹配 (Collision-Proof Question Matching)**：
  - 彻底攻克因试卷分篇章/题型解析产生的题号与局部自增 ID 冲突（如选择题 01 与填空题 13 存在相同 `id=1` 导致的答题互相覆盖踩踏）；

### 8. 数学推导语言交互坞与 Motion 空间动效体系 (Math Derivation Dock & UI Motion Atlas) 🆕
- **基于 UI Motion Atlas 与 Motion for React 规范深度重构**：
  - **核心设计理念**：采用 `Operational Command Surface`（操作指挥台）与 `Tactile Craft Journey`（严谨学术手作质感）场景法则，恪守语义颜色锁定与触觉物理回馈，绝不添加刺眼晃动的赛博朋克光效，守护高专注度的学术研磨体验。
  - **全局无障碍减弱动效注入 (`MotionConfig`)**：根节点注入 `reducedMotion="user"`，严格遵循用户系统的减弱动态偏好，在提供丝滑体验的同时兼顾无障碍可用性。
- **全新数学推导语言智能工具坞 (`MathDerivationDock`)**：
  - **四大推演语言维度全覆盖**：
    1. **逻辑与量词**：$\because$（因为）、$\therefore$（所以）、$\implies$（推出/蕴含）、$\iff$（当且仅当/充要）、$\forall$（任意/所有）、$\exists$（存在）、$\exists!$（存在且唯一）、$\land$（且）、$\lor$（或）、$\neg$（非）；
    2. **设定与假设**：设未知数与定义域（`设 $x \in \mathbb{R}$`）、换元赋值（`令 $t = $`）、反证法起手（`假设原命题不成立` / `反设结论为假`）、记号化简（`记 $S = $`）、对称化简（`不失一般性地设 $a \le b$`）；
    3. **递进与引用**：并列前提（`又因为`）、定理与前式回引（`由式①可得` / `结合①②可知`）、对称类比（`同理可得`）、两端变形（`两边同时取极限`）、代换回代（`代入原式化简`）；
    4. **论证与收尾**：跳过平凡步骤（`易知` / `显然`）、反证收网（`导出矛盾，故假设不成立`）、分支汇总（`综上所述`）、标准证明闭环（$\blacksquare$ `得证` / `Q.E.D.`）。
  - **全双向联动与触觉物理微反馈**：
    - **草稿纸工作台 (Scratchpad)**：一键点击直接填入口述助手指令框，或「一键抄入」自动在演算板书生成对应标准 LaTeX 步骤行；
    - **全真考场作答区 (Exam Room)**：在综合推导与解答题中随时召唤推导坞，点击一键按光标段落插入草稿并支持快速复制；
    - **流体水滴选项卡 (`layoutId="derivationDockTab"`)**：分类切换采用高阻尼 Spring 物理过渡，胶囊悬浮微弹（`y: -1`、`scale: 1.02`），触感轻柔灵动。
- **全站结构性与状态流动性动效升级**：
  - **顶栏桌面导航 Indicator**：采用 Motion `layoutId="activeNavIndicator"` 弹性药丸滑移；
  - **下拉菜单与移动抽屉**：全面采用 `AnimatePresence` 接管挂载/卸载生命周期，支持自然弹性淡入滑出；
  - **仪表盘卡片微压感反馈**：卡片与主操作按钮均搭载 `whileHover` 与 `whileTap` 触感回弹。
  - 严格实行题号（`num`）第一权威准则、全卷等长位置索引（`idx`）协同校验与全局防撞派生 ID，彻底根除“选了答案过几秒被自动刷掉”的缺陷。
- **题级细粒度时间戳仲裁 (Smart Question-Level Merge)**：
  - 彻底规避会话级倒计时心跳时间戳污染，未答空白题绝对不冲毁已有作答；
  - 准确识别“主动清空作答”与“初始未答空白”，多端交叉填涂、改选或清空均能毫秒级权威对齐；
  - 电脑端作答后无论何时刷新页面（F5），答题卡内容百分之百稳固保全，绝不丢题。
- **单向封卷权威仲裁（Irreversible Seal Priority）**：
  - 只要任意一端（PC 或手机端）执行“封卷”，所有在线设备秒级联动冻结倒计时并锁定试卷，同步弹出封盘保护提示；
  - 云端试卷元数据与考试会话双向锁定，彻底杜绝多端状态割裂。

---

## 🚀 极速上手

### 选项 A：使用 GitHub Packages (GHCR) Docker 镜像（推荐）

本项目已接入 GitHub Actions 自动化 CI/CD，自动打包镜像并发布至 [GitHub Container Registry](https://github.com/users/civilization-os/packages?repo_name=ExamCraft)：

```bash
# 1. 从 GitHub Packages 拉取最新容器镜像
docker pull ghcr.io/civilization-os/examcraft:latest

# 2. 运行容器（映射宿主机 3001 端口，持久化模型配置与多用户加密数据）
docker run -d \
  --name examcraft \
  -p 3001:3000 \
  -v $(pwd)/examcraft-config.json:/app/examcraft-config.json \
  -v $(pwd)/data:/app/data \
  --restart unless-stopped \
  ghcr.io/civilization-os/examcraft:latest

# 3. 在浏览器打开
# 访问 http://localhost:3001
```

> **提示**：挂载前请先使用模板生成配置文件：`cp examcraft-config.example.json examcraft-config.json`；首位注册的用户将自动拥有**平台管理员**权限。

---

### 选项 B：使用 Docker Compose 一键编排

```bash
# 启动服务
docker compose up -d

# 查看日志
docker compose logs -f

# 停止服务
docker compose down
```

---

### 选项 C：本地源码运行与开发

要求环境：**Node.js 20+** 与 **pnpm**

```bash
# 1. 克隆代码仓库
git clone https://github.com/civilization-os/ExamCraft.git
cd ExamCraft

# 2. 安装项目依赖
pnpm install

# 3. 复制配置文件模板（可选，亦可在网页端设置）
cp examcraft-config.example.json examcraft-config.json

# 4. 启动本地开发服务
pnpm run dev
# 服务将在 http://localhost:3000 启动并支持实时热更新

# 5. 构建生产包
pnpm run build
pnpm run start
```

---

## ⚙️ 模型配置与安全说明

ExamCraft 支持多种主流大模型提供商，在前端「系统设置」中即可一键切换：

| 提供商类型 | 支持厂商/协议 | 配置参数说明 |
| :--- | :--- | :--- |
| **DeepSeek 官方直连** | DeepSeek-V3 / DeepSeek-R1 | 填入 `apiKey`，默认端点 `https://api.deepseek.com` |
| **Google Gemini** | Gemini 2.5 Pro / Flash | 填入 Google AI Studio API Key |
| **OpenAI 兼容协议** | 通义千问 / 智谱 GLM / OneAPI / Ollama | 自定义 `baseURL`、`modelName` 与 `apiKey` |

### 🔒 安全与隐私保护
- **配置文件物理隔离**：`examcraft-config.json` 受到 `.gitignore` 与 `.dockerignore` 绝对拦截，所有密钥只留存于您的本地机器，绝不上传至 GitHub。
- **环境变量降级支持**：支持通过 `MODEL_API_KEY`、`DEEPSEEK_API_KEY` 等系统环境变量无文件启动，适合云原生无状态环境。

---

## 🛠️ 技术栈一览

- **前端核心**：React 18, Vite 5, Tailwind CSS, Motion, Three.js
- **排版引擎**：KaTeX 0.19, Marked, MathLive
- **后端服务**：Node.js, Express, @civilization/model-core
- **CI/CD & 容器化**：GitHub Actions, GitHub Packages (GHCR), Docker, Docker Compose

---

## 📄 开源许可证与致谢

本项目基于 [MIT License](LICENSE) 协议开源。

### 第三方项目致谢
- 课程页内置的「互动视频课堂」核心引擎集成自 **[THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC)**（固定版本：`v1.7.0` / `e381647`，MIT License，`Copyright (c) 2026 THU-MAIC`），源码保存在本仓 `services/openmaic/` 并保留其原始 [LICENSE](services/openmaic/LICENSE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 本地与 Docker Compose 部署下，**ExamCraft**（`3000`）与 **OpenMAIC**（`3001`）共用同一个 **PostgreSQL 16** 数据库实例：ExamCraft 使用 `ec_kv_store` 表存储用户、试卷、错题与课堂绑定（不再依赖浏览器缓存），OpenMAIC 使用其原生表结构，表名互不冲突。
- **一键容器部署**（推荐先在 `.env` 配置端口与密钥，无需对外开放 OpenMAIC 端口）：
  ```bash
  # 示例 .env
  # EXAMCRAFT_PORT=3001
  # DEEPSEEK_API_KEY=sk-...
  docker compose pull && docker compose up -d
  ```
- **新增图标后更新子集字体**：`node scripts/subset-icons.mjs`（需本机 Python 已装 `fonttools` 与 `brotli`）。
- **Windows 本地联调**：运行根目录 `./start-local.ps1` 即可依次拉起 WSL PostgreSQL、OpenMAIC（`3001`）与 ExamCraft（`3000`）。

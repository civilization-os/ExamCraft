# ExamCraft AI Workbench

<p align="center">
  <a href="https://github.com/civilization-os/ExamCraft/releases/tag/v2.9.1"><img src="https://img.shields.io/badge/Release-v2.9.1-blue.svg?logo=github" alt="Release v2.9.1"></a>
  <a href="https://github.com/civilization-os/ExamCraft/actions/workflows/docker-publish.yml"><img src="https://github.com/civilization-os/ExamCraft/actions/workflows/docker-publish.yml/badge.svg" alt="Docker Publish CI"></a>
  <a href="https://github.com/users/civilization-os/packages?repo_name=ExamCraft"><img src="https://img.shields.io/badge/GHCR-Docker%20Package-2496ED?logo=docker&logoColor=white" alt="GitHub Container Registry"></a>
  <a href="https://github.com/civilization-os/ExamCraft/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white" alt="Node.js 20+">
  <img src="https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black" alt="React 18">
  <img src="https://img.shields.io/badge/Vite-5.4-646CFF?logo=vite&logoColor=white" alt="Vite 5">
  <img src="https://img.shields.io/badge/KaTeX-0.19-38B2AC" alt="KaTeX Math">
  <a href="https://github.com/civilization-os/ExamCraft/pulls"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg" alt="PRs Welcome"></a>
</p>

<p align="center">
  <b>English</b> · <a href="./README.zh-CN.md">简体中文</a>
</p>

---

> **ExamCraft AI Workbench** is a modern, full-lifecycle Web AI platform for multimodal exam paper authoring, real-time Markdown conversion, interactive focus exam testing, anti-cheating scratchpad derivation, and diagnostic grade analytics.
>
> Built with **React 18 + Vite 5 + Tailwind CSS + Node.js Express**, it delivers an immersive, high-fidelity experience for students, educators, and assessment creators.

---

## 🌟 Key Features

### 0.0028 Material Design 3 Polish, WCAG 2.2 AA Focus & Pill Navigation (v2.9.1) 🆕
- **M3 Design Tokens, Contrast & Motion Curves (`src/index.css`)**: Adds Material Design 3 elevation surfaces (`.m3-surface-1/2/3`), state layers (`.m3-state-layer`), standardized easing/duration tokens, stronger `--ec-outline` contrast in both light and dark modes, `@media (forced-colors: active)` fallback, global `:focus-visible` rings, `.skip-link`, `text-wrap: balance`, `touch-action: manipulation`, W3C scrollbars, `40px` coarse-pointer targets, and expanded `prefers-reduced-motion: reduce`. Removes `scroll-snap-type: x proximity` from `.scrollbar-none` so the mobile 36-week check-in mosaic auto-scrolls cleanly to today.
- **M3 Pill Navigation & Semantic Landmarks (`Header.jsx` / `App.jsx`)**: Upgrades desktop primary navigation, sub-room trays, and the mobile bottom Navigation Bar to M3 pill indicators (`layoutId="activeMobileNavPill"` on mobile, filled active icons, `aria-current="page"`, `aria-label` landmarks) with a `.skip-link` target and larger `text-[11px]` mobile labels.
- **Focus Management, Readable Type Floor & Keyboard Access (`GlobalToastHost.jsx` / `MobileBottomSheet.jsx` / `DashboardView.jsx` / `VocabularyFlashcardsView.jsx`)**: Applies M3 exit-faster-than-enter toast motion with `Escape` dismissal, moves and restores keyboard focus in `MobileBottomSheet`, raises micro-labels (`text-[9px]`/`9.5px`) to readable `text-[10.5px]`/`11px`, and upgrades the 14-day vocab check-in strip to a semantic focusable list (`tabIndex={0}` with `aria-label`).

### 0.0027 Structured Lesson Cards, Real Ebbinghaus Vocab Scheduling, Question Identity & OpenMAIC Bridge (v2.9.0)
- **Structured Lesson Cards & Unified Course Shelf (`CourseBookPageView.jsx` / `ConceptInteractiveLab.jsx` / `LessonTools.jsx` / `SubjectBookShelfCard.jsx` / `CoursesView.jsx` / `api-router.js`)**: Splits dense formal definitions into a highlighted core formula card plus a symmetric 2-column `KEY THEOREMS` grid (`高频必背` / `易错红线` badges), converts `01` intro to a left-accent editorial quote, upgrades derivations to a vertical timeline with `展开全部`, highlights exam method signals, tightens top chrome & AI lesson prompts, unifies shelf `书架 / 紧凑 / 列表` controls & reading tools with Tailwind tokens (`showAppToast` replacing `window.alert`/`prompt`), fixes `options?.` crash and uncleaned timers, and removes unused desk prototypes.
- **Real Ebbinghaus Vocab Scheduling, Local Timezone & 3-Segment Progress Bar (`vocabSchedule.js` / `useVocabularyStore.js` / `VocabularyFlashcardsView.jsx` / `DashboardView.jsx` / `tests/vocab.test.js`)**: Fixes UTC rollover mismatch (`00:00–08:00` UTC+8) using local dates, introduces real `nextReviewAt` intervals (`1/3/7/14` days), stops marking all 6,547 untouched core words as due reviews, excludes `inbox_temp` from deck mastery denominators, renames `记忆留存率` to `总体掌握率`, and adds a 3-segment **`词库总进度`** bar (`已掌握 / 巩固中 / 未学新词`).
- **Question Alignment Hardening, CI Tests & OpenMAIC Bridge (`questionIdentity.js` / `useExamSessionStore.js` / `user-storage.js` / `Dockerfile` / `services/openmaic/` / `scripts/start-local.mjs`)**: Unifies question alignment across client/cloud/server with 24 automated unit tests run during Docker build, fixes embedded mobile OpenMAIC play button placement, bridges scene changes & quiz scores via `postMessage`, and makes local startup tolerant of missing root `.env.local`.

### 0.0026 Exam Countdown, 36-Week Check-in Mosaic, 120 Badges, Daily 04:00 Quote & Avatar Cropper (v2.8.0)
- **Study Desk Countdown, Check-in & Full-Width 36-Week Mosaic Heatmap (`DashboardView.jsx` / `userProgress.js` / `blobSync.js`)**: Adds an editable exam countdown card, one-tap daily check-in (`+15 XP`, confetti + warm chime + top-right toast), and a fluid full-width 36-week GitHub-style mosaic heatmap (weekday axis, month ticks, auto-scroll to today on mobile, combining desk check-ins, vocab logs, and exam submissions). Adds `examcraft_daily_checkin_v1`, `examcraft_exam_countdown_v1`, and `examcraft_vocab_achievements_v1` to cross-device cloud sync (`blobSync.js`).
- **Daily 04:00 AM Desk Quote (`api-router.js` / `DashboardView.jsx`)**: Adds `GET /api/model/daily-quote` rolling over at 04:00 (UTC+8) with shared file caching (`data/daily-quote.json`) and a warm fallback message when unconfigured.
- **120 Categorized Badges (incl. Exam Score Milestones) & 14-Day Strip Fix (`userProgress.js` / `UserProfileModal.jsx` / `VocabularyFlashcardsView.jsx`)**: Expands achievements to **120 badges** across `背词 / 打卡 / 刷书 / 考练 / 错题 / 彩蛋`, including 12 exam score & objective accuracy milestones (`顺利及格` through `满分王者` / `客观全对`). Fixes the 14-day vocab dot strip so today (`今`) sits cleanly on the left without ring clipping on desktop or mobile.
- **Interactive Avatar Cropper (`AvatarCropModal.jsx` / `UserProfileModal.jsx`)**: Adds a zero-dependency circular crop modal with mouse/touch drag panning, zoom slider & wheel zoom (`1.0x–3.0x`), edge clamping, and WYSIWYG `160×160` WebP/JPEG export (SVG rejected).

### 0.0025 Quiz Mode, Warm Chimes, Uncapped XP & Custom Avatar Profile (v2.7.0)
- **4-Option Vocab Quiz, Warm Audio & Portal Confetti (`VocabularyFlashcardsView.jsx` / `tactileSound.js` / `CelebrationBurst.jsx`)**: Defaults vocabulary studying to a 4-option recognition quiz (`选义测验 | 闪卡自评`, keyboard `1–4`, matching POS distractors) with async `AudioContext.resume()` fix, warm lowpass-filtered marimba/felt-piano chimes, click-origin confetti bursts (fixed single-fire across card flips), and full-viewport shower celebrations.
- **Top-Right Achievement Toasts, Uncapped XP/Levels & Custom Avatar Profile Hub (`userProgress.js` / `GlobalToastHost.jsx` / `UserProfileModal.jsx` / `Header.jsx` / `user-storage.js`)**: Adds golden top-right `achievement` Message toasts for daily goal completions and badge unlocks; uncapped leveling (`Lv.1–Lv.10` named tiers, `+4000 XP` per level beyond); a full redesigned Profile Hub (`成长档案 | 编辑资料`) with collapsible XP rules, 12-badge wall, `Lv.X` header chip, and client-side cropped custom photo avatar uploads (160×160 WebP/JPEG data URL, SVG rejected, synced across devices with zero extra volume config).

### 0.0024 Vocab Streaks, Achievement Badges & Desk Cover Fix (v2.6.0)
- **3-Layer Vocabulary Positive Feedback (`vocabAchievements.js` / `VocabularyFlashcardsView.jsx`)**: Adds tactile sound/vibration feedback and live combo pills (`连胜 N 词`), upgrades the completion screen with a stamped check-in card (`今日已达成` / `已打卡`), highest combo stat, newly unlocked badge showcase, and quick `整理生词箱` shortcut, plus a 14-day check-in dot strip, streak counter, and 8-badge wall (`破冰启程`, `三日连读`, `一周稳扎`, `百词斩获`, `例句淘金`, `清零强迫症`, `朝夕伴学`, `千词积淀`).
- **Today Study Desk Book Cover Fix & Streak Sync (`DashboardView.jsx`)**: Fixes mini hardcover thumbnails rendering white (resolving `BOOK_COVER_THEMES[book.theme || getThemeForSubject(book.subject)]` instead of indexing a string key) and displays the live `连续 N 天` vocab streak directly inside the Study Desk checklist and mobile 2×2 grid.

### 0.0023 Today Bento Study Desk & Contextual Vocab (v2.5.0)
- **Today Bento Study Desk (`DashboardView.jsx` / `CourseBookPageView.jsx`)**: Replaces the legacy v1.0 static stats dashboard with a personalized "Continue Learning" workbench featuring resume/bookmark hero cards (one-tap into book or mobile video classroom tab), daily checklist (vocab progress, due mistakes, temp vocab inbox), sealed exam priority queue, recent hardcover bookshelf preview, and a thumb-first 2×2 mobile quick grid. Retains the admin-only Token usage heatmap.
- **Example Sentence TTS, Clear Exit & Smart Word Lookup (`VocabularyFlashcardsView.jsx` / `SentenceWordInspector.jsx` / `useVocabularyStore.js` / `api-router.js`)**: Adds natural-speed sentence audio playback with toggle stop and auto-cancel on card change; adds explicit `返回词库` buttons + `Esc` exit when studying; introduces a 3s desktop hover dwell / mobile two-tap confirmation mini dictionary card returning `inContextMeaning` via `POST /api/model/lookup-word` (skipping the target flashcard word itself to avoid spoilers); and adds a global **`临时生词箱`** (`inbox_temp`) category with inline move-to-folder and remove actions.

### 0.0022 Mobile-First Redesign & PWA App Shell (v2.4.0)
- **PWA App Shell & Icons (`public/manifest.webmanifest` / `public/sw.js` / `index.html`)**: Adds 192/512/maskable/Apple touch icons, minimal shell-only service worker (never caches `/api/*` or `/classroom/*`), and dynamic `theme-color` syncing.
- **Mobile-First Auth & Shared Bottom Sheet (`AuthView.jsx` / `MobileBottomSheet.jsx`)**: Hides the tall desktop showcase carousel on mobile for a crisp single-screen login/register card (`44px+` inputs & CTAs) and introduces a reusable bottom sheet component for `< sm` modals.
- **Course Book `精讲正文 | 互动课堂` Switch (`CourseBookPageView.jsx` / `OpenMaicClassroomCard.jsx` / `CoursesView.jsx` / `SubjectBookShelfCard.jsx`)**: Keeps the OpenMAIC iframe mounted across tab switches to preserve playback progress, fits classroom height cleanly above the mobile bottom nav, and clears cover badge overlaps.
- **Vocab, Mistakes, Library & Exam Room Polish (`VocabularyFlashcardsView.jsx` / `MistakeNotebookView.jsx` / `PaperLibraryView.jsx` / `ExamRoomView.jsx` / `ExamResultReportView.jsx`)**: Adds swipe-to-navigate flashcards with pinned bottom thumb rating buttons, mobile filter bottom sheets, default list view for the paper library on `< sm`, upgraded `42px+` bottom exam controls, and a mobile retake shortcut in reports.

### 0.0021 Silk-Ribbon Bookmarks, iPhone Landscape Fullscreen & Resilience (v2.3.0)
- **Auto-Resume & Manual Silk-Ribbon Bookmarks (`CourseBookPageView.jsx` / `SubjectBookShelfCard.jsx`)**: Persists `lastRead` (topic + scroll offset) per account via `blobSync`, adds explicit `夹书签` / `回书签` controls with TOC indicators, and displays `书签` / `续读` badges with extended silk ribbons on bookshelf cards.
- **True Mobile Fullscreen & Rotated Landscape Bridge (`OpenMaicClassroomCard.jsx` / `PlaybackChromeRoot.tsx` / `index.css`)**: Escapes transformed ancestors, removes the `32px` offset, hides ExamCraft header/nav without reloading the iframe, and syncs OpenMAIC's rotated `844×390` landscape fullscreen via `postMessage` on iPhone.
- **Cascade Delete, Checkpoint Resume & Discussion Voice (`api-router.js` / `openmaic-embed-proxy.js` / `PaperLibraryView.jsx` / `CoursesView.jsx`)**: Adds opt-out cascade deletion for paper/book videos (preserving shared mistake videos), exposes `POST /api/openmaic/jobs/:jobId/retry` with a `从断点继续` button, and allowlists discussion TTS (`POST /api/generate/tts`) and usage stats (`GET /api/usage`) with cross-site blocking.
- **Startup Retry, Poll Tolerance & Fast CI (`cloudrun-storage.js` / `docker-compose.yml` / `server.js` / `docker-publish.yml`)**: Retries transient PostgreSQL connect/DNS errors on startup, adds OpenMAIC retry + 12x poll backoff + compose `/api/health` check, returns `404 no-store` for missing `/assets/*` with one-shot auto-reload, and skips OpenMAIC image rebuilds unless `services/openmaic/` changes (~1.5 min routine CI).

### 0.0020 Full-Paper Review Videos, Saved Badges & Curated History Archive (v2.2.0)
- **Full-Paper Explanation Videos (`OpenMaicClassroomCard.jsx` / `ExamResultReportView.jsx`)**: Adds an expandable full-paper OpenMAIC video review banner below the score dashboard (`paper-review::...`), persisted in PostgreSQL alongside single-question videos (`mistake::q-<hash>`). Buttons display green dot + `已保存` indicators even when collapsed and stay synced live via `onBindingChange`.
- **Manually Confirmed History Archive (`ExamResultReportView.jsx` / `PaperLibraryView.jsx` / `App.jsx`)**: Adds a `保存历史 / 已存历史` button and optional note modal on exam reports, a global `已存历史 (N)` archive modal in the paper library (including course quizzes), and `已保存历史 | 全部提交` tabs with per-row bookmark toggles. Fixes cloud PostgreSQL sync in `handleUpdateSubmission` and `PaperLibraryView`.

### 0.0019 Mistake Explanation Videos (Report + Notebook Shared) & Zero-Reload Fullscreen (v2.1.0)
- **3-Scene Mistake Explanation Videos (`OpenMaicClassroomCard.jsx` / `ExamResultReportView.jsx` / `MistakeNotebookView.jsx`)**: Generates on-demand 3-scene diagnostic classrooms (Error Diagnosis → Step-by-Step Board Derivation → Isomorphic Quick Quiz) in both Exam Reports and Mistake Notebook, sharing a single PostgreSQL binding key (`buildMistakeVideoKey`) so videos never regenerate unnecessarily.
- **Zero-Reload In-Page Fullscreen**: Removes conditional portal reparenting so toggling fullscreen preserves active scene and narration progress.
- **Embed Polish & Fill-in Caret Fix (`CommandBar.tsx` / `ExamRoomView.jsx`)**: Hides OpenMAIC's desktop wide-mode back button when embedded and fixes placeholder-caret overlap in the MathLive fill-in-the-blank field.

### 0.0018 Single-Port Same-Origin Classroom Proxy & Private OpenMAIC Isolation (v2.0.3)
- **Allowlisted Same-Origin Embed Proxy (`openmaic-embed-proxy.js` / `server.js` / `vite.config.js`)**: Zero-dependency streaming proxy exposes only `/classroom/*`, required assets, and player/interaction APIs while blocking OpenMAIC's `/`, `/workbench`, `/api/generate-classroom`, and direct top-level browser tab access to `/classroom/:id`.
- **Zero Public OpenMAIC Port & Auto LLM/TTS Config (`docker-compose.yml` / `configs/openmaic.yml`)**: Switches `openmaic` to internal `expose: ["3000"]` (no extra firewall port, `OPENMAIC_PUBLIC_URL`, or `ALLOWED_FRAME_ANCESTORS` needed) and mounts a secret-free `configs/openmaic.yml` template for DeepSeek LLM + TTS.
- **Auth Guard on Generation (`api-router.js` / `src/main.jsx`)**: Protects `POST /api/openmaic/generate` with `requireAuth` and attaches Bearer tokens from the client.

### 0.0017 99.4% Icon Font Subsetting, OpenMAIC URL Split & Dual-Image CI (v2.0.2)
- **Instant Icon Loading & Zero FOUT (`scripts/subset-icons.mjs` / `src/assets/fonts/` / `index.css` / `server.js`)**: Subsets `material-symbols-outlined.woff2` from `3,934.7 KB` down to **`23.5 KB`** (235/235 icons, `FILL` axis retained) with `1em × 1em` overflow clipping, plus immutable 1-year caching for `/assets/*`.
- **OpenMAIC Internal/Public URL Split (`api-router.js` / `OpenMaicClassroomCard.jsx`)**: Stops hardcoding `?baseUrl=http://127.0.0.1:3001` from the browser so server `OPENMAIC_BASE_URL` works inside Docker Compose, and introduces `OPENMAIC_PUBLIC_URL` for browser iframe URLs.
- **Dual-Image GHCR Compose Deployment (`docker-compose.yml` / `.github/workflows/docker-publish.yml`)**: Publishes both `examcraft` and `examcraft-openmaic` companion images to GHCR so production servers can run `docker compose pull && docker compose up -d`.

### 0.0016 Global Footer Attribution for OpenMAIC & MIT License (v2.0.1)
- **Minimal Open-Source Attribution Footer (`App.jsx`)**: Adds a clean footer citing `ExamCraft AI v2.0.1`, `MIT License`, and `THU-MAIC / OpenMAIC (MIT)` on standard views with mobile bottom-nav clearance, automatically hidden in immersive exam/login/book-reader modes.

### 0.0015 OpenMAIC 有声互动课堂深度融合、双视图讲稿笔记与视频口径对齐 (v2.0.0)
- **内嵌核心互动视频课堂（`services/openmaic` · MIT）**：直接引入 [THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC)（`v1.7.0` / `e381647`）源码并保留原始许可证，与 ExamCraft 共用同一个 **PostgreSQL 16** 数据库，通过 `/api/openmaic/*` 服务端代理与绑定持久化消除纯浏览器缓存依赖。
- **纯净内嵌与 DeepSeek TTS**：仅嵌入 `/classroom/:id?embed=1`（Portal 页内全屏、隐藏返回首页按钮、`devIndicators: false`），并复用 DeepSeek API Key 开启 `deepseek-tts` 多角色语音讲解。
- **双视图课堂笔记（`我的笔记 | 课堂讲稿`）**：完整提取各幕板书要点、LaTeX 公式、对比表、随堂测验（选项/答案/解析）及逐字稿；支持 `跳至此幕`、`摘录` 与 `全部写入`。
- **视频先行正文重排与口径对齐**：新增 `按视频口径重写` 与 `已对齐视频` 徽标，将视频各幕上下文传入 `explain-course-topic` 统一公式下标与比喻，产出导学条、秒记心法与对比速查表。
- **全站 UI 与 Prompt 审计修复**：完成考场、草稿纸、各主视图及后端 Prompt/安全的 P0/P1/P2 问题修复。

### 0.0014 填空题作答区视觉精修：答题纸风格输入面板与一体化符号工具栏 (v1.13.4)
- **融掉 MathLive 默认外观（`index.css` / `ExamRoomView.jsx`）**：覆盖 MathLive 自带的系统白色背景、细边框与焦点 outline，文字颜色与光标颜色统一跟随学院墨蓝主题 token，深浅色模式均协调。
- **重做作答区视觉层次**：标题栏增加图标与圆点状态徽章，输入区改为柔和内嵌的答题纸面板（聚焦时主色描边 + 柔光环）；移除 MathLive 中文占位符，改用 HTML 轻量占位提示（「输入答案 · 例如 x > 2」）。
- **符号条与辅助入口精致化**：常用符号改为无边框轻量按键并把分式做成 a/b 分式小图形，「屏幕公式键盘」与输入提示并入底部工具条右侧；「用文字描述」改为虚线轻量入口卡，展开面板统一主色浅底风格。

### 0.0013 填空题作答区体验重构：修复 MathLive 工具栏残留、收敛双模式输入并补齐状态反馈 (v1.13.3)
- **修复公式编辑器内置工具栏图标残留与样式失效（`ExamRoomView.jsx` / `index.css`）**：React 18 会把自定义元素 `<math-field>` 的 `className` 写成 `className` 属性而非 `class`，导致隐藏 MathLive 键盘/菜单按钮与尺寸样式的规则全部未命中；改为全局 `math-field::part(...)` 隐藏内置工具栏，并将主观题公式输入器样式迁至外层容器修复。
- **填空题输入流程收敛为「公式编辑为主 + 文字描述折叠辅助」**：取消对等双 Tab，默认即所见即所得公式区，新增占位提示、常用符号快捷条（√、分式、≤、≥、≠、∈、∪、∩、∞、π）与「屏幕公式键盘」开关；「用文字描述」改为按需展开的辅助面板（示例 chips、自动聚焦、描述草稿与最终答案分离、`Ctrl/Cmd+Enter` 快捷转写）。
- **状态反馈与移动端适配补齐**：新增「已记录 / 未作答」徽章、清空按钮与转写覆盖提示；去掉 MathLive 写死的 `minWidth: 360px`，390px 窄屏不再横向溢出。

### 0.0012 修复考场模式 B「AI 规范代笔」转录结果被清空、公式编辑串扰及空踩分栏占位问题 (v1.13.2)
- **修复 AI 转录后右侧预览立刻被重置清空的核心 Bug（`ExamRoomView.jsx`）**：`handleTriggerAIScribe` 同步更新答案时同时写入 `aiTranscription` 与 `stepScores`，彻底解决 `useEffect([currentQIndex, currentQ])` 触发回写时把刚生成好的 `scribedLatex` 覆盖为空字符串的问题。
- **右侧新增「实时草稿预览 + 独立公式输入器」双标签**：左侧输入手写草稿即可在右侧实时渲染公式；切换到「公式输入器」使用 MathLive 屏幕公式键盘后可选择插入行内 `$...$` 或独立块级 `$$...$$` 到左侧光标处，不再强行覆写整段含中文推导的草稿；`MathDerivationDock` 推导语工具坞同步支持光标位置精准插入。
- **清理无效 UI 占位**：仅在存在踩分项时展示「AI 阅卷踩分点预估自核」，移除空标题大片留白与重复失效按钮，改为实用的「复制 LaTeX 源码」与「再次规范整理」。

### 0.0011 考场模式 A 实装：本地手写答卷上传、PDF 逐页栅格化与多模态识图誊录 (v1.13.1)
- **真实可用的本地手写答卷传图 / 拖拽 / 粘贴识图（`ExamRoomView.jsx` / `src/utils/examHandwritingOcr.js`）**：考场模式 A 右侧交互区正式落地，支持点击「选择本地图像」、拖拽文件、以及直接 `Ctrl+V` 粘贴剪贴板截图，兼容 `JPG / PNG / WEBP` 图片与 `PDF`（通过 `pdfjs-dist` 自动栅格化前 4 页并抽取可用文本层），支持单次多页（最多 4 页）上传与实时缩略图切换、放大查看、90° 顺时针旋转与「去阴影增强」滤镜（自动漂白纸面黄底阴影、强化手写笔迹对比度）。
- **多模态手写公式视觉誊录接口（`POST /api/model/ocr-exam-answer` / `api-router.js`）**：新增视觉 OCR 后端路由，统一兼容 OpenAI 兼容协议 / DeepSeek Flash 多模态、Gemini Official 与 Anthropic 图像格式；严格遵循「**帮写不帮算**」考场学术诚信准则，100% 忠实识别手写变量、符号、分式、积分、矩阵与分步推导，涂改线忽略、模糊字迹标记 `[字迹待确认]` 并附字迹提醒（`warnings`），绝不代算或篡改考生原稿。
- **识图结果与作答状态无缝联动**：识别出清晰 LaTeX 后，若当前题未作答则自动填入本题作答区并同步渲染预览；若已有作答则提供 **「覆盖填入本题作答」**、**「追加到现有答案末尾」** 及 **「转入模式 B 微调编辑」**。

### 0.0010 标准试卷库与随书测验彻底分离：节测 / 章测 / 期中 / 期末直挂课本 (v1.12.1)
- **大考与小测独立存储，绝不污染标准试卷库（`App.jsx` / `usePaperStore.js` / `subjectBooks.js`）**：自习室课本生成的所有随书测验默认携带 `isCourseQuiz: true` 标记，直接挂载并随课本云同步至对应层级——**节测（`topic.quizzes`）**、**章测（`chapter.quizzes`）**、**期中 / 期末（`book.exams`）**；既不会混入「档案室 · 标准试卷库」，也会在同步时自动清理历史残留的未拷贝练测卷。
- **随书测验独立面板与一键 `COPY 到试卷库`**：在书本顶栏及伴学侧栏新增「随书测验」管理页，可分别一键生成与重考本节节测（4 题）、本章章测（6 题，优先覆盖疑难/略懂小节）、前半册期中（8 题）及全书期末（10 题），记录历次得分、直达上次诊断报告；无论在课本内还是成绩报告顶栏，都支持由用户主动点击 **「复制到标准试卷库」** 另存副本。
- **退出考场 / 看完报告直返原课本**：随书测验交卷或中途退出考场后自动返回原课程书页（而非跳去标准试卷库）。

### 0.0009 自习室完整学习闭环升级：「高频题型 + 遮罩背诵 + 助教持久化 + 一键进考场 / 收错题」(v1.12.0)
- **打通「学 → 测 → 错题」闭环（`api-router.js` / `CoursesView.jsx` / `CourseBookPageView.jsx`）**：新增 `POST /api/model/generate-course-drill` 接口，小节「随堂检验」下方提供「围绕本节练 4 题」与「本章疑难刷 5 题」，直接命制多题型梯度小卷送入真实考场作答判分；随堂检验答错/复盘支持一键「收入错题手账」并纳入艾宾浩斯记忆曲线。
- **补齐「高频题型与切入套路」与「正式定义遮罩背诵」**：`explain-course-topic` 新增 `examMethods` 结构化题型套路（含识别信号与核心解法）；「正式定义」面板右上角增加「遮罩背诵」，支持模糊核心关键词与公式并用悬停/点击核对记忆。
- **所见即所得公式笔记（`MathMarkdown.jsx` / `CourseBookPageView.jsx`）**：扩展 Markdown `#/##/###` 标题、引用块与分割线渲染，右侧「课堂笔记」有内容时默认以 KaTeX + 排版阅读模式呈现，双击或点击「编辑」可切换源码修改与快捷公式工具栏。
- **AI 助教持久化 + 写入笔记 + 静默预加载 + 先修直达跳转**：助教对话记录直接持久化写入书本节点并同步上云，每条回复支持一键「写入笔记」；当前节加载后后台自动静默预加载下一节；先修标签自动匹配本书前序章节提供 `↗` 直达跳转；书架卡片新增编辑图标支持调整所属科目、书名、参考教材与封面色。

### 0.0008 自习室实体书页排版与全局学院墨蓝视觉升级 (v1.11.4)
- **重塑学院墨蓝与暖纸质感色彩系统（`src/index.css` / `Header.jsx`）**：收敛先前高饱和紫蓝模板色，切换为沉稳的学院墨蓝（`#1E3A8A`）与温润纸页表面色阶；移除顶部导航按钮冗余内嵌胶囊，全站头部更克制清爽且不再截断模型徽标。
- **实感精装书页工作台（`CourseBookPageView.jsx` / `ConceptInteractiveLab.jsx`）**：将正文嵌入带有微纹理与层叠书页边缘的开放式教材页面（`textbook-page-sheet`），左侧目录槽引入书脊阴影与象牙色书签选中条；升级「核心要点 / 易错辨析」眉批卡、「正式定义 · DEFINITION」学术框与制图网格交互图板（并修复导数示意图 `x₀+Δx` 标签遮挡）。
- **科目书架光影打磨（`CoursesView.jsx` / `SubjectBookShelfCard.jsx`）**：精简书架顶栏标签堆叠，为立式精装书本增加布纹高光与木架接触阴影。

### 0.0007 修复非编程学科误生成函数伪代码与 Prompt 标签泄露 (v1.11.3)
- **按学科隔离小节精讲 Prompt（`api-router.js`）**：解决先前通用 `definition` 提示词要求 `基本操作清单` 与 `Op()` 行内代码导致高数《导数与微分》等非编程科目编造 `Continuous()` / `Differential()` 伪代码及照抄 `首段：` 前缀的问题；现在仅对 408 / 计算机类知识点允许真实接口签名，数学等学科明确禁止伪代码调用并过滤 `首段： / 正文： / 标准定义：` 等元前缀。
- **前端清洗与函数识别保护（`CourseBookPageView.jsx`）**：`cleanText` 自动剔除历史缓存中的 `首段：` 等前缀，且 `formatStructuredDefinition` 排除 `sin / cos / ln / lim / max` 等常见数学函数以免误标为代码块。

### 0.0006 新建书本「考试 / 课程名称优先 + 智能归类与自由输入科目」(v1.11.2)
- **输入顺序与交互重构（`CoursesView.jsx`）**：将 `考试 / 课程名称` 提至新建弹窗首行并默认聚焦；取消死板的 `<select>` 下拉框，改为「可自由输入文本框 + 一排快捷科目胶囊」，输入全新考试/科目名时自动加入书架科目栏，不再需要提前退出弹窗新建科目。
- **自动识别所属科目与封面联动**：输入 `考研数二`、`线性代数`、`数据结构`、`408`、`大学物理` 等名称时自动匹配对应学科（如自动切入 `数学` / `408` / `物理`）并同步切换推荐封面色，避免把数二等课程误归进默认科目。

### 0.0005 彻底消除同章相邻小节重复配图与并发精讲阻塞 (v1.11.1)
- **AI 动态 `visualSpec` 优先渲染 & 静态交互图精确收窄**：`ConceptInteractiveLab` 调整为优先渲染该节专属生成的 `visualSpec`，并将 `顺序表 vs 单链表`、`栈 / 队列`、`二叉树遍历`、`图遍历` 等内置静态实验严格限制到各自唯一核心对比/机制节，彻底杜绝「2.2 顺序表」「2.3 单双链表」「2.4 比较」连续三节渲染同一张固定图的问题。
- **多小节并发 AI 精讲不阻塞、不互相覆盖**：将 `CoursesView` 精讲加载锁从单值 `explainingTopicId` 升级为 `explainingTopicIds` 集合并采用函数式更新，用户快速切换 `2.2 → 2.3 → 2.4` 时每个小节都能立刻并发请求各自精讲与专属图解。

### 0.0004 三档掌握度标记、章节 Tag 与 AI 按描述生成笔记 (v1.11.0)
- **三档学习掌握度（`掌握 / 略懂 / 疑难`）**：小节顶栏由单布尔状态升级为三档分段胶囊（再次点击当前档位可取消），并在左侧目录小节列表同步显示对应语义圆点，支持按 `疑难` / `略懂` 快速筛选待攻克小节（仍兼容旧版 `completed` 进度统计）。
- **章节自定义 Tag 标签与快速筛选**：支持直接在学习页章节行点击 `+ 标签` 为章节添加自定义 Tag 或选用预设标签（`高频考点`、`二刷重点`、`易错卡点`、`必背公式`、`代码模板`），并在左侧目录树实时显示章节标签与 `#Tag` 一键过滤。
- **AI 按描述直接生成章节 / 小节笔记（`POST /api/model/generate-course-notes`）**：右侧「课堂笔记」新增 `AI 按描述生成笔记` 输入栏，支持切换「本小节 / 整章串联」范围并输入一句自然语言描述（或点一键快捷芯片），模型自动结合本章小节清单、章节 Tag、当前掌握度与公式定义生成结构化 Markdown 二刷笔记。

### 0.0003 408 分章交互动图拆分、AI 按节动态图解 `visualSpec` 与矩阵公式渲染修复 (v1.10.3)
- **彻底解决 408「所有章节同用一张顺序表图」**：收紧内置静态交互图触发条件（`1.2/1.3` 展示顺序表 vs 单链表、`2.1/2.2` 展示新增 **栈 LIFO / 队列 FIFO** 指针动图、`3.1/3.2/3.3` 展示新增 **二叉树先/中/后/层序遍历** 高亮图、`4.1/4.2` 展示新增 **图结构 BFS/DFS 路径** 拓扑图），同时隔离「2.4 特殊矩阵压缩存储」不再误触发线代向量图。
- **AI 按每节内容动态生成专属图解 `visualSpec`**：升级 `api-router.js` 精讲接口与 `DynamicTopicDiagram`（支持 `sequence / compare / flow / graph` 四种可视化结构），如 `1.4 线性表应用`、`2.4 特殊矩阵压缩存储`、`4.3 最小生成树` 等无固定交互实验室的小节可自动由 AI 现配贴合本节语义的专属图解，不再硬套固定 DEMO。
- **修复 `MathMarkdown` 行内矩阵占位符泄露（`@@@DISPLAYMATH0@@@`）**：调整 `$...$` 与裸 `\begin{pmatrix}` 提取顺序，确保类似 `$A = \begin{pmatrix}...\end{pmatrix}$` 的行内矩阵完整交由 KaTeX 渲染。

### 0.0002 修复 408 与数学交互插图跨学科串图问题 (v1.10.2)
- **学科隔离与标题优先的插图推断（`ConceptInteractiveLab.jsx`）**：修复 `408`《数据结构》「线性表的顺序存储」因定义含「地址连续的存储单元」而误匹配高数 `limit-epsilon`（$\varepsilon-N$ 极限图）的问题；改为优先按小节标题精确匹配、严格区分计算机「连续存储 / 连续分配」与数学连续性，使顺序表/链表正确渲染对应的内存对比动图，高数极限/导数/积分继续精确配图。

### 0.0001 修复普通用户课程讲义自动展开与小节兜底重试入口 (v1.10.1)
- **修复非管理员 / 访客会话读取平台模型状态**：`CoursesView` 请求 `/api/model/config` 时补充携带用户 Token 并兼容解析 `res.config || res.model`，解决普通用户进入课程后续章节时 `modelConfig` 为 `null` 导致「导数与微分概念」等大纲小节未自动触发 AI 精讲的问题。
- **未展开小节内联兜底与失败重试**：当小节尚未补全完整讲义或自动请求中断时，在正文下方展示轻量虚线引导卡（含失败原因提示与「展开本节完整精讲 / 重试展开本节讲义」按钮），避免停留在大纲单行摘要处无提示。

### 0.000 手机端课堂适配、结构化教材排版与伴学侧边栏升级 (v1.10.0)
- **手机端课程书架与抽屉式在线课堂**：`CoursesView` 与 `SubjectBookShelfCard` 适配移动端双列书架、横向滑动科目标签与防裁剪新建弹窗；`CourseBookPageView` 在 `< 1024px` 视口下默认收起左侧目录直达正文，目录改为左侧滑出抽屉（选节自动收起），`AI 助教 / 课堂笔记` 改为底部 `78dvh` 半屏面板，配合 KaTeX 公式内部横向滚动彻底消除页面横向溢出。
- **「定义」文字墙自动结构化拆分（理科 + 408 全学科）**：升级 `MathMarkdown` 原生无序列表渲染与 `formatStructuredDefinition`（严格隔离 `$...$` / `$$...$$` 数学公式），自动拆解高数「有界性 / 单调性 / 奇偶性 / 周期性」与 408 计算机「抽象数据类型基本操作清单（`Op()` 行内代码高亮）/ 成立条件」为清晰段落与统一 `<ul>` 列表，并同步强化 `api-router.js` 精讲生成提示词。
- **视觉层级收敛与顶栏消重**：阅读单本教材时隐藏外层「自习室」二级房间栏，改为实底一体式课堂顶栏防滚动穿帮；全页统一为主色蓝与单一暖警示色（`核心要点` 与 `易错辨析` 等高冷暖对比卡片），弱化「先修」为点分纯文本链接，精简为 2 套容器样式并拉开垂直留白。
- **统一伴学抽屉（`AI 助教` & `课堂笔记`）**：双面板共享统一 `<DrawerHeader>` 消除切换跳动，整合上下文小节胶囊与正文划词/一键引用动态卡片；`AI 助教` 采用轻量化单行引导、自适应快捷 Chip、`+ 引用公式/段落`、`/ 指令` 菜单与 `↑` 发送按钮；`课堂笔记` 新增 `H2 / B / ∑ / 引用 / AI 整理` 微工具栏、3 套结构化快捷模板、保存状态灯、字数统计与 Markdown 导出，并加入 `4px` 半透明细滚动条。

### 0.00 PostgreSQL Unified Storage, Local-to-Cloud Data Sync & Clean Subject Bookshelf (v1.9.0)
- **PostgreSQL Storage Backend**: The persistence adapter (`cloudrun-storage.js`) now targets PostgreSQL via `pg` instead of MySQL, keeping the `ec_kv_store` document table, startup hydration, debounced dual-write and the `STORAGE_DRIVER=json` local-fallback mode. Connection is configured with `DATABASE_URL` or `PGHOST / PGPORT / PGUSER / PGPASSWORD / PGDATABASE` (plus `PGSSL`); a bundled `scripts/import-json-to-pg.mjs` idempotently imports existing `data/*.json` (including `data/auth-secret.key`).
- **Local-to-Cloud Blob Sync (`/api/user/blobs`)**: Whitelisted localStorage keys — subject bookshelf, vocabulary decks, UI/exam preferences and per-paper marks — are synced to the signed-in account as whole blobs with per-key last-write-wins merging and a lightweight `?meta=1` delta probe. Guest / signed-out sessions stay purely local, and keys already covered by dedicated cloud channels (papers, submissions, notebook, subjects, exam sessions) are deliberately excluded.
- **Clean Subject Bookshelf**: Removed the six bundled demo textbooks; legacy demo books still cached in a browser's localStorage are filtered out on load.

### 0.0 科目书架三栏在线课堂、联网标准教材大纲与 3D 拟物学习空间 (v1.8.0)
- **物理空间四分导航（`书桌 / 自习室 / 档案室 / 考场`）**：按真实学习与考试空间重构导航结构，打通「课程学习 → 刷词巩固 → 错题复盘 → 组卷实战」全链路。
- **科目课程书架 & 双引擎联网标准教材大纲（DeepSeek Search API + Tavily）**：支持按科目上架 3D 精装书册，联网检索网上权威标准教材与最新统考大纲并按真实章数自动编排，附可追溯参考来源链接；管理后台支持 `auto / deepseek / tavily / off` 切换与连通性测试。
- **三栏在线课堂工作台**：左栏可折叠标准教材目录、中栏纯净单节正文（核心要点、易错辨析、引入背景、定义、直观理解、7 套交互式 SVG 理工插图、分步推导、例题与随堂检验）、右栏独立停靠「AI 助教 / 课堂笔记」伴学面板，不打断阅读位置。
- **3D 拟物学习空间与 A4 打印导出**：Three.js 3D 试卷档案书架 + 牛皮纸密封袋抽卷动画、艾宾浩斯遗忘曲线错题重做台、考场印刷考卷 + 2B 铅笔涂卡 + 3D 机械秒表与环境白噪音，以及标准 A4 矢量打印导出。

### 0. Role-Layered Settings & Built-in Admin, Unified File-First Exam Generator & Guarded Scratchpad Agent (v1.6.0)
- **Role-Layered Settings & Built-in Administrator (`admin`)**: Separated personal study preferences (`#/settings`) from the dedicated Administrator Console (`#/admin`, protected by RBAC `requireAdmin` middleware). Regular users and guests only see personal appearance/exam settings and engine readiness; only admins manage global LLM routing, API keys, billing ledgers, DeepSeek wallet balance, and user roles/password resets.
- **File-First Exam Generator Workbench**: Consolidated separate upload & Markdown editor tabs into one drag-and-drop workbench (`PDF / MD / TXT / TEX`) with a collapsible inline raw source drawer, UTF-8/GB18030 smart decoding, dynamic PDF line grouping, range-score rules, `120s` LLM batch timeouts, controlled 2-worker concurrency, per-batch retry, and automatic KaTeX wrapping for bare TeX answers.
- **Scratchpad Agent Loop & Platform Polish**: Guarded single-tool reasoning loop with anti-cheat tutoring, unified dark/light/system theme polarity, global toast notifications, error boundaries, and mobile viewport responsiveness.

### 0.1 In-Exam AI Vocab Lookup & Anti-Spoiler Dual-Switch System (v1.5.0)
- **Anti-Spoiler Dual-Switch Framework**:
  - Global Header toggle allows learners to choose between pure marking capsule mode and instant lookup mode;
  - Local card-level toggle enables quick `[ 👁️ View Meaning / 🙈 Collapse ]` switches on demand;
  - Zero sentence spoiler: removes full-sentence translations during active exams, preserving examination integrity.
- **Structured POS-Meaning Layout (`pos - meaning;` with line breaks)**:
  - Formats multi-part-of-speech definitions into clean, distinct lines (e.g., `v. - ...; \n n. - ...;`), eliminating cramped text and ellipsis truncations;
  - Surfaces AI-driven mnemonic roots and authentic exam collocations.
- **Typographic Apostrophe Normalization & Lemmatization**:
  - Seamlessly handles curly typographic apostrophes (`’`, `‘`) from real exam passages;
  - Automatically isolates possessives (e.g. `people’s` $\to$ `people`) to yield dictionary-grade phonetic symbols and base definitions.
- **Smart Viewport Avoidance & Mobile Drawer**:
  - Places PC popovers beneath selections to avoid overlapping native browser mini-menus;
  - Responsive docked bottom drawer on mobile devices with instant un-focus dismissal.

### 1. Triple-Engine Exam Paper Generator
- **Engine 1 · 1:1 Precision Exam Cloning (PDF / Docx / TeX / Markdown)**
  - Direct drag-and-drop of past university exams or standardized tests.
  - Multimodal vision AI extracts structure, formulas, scoring rubrics, and answer keys with up to 99.8% fidelity.
- **Engine 2 · Parameterized Custom Assembly (Blueprint)**
  - Configure total scores (50–150), test duration, question distribution, and difficulty gradients (Foundational / Advanced / Master).
  - One-click synthesis of bespoke exam papers ready for immediate testing.
- **Engine 3 · Real-Time Markdown-to-Exam (Split-Screen & Progressive Streaming)**
  - **Client-Side Passage-Aware Chunking**: Solves HTTP 413 `Payload Too Large` and LLM token truncation overflows by breaking long English reading comprehensions or calculus exams into lightweight 3–5 question batches.
  - **Live Streaming KaTeX Preview**: Progressive cards materialize in real time with high-precision batch indicators.
  - **In-Place Question Editing & AI Reconstruction**: Local fine-tuning of points, question types, or invoking AI commands like "Standardize LaTeX", "Generate Isomorphic Variations", or "Expand Step Rubrics".

### 2. Interactive Anti-Cheating Scratchpad Workbench 🆕
- **Dual-Zone Physical Isolation**:
  - **Zone 1 (Left) · Drawing & Plots**: Hand-drawn geometry, Cartesian axes, function curves ($y = x^2$, $\sin x$), circles with radius $r$.
  - **Zone 2 (Right) · Math Formulas & Scribe**: Structured step derivations and board scribe, completely eliminating visual overlap.
- **Free Window Dragging & Viewport Boundary Guard**:
  - Drag the modal anywhere on screen by grabbing the top header or drag handle.
  - Double-click to toggle fullscreen maximization / restore.
  - One-click **Reset Position** button to return smoothly to the bottom-right dock.
- **Stepless See-Through Opacity (30% – 100%)**:
  - Frosted glass translucent backdrop allows students to see through the scratchpad directly to the underlying exam question text and figures for seamless overlay derivation.
  - Quick-preset cycling (`100%` $\to$ `75%` $\to$ `50%`) with persistent local storage of user preferences.
- **Strict Anti-Cheating Guardrail**:
  - Quick-input formula chips are 100% restricted to formulas and parameters explicitly printed in the question text.
  - Prohibits external theorem leaks, unsolicited Taylor expansions, or equivalent infinitesimal shortcuts.
- **Per-Question Persistent Storage**:
  - Every problem possesses its own independent Canvas ink archive, automatically saved and restored when switching questions or reviewing submissions.
- **Agent Loop Board Derivation & Interactive Control**:
  - **Free Board Dragging & Font Scaling**: Drag board elements anywhere on screen and scale math typography from 80% to 160%.
  - **In-Place Board Editing**: Click and edit or delete chalk text directly on the board anytime.
  - **Strict Agent "Read-Before-Write" Law**: The AI assistant inspects current canvas state before applying changes, preventing destructive overwrites of user modifications.
  - **Silent Math Equivalence Substitution**: Resolves expressions like "substitute with cosy equation" silently in the background without UI clutter.

### 3. User Profile & Avatar Archive Center 🆕
- **12 Curated Gradient Theme Avatars**: High-fidelity artistic avatars (Scholar, Geek, Geometry, Rocket, Owl, Koi, etc.) with real-time selection.
- **Profile Customization**: Personalize nicknames, target examinations (Postgraduate Math, CET-4/6, College Transfer, Custom), and motivational mottoes.
- **Full Guest & Auth Cloud Sync**: Seamlessly works for both anonymous guests (local storage) and authenticated cloud accounts, displaying real-time metrics for created exams, test submissions, and mistake logs.
- **Global Version Indicators**: Prominently shows release version `v1.3.0` on the top navigation bar, user dropdown menu, and system settings panel.
- **Glassmorphic Floating Timer HUD (v1.3.0)**:
  - **Zero-Backdrop Non-Blocking**: Discards full-screen modal overlays and garish red rings, anchoring an ultra-slim glassmorphic HUD safely beneath the navigation header (`top-18 right-6`).
  - **Motion & UI Motion Atlas Spring Physics**: Powered by `motion/react`, featuring entrance spring damping, breathing alerts, a mini progress bar, and a 10-second auto-minimize timer to an unobtrusive dynamic island pill.
- **AI Answer Autofill & In-Chat Shortcuts (v1.2.9)**:
  - **Dictate to Fill (`fill_exam_answer`)**: After board derivations, students can dictate "select A" or "fill 1/6" to directly backfill answers into the exam paper and answer sheet without leaving the scratchpad.
  - **In-Chat Quick Actions**: A responsive chip button appears beneath assistant derivation bubbles allowing 1-click answer backfilling.
- **Dual-Mode Agent Architecture & Smart Substitution (v1.2.8)**: 
  - **In-Exam Scratchpad Assistant (`exam_scratchpad`)**: Strictly focused on a single guardrail: *never proactively reveal unstated formulas or final answers*. Eliminates over-defensive refusals and warmly assists in algebraic substitution, step grouping, and simplification from scratchpad knowns.
  - **Post-Exam Notebook Tutor (`notebook_tutor`)**: Dedicated tutor agent for exam review and mistake notebook analysis, unlocking full multi-step derivations, proof explanations, and isomorphic variant drills.
- **Comprehensive LaTeX Formatter Fixes & Superscript Fractions (v1.2.8)**: Elegantly renders superscript fractions like `(1+x^2)^\frac{1}{3}` as `(1+x²)¹ᐟ³`, fully resolves whitespace macros (`\quad`, `\qquad`, `\enspace`), eliminates the `\left(` bracket truncation bug (`≤ft(`), and renders equivalent infinitesimal symbols (`\sim` $\to$ `～`).
- **Action Throttling & Self-Healing Sanitizer (v1.2.7)**: Throttles canvas actions streaming frequency by 99.4%, eradicates multi-line overlapping ghosts, and introduces automated element deduplication and healing.

### 4. Focus-Mode Proctored Online Exam Room
- **Cross-Device Real-Time Exam Persistence (Zustand + Cloud Debounced Sync)** 🆕:
  - **Seamless Mobile ⇄ Desktop Handoff**: Answers entered on a smartphone are debounced (700ms) and saved to cloud exam sessions. Opening the paper on a PC immediately resumes with all answers, review flags (`M` key), timer seconds, and seal states intact.
  - **Offline Fault Tolerance & Reconnection**: When offline or facing packet loss, the app falls back to local storage and displays a real-time sync pill (`Syncing...` 🔄 / `Cloud Saved` ☁️ / `Offline Cached` ⚠️).
  - **Timestamp-Based Smart Merge**: Uses conflict-free `updatedAt` timestamps to prevent overwrites when switching devices.
  - **Layered Zustand Stores Architecture**: Standardizes state into `useExamSessionStore`, `usePaperStore`, `useSubmissionStore`, `useNotebookStore`, and `useUserStore`.
- **Minimalist Proctored Status Header**:
  - High-precision countdown timer with **Pause / Seal State** support (simulating tournament adjournment).
  - **Dynamic Color Gradient (Green $\to$ Yellow $\to$ Red)**: The countdown pill smoothly transitions from calm green (>50%) to warning yellow (20%~50%), urgent red ($\le$20% or alert threshold), and pulsating alarm red ($\le$5 min), with an embedded live progress track.
  - **Configurable Remaining Time Alert (Custom UI MSG)**:
    - Customizable alert threshold in System Settings (30m / 15m default / 10m / 5m / custom minute entry).
    - Automatically pops up our dedicated full-view modal when crossing the threshold, displaying big countdown clock, answered vs. unanswered count, and rhythm advice.
    - Supports "Snooze 5 minutes" and "Mute for this exam session".
    - In-room top bar quick-control dropdown to preview or adjust reminder threshold on the fly.
    - Pure Web Audio harmonic chime alert without external asset overhead.
  - Global answer sheet matrix tracking completion progress.
  - **One-Click Reset Entire Exam**: Prominently accessible from both the top header and answer sheet toolbar, allowing candidates to reset all answers, purge all scratchpad canvas ink, restore the full countdown clock, and unseal the session to restart from scratch.
- **Dual Modality Submission**:
  - **Modality A · Photo / QR Code Upload**: Mobile camera snapshot upload for handwritten work.
  - **Modality B · AI Mathematical Transcription**: Scribes quick shorthand drafts into publication-grade KaTeX mathematical steps with automated step score previews (+3, +3, +4 points).

### 5. AI Automated Grading & Diagnostic Review Reports
- **Instant Objective & Step-by-Step Subjective Grading**:
  - Instant submission evaluation with total score, percentage, elapsed time, and simulated national percentile.
  - **Teacher Insights & Defense Analysis**: Automatic extraction of candidate strengths vs. typical cognitive misconceptions.
  - **Answer Sheet Mini-Map**: Color-coded matrix (Emerald Green = Correct, Coral Red = Incorrect, Slate = Skipped) with smooth scroll navigation.
  - **Selective Question Archiving**: Archive chosen correct or incorrect problems directly into personal mistake notebooks with variant question generation.

### 6. Universal Vector Math Typography (KaTeX)
- Deep integration of KaTeX 0.19 across all views: matrices (`pmatrix`, `bmatrix`, `vmatrix`), limits, integrals, summations, and multiline proofs.

---

## 🚀 Quick Start

### Option A · GitHub Packages (GHCR) Docker Container (Recommended)

ExamCraft is automatically built and published to the **[GitHub Container Registry](https://github.com/users/civilization-os/packages?repo_name=ExamCraft)** via GitHub Actions:

```bash
# 1. Pull the container image from GitHub Packages
docker pull ghcr.io/civilization-os/examcraft:latest

# 2. Run the container (mapping host port 3001, persisting model config and encrypted user data)
docker run -d \
  --name examcraft \
  -p 3001:3000 \
  -v $(pwd)/examcraft-config.json:/app/examcraft-config.json \
  -v $(pwd)/data:/app/data \
  --restart unless-stopped \
  ghcr.io/civilization-os/examcraft:latest

# 3. Open in your browser
# Navigate to http://localhost:3001
```

> **Tip**: Initialize `examcraft-config.json` before mounting (`cp examcraft-config.example.json examcraft-config.json`). The very first user to register on the platform automatically receives **Administrator** privileges.

---

### Option B · Docker Compose

```bash
# Start all services in the background
docker compose up -d

# View logs
docker compose logs -f

# Stop services
docker compose down
```

---

### Option C · Local Development

Prerequisites: **Node.js 20+** and **pnpm**

```bash
# 1. Clone the repository
git clone https://github.com/civilization-os/ExamCraft.git
cd ExamCraft

# 2. Install dependencies
pnpm install

# 3. Create your configuration from the template (optional)
cp examcraft-config.example.json examcraft-config.json

# 4. Start the local dev server (with Hot Module Replacement)
pnpm run dev
# The workbench is now running at http://localhost:3000

# 5. Production build and launch
pnpm run build
pnpm run start
```

---

## ⚙️ Model Providers & Security Safeguards

ExamCraft allows switching LLM providers directly in the **Settings** view:

| Provider | Supported Models | Configuration |
| :--- | :--- | :--- |
| **DeepSeek Official** | DeepSeek-V3 / DeepSeek-R1 / DeepSeek-Flash | Enter `apiKey`, default endpoint `https://api.deepseek.com` |
| **Google Gemini** | Gemini 2.5 Pro / Flash | Enter Google AI Studio API Key |
| **OpenAI-Compatible** | Qwen / GLM / OneAPI / Ollama / vLLM | Custom `baseURL`, `modelName`, and `apiKey` |

### 🔒 Security & Credential Isolation
- **Physical Git Untracking**: `examcraft-config.json` and usage statistics are strictly ignored by `.gitignore` and `.dockerignore`. Your credentials remain 100% on your local machine and are never uploaded to GitHub or baked into Docker images.
- **Environment Variable Fallback**: Can also run in stateless cloud environments using `MODEL_API_KEY`, `DEEPSEEK_API_KEY`, or `OPENAI_API_KEY`.

---

## 🛠️ Tech Stack

- **Frontend**: React 18, Vite 5, Tailwind CSS, Motion, Three.js
- **Typography & Math**: KaTeX 0.19, Marked, MathLive
- **Backend & Middleware**: Node.js, Express, `@civilization/model-core`
- **CI/CD & Container Registry**: GitHub Actions, GitHub Packages (GHCR), Docker, Docker Compose

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

## Third-Party Acknowledgements

- The interactive video classroom engine under `services/openmaic/` is vendored from **[THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC)** (`v1.7.0`, commit `e381647`, MIT License, `Copyright (c) 2026 THU-MAIC`). Its original license is preserved at `services/openmaic/LICENSE` and summarized in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Both **ExamCraft** (`3000`) and **OpenMAIC** (`3001`) share a single **PostgreSQL 16** database instance (`ec_kv_store` for ExamCraft, native tables for OpenMAIC) so classroom bindings, papers, and user records persist server-side across browsers.
- Start the full stack with `docker compose up -d --build` (or `./start-local.ps1` on Windows local dev).

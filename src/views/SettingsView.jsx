import React, { useState, useEffect } from 'react';
import ExamTimerReminderModal from '../components/ExamTimerReminderModal';
import { showAppToast } from '../utils/toast';
import { authFetch, getToken } from '../utils/auth';
import {
  getThemePreference,
  setThemePreference,
  subscribeThemeChange
} from '../utils/theme';
import { APP_VERSION, APP_BUILD_DATE } from '../config/version';
import {
  getExamTimerSettings,
  saveExamTimerSettings,
  REMINDER_PRESET_OPTIONS,
  playReminderChime
} from '../utils/examTimer';

export default function SettingsView({ currentUser = null, onNavigate, onOpenAuth }) {
  const isAdmin = currentUser?.role === 'admin';
  const [aiEngineSummary, setAiEngineSummary] = useState(null);

  const [themePreference, setThemePreferenceState] = useState(getThemePreference);
  useEffect(() => {
    return subscribeThemeChange(({ preference }) => {
      if (preference) setThemePreferenceState(preference);
    });
  }, []);

  useEffect(() => {
    let active = true;
    const fetcher = getToken() ? authFetch('/api/model/config') : fetch('/api/model/config');
    fetcher
      .then((res) => res.json())
      .then((data) => {
        if (active && data.success && data.config) {
          setAiEngineSummary(data.config);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [currentUser?.id, currentUser?.role]);

  const handleThemePreferenceChange = (pref) => {
    setThemePreferenceState(pref);
    setThemePreference(pref);
  };

  const [defaultExamLayout, setDefaultExamLayout] = useState(() => {
    try { return localStorage.getItem('examcraft_exam_default_layout') || 'split'; }
    catch { return 'split'; }
  });
  const [showAnswersDefault, setShowAnswersDefault] = useState(() => {
    try { return localStorage.getItem('examcraft_exam_show_answers_default') !== 'false'; }
    catch { return true; }
  });

  const agentToneOptions = [
    { value: 'supportive', title: '温和鼓励', detail: '语气友善，适度肯定', icon: 'favorite' },
    { value: 'concise', title: '简洁直接', detail: '少寒暄，直奔结果', icon: 'short_text' },
    { value: 'patient', title: '耐心清晰', detail: '分步点拨，易于理解', icon: 'record_voice_over' },
    { value: 'professional', title: '严谨专业', detail: '措辞克制，反馈规范', icon: 'school' }
  ];
  const [scratchpadAgentTone, setScratchpadAgentTone] = useState(() => {
    try {
      const saved = localStorage.getItem('examcraft_scratchpad_agent_tone');
      return agentToneOptions.some((option) => option.value === saved) ? saved : 'supportive';
    } catch { return 'supportive'; }
  });

  const handleDefaultExamLayoutChange = (layout) => {
    setDefaultExamLayout(layout);
    try { localStorage.setItem('examcraft_exam_default_layout', layout); } catch {}
  };

  const handleShowAnswersDefaultChange = (show) => {
    setShowAnswersDefault(show);
    try { localStorage.setItem('examcraft_exam_show_answers_default', String(show)); } catch {}
  };

  const handleScratchpadAgentToneChange = (tone) => {
    setScratchpadAgentTone(tone);
    try { localStorage.setItem('examcraft_scratchpad_agent_tone', tone); } catch {}
  };

  // Exam timer & reminder settings
  const [examReminderSettings, setExamReminderSettings] = useState(getExamTimerSettings);
  const [customReminderInput, setCustomReminderInput] = useState(() => {
    const current = getExamTimerSettings().reminderMinutes;
    return REMINDER_PRESET_OPTIONS.some((opt) => opt.value === current) ? '' : String(current);
  });
  const [isTestReminderModalOpen, setIsTestReminderModalOpen] = useState(false);

  const handleUpdateReminderSettings = (partial) => {
    const next = { ...examReminderSettings, ...partial };
    setExamReminderSettings(next);
    saveExamTimerSettings(next);
  };

  const handleSelectReminderMinutes = (val) => {
    setCustomReminderInput('');
    handleUpdateReminderSettings({ reminderMinutes: val });
  };

  const handleCustomReminderMinutesChange = (e) => {
    const text = e.target.value.replace(/[^0-9]/g, '');
    setCustomReminderInput(text);
    const num = parseInt(text, 10);
    if (!isNaN(num) && num > 0 && num <= 180) {
      handleUpdateReminderSettings({ reminderMinutes: num });
    }
  };

  const handleTestReminderAlert = () => {
    if (examReminderSettings.soundEnabled) {
      playReminderChime(examReminderSettings.reminderMinutes <= 5 ? 'urgent' : 'warning');
    }
    setIsTestReminderModalOpen(true);
  };

  // Local storage stats & clear
  const [localStats] = useState(() => {
    let papersCount = 0;
    let subsCount = 0;
    let mistakesCount = 0;
    try {
      const p = localStorage.getItem('examcraft_papers');
      if (p) papersCount = (JSON.parse(p) || []).length;
    } catch {}
    try {
      const s = localStorage.getItem('examcraft_submissions');
      if (s) subsCount = (JSON.parse(s) || []).length;
    } catch {}
    try {
      const n = localStorage.getItem('examcraft_notebook_data');
      if (n) mistakesCount = (JSON.parse(n)?.items || []).length;
    } catch {}
    return { papersCount, subsCount, mistakesCount };
  });

  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const executeClearAllData = () => {
    try {
      localStorage.removeItem('examcraft_papers');
      localStorage.removeItem('examcraft_submissions');
      localStorage.removeItem('examcraft_notebook_data');
      localStorage.removeItem('examcraft_active_paper');
      localStorage.removeItem('examcraft_active_submission');
      localStorage.removeItem('examcraft_generator_session');
      localStorage.removeItem('examcraft_scratchpad_default');
      localStorage.removeItem('examcraft_exam_default_layout');
      localStorage.removeItem('examcraft_exam_show_answers_default');
      localStorage.removeItem('examcraft_scratchpad_agent_tone');
      localStorage.removeItem('examcraft_exam_split_ratio');
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith('examcraft_scratchpad_')) localStorage.removeItem(k);
      });
    } catch {}
    setShowClearConfirm(false);
    window.location.reload();
  };

  return (
    <div className="flex min-w-0 flex-col w-full pb-16">
      <div className="w-full min-w-0 max-w-[920px] mx-auto px-3 sm:px-margin-desktop py-4 sm:py-space-xl flex flex-col gap-4 sm:gap-5">
        {/* Focused User Preferences Header */}
        <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl shadow-sm border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-mono text-[11px] font-semibold">
              <span className="material-symbols-outlined text-[14px] text-primary">tune</span>
              <span>USER PREFERENCES · 个人学习设置</span>
            </div>
            <h1 className="font-headline-xl text-2xl sm:text-[26px] font-bold text-on-surface tracking-tight">
              偏好设置与作答环境
            </h1>
            <p className="text-body-sm text-on-surface-variant leading-relaxed">
              个性化调整界面主题、考场分栏布局、倒计时提醒与本机学习缓存，设置即时保存于当前设备。
            </p>
          </div>

          <div className="shrink-0 flex flex-col items-start sm:items-end gap-2">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium ${
                aiEngineSummary?.hasApiKey
                  ? 'bg-secondary/10 border-secondary/30 text-secondary'
                  : 'bg-surface-container-low border-outline-variant/40 text-on-surface-variant'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${aiEngineSummary?.hasApiKey ? 'bg-secondary' : 'bg-outline'}`} />
              <span>
                {aiEngineSummary
                  ? (aiEngineSummary.hasApiKey
                      ? `AI 引擎已由管理员就绪 · ${aiEngineSummary.modelName}`
                      : 'AI 引擎未开启 · 本地规则模式')
                  : '读取引擎状态中…'}
              </span>
            </div>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate?.('admin')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">admin_panel_settings</span>
                <span>进入管理员控制台 (密钥 / 用户 / 账单)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (currentUser ? onNavigate?.('admin') : onOpenAuth?.())}
                className="text-[11px] text-on-surface-variant hover:text-primary underline-offset-2 hover:underline cursor-pointer flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">shield_person</span>
                <span>{currentUser ? '系统管理员后台入口' : '登录内置管理员账号'}</span>
              </button>
            )}
          </div>
        </section>

        {/* 1. Theme Appearance */}
        <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl shadow-sm border border-outline-variant/30 space-y-4">
          <div>
            <h2 className="font-headline-sm text-base font-semibold text-on-surface">界面外观主题</h2>
            <p className="mt-0.5 text-body-sm text-on-surface-variant">深色模式适合夜间刷题与长时间审阅。</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="界面外观主题">
            {[
              { value: 'light', title: '浅色模式', detail: '明亮纸感，清晰通透', icon: 'light_mode' },
              { value: 'dark', title: '深色模式', detail: '低眩光护眼，夜间作答', icon: 'dark_mode' },
              { value: 'system', title: '跟随系统', detail: '自动同步系统外观', icon: 'contrast' }
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={themePreference === option.value}
                onClick={() => handleThemePreferenceChange(option.value)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  themePreference === option.value
                    ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                    : 'border-outline-variant/40 bg-surface-container-lowest hover:bg-surface-container-low'
                }`}
              >
                <span className={`material-symbols-outlined mt-0.5 ${themePreference === option.value ? 'text-primary' : 'text-on-surface-variant'}`} aria-hidden="true">
                  {option.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-label-md font-semibold text-on-surface">{option.title}</span>
                  <span className="mt-0.5 block text-label-sm text-on-surface-variant">{option.detail}</span>
                </span>
                <span className={`material-symbols-outlined text-[18px] ${themePreference === option.value ? 'text-primary' : 'text-outline-variant'}`} aria-hidden="true">
                  {themePreference === option.value ? 'radio_button_checked' : 'radio_button_unchecked'}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 2. Consolidated Study & Exam Preferences */}
        <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl shadow-sm border border-outline-variant/30 space-y-5">
          <div>
            <h2 className="font-headline-sm text-base font-semibold text-on-surface">考场与组卷学习偏好</h2>
            <p className="mt-0.5 text-body-sm text-on-surface-variant">收拢高频个人作答习惯，减少界面干扰，专注刷题本身。</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Exam Layout */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-on-surface">全真考场默认布局</label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="答题默认布局">
                {[
                  { value: 'split', title: '左右分栏', icon: 'vertical_split' },
                  { value: 'stacked', title: '上下布局', icon: 'view_agenda' }
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={defaultExamLayout === opt.value}
                    onClick={() => handleDefaultExamLayoutChange(opt.value)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      defaultExamLayout === opt.value
                        ? 'border-primary bg-primary/8 text-primary font-semibold'
                        : 'border-outline-variant/40 bg-surface-container-low text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{opt.icon}</span>
                    <span className="text-xs">{opt.title}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Preview Answer Visibility */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-on-surface">组卷预览默认答案显隐</label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="解析预览默认答案显示">
                {[
                  { value: true, title: '默认显示', icon: 'visibility' },
                  { value: false, title: '默认隐藏', icon: 'visibility_off' }
                ].map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    role="radio"
                    aria-checked={showAnswersDefault === opt.value}
                    onClick={() => handleShowAnswersDefaultChange(opt.value)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      showAnswersDefault === opt.value
                        ? 'border-primary bg-primary/8 text-primary font-semibold'
                        : 'border-outline-variant/40 bg-surface-container-low text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{opt.icon}</span>
                    <span className="text-xs">{opt.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Scratchpad Tutor Tone */}
          <div className="space-y-2 pt-3 border-t border-surface-container">
            <label className="block text-xs font-semibold text-on-surface">草稿纸助教沟通语气</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="草稿纸助手语气">
              {agentToneOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={scratchpadAgentTone === option.value}
                  onClick={() => handleScratchpadAgentToneChange(option.value)}
                  className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition cursor-pointer ${
                    scratchpadAgentTone === option.value
                      ? 'border-primary bg-primary/8 ring-1 ring-primary/20'
                      : 'border-outline-variant/40 bg-surface-container-lowest hover:bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`material-symbols-outlined text-[17px] ${scratchpadAgentTone === option.value ? 'text-primary' : 'text-on-surface-variant'}`}>
                      {option.icon}
                    </span>
                    {scratchpadAgentTone === option.value && (
                      <span className="material-symbols-outlined text-[15px] text-primary">check_circle</span>
                    )}
                  </div>
                  <span className="text-xs font-semibold text-on-surface">{option.title}</span>
                  <span className="text-[11px] text-on-surface-variant leading-snug">{option.detail}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Exam Timer Reminder */}
        <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl shadow-sm border border-outline-variant/30 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[22px] text-primary">timer</span>
              <div>
                <h2 className="font-headline-sm text-base font-semibold text-on-surface">考试倒计时与剩余提醒</h2>
                <p className="text-body-sm text-on-surface-variant">设定剩余时间弹窗提醒与温和提示音。</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleTestReminderAlert}
              className="px-3 py-1.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]">notifications_active</span>
              <span>测试弹窗效果</span>
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl border border-outline-variant/40 bg-surface-container-low">
            <div>
              <span className="block text-xs font-semibold text-on-surface">开启考试剩余时间弹窗提醒</span>
              <span className="text-[11px] text-on-surface-variant">达到设定阈值时柔和提示把握答题节奏</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={examReminderSettings.enabled}
              onClick={() => handleUpdateReminderSettings({ enabled: !examReminderSettings.enabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                examReminderSettings.enabled ? 'bg-primary' : 'bg-surface-container-highest'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  examReminderSettings.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {examReminderSettings.enabled && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {REMINDER_PRESET_OPTIONS.map((opt) => {
                  const isSelected = examReminderSettings.reminderMinutes === opt.value && !customReminderInput;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectReminderMinutes(opt.value)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        isSelected
                          ? 'border-primary bg-primary/10 text-primary font-semibold'
                          : 'border-outline-variant/40 bg-surface-container-lowest hover:bg-surface-container-low text-on-surface'
                      }`}
                    >
                      <div className="text-xs font-bold flex items-center justify-between">
                        <span>{opt.label}</span>
                        {isSelected && <span className="material-symbols-outlined text-[15px] text-primary">check_circle</span>}
                      </div>
                      <div className="text-[11px] text-on-surface-variant mt-0.5">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-on-surface-variant">自定义分钟：</span>
                  <div className="relative w-24">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={customReminderInput}
                      onChange={handleCustomReminderMinutesChange}
                      placeholder="如 20"
                      className="w-full px-2.5 py-1 text-xs font-mono rounded-lg border border-outline-variant/40 bg-surface-container-low text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-on-surface-variant pointer-events-none">分</span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={examReminderSettings.secondReminderEnabled}
                      onChange={(e) => handleUpdateReminderSettings({ secondReminderEnabled: e.target.checked })}
                      className="h-3.5 w-3.5 rounded accent-primary cursor-pointer"
                    />
                    <span className="text-on-surface">最后 5 分钟冲刺提醒</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={examReminderSettings.soundEnabled}
                      onChange={(e) => handleUpdateReminderSettings({ soundEnabled: e.target.checked })}
                      className="h-3.5 w-3.5 rounded accent-primary cursor-pointer"
                    />
                    <span className="text-on-surface">轻柔提示音</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 4. Local Cache Management + Version Pill */}
        <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl shadow-sm border border-outline-variant/30 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="font-headline-sm text-base font-semibold text-on-surface">本机离线缓存与数据管理</h2>
              <p className="text-body-sm text-on-surface-variant mt-0.5">
                本地试卷 <strong className="text-on-surface font-mono">{localStats.papersCount}</strong> 份 ·
                模考历史 <strong className="text-on-surface font-mono">{localStats.subsCount}</strong> 次 ·
                错题本 <strong className="text-on-surface font-mono">{localStats.mistakesCount}</strong> 题
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="px-3.5 py-2 rounded-xl bg-error-container hover:bg-error text-on-error-container hover:text-on-error text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">delete_forever</span>
              <span>清空本机学习缓存</span>
            </button>
          </div>

          <div className="pt-3 border-t border-surface-container flex items-center justify-between text-[11px] text-on-surface-variant">
            <span>ExamCraft AI 在线考练工作台</span>
            <span className="font-mono font-semibold text-primary">{APP_VERSION} · {APP_BUILD_DATE}</span>
          </div>
        </section>
      </div>

      {/* Clear Cache Confirmation Modal */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 z-[70] bg-on-background/50 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setShowClearConfirm(false); }}
        >
          <div role="alertdialog" aria-modal="true" className="bg-surface-container-lowest text-on-surface rounded-2xl max-w-md w-full p-6 shadow-2xl border border-outline-variant/40 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-error/10 text-error flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">delete_forever</span>
              </div>
              <div>
                <h3 className="font-semibold text-base text-on-surface">清空本机离线缓存？</h3>
                <p className="mt-1 text-xs text-on-surface-variant leading-relaxed">
                  将清除本地保存的 {localStats.papersCount} 份试卷、{localStats.subsCount} 次作答记录与 {localStats.mistakesCount} 道错题并重置个人设置。已同步到云端账号的数据不受影响。
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-container">
              <button type="button" onClick={() => setShowClearConfirm(false)} className="px-4 py-2 rounded-xl bg-surface-container text-on-surface text-xs font-semibold cursor-pointer">
                取消
              </button>
              <button type="button" onClick={executeClearAllData} className="px-4 py-2 rounded-xl bg-error text-on-error text-xs font-semibold cursor-pointer">
                确认清空并刷新
              </button>
            </div>
          </div>
        </div>
      )}

      <ExamTimerReminderModal
        isOpen={isTestReminderModalOpen}
        onClose={() => setIsTestReminderModalOpen(false)}
        minutesLeft={examReminderSettings.reminderMinutes}
        formattedTime={`00:${String(examReminderSettings.reminderMinutes).padStart(2, '0')}:00`}
        stage={examReminderSettings.reminderMinutes <= 5 ? 'critical' : examReminderSettings.reminderMinutes <= 15 ? 'danger' : 'warning'}
        answeredCount={12}
        totalQuestions={22}
        onSnooze={() => {
          setIsTestReminderModalOpen(false);
          showAppToast({ type: 'info', title: '提醒测试正常', message: '已演示“稍后 5 分钟再次提醒”。' });
        }}
        onDisableThisExam={() => {
          setIsTestReminderModalOpen(false);
          showAppToast({ type: 'info', title: '提醒测试正常', message: '已演示“本场考试不再提醒”。' });
        }}
      />
    </div>
  );
}

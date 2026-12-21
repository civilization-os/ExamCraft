import React, { useState, useEffect, useRef } from 'react';
import { APP_VERSION } from '../config/version';
import { apiUpdateProfile, setGuestProfile, getGuestProfile } from '../utils/auth';
import { BADGE_CATEGORIES, computeUserProgress } from '../utils/userProgress';
import AvatarCropModal from './AvatarCropModal';

export const PRESET_AVATARS = [
  { id: 'scholar', label: '上岸学神', icon: 'school', gradient: 'from-blue-600 to-indigo-600' },
  { id: 'geek', label: '408极客', icon: 'terminal', gradient: 'from-emerald-600 to-teal-700' },
  { id: 'math', label: '数学大师', icon: 'functions', gradient: 'from-amber-500 to-orange-600' },
  { id: 'rocket', label: '极速冲刺', icon: 'rocket_launch', gradient: 'from-rose-500 to-red-600' },
  { id: 'owl', label: '夜战猫头鹰', icon: 'nights_stay', gradient: 'from-purple-600 to-indigo-900' },
  { id: 'coffee', label: '深度专注', icon: 'coffee', gradient: 'from-amber-700 to-stone-800' },
  { id: 'koi', label: '上岸锦鲤', icon: 'star', gradient: 'from-pink-500 to-rose-600' },
  { id: 'lion', label: '沉稳雄狮', icon: 'military_tech', gradient: 'from-yellow-500 to-amber-700' },
  { id: 'light', label: '灵感迸发', icon: 'lightbulb', gradient: 'from-yellow-400 to-orange-500' },
  { id: 'shield', label: '严谨治学', icon: 'shield', gradient: 'from-cyan-600 to-blue-700' },
  { id: 'pen', label: '考场妙笔', icon: 'edit_note', gradient: 'from-violet-600 to-fuchsia-700' },
  { id: 'target', label: '精准命中', icon: 'target', gradient: 'from-red-500 to-pink-600' }
];

function isCustomAvatarDataUrl(val) {
  return typeof val === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(val);
}

export function UserAvatar({ avatarId = 'scholar', className = 'w-9 h-9', iconSize = 'text-[20px]', textFallback = '' }) {
  if (isCustomAvatarDataUrl(avatarId)) {
    return (
      <div
        className={`rounded-full overflow-hidden bg-surface-container flex items-center justify-center shadow-xs shrink-0 select-none ${className}`}
        title="自定义头像"
      >
        <img src={avatarId} alt="用户头像" className="w-full h-full object-cover" />
      </div>
    );
  }
  const avatar = PRESET_AVATARS.find((a) => a.id === avatarId) || PRESET_AVATARS[0];
  return (
    <div
      className={`rounded-full bg-gradient-to-tr ${avatar.gradient} text-white flex items-center justify-center shadow-xs shrink-0 select-none ${className}`}
      title={avatar.label}
    >
      {avatar.icon ? (
        <span className={`material-symbols-outlined ${iconSize}`}>{avatar.icon}</span>
      ) : (
        <span className="font-bold text-xs uppercase">{textFallback ? textFallback.slice(0, 2) : 'EX'}</span>
      )}
    </div>
  );
}

export default function UserProfileModal({ isOpen, onClose, currentUser, onUserUpdated }) {
  const isGuest = !currentUser;
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'edit'
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [showXpRules, setShowXpRules] = useState(false);
  const [badgeCategory, setBadgeCategory] = useState('all');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState('');
  const avatarInputRef = useRef(null);

  const [avatar, setAvatar] = useState('scholar');
  const [nickname, setNickname] = useState('');
  const [targetExam, setTargetExam] = useState('');
  const [motto, setMotto] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ text: '', type: '' });
  const [progress, setProgress] = useState(() => computeUserProgress());

  useEffect(() => {
    if (!isOpen) return;
    if (currentUser) {
      setAvatar(currentUser.avatar || 'scholar');
      setNickname(currentUser.nickname || currentUser.username || '');
      setTargetExam(currentUser.targetExam || '2026 考研数学 + 408 统考');
      setMotto(currentUser.motto || '日拱一卒，功不唐捐，高分上岸！');
    } else {
      const g = getGuestProfile();
      setAvatar(g.avatar || 'scholar');
      setNickname(g.nickname || '备考学子');
      setTargetExam(g.targetExam || '2026 考研数学 + 408 统考');
      setMotto(g.motto || '日拱一卒，功不唐捐，高分上岸！');
    }
    setProgress(computeUserProgress());
    setActiveTab('overview');
    setIsAvatarPickerOpen(false);
    setStatusMsg({ text: '', type: '' });
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e?.preventDefault();
    setIsSaving(true);
    setStatusMsg({ text: '', type: '' });

    const payload = {
      avatar,
      nickname: nickname.trim() || (currentUser?.username || '备考同学'),
      targetExam: targetExam.trim(),
      motto: motto.trim()
    };

    try {
      if (currentUser) {
        const updated = await apiUpdateProfile(payload);
        onUserUpdated?.(updated);
        setStatusMsg({ text: '个人资料已同步至云端', type: 'success' });
      } else {
        setGuestProfile(payload);
        onUserUpdated?.(null);
        setStatusMsg({ text: '备考档案已保存到本地', type: 'success' });
      }
      setIsAvatarPickerOpen(false);
      setTimeout(() => setActiveTab('overview'), 450);
    } catch (err) {
      setStatusMsg({ text: err.message || '保存失败，请重试', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setStatusMsg({ text: '仅支持 JPG、PNG 或 WebP 格式的图片', type: 'error' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setStatusMsg({ text: '原图超过 10MB，请选择小一些的图片', type: 'error' });
      return;
    }
    setIsUploadingAvatar(true);
    setStatusMsg({ text: '', type: '' });
    const reader = new FileReader();
    reader.onerror = () => {
      setStatusMsg({ text: '读取图片失败，请重试', type: 'error' });
      setIsUploadingAvatar(false);
    };
    reader.onload = () => {
      setCropImageSrc(String(reader.result || ''));
      setIsUploadingAvatar(false);
    };
    reader.readAsDataURL(file);
  };

  const currentAvatarObj = isCustomAvatarDataUrl(avatar)
    ? { id: avatar, label: '自定义照片' }
    : (PRESET_AVATARS.find((a) => a.id === avatar) || PRESET_AVATARS[0]);
  const xpLeft = progress.nextMinXp ? Math.max(0, progress.nextMinXp - progress.xp) : 0;

  const quickTargetOptions = [
    '2026 考研数学一 + 408 统考',
    '2026 考研数学二 + 统考专业课',
    '高考理科综合冲刺',
    '大学期末高等数学 & 线性代数',
    '教师出卷与教研备课'
  ];

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-fade-in"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-profile-modal-title"
        className="w-full sm:max-w-[540px] max-h-[90dvh] rounded-t-[26px] sm:rounded-3xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xl overflow-hidden flex flex-col animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0 bg-gradient-to-r from-primary/[0.08] via-surface-container-lowest to-amber-500/[0.08]" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-outline-variant/70" />
        </div>

        {/* Hero Profile Banner */}
        <div className="relative px-5 pt-4 sm:pt-5 pb-4 bg-gradient-to-br from-primary/[0.10] via-surface-container-lowest to-amber-500/[0.09] border-b border-outline-variant/25 shrink-0">
          <button
            type="button"
            aria-label="关闭个人主页"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full hover:bg-surface-container text-on-surface-variant hover:text-on-surface flex items-center justify-center transition cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">close</span>
          </button>

          <div className="flex items-center gap-4 pr-8">
            {/* Avatar with subtle edit badge */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('edit');
                setIsAvatarPickerOpen(true);
              }}
              title="点击更换头像"
              className="relative group shrink-0 cursor-pointer rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <UserAvatar
                avatarId={avatar}
                className="w-16 h-16 ring-2 ring-surface-container-lowest shadow-md group-hover:scale-[1.03] transition-transform"
                iconSize="text-[30px]"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-surface-container-lowest border border-outline-variant/45 text-on-surface shadow-sm flex items-center justify-center">
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">edit</span>
              </span>
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 id="user-profile-modal-title" className="text-[17px] sm:text-lg font-bold text-on-surface truncate leading-tight">
                  {nickname || currentUser?.username || '备考同学'}
                </h3>
                <span className="px-1.5 py-0.5 rounded-md bg-primary text-on-primary font-mono text-[10px] font-bold leading-none">
                  Lv.{progress.level}
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold leading-none">
                  {progress.title}
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant truncate flex items-center gap-1.5">
                <span>{targetExam || '备考中'}</span>
                {progress.streakDays > 0 && (
                  <>
                    <span className="opacity-40">·</span>
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold font-mono shrink-0">
                      <span className="material-symbols-outlined text-[12px]">local_fire_department</span>
                      <span>连续 {progress.streakDays} 天</span>
                    </span>
                  </>
                )}
              </p>
              <p className="text-[11px] text-outline truncate italic">
                “{motto || '日拱一卒，功不唐捐'}”
              </p>
            </div>
          </div>

          {/* Sleek XP Bar */}
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-on-surface-variant flex items-center gap-1.5">
                <span>经验值 <strong className="text-on-surface">{progress.xp.toLocaleString()} XP</strong></span>
                <button
                  type="button"
                  onClick={() => setShowXpRules((v) => !v)}
                  className="font-sans text-[10px] px-1.5 py-0.5 rounded-md bg-surface-container/90 hover:bg-primary/10 text-on-surface-variant hover:text-primary transition cursor-pointer"
                >
                  {showXpRules ? '收起规则' : '经验规则'}
                </button>
              </span>
              <span className="text-primary font-semibold">
                {progress.isMax ? '已达成最高等级' : `距 Lv.${progress.level + 1} 还差 ${xpLeft} XP`}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-container-highest/75 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary via-indigo-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${progress.progressPct}%` }}
              />
            </div>
            {showXpRules && (
              <div className="mt-2 p-2.5 rounded-xl bg-surface-container-lowest/90 border border-outline-variant/30 grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] text-on-surface-variant animate-in fade-in duration-150">
                <div className="flex justify-between"><span>完成模考交卷</span><strong className="font-mono text-primary">+50 XP</strong></div>
                <div className="flex justify-between"><span>背完 1 组词汇</span><strong className="font-mono text-primary">+40 XP</strong></div>
                <div className="flex justify-between"><span>解锁 1 枚勋章</span><strong className="font-mono text-amber-600 dark:text-amber-400">+30 XP</strong></div>
                <div className="flex justify-between"><span>连续打卡每日</span><strong className="font-mono text-amber-600 dark:text-amber-400">+20 XP</strong></div>
                <div className="flex justify-between"><span>每日书桌打卡</span><strong className="font-mono text-emerald-600 dark:text-emerald-400">+15 XP</strong></div>
                <div className="flex justify-between"><span>学完 1 个小节</span><strong className="font-mono text-secondary">+15 XP</strong></div>
                <div className="flex justify-between"><span>收录/巩固错题</span><strong className="font-mono text-secondary">+10 XP</strong></div>
                <div className="flex justify-between"><span>掌握（秒杀）词</span><strong className="font-mono text-secondary">+5 XP</strong></div>
              </div>
            )}
          </div>

          {/* Clean Segmented Tabs */}
          <div className="mt-4 grid grid-cols-2 p-0.5 rounded-xl bg-surface-container/80 border border-outline-variant/25">
            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                setIsAvatarPickerOpen(false);
              }}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-surface-container-lowest text-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              成长档案
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'edit'
                  ? 'bg-surface-container-lowest text-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              编辑资料
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 space-y-4">
          {activeTab === 'overview' ? (
            <>
              {/* 4 Compact Stat Cards */}
              <div className="grid grid-cols-4 gap-2 sm:gap-2.5 text-center">
                {[
                  ['已学节', progress.stats.lessons, 'text-primary'],
                  ['已斩词', progress.stats.masteredWords, 'text-secondary'],
                  ['已交卷', progress.stats.submissions, 'text-on-surface'],
                  ['错题集', progress.stats.mistakes, 'text-rose-600 dark:text-rose-400']
                ].map(([label, val, color]) => (
                  <div key={label} className="py-2.5 px-2 rounded-2xl bg-surface-container-low/80 border border-outline-variant/25">
                    <div className={`text-lg font-bold font-mono tabular-nums leading-tight ${color}`}>{val}</div>
                    <div className="text-[10.5px] text-on-surface-variant mt-0.5">{label}</div>
                  </div>
                ))}
              </div>

              {/* Full 120-Badge Showcase Wall with Category Filter Chips */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-amber-600 dark:text-amber-400">workspace_premium</span>
                    <span>成就勋章库</span>
                  </h4>
                  <span className="text-[11px] font-mono text-on-surface-variant">
                    已点亮 <strong className="text-on-surface">{progress.unlockedCount}</strong> / {progress.totalBadges}
                  </span>
                </div>
                <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible scrollbar-none pb-0.5">
                  {BADGE_CATEGORIES.map((cat) => {
                    const count = cat.id === 'all'
                      ? progress.totalBadges
                      : cat.id === 'unlocked'
                        ? progress.unlockedCount
                        : progress.badges.filter((b) => b.category === cat.id).length;
                    const active = badgeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setBadgeCategory(cat.id)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                          active
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant/25 hover:bg-surface-container'
                        }`}
                      >
                        {cat.label} <span className="font-mono opacity-80">{count}</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const list = progress.badges.filter((b) => {
                    if (badgeCategory === 'all') return true;
                    if (badgeCategory === 'unlocked') return b.unlocked;
                    return b.category === badgeCategory;
                  });
                  // 已解锁排在前面更爽
                  const sorted = [...list].sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
                  if (sorted.length === 0) {
                    return (
                      <div className="py-6 text-center text-xs text-on-surface-variant rounded-2xl bg-surface-container-low/50 border border-dashed border-outline-variant/30">
                        这个分类还没有点亮勋章，去完成一次小目标吧～
                      </div>
                    );
                  }
                  return (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[260px] overflow-y-auto pr-0.5">
                      {sorted.map((b) => (
                        <div
                          key={b.id}
                          title={b.desc}
                          className={`p-2 rounded-2xl border flex flex-col items-center text-center gap-0.5 transition-all ${
                            b.unlocked
                              ? `bg-gradient-to-br ${b.accent} shadow-2xs`
                              : 'bg-surface-container-low/55 border-outline-variant/25 opacity-50 grayscale'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{b.icon}</span>
                          <div className="text-[10.5px] font-bold leading-tight truncate w-full">{b.title}</div>
                          <div className="text-[9px] opacity-80 leading-tight line-clamp-2">{b.desc}</div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </>
          ) : (
            <form id="user-profile-edit-form" onSubmit={handleSave} className="space-y-4">
              {/* Collapsible Avatar Selector (click to expand — never dominates screen!) */}
              <div className="p-3 rounded-2xl bg-surface-container-low/70 border border-outline-variant/30 space-y-2.5">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar avatarId={avatar} className="w-10 h-10" iconSize="text-[20px]" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-on-surface truncate">当前头像：{currentAvatarObj.label}</div>
                      <div className="text-[11px] text-on-surface-variant">支持上传照片手动拖拽裁剪，或选预设形象</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isUploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/18 border border-primary/25 text-xs font-semibold text-primary cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[14px]">{isUploadingAvatar ? 'progress_activity' : 'upload'}</span>
                      <span>{isUploadingAvatar ? '处理中…' : '上传照片'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAvatarPickerOpen((v) => !v)}
                      className="px-2.5 py-1.5 rounded-xl bg-surface-container-lowest hover:bg-surface-container border border-outline-variant/40 text-xs font-semibold text-on-surface-variant cursor-pointer"
                    >
                      {isAvatarPickerOpen ? '收起' : '预设'}
                    </button>
                  </div>
                </div>

                {isAvatarPickerOpen && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 pt-2 border-t border-outline-variant/20 animate-in fade-in duration-150">
                    {PRESET_AVATARS.map((item) => {
                      const isSelected = avatar === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setAvatar(item.id);
                            setIsAvatarPickerOpen(false);
                          }}
                          className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition cursor-pointer ${
                            isSelected
                              ? 'bg-primary/10 border-primary/50 ring-1 ring-primary/30'
                              : 'bg-surface-container-lowest/70 border-transparent hover:bg-surface-container'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-full bg-gradient-to-tr ${item.gradient} text-white flex items-center justify-center`}>
                            <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
                          </div>
                          <span className="text-[10px] text-on-surface-variant truncate w-full text-center">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="profile-nickname-input" className="text-[11px] font-semibold text-on-surface-variant">
                    昵称
                  </label>
                  <input
                    id="profile-nickname-input"
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={24}
                    placeholder="输入你的昵称"
                    className="w-full h-10 px-3 rounded-xl border border-outline-variant/50 bg-surface-container-lowest focus:border-primary focus:ring-1 focus:ring-primary outline-hidden text-xs sm:text-[13px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-on-surface-variant">
                    账号类型
                  </label>
                  <div className="h-10 px-3 rounded-xl border border-outline-variant/30 bg-surface-container-low/70 flex items-center justify-between text-xs text-on-surface-variant">
                    <span className="truncate">{currentUser?.username || '离线游客'}</span>
                    <span className="shrink-0 ml-2 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-semibold">
                      {isGuest ? '游客' : (currentUser?.role === 'admin' ? '管理员' : '注册用户')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-target-input" className="text-[11px] font-semibold text-on-surface-variant">
                  备考目标
                </label>
                <input
                  id="profile-target-input"
                  type="text"
                  value={targetExam}
                  onChange={(e) => setTargetExam(e.target.value)}
                  maxLength={40}
                  placeholder="例如：2026 考研数学二 + 408 统考"
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant/50 bg-surface-container-lowest focus:border-primary focus:ring-1 focus:ring-primary outline-hidden text-xs sm:text-[13px]"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {quickTargetOptions.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setTargetExam(opt)}
                      className="px-2 py-1 rounded-lg text-[10.5px] bg-surface-container hover:bg-primary/10 hover:text-primary transition cursor-pointer text-on-surface-variant"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="profile-motto-input" className="text-[11px] font-semibold text-on-surface-variant">
                  个性签名
                </label>
                <input
                  id="profile-motto-input"
                  type="text"
                  value={motto}
                  onChange={(e) => setMotto(e.target.value)}
                  maxLength={80}
                  placeholder="日拱一卒，功不唐捐，高分上岸！"
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant/50 bg-surface-container-lowest focus:border-primary focus:ring-1 focus:ring-primary outline-hidden text-xs sm:text-[13px]"
                />
              </div>

              {statusMsg.text && (
                <div
                  className={`p-2.5 rounded-xl text-xs flex items-center gap-1.5 ${
                    statusMsg.type === 'success'
                      ? 'bg-secondary/10 text-secondary border border-secondary/20'
                      : 'bg-error/10 text-error border border-error/20'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">
                    {statusMsg.type === 'success' ? 'check_circle' : 'error'}
                  </span>
                  <span>{statusMsg.text}</span>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Clean Single-Line Footer (never wraps awkwardly on mobile) */}
        <div className="px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 bg-surface-container-low/80 border-t border-outline-variant/25 flex items-center justify-between gap-3 shrink-0">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-on-surface-variant whitespace-nowrap shrink-0">
            <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">verified</span>
            <span>{APP_VERSION}</span>
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="h-9 px-4 rounded-xl border border-outline-variant/50 text-xs font-semibold text-on-surface hover:bg-surface-container transition cursor-pointer whitespace-nowrap"
            >
              关闭
            </button>
            {activeTab === 'edit' && (
              <button
                type="submit"
                form="user-profile-edit-form"
                disabled={isSaving}
                className="h-9 px-4 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold shadow-xs transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <span className={`material-symbols-outlined text-[15px] ${isSaving ? 'animate-spin' : ''}`}>
                  {isSaving ? 'progress_activity' : 'save'}
                </span>
                <span>{isSaving ? '保存中…' : '保存资料'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {cropImageSrc && (
        <AvatarCropModal
          imageSrc={cropImageSrc}
          onCancel={() => setCropImageSrc('')}
          onConfirm={(croppedDataUrl) => {
            setAvatar(croppedDataUrl);
            setCropImageSrc('');
            setIsAvatarPickerOpen(false);
            setStatusMsg({ text: '已完成头像裁剪，点击「保存资料」生效', type: 'success' });
          }}
        />
      )}
    </div>
  );
}

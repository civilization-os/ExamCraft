import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { APP_VERSION } from '../config/version';
import { ROOM_NAV_ITEMS, getActiveRoomByPath } from '../config/navigation';
import { UserAvatar } from './UserProfileModal';
import { computeUserProgress } from '../utils/userProgress';
import { authFetch, getGuestProfile, getToken } from '../utils/auth';
import {
  getThemePreference,
  resolveEffectiveTheme,
  setThemePreference,
  subscribeThemeChange
} from '../utils/theme';

export default function Header({
  currentPath,
  setCurrentPath,
  onOpenExam,
  currentUser = null,
  onOpenAuth,
  onLogout,
  onTriggerMigrate,
  onOpenProfile
}) {
  const [modelStatus, setModelStatus] = useState(null);
  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [effectiveTheme, setEffectiveTheme] = useState(() => resolveEffectiveTheme(getThemePreference()));
  const [userLevelInfo, setUserLevelInfo] = useState(() => computeUserProgress());
  const headerRef = useRef(null);

  useEffect(() => {
    const refreshLevel = () => setUserLevelInfo(computeUserProgress());
    window.addEventListener('examcraft-user-progress-updated', refreshLevel);
    window.addEventListener('examcraft-vocab-achievements-updated', refreshLevel);
    window.addEventListener('examcraft-subject-books-updated', refreshLevel);
    return () => {
      window.removeEventListener('examcraft-user-progress-updated', refreshLevel);
      window.removeEventListener('examcraft-vocab-achievements-updated', refreshLevel);
      window.removeEventListener('examcraft-subject-books-updated', refreshLevel);
    };
  }, [currentUser?.id]);
  const userMenuRef = useRef(null);

  useEffect(() => {
    return subscribeThemeChange(({ effective }) => setEffectiveTheme(effective));
  }, []);

  const handleToggleTheme = () => {
    const next = effectiveTheme === 'dark' ? 'light' : 'dark';
    setEffectiveTheme(setThemePreference(next));
  };

  useEffect(() => {
    if (!isUserMenuOpen && !isMobileNavOpen) return undefined;
    const handlePointerDown = (event) => {
      if (isUserMenuOpen && !userMenuRef.current?.contains(event.target)) {
        setIsUserMenuOpen(false);
      }
      if (isMobileNavOpen && !headerRef.current?.contains(event.target)) {
        setIsMobileNavOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false);
        setIsMobileNavOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isUserMenuOpen, isMobileNavOpen]);

  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    let active = true;
    let requestPending = false;
    const refresh = () => {
      if (requestPending) return;
      requestPending = true;
      const req = getToken() ? authFetch('/api/model/status') : fetch('/api/model/status');
      req
      .then((res) => res.json())
      .then((data) => {
        if (active && data.success) setModelStatus(data);
      })
      .catch(() => {})
      .finally(() => { requestPending = false; });
    };
    refresh();
    const intervalId = window.setInterval(refresh, 10_000);
    const onConfigUpdated = () => refresh();
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('examcraft-model-config-updated', onConfigUpdated);
    window.addEventListener('examcraft-auth-changed', onConfigUpdated);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('examcraft-model-config-updated', onConfigUpdated);
      window.removeEventListener('examcraft-auth-changed', onConfigUpdated);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [currentUser?.id, currentUser?.role]);

  const refreshBalance = async () => {
    if (!isAdmin) return;
    setIsRefreshingStatus(true);
    try {
      const res = await authFetch('/api/model/status?refresh=1');
      const data = await res.json();
      if (data.success) setModelStatus(data);
    } catch {}
    setIsRefreshingStatus(false);
  };

  const walletBalance = modelStatus?.balance?.balances?.find((item) => item.currency === 'CNY') || modelStatus?.balance?.balances?.[0];
  const todayCostKnown = (modelStatus?.today?.pricedCalls || 0) > 0;
  const todayCost = Number(modelStatus?.today?.estimatedCostCny || 0);
  const todayTokens = Number(modelStatus?.today?.tokens || 0);

  const activeRoom = getActiveRoomByPath(currentPath);

  const handleRoomClick = (room) => {
    if (room.key === 'exam') {
      onOpenExam?.();
      return;
    }
    if (!room.paths.includes(currentPath)) {
      setCurrentPath(room.defaultPath);
    }
  };

  return (
    <header ref={headerRef} className="fixed top-0 w-full z-50 bg-surface-container-lowest/92 backdrop-blur-md shadow-[0_1px_0_rgba(120,104,80,0.08)] border-b border-outline-variant/45 transition-all">
      <div className="h-14 w-full px-3 sm:px-margin-desktop flex items-center justify-between gap-3">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3 xl:gap-5 min-w-0 flex-1">
          <button
            onClick={() => setCurrentPath('dashboard')}
            className="flex items-center gap-2 group text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md shrink-0 whitespace-nowrap"
          >
            <div className="w-7 h-7 rounded-lg bg-primary text-on-primary flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform shrink-0">
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">auto_stories</span>
            </div>
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-headline-sm text-[15px] text-on-surface tracking-tight font-semibold whitespace-nowrap">
                ExamCraft <span className="text-primary">AI</span>
              </span>
              <span className="hidden sm:inline-flex px-1.5 py-0.2 rounded-md font-mono text-[10px] font-medium bg-surface-container text-on-surface-variant border border-outline-variant/50 select-none tracking-normal shrink-0" title={`当前发布版本: ${APP_VERSION}`}>
                {APP_VERSION}
              </span>
            </div>
          </button>

          {/* Desktop Nav: 4 Physical Study Spaces */}
          <nav aria-label="主导航" className="hidden lg:flex items-center gap-1 relative min-w-0">
            {ROOM_NAV_ITEMS.map((room) => {
              const isActive = activeRoom?.key === room.key;
              return (
                <motion.button
                  key={room.key}
                  type="button"
                  onClick={() => handleRoomClick(room)}
                  aria-current={isActive ? 'page' : undefined}
                  whileHover={{ y: -0.5 }}
                  whileTap={{ scale: 0.97 }}
                  className={`relative h-9 px-3.5 rounded-full font-label-md text-[13.5px] transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-primary font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-on-surface/[0.05]'
                  }`}
                  title={room.subtitle ? `${room.label} · ${room.subtitle}` : room.label}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeNavIndicator"
                      className="absolute inset-0 bg-primary/[0.11] rounded-full"
                      transition={{ type: 'spring', bounce: 0.14, duration: 0.3 }}
                    />
                  )}
                  <span className={`relative z-10 material-symbols-outlined text-[18px] shrink-0 ${isActive ? 'material-symbols-fill' : 'opacity-85'}`} aria-hidden="true">{room.icon}</span>
                  <span className="relative z-10 whitespace-nowrap">{room.label}</span>
                </motion.button>
              );
            })}
          </nav>
        </div>

        {/* Right Telemetry & Actions */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Model Core Engine Status Indicator (Admin sees full cost & wallet; normal users see concise readiness only) */}
          <button
            onClick={() => setCurrentPath(isAdmin ? 'admin' : 'settings')}
            title={isAdmin ? '点击进入管理员控制台配置模型与密钥' : '查看个人偏好与引擎状态'}
            className={`hidden xl:flex items-center gap-1.5 py-1 px-2.5 rounded-full font-label-mono text-[11px] border transition-colors cursor-pointer whitespace-nowrap shrink-0 max-w-[240px] ${
              modelStatus?.model?.hasApiKey
                ? 'bg-surface-container-low border-outline-variant/50 text-on-surface-variant hover:bg-surface-container'
                : 'bg-tertiary/8 border-tertiary/25 text-tertiary hover:bg-tertiary/15'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${modelStatus?.model?.hasApiKey ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-tertiary'}`}></span>
            <span className="truncate">
              {modelStatus?.model?.hasApiKey
                ? `${isAdmin ? (modelStatus.model.providerMode === 'deepseek-official' ? 'DeepSeek' : '已连接') : 'AI 就绪'} · ${modelStatus.model.modelName}`
                : (isAdmin ? '未配置 API Key' : 'AI 未启用')}
            </span>
          </button>

          {isAdmin && (
            <>
              <div className="hidden 2xl:flex items-center gap-1.5 rounded-lg border border-outline-variant/30 bg-surface-container-lowest px-2.5 py-1 font-label-mono text-[11px] text-on-surface-variant whitespace-nowrap shrink-0" title="自本地用量记录启用后的估算数据；实际扣款请以服务商账单为准">
                <span className="material-symbols-outlined text-[14px] text-primary">payments</span>
                <span>今日 {todayCostKnown ? `¥${todayCost.toFixed(4)}` : '¥—'}</span>
                <span className="text-outline">·</span>
                <span>{todayTokens.toLocaleString()} tokens</span>
              </div>

              {modelStatus?.model?.providerMode === 'deepseek-official' && (
                <div className="hidden 2xl:flex items-center gap-1 rounded-lg border border-secondary/25 bg-secondary/5 px-2 py-1 font-label-mono text-[11px] text-secondary whitespace-nowrap shrink-0" title={modelStatus.balanceError || (modelStatus.balanceCheckedAt ? `余额查询于 ${new Date(modelStatus.balanceCheckedAt).toLocaleTimeString()} 更新` : '查询 DeepSeek 官方账户余额')}>
                  <span className="material-symbols-outlined text-[14px]">account_balance_wallet</span>
                  <span>{walletBalance ? `钱包 ${walletBalance.currency === 'CNY' ? '¥' : '$'}${walletBalance.totalBalance.toFixed(2)}` : (modelStatus.balanceError ? '钱包查询失败' : '读取钱包…')}</span>
                  <button type="button" aria-label="刷新 DeepSeek 钱包余额" onClick={refreshBalance} className="ml-0.5 inline-flex items-center justify-center w-7 h-7 rounded-md hover:bg-secondary/10 transition-colors cursor-pointer" title="刷新余额">
                    <span className={`material-symbols-outlined text-[15px] ${isRefreshingStatus ? 'animate-spin' : ''}`} aria-hidden="true">refresh</span>
                  </button>
                </div>
              )}
            </>
          )}

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={effectiveTheme === 'dark' ? '切换为浅色模式' : '切换为深色模式'}
            title={effectiveTheme === 'dark' ? '当前为深色模式，点击切换浅色' : '当前为浅色模式，点击切换深色'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-on-surface/[0.07] active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {effectiveTheme === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          {/* Preferences Settings Button */}
          <button
            type="button"
            onClick={() => setCurrentPath('settings')}
            aria-label="偏好设置"
            aria-current={currentPath === 'settings' ? 'page' : undefined}
            title="偏好设置"
            className={`inline-flex items-center justify-center w-9 h-9 rounded-full active:scale-95 transition-all cursor-pointer shrink-0 ${
              currentPath === 'settings'
                ? 'bg-primary/[0.11] text-primary'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-on-surface/[0.07]'
            }`}
          >
            <span className={`material-symbols-outlined text-[20px] ${currentPath === 'settings' ? 'material-symbols-fill' : ''}`} aria-hidden="true">tune</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setCurrentPath('admin')}
              aria-label="管理后台"
              aria-current={currentPath === 'admin' ? 'page' : undefined}
              title="管理后台"
              className={`hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full active:scale-95 transition-all cursor-pointer shrink-0 ${
                currentPath === 'admin'
                  ? 'bg-primary/[0.11] text-primary'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-on-surface/[0.07]'
              }`}
            >
              <span className={`material-symbols-outlined text-[20px] ${currentPath === 'admin' ? 'material-symbols-fill' : ''}`} aria-hidden="true">admin_panel_settings</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMobileNavOpen((open) => !open)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full text-on-surface-variant hover:bg-on-surface/[0.07] active:scale-95 transition-all shrink-0 cursor-pointer"
            aria-label={isMobileNavOpen ? '关闭导航菜单' : '打开导航菜单'}
            aria-expanded={isMobileNavOpen}
            aria-controls="mobile-primary-navigation"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{isMobileNavOpen ? 'close' : 'menu'}</span>
          </button>

          {/* User Authentication & Profile Menu */}
          <div className="relative flex items-center gap-1.5 pl-1.5 sm:pl-2 border-l border-surface-container shrink-0">
            {currentUser ? (
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                  aria-expanded={isUserMenuOpen}
                  aria-haspopup="menu"
                  aria-label="打开个人账号菜单"
                  className="flex items-center gap-2 py-1 px-2 rounded-lg hover:bg-surface-container transition-all cursor-pointer group"
                  title={`当前账号: ${currentUser.nickname || currentUser.username} (${currentUser.role === 'admin' ? '管理员' : '成员'})`}
                >
                  <UserAvatar
                    avatarId={currentUser.avatar || 'scholar'}
                    className="w-8 h-8 group-hover:scale-105 transition-transform"
                    textFallback={currentUser.username}
                  />
                  <div className="hidden sm:flex lg:hidden xl:flex flex-col text-left">
                    <span className="text-xs font-semibold text-on-surface leading-tight flex items-center gap-1">
                      {currentUser.nickname || currentUser.username}
                      <span className="px-1.5 py-0.2 bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10.5px] rounded-full font-mono font-bold">
                        Lv.{userLevelInfo.level}
                      </span>
                      {currentUser.role === 'admin' && (
                        <span className="px-1 py-0.2 bg-primary/10 text-primary text-[10px] rounded font-mono">
                          管理员
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] text-secondary flex items-center gap-0.5 truncate max-w-[120px]">
                      <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0"></span>
                      <span className="truncate">{currentUser.targetExam || '备考中'}</span>
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-[16px] text-on-surface-variant">arrow_drop_down</span>
                </button>

                {/* Dropdown Menu */}
                <AnimatePresence>
                  {isUserMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.96 }}
                      transition={{ type: 'spring', bounce: 0.1, duration: 0.22 }}
                      className="absolute right-0 mt-2 w-60 rounded-xl bg-surface-container-lowest border border-surface-container shadow-xl py-2 z-50 origin-top-right"
                    >
                      <div className="px-4 py-2 border-b border-surface-container/60">
                        <div className="flex items-center gap-2.5 mb-1.5">
                          <UserAvatar avatarId={currentUser.avatar || 'scholar'} className="w-8 h-8" iconSize="text-[18px]" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-on-surface truncate leading-tight">{currentUser.nickname || currentUser.username}</p>
                            <p className="text-[10px] text-on-surface-variant truncate">@{currentUser.username}</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="px-1.5 py-0.5 rounded font-medium bg-surface-container text-on-surface-variant">
                            权限: {currentUser.role === 'admin' ? '平台管理员' : '普通用户'}
                          </span>
                          <span className="text-outline font-mono">{APP_VERSION}</span>
                        </div>
                      </div>

                      <div className="py-1">
                        {isAdmin && (
                          <>
                            <div className="mx-3 my-1.5 px-2.5 py-2 rounded-lg bg-surface-container-low border border-outline-variant/25 text-[11px] font-mono space-y-1">
                              <div className="flex items-center justify-between text-on-surface-variant">
                                <span>今日消耗</span>
                                <span className="font-semibold text-on-surface">{todayCostKnown ? `¥${todayCost.toFixed(4)}` : '¥—'} · {todayTokens.toLocaleString()}</span>
                              </div>
                              {modelStatus?.model?.providerMode === 'deepseek-official' && (
                                <div className="flex items-center justify-between text-secondary">
                                  <span>DeepSeek 钱包</span>
                                  <span className="font-bold">{walletBalance ? `${walletBalance.currency === 'CNY' ? '¥' : '$'}${walletBalance.totalBalance.toFixed(2)}` : (modelStatus.balanceError || '查询中')}</span>
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setIsUserMenuOpen(false);
                                setCurrentPath('admin');
                              }}
                              className="w-full text-left px-4 py-2 text-xs font-semibold text-primary hover:bg-primary/10 flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              <span className="material-symbols-outlined text-[16px]">admin_panel_settings</span>
                              <span>管理员控制台</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            if (onOpenProfile) onOpenProfile();
                          }}
                          className="w-full text-left px-4 py-2 text-xs text-on-surface hover:bg-surface-container flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px] text-primary">account_circle</span>
                          <span>个人中心 / 头像档案</span>
                        </button>

                        {onTriggerMigrate && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsUserMenuOpen(false);
                              onTriggerMigrate();
                            }}
                            className="w-full text-left px-4 py-2 text-xs text-on-surface hover:bg-surface-container flex items-center gap-2 cursor-pointer transition-colors"
                          >
                            <span className="material-symbols-outlined text-[16px] text-primary">cloud_upload</span>
                            <span>同步本地离线数据到云端</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            if (onLogout) onLogout();
                          }}
                          className="w-full text-left px-4 py-2 text-xs text-error hover:bg-error/10 flex items-center gap-2 cursor-pointer transition-colors border-t border-surface-container/40 mt-1 pt-1.5"
                        >
                          <span className="material-symbols-outlined text-[16px]">logout</span>
                          <span>退出当前账号</span>
                        </button>
                      </div>

                      <div className="px-4 py-1.5 border-t border-surface-container/60 text-[10px] font-mono text-outline flex items-center justify-between select-none">
                        <span>ExamCraft AI</span>
                        <span>{APP_VERSION}</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={onOpenProfile}
                  aria-label="查看或设置备考档案与头像"
                  className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-surface-container text-on-surface-variant transition cursor-pointer"
                  title="查看或设置备考档案与头像"
                >
                  <UserAvatar avatarId={getGuestProfile().avatar || 'scholar'} className="w-7 h-7" iconSize="text-[17px]" />
                  <span className="text-[11px] hidden xl:inline text-on-surface-variant font-medium truncate max-w-[100px]">{getGuestProfile().nickname || '备战档案'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  aria-label="登录或注册账号"
                  className="inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-on-primary hover:bg-primary-hover shadow-xs transition-all cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">login</span>
                  <span className="hidden sm:inline">登录 / 注册</span>
                  <span className="sm:hidden">登录</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <AnimatePresence>
        {isMobileNavOpen && (
          <motion.nav
            id="mobile-primary-navigation"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.28 }}
            className="lg:hidden border-t border-surface-container/70 bg-surface-container-lowest px-4 py-2 shadow-lg overflow-hidden"
            aria-label="主导航"
          >
            <div className="mx-auto flex max-w-lg flex-col gap-1">
              {!currentUser && (
                <div className="mb-1 flex items-center justify-between gap-2 rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileNavOpen(false);
                      onOpenProfile?.();
                    }}
                    className="flex min-w-0 items-center gap-2 text-left cursor-pointer"
                  >
                    <UserAvatar avatarId={getGuestProfile().avatar || 'scholar'} className="w-7 h-7" iconSize="text-[17px]" />
                    <span className="truncate text-xs font-medium text-on-surface">{getGuestProfile().nickname || '备战档案'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileNavOpen(false);
                      onOpenAuth?.();
                    }}
                    className="shrink-0 rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary cursor-pointer"
                  >
                    登录 / 注册
                  </button>
                </div>
              )}
              {ROOM_NAV_ITEMS.map((room) => (
                <div key={room.key} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      handleRoomClick(room);
                      setIsMobileNavOpen(false);
                    }}
                    aria-current={activeRoom?.key === room.key ? 'page' : undefined}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${activeRoom?.key === room.key ? 'bg-surface-container text-primary font-semibold' : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'}`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{room.icon}</span>
                      <span>{room.label}</span>
                    </span>
                    <span className="text-[11px] font-mono opacity-75">{room.subtitle}</span>
                  </button>
                  {room.subItems.length > 0 && (
                    <div className="pl-7 grid grid-cols-2 gap-1.5 pb-1">
                      {room.subItems.map((sub) => (
                        <button
                          key={sub.path}
                          type="button"
                          onClick={() => {
                            setCurrentPath(sub.path);
                            setIsMobileNavOpen(false);
                          }}
                          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs border ${
                            currentPath === sub.path
                              ? 'bg-primary/10 text-primary border-primary/30 font-semibold'
                              : 'bg-surface-container-low text-on-surface-variant border-outline-variant/25'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{sub.icon}</span>
                          <span>{sub.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCurrentPath('settings');
                  setIsMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${currentPath === 'settings' ? 'bg-surface-container text-primary font-semibold' : 'text-on-surface-variant hover:bg-surface-container-low'}`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">tune</span>
                <span>偏好设置</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPath('admin');
                    setIsMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${currentPath === 'admin' ? 'bg-surface-container text-primary font-semibold' : 'text-on-surface-variant hover:bg-surface-container-low'}`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">admin_panel_settings</span>
                  <span>管理后台</span>
                </button>
              )}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

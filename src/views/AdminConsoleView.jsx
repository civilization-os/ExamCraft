import React, { useState, useEffect, useCallback } from 'react';
import SelectMenu from '../components/SelectMenu';
import { UserAvatar } from '../components/UserProfileModal';
import { showAppToast } from '../utils/toast';
import { APP_VERSION, APP_RELEASE_NAME, APP_BUILD_DATE, APP_CODENAME } from '../config/version';
import {
  authFetch,
  apiAdminGetModelConfig,
  apiAdminSaveModelConfig,
  apiAdminTestModelConfig,
  apiAdminGetModelStatus,
  apiAdminGetModelUsage,
  apiAdminListUsers,
  apiAdminUpdateUserRole,
  apiAdminResetUserPassword
} from '../utils/auth';

const ADMIN_TABS = [
  { id: 'model', label: '模型路由与密钥', icon: 'neurology' },
  { id: 'usage', label: '用量账单与钱包', icon: 'payments' },
  { id: 'users', label: '用户与权限管理', icon: 'manage_accounts' }
];

export default function AdminConsoleView({ currentUser = null, onNavigate, onOpenAuth }) {
  const isAdmin = currentUser?.role === 'admin';
  const [activeTab, setActiveTab] = useState('model');

  // Model config state (admin-only)
  const [category, setCategory] = useState('official');
  const [providerMode, setProviderMode] = useState('other-official');
  const [vendor, setVendor] = useState('gemini');
  const [officialModel, setOfficialModel] = useState('gemini-2.5-flash');
  const [protocol, setProtocol] = useState('openai-compatible');
  const [baseURL, setBaseURL] = useState('https://api.deepseek.com/v1');
  const [protocolModel, setProtocolModel] = useState('deepseek-chat');
  const [customInputPricePerMillion, setCustomInputPricePerMillion] = useState('');
  const [customOutputPricePerMillion, setCustomOutputPricePerMillion] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [apiKeyMasked, setApiKeyMasked] = useState('');
  const [webSearchMode, setWebSearchMode] = useState('auto');
  const [tavilyApiKey, setTavilyApiKey] = useState('');
  const [hasSavedTavilyKey, setHasSavedTavilyKey] = useState(false);
  const [tavilyApiKeyMasked, setTavilyApiKeyMasked] = useState('');
  const [isTestingSearch, setIsTestingSearch] = useState(false);
  const [searchTestResult, setSearchTestResult] = useState(null);
  const [temperature, setTemperature] = useState(0.7);
  const [maxOutputTokens, setMaxOutputTokens] = useState(16384);
  const [timeoutSec, setTimeoutSec] = useState(90);
  const [structuredRetryLimit, setStructuredRetryLimit] = useState(3);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saveMessage, setSaveMessage] = useState('');

  // Telemetry state (admin-only)
  const [modelUsage, setModelUsage] = useState(null);
  const [modelStatus, setModelStatus] = useState(null);

  // User management state (admin-only)
  const [usersList, setUsersList] = useState([]);
  const [builtInAdminUsername, setBuiltInAdminUsername] = useState('admin');
  const [usersLoading, setUsersLoading] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState(null);
  const [resetPwdTarget, setResetPwdTarget] = useState(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [isResettingPwd, setIsResettingPwd] = useState(false);

  useEffect(() => {
    if (!resetPwdTarget) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setResetPwdTarget(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [resetPwdTarget]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const cfgData = await apiAdminGetModelConfig();
      if (cfgData?.config) {
        const c = cfgData.config;
        setCategory(c.category || 'official');
        const detectedMode = c.providerMode || (c.category === 'protocol'
          ? (() => { try { return new URL(c.baseURL).hostname === 'api.deepseek.com' ? 'deepseek-official' : 'custom'; } catch { return 'custom'; } })()
          : 'other-official');
        setProviderMode(detectedMode);
        if (c.category === 'official') {
          setVendor(c.vendor || 'gemini');
          setOfficialModel(c.modelName || 'gemini-2.5-flash');
        } else {
          setProtocol(c.protocol || 'openai-compatible');
          setBaseURL(c.baseURL || 'https://api.deepseek.com/v1');
          setProtocolModel(c.modelName || (detectedMode === 'deepseek-official' ? 'deepseek-flash' : 'qwen2.5:7b'));
        }
        setCustomInputPricePerMillion(c.customInputPricePerMillion ? String(c.customInputPricePerMillion) : '');
        setCustomOutputPricePerMillion(c.customOutputPricePerMillion ? String(c.customOutputPricePerMillion) : '');
        if (c.hasApiKey) {
          setHasSavedKey(true);
          setApiKeyMasked(c.apiKeyMasked || '');
        }
        setWebSearchMode(c.webSearchMode || 'auto');
        setHasSavedTavilyKey(Boolean(c.hasTavilyApiKey));
        setTavilyApiKeyMasked(c.tavilyApiKeyMasked || '');
        if (c.temperature !== undefined) setTemperature(c.temperature);
        if (c.maxTokens !== undefined) setMaxOutputTokens(Math.min(384000, Math.max(16384, Number(c.maxTokens) || 16384)));
        if (c.timeoutMs) setTimeoutSec(c.timeoutMs / 1000);
        if (c.structuredRetryLimit !== undefined) setStructuredRetryLimit(Math.min(10, Math.max(3, Number(c.structuredRetryLimit) || 3)));
      }
    } catch (err) {
      console.error('Admin load model config error:', err);
    }

    try {
      const [statusData, usageData] = await Promise.all([
        apiAdminGetModelStatus(false),
        apiAdminGetModelUsage()
      ]);
      setModelStatus(statusData);
      setModelUsage(usageData);
    } catch (err) {
      console.error('Admin load status/usage error:', err);
    }

    setUsersLoading(true);
    try {
      const userData = await apiAdminListUsers();
      setUsersList(userData.users || []);
      if (userData.builtInAdminUsername) setBuiltInAdminUsername(userData.builtInAdminUsername);
    } catch (err) {
      console.error('Admin load users error:', err);
    } finally {
      setUsersLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const refreshUsage = async () => {
    try {
      const data = await apiAdminGetModelUsage();
      setModelUsage(data);
    } catch (err) {
      showAppToast({ type: 'error', title: '刷新失败', message: err.message });
    }
  };

  const refreshStatus = async (force = false) => {
    try {
      const data = await apiAdminGetModelStatus(force);
      setModelStatus(data);
    } catch (err) {
      showAppToast({ type: 'error', title: '查询状态失败', message: err.message });
    }
  };

  const refreshUsers = async () => {
    setUsersLoading(true);
    try {
      const data = await apiAdminListUsers();
      setUsersList(data.users || []);
      if (data.builtInAdminUsername) setBuiltInAdminUsername(data.builtInAdminUsername);
    } catch (err) {
      showAppToast({ type: 'error', title: '读取用户失败', message: err.message });
    } finally {
      setUsersLoading(false);
    }
  };

  const buildPayload = () => {
    const base = {
      modelName: providerMode === 'other-official' ? officialModel : protocolModel,
      apiKey: apiKey.trim() || (hasSavedKey ? apiKeyMasked : ''),
      temperature: Number(temperature),
      maxTokens: Math.min(384000, Math.max(16384, Number(maxOutputTokens) || 16384)),
      timeoutMs: Number(timeoutSec) * 1000,
      maxRetries: 0,
      structuredRetryLimit: Number(structuredRetryLimit),
      providerMode,
      customInputPricePerMillion: Number(customInputPricePerMillion) || 0,
      customOutputPricePerMillion: Number(customOutputPricePerMillion) || 0,
      customPricingConfigured: customInputPricePerMillion.trim() !== '' && customOutputPricePerMillion.trim() !== '',
      webSearchMode,
      tavilyApiKey: tavilyApiKey.trim() || (hasSavedTavilyKey ? tavilyApiKeyMasked : '')
    };

    if (providerMode === 'other-official') {
      return { ...base, category: 'official', vendor };
    }
    return {
      ...base,
      category: 'protocol',
      protocol: providerMode === 'deepseek-official' ? 'openai-compatible' : protocol,
      baseURL: providerMode === 'deepseek-official' ? 'https://api.deepseek.com' : baseURL.trim()
    };
  };

  const handleSaveModel = async () => {
    setIsSaving(true);
    setSaveMessage('');
    try {
      const payload = buildPayload();
      const data = await apiAdminSaveModelConfig(payload);
      setSaveMessage('模型与 API Key 配置已成功保存至服务端！');
      setHasSavedKey(data.config.hasApiKey);
      setApiKeyMasked(data.config.apiKeyMasked);
      setApiKey('');
      setWebSearchMode(data.config.webSearchMode || 'auto');
      setHasSavedTavilyKey(Boolean(data.config.hasTavilyApiKey));
      setTavilyApiKeyMasked(data.config.tavilyApiKeyMasked || '');
      setTavilyApiKey('');
      window.dispatchEvent(new Event('examcraft-model-config-updated'));
      refreshStatus(false);
      showAppToast({ type: 'success', title: '系统模型配置已更新', message: `${data.config.modelName} 已全平台生效` });
    } catch (err) {
      setSaveMessage(`保存失败: ${err.message}`);
      showAppToast({ type: 'error', title: '保存失败', message: err.message });
    } finally {
      setIsSaving(false);
      setTimeout(() => setSaveMessage(''), 4000);
    }
  };

  const handleTestWebSearch = async () => {
    setIsTestingSearch(true);
    setSearchTestResult(null);
    try {
      const resp = await authFetch('/api/model/test-web-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webSearchMode,
          tavilyApiKey: tavilyApiKey.trim() || (hasSavedTavilyKey ? tavilyApiKeyMasked : '')
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.success) {
        throw new Error(data.error || `测试失败 (${resp.status})`);
      }
      setSearchTestResult({
        ok: true,
        message: `连通成功 (${data.provider === 'deepseek' ? 'DeepSeek 搜索 API' : 'Tavily'}) · 检索到 ${data.count} 条标准大纲参考（如：${data.sampleTitle}）`
      });
    } catch (err) {
      setSearchTestResult({ ok: false, message: err.message });
    } finally {
      setIsTestingSearch(false);
    }
  };

  const handleTestModel = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const payload = buildPayload();
      const data = await apiAdminTestModelConfig(payload);
      if (data.success) {
        setTestResult({
          success: true,
          message: data.reply || '模型通讯正常',
          latencyMs: data.latencyMs,
          provider: data.provider,
          modelName: data.modelName
        });
      } else {
        setTestResult({
          success: false,
          message: data.error,
          latencyMs: data.latencyMs
        });
      }
    } catch (err) {
      setTestResult({ success: false, message: err.message });
    } finally {
      setIsTesting(false);
    }
  };

  const selectProviderMode = (mode) => {
    setProviderMode(mode);
    if (mode === 'other-official') {
      setCategory('official');
      return;
    }
    setCategory('protocol');
    if (mode === 'deepseek-official') {
      setProtocol('openai-compatible');
      setBaseURL('https://api.deepseek.com');
      if (!['deepseek-flash', 'deepseek-v4-pro'].includes(protocolModel)) setProtocolModel('deepseek-flash');
    }
  };

  const handleToggleRole = async (targetUser) => {
    const nextRole = targetUser.role === 'admin' ? 'user' : 'admin';
    setUpdatingUserId(targetUser.id);
    try {
      const res = await apiAdminUpdateUserRole(targetUser.id, nextRole);
      showAppToast({ type: 'success', title: '角色权限已变更', message: res.message });
      await refreshUsers();
    } catch (err) {
      showAppToast({ type: 'error', title: '操作受限', message: err.message });
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleConfirmResetPassword = async (e) => {
    e.preventDefault();
    if (!resetPwdTarget) return;
    setIsResettingPwd(true);
    try {
      const res = await apiAdminResetUserPassword(resetPwdTarget.id, resetPwdValue);
      showAppToast({ type: 'success', title: '密码重置完成', message: res.message });
      setResetPwdTarget(null);
      setResetPwdValue('');
    } catch (err) {
      showAppToast({ type: 'error', title: '重置失败', message: err.message });
    } finally {
      setIsResettingPwd(false);
    }
  };

  // Permission Gate for Non-Admin / Unauthenticated Users
  if (!isAdmin) {
    return (
      <div className="flex min-w-0 flex-col w-full pb-16">
        <div className="w-full max-w-[760px] mx-auto px-3 sm:px-margin-desktop py-8 sm:py-14">
          <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 shadow-md p-6 sm:p-10 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center border border-primary/20">
              <span className="material-symbols-outlined text-[34px]">admin_panel_settings</span>
            </div>
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-mono text-[11px] font-semibold">
                <span className="material-symbols-outlined text-[14px]">lock</span>
                ADMIN CONSOLE · 权限隔离边界
              </span>
              <h1 className="font-headline-lg text-2xl font-bold text-on-surface">
                {currentUser ? '当前账号无管理员权限' : '管理员控制台需要管理员登录'}
              </h1>
              <p className="text-body-sm text-on-surface-variant max-w-lg mx-auto leading-relaxed">
                {currentUser
                  ? `您当前以「${currentUser.nickname || currentUser.username} (@${currentUser.username}) · 普通用户」身份登录。模型路由、API 密钥、Token 费用账单及用户权限管理仅对平台管理员开放。`
                  : '大模型核心路由、API Key 凭据、钱包余额、调用账单与用户管理与普通用户个人偏好完全分离。请使用内置系统管理员账号（默认用户名 admin）登录后访问。'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth?.()}
                className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-semibold text-sm flex items-center gap-2 shadow-sm cursor-pointer transition-all"
              >
                <span className="material-symbols-outlined text-[18px]">login</span>
                <span>{currentUser ? '切换至管理员账号登录' : '立即登录管理员账号'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('settings')}
                className="px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">tune</span>
                <span>前往个人偏好设置</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const walletBalance = modelStatus?.balance?.balances?.find((item) => item.currency === 'CNY') || modelStatus?.balance?.balances?.[0];

  return (
    <div className="flex min-w-0 flex-col w-full pb-16">
      <div className="w-full min-w-0 max-w-[1060px] mx-auto px-3 sm:px-margin-desktop py-4 sm:py-space-xl flex flex-col gap-4 sm:gap-space-lg">
        {/* Admin Identity Banner */}
        <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl shadow-sm border border-primary/25 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-label-mono text-[11px] font-bold">
                <span className="material-symbols-outlined text-[14px]">verified_user</span>
                <span>ADMIN CONSOLE · 平台运维控制台</span>
              </div>
              <h1 className="font-headline-xl text-2xl sm:text-[26px] font-bold text-on-surface tracking-tight">
                系统管理后台与模型调度中心
              </h1>
              <p className="text-body-sm text-on-surface-variant">
                当前操作员：<strong className="text-on-surface">@{currentUser.username}</strong>
                {currentUser.isBuiltInAdmin && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-primary/12 text-primary text-[11px] font-mono font-semibold">
                    内置系统管理员
                  </span>
                )}
                <span className="mx-1.5 text-outline">·</span>
                <span>此界面的底层配置与计费详情对普通用户不可见</span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate?.('settings')}
              className="shrink-0 self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">tune</span>
              <span>切换至个人偏好设置</span>
            </button>
          </div>

          {/* Quick Admin Overview Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-surface-container">
            <div className="rounded-xl bg-surface-container-low px-3 py-2.5 border border-outline-variant/20">
              <div className="text-[11px] text-on-surface-variant">引擎状态</div>
              <div className="mt-1 font-mono text-xs sm:text-sm font-bold text-on-surface truncate">
                {hasSavedKey ? `${providerMode === 'deepseek-official' ? 'DeepSeek' : category} · 就绪` : '未配置密钥'}
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low px-3 py-2.5 border border-outline-variant/20">
              <div className="text-[11px] text-on-surface-variant">今日 Token / 预估</div>
              <div className="mt-1 font-mono text-xs sm:text-sm font-bold text-on-surface truncate">
                {modelStatus?.today ? `${Number(modelStatus.today.tokens || 0).toLocaleString()} tok · ¥${Number(modelStatus.today.estimatedCostCny || 0).toFixed(4)}` : '读取中…'}
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low px-3 py-2.5 border border-outline-variant/20">
              <div className="text-[11px] text-on-surface-variant">DeepSeek 钱包余额</div>
              <div className="mt-1 font-mono text-xs sm:text-sm font-bold text-secondary truncate">
                {modelStatus?.model?.providerMode === 'deepseek-official'
                  ? (walletBalance ? `${walletBalance.currency === 'CNY' ? '¥' : '$'}${walletBalance.totalBalance.toFixed(2)}` : (modelStatus?.balanceError || '查询中'))
                  : '非 DeepSeek 通道'}
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low px-3 py-2.5 border border-outline-variant/20">
              <div className="text-[11px] text-on-surface-variant">平台账号总数</div>
              <div className="mt-1 font-mono text-xs sm:text-sm font-bold text-on-surface">
                {usersLoading ? '读取中…' : `${usersList.length} 个账号`}
              </div>
            </div>
          </div>
        </section>

        {/* Segmented Admin Tabs */}
        <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-surface-container-high border border-outline-variant/30" role="tablist" aria-label="管理员功能分栏">
          {ADMIN_TABS.map((tabItem) => {
            const active = activeTab === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tabItem.id)}
                className={`flex-1 min-w-[140px] py-2.5 px-3.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-surface-container-lowest text-primary shadow-sm border border-primary/20'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container/60'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{tabItem.icon}</span>
                <span>{tabItem.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: MODEL & API KEY CONFIGURATION */}
        {activeTab === 'model' && (
          <section className="bg-surface-container-lowest p-4 sm:p-space-xl rounded-2xl shadow-sm border border-outline-variant/30 space-y-space-lg">
            <div>
              <label className="block text-label-md font-semibold text-on-surface mb-2">模型调度架构分类</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 p-1 bg-surface-container-high rounded-xl max-w-3xl border border-outline-variant/30">
                <button
                  type="button"
                  onClick={() => selectProviderMode('deepseek-official')}
                  className={`py-2 px-4 rounded-lg font-label-md text-label-md transition-all cursor-pointer ${
                    providerMode === 'deepseek-official'
                      ? 'bg-surface-container-lowest text-primary shadow-sm font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  DeepSeek 官方
                </button>
                <button
                  type="button"
                  onClick={() => selectProviderMode('custom')}
                  className={`py-2 px-4 rounded-lg font-label-md text-label-md transition-all cursor-pointer ${
                    providerMode === 'custom'
                      ? 'bg-surface-container-lowest text-primary shadow-sm font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  自定义接口
                </button>
                <button
                  type="button"
                  onClick={() => selectProviderMode('other-official')}
                  className={`py-2 px-4 rounded-lg font-label-md text-label-md transition-all cursor-pointer ${
                    providerMode === 'other-official'
                      ? 'bg-surface-container-lowest text-primary shadow-sm font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  其他官方模型
                </button>
              </div>
            </div>

            {category === 'official' && (
              <div className="space-y-4 pt-2 border-t border-surface-container">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                  <div>
                    <label className="block text-label-md font-semibold text-on-surface mb-1">官方厂商 (Vendor)</label>
                    <SelectMenu
                      ariaLabel="官方模型厂商"
                      value={vendor}
                      onChange={(v) => {
                        setVendor(v);
                        if (v === 'gemini') setOfficialModel('gemini-2.5-flash');
                        if (v === 'openai') setOfficialModel('gpt-4o');
                        if (v === 'anthropic') setOfficialModel('claude-3-7-sonnet');
                      }}
                      options={[
                        { value: 'gemini', label: 'Google Gemini (官方 SDK: @google/genai)' },
                        { value: 'openai', label: 'OpenAI (官方 SDK: openai)' },
                        { value: 'anthropic', label: 'Anthropic (官方 SDK: @anthropic-ai/sdk)' }
                      ]}
                      className="w-full"
                      buttonClassName="inline-flex w-full items-center justify-between gap-3 rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-left font-mono text-on-surface hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-label-md font-semibold text-on-surface mb-1">模型名称 (modelName)</label>
                    <input
                      type="text"
                      value={officialModel}
                      onChange={(e) => setOfficialModel(e.target.value)}
                      placeholder="如: gemini-2.5-flash 或 gpt-4o"
                      className="w-full px-3 py-2 bg-surface-container-low rounded-lg border border-outline-variant/30 text-on-surface font-mono text-body-md"
                    />
                  </div>
                </div>
              </div>
            )}

            {category === 'protocol' && (
              <div className="space-y-4 pt-2 border-t border-surface-container">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                  {providerMode === 'custom' && (
                    <div>
                      <label className="block text-label-md font-semibold text-on-surface mb-1">协议标准 (Protocol)</label>
                      <SelectMenu
                        ariaLabel="兼容接口协议标准"
                        value={protocol}
                        onChange={setProtocol}
                        options={[
                          { value: 'openai-compatible', label: 'OpenAI Compatible (DeepSeek / Ollama / vLLM / OneAPI)' },
                          { value: 'anthropic-compatible', label: 'Anthropic Compatible' }
                        ]}
                        className="w-full"
                        buttonClassName="inline-flex w-full items-center justify-between gap-3 rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-left font-mono text-on-surface hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-label-md font-semibold text-on-surface mb-1">模型名称</label>
                    {providerMode === 'deepseek-official' ? (
                      <SelectMenu
                        ariaLabel="DeepSeek 模型"
                        value={protocolModel}
                        onChange={setProtocolModel}
                        options={[
                          { value: 'deepseek-flash', label: 'deepseek-flash · 日常推荐' },
                          { value: 'deepseek-v4-pro', label: 'deepseek-v4-pro · 高能力' }
                        ]}
                        className="w-full"
                        buttonClassName="inline-flex w-full items-center justify-between gap-3 rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-left font-mono text-body-md text-on-surface hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      />
                    ) : (
                      <input type="text" value={protocolModel} onChange={(e) => setProtocolModel(e.target.value)} placeholder="例如：qwen-plus、模型部署名" className="w-full px-3 py-2 bg-surface-container-low rounded-lg border border-outline-variant/30 text-on-surface font-mono text-body-md" />
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-label-md font-semibold text-on-surface mb-1">接口基础地址 (baseURL)</label>
                  <input
                    type="text"
                    value={baseURL}
                    onChange={(e) => setBaseURL(e.target.value)}
                    readOnly={providerMode === 'deepseek-official'}
                    placeholder="例如：https://your-provider.example/v1"
                    className={`w-full px-3 py-2 bg-surface-container-low rounded-lg border border-outline-variant/30 text-on-surface font-mono text-body-md ${providerMode === 'deepseek-official' ? 'opacity-70' : ''}`}
                  />
                  {providerMode === 'deepseek-official' && <p className="mt-1 text-label-sm text-on-surface-variant">官方 OpenAI 兼容地址由系统固定为 api.deepseek.com。</p>}
                </div>

                {providerMode === 'custom' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md rounded-lg bg-surface-container-low p-3">
                    <div>
                      <label className="block text-label-sm font-semibold text-on-surface mb-1">输入单价（元 / 百万 token）</label>
                      <input type="number" min="0" step="0.01" value={customInputPricePerMillion} onChange={(e) => setCustomInputPricePerMillion(e.target.value)} placeholder="不填则仅统计 token" className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg border border-outline-variant/30 text-on-surface font-mono" />
                    </div>
                    <div>
                      <label className="block text-label-sm font-semibold text-on-surface mb-1">输出单价（元 / 百万 token）</label>
                      <input type="number" min="0" step="0.01" value={customOutputPricePerMillion} onChange={(e) => setCustomOutputPricePerMillion(e.target.value)} placeholder="不填则仅统计 token" className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg border border-outline-variant/30 text-on-surface font-mono" />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* API Key Input */}
            <div className="space-y-2 pt-2 border-t border-surface-container">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="block text-label-md font-semibold text-on-surface">
                  API 密钥 (API Key · 仅管理员读写)
                </label>
                {hasSavedKey && (
                  <span className="font-label-mono text-code-sm text-secondary font-semibold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-secondary"></span>
                    已持久化保存: {apiKeyMasked}
                  </span>
                )}
              </div>

              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={hasSavedKey ? '留空表示沿用已保存的 API Key；若需修改请在此粘贴新密钥' : '请输入 API Key (例如：AIzaSy... 或 sk-...)'}
                  className="w-full px-4 py-2.5 pr-24 bg-surface-container-low rounded-lg border border-outline-variant/30 text-on-surface font-mono text-body-md focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface text-label-sm flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">{showKey ? 'visibility_off' : 'visibility'}</span>
                  <span>{showKey ? '隐藏' : '显示'}</span>
                </button>
              </div>
              <p className="text-label-sm text-on-surface-variant">
                平台所有用户的 AI 组卷、草稿助教与智能批阅共享此服务端托管凭据，普通用户界面不会展示密钥详情。
              </p>
            </div>

            {/* Web Search Config for Standard Course Outline Generation */}
            <div className="space-y-3 pt-3 border-t border-surface-container">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-label-md font-semibold text-on-surface">
                    联网搜索增强（生成课程大纲时检索网上标准教材与考纲）
                  </label>
                  <p className="text-[11px] text-on-surface-variant mt-0.5">
                    DeepSeek 官方模式可直接复用上方 API Key 调用 DeepSeek Search API；也可配置 Tavily API Key 作为备用或主搜索引擎。
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isTestingSearch}
                  onClick={handleTestWebSearch}
                  className="px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant/30 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer disabled:opacity-50"
                >
                  {isTestingSearch ? '测试搜索中...' : '测试联网搜索'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'auto', label: '自动（DeepSeek优先）' },
                  { id: 'deepseek', label: 'DeepSeek 搜索' },
                  { id: 'tavily', label: 'Tavily Search' },
                  { id: 'off', label: '关闭联网' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWebSearchMode(opt.id)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      webSearchMode === opt.id
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low border-outline-variant/30 text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-label-sm font-semibold text-on-surface">
                    Tavily API Key（选填，用于 Tavily 模式或 DeepSeek 回退）
                  </label>
                  {hasSavedTavilyKey && (
                    <span className="font-label-mono text-code-sm text-secondary font-semibold">
                      已保存: {tavilyApiKeyMasked}
                    </span>
                  )}
                </div>
                <input
                  type={showKey ? 'text' : 'password'}
                  value={tavilyApiKey}
                  onChange={(e) => setTavilyApiKey(e.target.value)}
                  placeholder={hasSavedTavilyKey ? '留空表示沿用已保存的 Tavily Key' : 'tvly-...（可在 tavily.com 免费申请）'}
                  className="w-full px-4 py-2 bg-surface-container-low rounded-lg border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest"
                />
              </div>

              {searchTestResult && (
                <div
                  className={`px-3.5 py-2 rounded-lg text-xs border ${
                    searchTestResult.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {searchTestResult.message}
                </div>
              )}
            </div>

            {/* Hyperparameters */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md pt-2 border-t border-surface-container">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-label-md font-semibold text-on-surface">发散度 (Temperature)</label>
                  <span className="font-mono text-label-sm font-semibold text-primary">{temperature}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-primary cursor-pointer"
                />
                <span className="text-[11px] text-on-surface-variant block mt-1">数学试卷命题建议设为 0.2 ~ 0.7 保证严谨度</span>
              </div>

              <div>
                <label className="block text-label-md font-semibold text-on-surface mb-1">基础请求超时 (秒)</label>
                <input
                  type="number"
                  min="5"
                  max="300"
                  value={timeoutSec}
                  onChange={(e) => setTimeoutSec(parseInt(e.target.value, 10) || 90)}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg border border-outline-variant/30 text-on-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="admin-max-output-tokens" className="block text-label-md font-semibold text-on-surface mb-1">单次输出上限 (max_tokens)</label>
                <input
                  id="admin-max-output-tokens"
                  type="number"
                  min="16384"
                  max="384000"
                  step="1024"
                  value={maxOutputTokens}
                  onChange={(e) => setMaxOutputTokens(Math.min(384000, Math.max(16384, Number(e.target.value) || 16384)))}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg border border-outline-variant/30 text-on-surface font-mono"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="admin-structured-retry-limit" className="text-label-md font-semibold text-on-surface">结构化解析重试上限</label>
                  <span className="font-mono text-label-sm font-semibold text-primary">{structuredRetryLimit} 次</span>
                </div>
                <input
                  id="admin-structured-retry-limit"
                  type="range"
                  min="3"
                  max="10"
                  step="1"
                  value={structuredRetryLimit}
                  onChange={(e) => setStructuredRetryLimit(Number(e.target.value))}
                  className="w-full accent-primary cursor-pointer"
                />
                <p className="text-[11px] text-on-surface-variant mt-1">仅对 JSON 缺失或格式错位触发自动纠错重试，触及 token 上限时立即停止。</p>
              </div>
            </div>

            {testResult && (
              <div
                className={`p-space-md rounded-xl border flex items-start gap-space-sm ${
                  testResult.success
                    ? 'bg-secondary/10 border-secondary/30 text-on-surface'
                    : 'bg-error-container/40 border-error-container text-on-error-container'
                }`}
              >
                <span className={`material-symbols-outlined text-[22px] mt-0.5 ${testResult.success ? 'text-secondary' : 'text-error'}`}>
                  {testResult.success ? 'check_circle' : 'error'}
                </span>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-label-md">
                      {testResult.success ? '模型连接测试成功' : '模型连接测试失败'}
                    </p>
                    {testResult.latencyMs && (
                      <span className="font-mono text-code-sm font-semibold opacity-80">
                        延迟: {testResult.latencyMs} ms
                      </span>
                    )}
                  </div>
                  <p className="text-body-sm leading-relaxed">{testResult.message}</p>
                </div>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t border-surface-container flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTestModel}
                  disabled={isTesting}
                  className="px-space-lg py-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md font-semibold transition-all flex items-center gap-1.5 border border-outline-variant/30 cursor-pointer disabled:opacity-50"
                >
                  <span className={`material-symbols-outlined text-[18px] ${isTesting ? 'animate-spin' : ''}`}>
                    {isTesting ? 'progress_activity' : 'bolt'}
                  </span>
                  <span>{isTesting ? '通讯测试中...' : '测试模型连接'}</span>
                </button>
                {saveMessage && <span className="text-label-sm font-medium text-primary">{saveMessage}</span>}
              </div>

              <button
                type="button"
                onClick={handleSaveModel}
                disabled={isSaving}
                className="px-space-xl py-2 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-label-md font-semibold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">save</span>
                <span>{isSaving ? '正在保存...' : '保存全局配置生效'}</span>
              </button>
            </div>
          </section>
        )}

        {/* TAB 2: USAGE LEDGER & OFFICIAL WALLET */}
        {activeTab === 'usage' && (
          <section className="bg-surface-container-lowest p-4 sm:p-space-xl rounded-2xl shadow-sm border border-outline-variant/30 space-y-space-md">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">全平台模型调用流水与账户钱包</h2>
                <p className="text-body-sm text-on-surface-variant mt-1">仅管理员可见的 Token 消耗审计与 DeepSeek 钱包余额监控。</p>
              </div>
              <button type="button" onClick={refreshUsage} className="px-3 py-1.5 rounded-lg bg-surface-container text-on-surface text-label-sm hover:bg-surface-container-high cursor-pointer">
                刷新流水记录
              </button>
            </div>

            {modelUsage ? (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-2">
                  {[
                    ['总请求数', modelUsage.totals.calls],
                    ['失败请求', modelUsage.totals.failed],
                    ['输入 token', modelUsage.totals.inputTokens.toLocaleString()],
                    ['输出 token', modelUsage.totals.outputTokens.toLocaleString()],
                    ['总 token', modelUsage.totals.totalTokens.toLocaleString()],
                    ['估算费用', modelUsage.totals.pricedCalls ? `¥${modelUsage.totals.estimatedCostCny.toFixed(4)}` : '未配置单价']
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-surface-container-low p-3">
                      <div className="text-label-sm text-on-surface-variant">{label}</div>
                      <div className="mt-1 font-label-mono font-bold text-on-surface">{value}</div>
                    </div>
                  ))}
                </div>

                {modelStatus?.model?.providerMode === 'deepseek-official' && (
                  <div className="flex items-center gap-2 rounded-lg bg-secondary/5 border border-secondary/20 px-3 py-2 text-label-sm text-on-surface-variant">
                    <span className="material-symbols-outlined text-[17px] text-secondary">account_balance_wallet</span>
                    <span>DeepSeek 官方钱包：</span>
                    <strong className="font-label-mono text-secondary">
                      {walletBalance
                        ? `${walletBalance.currency === 'CNY' ? '¥' : '$'}${walletBalance.totalBalance.toFixed(2)}`
                        : (modelStatus?.balanceError || '查询中')}
                    </strong>
                    <button type="button" onClick={() => refreshStatus(true)} className="ml-auto text-primary hover:underline cursor-pointer">
                      立即刷新余额
                    </button>
                  </div>
                )}

                {modelUsage.records.length > 0 ? (
                  <div className="max-h-80 overflow-auto rounded-lg border border-outline-variant/30 divide-y divide-outline-variant/20">
                    {modelUsage.records.map((record) => (
                      <div key={record.id} className="px-3 py-2.5 flex items-center justify-between gap-3 text-label-sm flex-wrap">
                        <div>
                          <span className={record.status === 'success' ? 'text-secondary font-semibold' : 'text-error font-semibold'}>
                            {record.status === 'success' ? '成功' : '失败'}
                          </span>
                          <span className="ml-2 text-on-surface font-medium">{record.operation}</span>
                          <span className="ml-2 text-on-surface-variant">{record.model}</span>
                          <span className="ml-2 text-outline">{new Date(record.time).toLocaleString()}</span>
                        </div>
                        <span className="font-label-mono text-on-surface-variant">
                          {record.usageReported ? `${record.inputTokens.toLocaleString()} in / ${record.outputTokens.toLocaleString()} out` : '无用量回传'}
                          {record.estimatedCostCny !== null && record.estimatedCostCny !== undefined ? ` · ¥${Number(record.estimatedCostCny).toFixed(4)}` : ''} · {record.durationMs} ms
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-label-sm text-on-surface-variant">暂无调用记录。</p>
                )}
              </>
            ) : (
              <p className="text-label-sm text-on-surface-variant">正在加载全平台调用统计…</p>
            )}
          </section>
        )}

        {/* TAB 3: USER & ROLE MANAGEMENT */}
        {activeTab === 'users' && (
          <section className="bg-surface-container-lowest p-4 sm:p-space-xl rounded-2xl shadow-sm border border-outline-variant/30 space-y-space-md">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">平台注册用户与角色权限管理</h2>
                <p className="text-body-sm text-on-surface-variant mt-1">
                  内置系统管理员账号为 <code className="font-mono px-1.5 py-0.5 rounded bg-surface-container text-primary">{builtInAdminUsername}</code>；新注册账号默认均为普通用户，可在下方按需提权或重置密码。
                </p>
              </div>
              <button
                type="button"
                onClick={refreshUsers}
                disabled={usersLoading}
                className="px-3 py-1.5 rounded-lg bg-surface-container text-on-surface text-label-sm hover:bg-surface-container-high cursor-pointer disabled:opacity-50"
              >
                {usersLoading ? '刷新中…' : '刷新用户列表'}
              </button>
            </div>

            {usersList.length > 0 ? (
              <div className="divide-y divide-outline-variant/25 rounded-xl border border-outline-variant/30 overflow-hidden">
                {usersList.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const roleLocked = u.isBuiltInAdmin || isSelf;
                  return (
                    <div key={u.id} className="p-3.5 sm:p-4 bg-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar avatarId={u.avatar || 'scholar'} className="w-10 h-10 shrink-0" textFallback={u.username} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-on-surface truncate">{u.nickname || u.username}</span>
                            <span className="text-xs font-mono text-on-surface-variant">@{u.username}</span>
                            {u.isBuiltInAdmin ? (
                              <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold font-mono">
                                内置系统管理员
                              </span>
                            ) : u.role === 'admin' ? (
                              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold font-mono">
                                管理员
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-[10px] font-medium">
                                普通用户 ({u.roleType === 'student' ? '考生' : '教师'})
                              </span>
                            )}
                            {isSelf && <span className="text-[10px] text-secondary font-semibold">· 当前登录</span>}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant font-mono">
                            <span>试卷 {u.stats?.papersCount ?? 0}</span>
                            <span>交卷 {u.stats?.submissionsCount ?? 0}</span>
                            <span>错题 {u.stats?.mistakesCount ?? 0}</span>
                            {u.email && <span>邮箱 {u.email}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <button
                          type="button"
                          disabled={roleLocked || updatingUserId === u.id}
                          onClick={() => handleToggleRole(u)}
                          title={roleLocked ? '内置管理员与当前登录管理员角色受保护' : ''}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            u.role === 'admin'
                              ? 'border-outline-variant/40 bg-surface-container text-on-surface hover:bg-surface-container-high'
                              : 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/20'
                          }`}
                        >
                          {updatingUserId === u.id
                            ? '处理中…'
                            : u.role === 'admin'
                              ? '降为普通用户'
                              : '设为管理员'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setResetPwdTarget(u);
                            setResetPwdValue('');
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-outline-variant/40 bg-surface-container-low hover:bg-surface-container text-on-surface cursor-pointer transition-colors"
                        >
                          重置密码
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-label-sm text-on-surface-variant">暂无用户数据。</p>
            )}
          </section>
        )}

        {/* Footer System Build Bar */}
        <section className="bg-surface-container-lowest rounded-2xl border border-surface-container p-4 shadow-xs flex items-center justify-between flex-wrap gap-3 text-xs text-on-surface-variant">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-primary text-on-primary">{APP_VERSION}</span>
            <span>{APP_RELEASE_NAME} · {APP_BUILD_DATE} ({APP_CODENAME})</span>
          </div>
          <span className="font-mono text-[11px] text-secondary">RBAC 管理员鉴权已启用</span>
        </section>
      </div>

      {/* Admin Reset Password Dialog */}
      {resetPwdTarget && (
        <div
          className="fixed inset-0 z-[80] bg-on-background/50 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setResetPwdTarget(null); }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-reset-pwd-title"
            onSubmit={handleConfirmResetPassword}
            className="bg-surface-container-lowest text-on-surface rounded-2xl max-w-md w-full p-6 shadow-2xl border border-outline-variant/40 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0" aria-hidden="true">
                <span className="material-symbols-outlined text-[20px]">lock_reset</span>
              </div>
              <div>
                <h3 id="admin-reset-pwd-title" className="font-semibold text-base text-on-surface">重置账号密码</h3>
                <p className="text-xs text-on-surface-variant">目标账号：@{resetPwdTarget.username}</p>
              </div>
            </div>

            <div>
              <label htmlFor="admin-reset-pwd-input" className="block text-xs font-semibold text-on-surface mb-1">
                输入新密码（至少 6 位）
              </label>
              <input
                id="admin-reset-pwd-input"
                type="password"
                required
                minLength={6}
                value={resetPwdValue}
                onChange={(e) => setResetPwdValue(e.target.value)}
                placeholder="请输入新登录密码"
                className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-on-surface text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-container">
              <button
                type="button"
                onClick={() => setResetPwdTarget(null)}
                className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isResettingPwd}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isResettingPwd ? '正在提交…' : '确认重置密码'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

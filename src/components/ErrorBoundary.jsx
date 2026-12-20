import React from 'react';

const CHUNK_RELOAD_KEY = 'examcraft_chunk_reload_ts';

function isChunkLoadError(error) {
  const msg = String(error?.message || error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk \S+ failed|error loading dynamically imported module/i.test(msg);
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('ExamCraft UI ErrorBoundary caught error:', error, info);
    if (isChunkLoadError(error)) {
      try {
        const lastTs = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
        if (Date.now() - lastTs > 15000) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
          window.location.reload();
        }
      } catch {}
    }
  }

  render() {
    if (this.state.hasError) {
      const chunkFailed = isChunkLoadError(this.state.error);
      return (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="max-w-md w-full rounded-2xl border border-error/30 bg-surface-container-lowest p-6 shadow-lg space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-error/10 text-error">
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">error</span>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-headline-sm font-semibold text-on-surface">
                {chunkFailed ? '站点刚更新或网络波动' : '页面渲染遇到意外错误'}
              </h2>
              <p className="text-body-sm text-on-surface-variant leading-relaxed">
                {chunkFailed
                  ? '当前页面引用的前端分包暂时无法加载，请点击「刷新页面」同步最新版本。'
                  : (this.state.error?.message || '当前视图未能正常加载，可点击下方按钮恢复工作台。')}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  this.props.onResetHome?.();
                }}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold cursor-pointer transition-colors"
              >
                返回控制台
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer transition-colors"
              >
                刷新页面
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

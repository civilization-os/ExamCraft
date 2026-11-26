import React from 'react';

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
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="max-w-md w-full rounded-2xl border border-error/30 bg-surface-container-lowest p-6 shadow-lg space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-error/10 text-error">
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">error</span>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-headline-sm font-semibold text-on-surface">页面渲染遇到意外错误</h2>
              <p className="text-body-sm text-on-surface-variant leading-relaxed">
                {this.state.error?.message || '当前视图未能正常加载，可点击下方按钮恢复工作台。'}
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

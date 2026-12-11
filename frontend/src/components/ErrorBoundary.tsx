import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; onReset?: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || '画布渲染出现意外错误' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('CppFlow ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center cppflow-canvas-bg">
          <div className="glass-panel rounded-2xl p-6 max-w-md shadow-2xl">
            <div className="w-12 h-12 rounded-xl mx-auto mb-3 flex items-center justify-center" style={{ background: 'var(--manim-rose-soft)', color: 'var(--manim-rose)' }}>
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              画布渲染遇到异常
            </h3>
            <p className="text-xs font-mono-code mt-2 break-words" style={{ color: 'var(--text-secondary)' }}>
              {this.state.message}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onReset?.();
              }}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ background: 'var(--manim-blue)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>恢复画布</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

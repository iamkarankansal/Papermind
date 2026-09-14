import React, { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in component tree:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center p-4 text-ink">
          <div className="max-w-md w-full bg-surface border border-line rounded-2xl p-6 shadow-2xl text-center space-y-5">
            <div className="w-14 h-14 bg-danger-soft border border-red-500/20 text-danger rounded-2xl flex items-center justify-center mx-auto shadow-inner">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-bold text-ink tracking-tight">Something went wrong</h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                An unexpected error occurred in the application. You can try refreshing the page or returning home.
              </p>
            </div>

            {this.state.error?.message && (
              <div className="bg-surface-muted/80 border border-line rounded-xl p-3 text-left">
                <p className="text-xs font-mono text-danger/90 break-words line-clamp-3">
                  {this.state.error.message}
                </p>
              </div>
            )}

            <div className="flex gap-3 justify-center pt-2">
              <button
                onClick={this.handleReset}
                className="flex items-center gap-2 px-4 py-2.5 bg-brand hover:bg-brand-strong active:scale-95 text-ink-invert text-sm font-medium rounded-xl transition shadow-lg shadow-brand/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <RefreshCw className="w-4 h-4" />
                Reload Application
              </button>
              <button
                onClick={this.handleGoHome}
                className="flex items-center gap-2 px-4 py-2.5 bg-surface-muted hover:bg-surface-sunken active:scale-95 text-ink-soft hover:text-ink text-sm font-medium rounded-xl transition border border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Home className="w-4 h-4" />
                Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

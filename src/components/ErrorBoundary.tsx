import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected runtime error occurred in this workspace.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('LinguaMaster workspace error:', error, info.componentStack);
  }

  private handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="my-8 max-w-xl mx-auto p-6 rounded-2xl bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-900/70 shadow-sm space-y-4">
          <div className="flex items-center gap-3 text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h2 className="text-base font-semibold">Workspace Recovered Cleanly</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {this.state.errorMessage} Your saved offline vocabulary, flashcards, and progress remain intact.
          </p>
          <button
            type="button"
            onClick={this.handleRecover}
            className="px-4 py-2 rounded-xl bg-[#0F294A] hover:bg-[#173B69] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reload Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

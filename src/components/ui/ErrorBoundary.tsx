import { Component, type ErrorInfo, type ReactNode } from 'react';
import { formatAppError } from '../../core/errors/AppError';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  readonly fallbackTitle?: string;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatAppError(error),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[PlayCam ErrorBoundary]', error, errorInfo);
  }

  private readonly handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen bg-[#171715] text-[#F1EDE4] flex items-center justify-center px-6"
        >
          <div className="max-w-lg w-full playcam-glass rounded-[2px] p-8 border border-[rgba(241,237,228,0.12)]">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F1EDE4]">
              {this.props.fallbackTitle ?? 'Something went wrong'}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#A8A398]">
              {this.state.message || 'An unexpected runtime error interrupted this view.'}
            </p>
            <div className="mt-6 flex items-center gap-4">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2.5 min-h-[40px] rounded-[2px] bg-[#D8794D] text-[#171715] text-sm font-semibold hover:bg-[#E38C63] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Try again
              </button>
              <a
                href="/"
                className="text-sm text-[#A8A398] hover:text-[#F1EDE4] transition-colors underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Return home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

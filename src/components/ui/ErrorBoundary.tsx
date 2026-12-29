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
          className="min-h-screen bg-[#06070B] text-[#F4F6FA] flex items-center justify-center px-6"
        >
          <div className="max-w-lg w-full playcam-glass rounded-xl p-8">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F4F6FA]">
              {this.props.fallbackTitle ?? 'Something went wrong'}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#9BA5B7]">
              {this.state.message || 'An unexpected runtime error interrupted this view.'}
            </p>
            <div className="mt-6 flex items-center gap-4">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2.5 min-h-[40px] rounded-lg bg-[#22D3EE] text-[#06070B] text-sm font-semibold hover:bg-[#67E8F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Try again
              </button>
              <a
                href="/"
                className="text-sm text-[#9BA5B7] hover:text-[#F4F6FA] transition-colors underline underline-offset-4 whitespace-nowrap shrink-0"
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

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="min-h-[65vh] flex items-center justify-center bg-[#FCFAF6] px-5 py-24">
          <div className="max-w-md text-center space-y-4 border border-[#202D29]/12 bg-[#F2EEE5] p-6 sm:p-8">
            <p className="font-accent italic text-lg text-[#8C7046]">
              Page Refresh Needed
            </p>
            <h1 className="font-display text-2xl sm:text-3xl text-[#202D29]">
              Unable to Load This Section
            </h1>
            <p className="text-sm text-[#525852] leading-relaxed">
              A temporary connection interruption prevented this view from loading.
              Please reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}

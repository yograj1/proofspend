import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  title: string;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, title: '', message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let title = 'Something went wrong';
    let message =
      'ProofSpend encountered an unexpected error while loading your workspace. Reload the page to continue.';

    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
      };
      if (parsed && parsed.operationType) {
        title = 'Database access error';
        message =
          'Your account does not have permission to complete this operation or your session expired. Please sign in again.';
      }
    } catch {
      // Standard runtime error — keep safe user-facing message
    }

    return { hasError: true, title, message };
  }

  componentDidCatch(error: Error): void {
    // Log sanitized error message for diagnostics without leaking PII
    console.error('[ProofSpend ErrorBoundary]', error.name);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoLogin = () => {
    window.history.pushState({}, '', '/login');
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-gutter-xl">
          <div
            role="alert"
            className="max-w-[460px] w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-section flex flex-col gap-gutter-lg"
          >
            <div className="flex items-center gap-gutter-md">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-error-container text-light-error shrink-0">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  error_outline
                </span>
              </span>
              <div>
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  {this.state.title}
                </h1>
                <p className="text-body-sm text-light-on-surface-variant">ProofSpend recovery</p>
              </div>
            </div>

            <p className="text-body-md text-light-on-surface-variant">{this.state.message}</p>

            <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  refresh
                </span>
                Reload page
              </button>
              <button
                type="button"
                onClick={this.handleGoLogin}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-label text-label-lg transition-colors duration-state-change"
              >
                Return to sign in
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

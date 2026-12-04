import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, ExternalLink, Home, RefreshCw, X } from 'lucide-react';

interface ErrorScreenProps {
  title?: string;
  message: string;
  actionUrl?: string;
  actionLabel?: string;
  onDismiss?: () => void;
  onReload?: () => void;
  onGoHome?: () => void;
}

export function ErrorScreen({
  title = 'Ops! Ocorreu um erro',
  message,
  actionUrl,
  actionLabel = 'Abrir em nova aba',
  onDismiss,
  onReload,
  onGoHome,
}: ErrorScreenProps) {
  return (
    <div
      className="fixed inset-0 z-[90] bg-[#070709] text-zinc-100 flex flex-col items-center justify-center p-6"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="error-screen-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0D0E13] border border-red-900/60 p-6 sm:p-8 shadow-2xl text-center space-y-6">
        <div className="flex items-center justify-center gap-3">
          <img
            src="/assets/aistudio/gang_2_9d84c34e.jpg"
            alt="gang rec"
            referrerPolicy="no-referrer"
            className="h-10 w-10 rounded-xl object-cover bg-black border border-zinc-800"
          />
          <span className="font-display font-bold text-lg text-white">gang rec</span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-red-950/70 border border-red-800/70 flex items-center justify-center">
          <AlertTriangle className="w-7 h-7 text-red-400" />
        </div>

        <div className="space-y-2">
          <h1
            id="error-screen-title"
            className="text-xl font-display font-bold text-white"
          >
            {title}
          </h1>
          <p className="text-sm text-zinc-300 leading-relaxed break-words">
            {message}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          {actionUrl && (
            <a
              href={actionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{actionLabel}</span>
            </a>
          )}

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                actionUrl
                  ? 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  : 'bg-white text-black hover:bg-zinc-200'
              }`}
            >
              <X className="w-4 h-4" />
              <span>Entendi</span>
            </button>
          )}

          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-200 text-sm font-medium hover:bg-zinc-700 transition-colors"
            >
              <Home className="w-4 h-4" />
              <span>Voltar ao início</span>
            </button>
          )}

          {onReload && (
            <button
              type="button"
              onClick={onReload}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar página</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error?.message || 'Erro inesperado na interface do gang rec.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('gang rec boundary error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <ErrorScreen
          title="Erro inesperado no aplicativo"
          message={this.state.errorMessage}
          onReload={() => window.location.reload()}
          onGoHome={() => {
            this.setState({ hasError: false, errorMessage: '' });
            window.location.href = '/';
          }}
        />
      );
    }
    return this.props.children;
  }
}

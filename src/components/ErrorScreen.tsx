import { Component, type ErrorInfo, type ReactNode } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileQuestion,
  Home,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';

export type ErrorStatusCode = 404 | 403 | 500 | 'offline' | 'room' | 'generic';

interface ErrorScreenProps {
  statusCode?: ErrorStatusCode;
  title?: string;
  message: string;
  actionUrl?: string;
  actionLabel?: string;
  onDismiss?: () => void;
  onReload?: () => void;
  onGoHome?: () => void;
}

const STATUS_META: Record<
  ErrorStatusCode,
  { badge: string; borderCls: string; iconBgCls: string; defaultTitle: string }
> = {
  404: {
    badge: 'Erro 404',
    borderCls: 'border-zinc-700/80',
    iconBgCls: 'bg-zinc-900 border-zinc-700',
    defaultTitle: 'Página não encontrada',
  },
  403: {
    badge: 'Erro 403',
    borderCls: 'border-amber-900/60',
    iconBgCls: 'bg-amber-950/60 border-amber-800/60',
    defaultTitle: 'Acesso não permitido',
  },
  500: {
    badge: 'Erro 500',
    borderCls: 'border-red-900/60',
    iconBgCls: 'bg-red-950/70 border-red-800/70',
    defaultTitle: 'Erro inesperado no aplicativo',
  },
  offline: {
    badge: 'Sem conexão',
    borderCls: 'border-zinc-700/80',
    iconBgCls: 'bg-zinc-900 border-zinc-700',
    defaultTitle: 'Você está sem internet',
  },
  room: {
    badge: 'Aviso da sala',
    borderCls: 'border-red-900/60',
    iconBgCls: 'bg-red-950/70 border-red-800/70',
    defaultTitle: 'Não foi possível continuar na call',
  },
  generic: {
    badge: 'Erro',
    borderCls: 'border-red-900/60',
    iconBgCls: 'bg-red-950/70 border-red-800/70',
    defaultTitle: 'Ops! Ocorreu um erro',
  },
};

export function ErrorScreen({
  statusCode = 'generic',
  title,
  message,
  actionUrl,
  actionLabel = 'Abrir em nova aba',
  onDismiss,
  onReload,
  onGoHome,
}: ErrorScreenProps) {
  const meta = STATUS_META[statusCode] || STATUS_META.generic;
  const resolvedTitle = title || meta.defaultTitle;

  const renderIcon = () => {
    if (statusCode === 404) {
      return <FileQuestion className="w-7 h-7 text-zinc-200" aria-hidden="true" />;
    }
    if (statusCode === 403) {
      return <ShieldAlert className="w-7 h-7 text-amber-400" aria-hidden="true" />;
    }
    if (statusCode === 'offline') {
      return <WifiOff className="w-7 h-7 text-zinc-300" aria-hidden="true" />;
    }
    return <AlertTriangle className="w-7 h-7 text-red-400" aria-hidden="true" />;
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-[#070709] text-zinc-100 flex flex-col items-center justify-center p-6"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="error-screen-title"
    >
      <div
        className={`w-full max-w-md rounded-2xl bg-[#0D0E13] border ${meta.borderCls} p-6 sm:p-8 shadow-2xl text-center space-y-5`}
      >
        <div className="flex items-center justify-center gap-3">
          <img
            src="/assets/aistudio/cropped_circle_image__1__0b913316.png"
            alt="Logotipo do gang rec"
            width={40}
            height={40}
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-10 w-10 rounded-full object-cover shrink-0"
          />
          <span className="font-display font-bold text-lg text-white">gang rec</span>
        </div>

        <div className={`mx-auto w-14 h-14 rounded-2xl border flex items-center justify-center ${meta.iconBgCls}`}>
          {renderIcon()}
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            {meta.badge}
          </div>
          <h1
            id="error-screen-title"
            className="text-xl font-display font-bold text-white"
          >
            {resolvedTitle}
          </h1>
          <p className="text-sm text-zinc-300 leading-relaxed break-words">
            {message}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          {actionUrl && (/^https?:\/\//i.test(actionUrl) || actionUrl.startsWith('/')) && (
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
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                statusCode === 404 && !onDismiss
                  ? 'bg-white text-black hover:bg-zinc-200'
                  : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700 font-medium'
              }`}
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
          statusCode={500}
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

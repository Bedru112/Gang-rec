import { Check, Cloud, Loader2, LogOut, RefreshCw, X } from 'lucide-react';
import type { OAuthProvider, SavedAccountProfile } from '../types/room';
import type { OAuthSetupPrompt } from '../hooks/useAccountAuth';

interface AccountSyncSectionProps {
  account: SavedAccountProfile | null;
  syncing: boolean;
  connectingProvider: OAuthProvider | null;
  setupPrompt: OAuthSetupPrompt | null;
  onConnect: (provider: OAuthProvider) => void;
  onSyncNow: () => void;
  onLogout: () => void;
  onDismissSetupPrompt: () => void;
  compact?: boolean;
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
      />
    </svg>
  );
}

function DiscordIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#5865F2" aria-hidden="true">
      <path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.02.06.03.09.02 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z" />
    </svg>
  );
}

export function AccountSyncSection({
  account,
  syncing,
  connectingProvider,
  setupPrompt,
  onConnect,
  onSyncNow,
  onLogout,
  onDismissSetupPrompt,
  compact = false,
}: AccountSyncSectionProps) {
  const google = account?.providers.google;
  const discord = account?.providers.discord;

  return (
    <div
      className={`rounded-xl bg-[#070709] border border-zinc-800/80 ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-white">
            <Cloud className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span>Salvar conta (opcional)</span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
            {account
              ? 'Seu código fixo, nick, bio e amigos ficam salvos para usar em qualquer navegador.'
              : 'Não é obrigatório: conecte Google ou Discord só se quiser salvar sua conta e amigos.'}
          </p>
        </div>

        {account && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncing}
              className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors disabled:opacity-50"
              title="Sincronizar agora"
              aria-label="Sincronizar conta agora"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 transition-colors"
              title="Desconectar conta salva"
              aria-label="Desconectar conta salva"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {account && (google || discord) && (
        <div className="flex flex-wrap gap-2">
          {google && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-200">
              <GoogleIcon />
              <span className="truncate max-w-[140px]">{google.email || google.name}</span>
              <Check className="w-3 h-3 text-emerald-400 shrink-0" />
            </div>
          )}
          {discord && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-200">
              <DiscordIcon />
              <span className="truncate max-w-[140px]">{discord.name}</span>
              <Check className="w-3 h-3 text-emerald-400 shrink-0" />
            </div>
          )}
        </div>
      )}

      {(!google || !discord) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {!google && (
            <button
              type="button"
              onClick={() => onConnect('google')}
              disabled={connectingProvider !== null}
              className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-100 hover:bg-zinc-800 hover:border-zinc-700 transition-colors disabled:opacity-50"
            >
              {connectingProvider === 'google' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <GoogleIcon />
              )}
              <span>{account ? 'Vincular Google' : 'Entrar com Google'}</span>
            </button>
          )}
          {!discord && (
            <button
              type="button"
              onClick={() => onConnect('discord')}
              disabled={connectingProvider !== null}
              className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-100 hover:bg-zinc-800 hover:border-zinc-700 transition-colors disabled:opacity-50"
            >
              {connectingProvider === 'discord' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <DiscordIcon />
              )}
              <span>{account ? 'Vincular Discord' : 'Entrar com Discord'}</span>
            </button>
          )}
        </div>
      )}

      {setupPrompt && (
        <div className="rounded-lg bg-amber-950/30 border border-amber-500/30 p-2.5 text-[11px] text-amber-100 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold">
              Falta configurar as chaves OAuth do{' '}
              {setupPrompt.provider === 'google' ? 'Google' : 'Discord'} no servidor
            </span>
            <button
              type="button"
              onClick={onDismissSetupPrompt}
              className="text-amber-300 hover:text-white shrink-0"
              aria-label="Fechar aviso de configuração"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-amber-200/80 leading-relaxed">
            Adicione{' '}
            <code className="font-mono bg-black/40 px-1 rounded">
              {setupPrompt.provider === 'google'
                ? 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET'
                : 'DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET'}
            </code>{' '}
            nas variáveis de ambiente e registre a URL de callback:
          </p>
          <div className="font-mono text-[10px] bg-black/50 px-2 py-1 rounded break-all select-all text-zinc-200">
            {setupPrompt.redirectUri}
          </div>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Check, Cloud, Loader2, LogOut, RefreshCw, Trash2, X } from 'lucide-react';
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
  onDeleteAccount?: () => Promise<boolean>;
  onDismissSetupPrompt: () => void;
  compact?: boolean;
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
  onDeleteAccount,
  onDismissSetupPrompt,
  compact = false,
}: AccountSyncSectionProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const discord = account?.providers.discord;

  const handleConfirmDelete = async () => {
    if (!onDeleteAccount || deleting) return;
    setDeleting(true);
    try {
      const ok = await onDeleteAccount();
      if (ok) {
        setConfirmDelete(false);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className={`rounded-xl bg-[#070709] border ${
        account ? 'border-emerald-900/50' : 'border-zinc-800/80'
      } ${compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-white">
            {account ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span>Conta salva no Discord</span>
              </>
            ) : (
              <>
                <Cloud className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span>Salvar conta (opcional)</span>
              </>
            )}
          </div>
          <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
            {account
              ? 'Seu código fixo, nick, bio e amigos estão salvos para usar em qualquer navegador.'
              : 'Não é obrigatório: entre com o Discord só se quiser salvar sua conta e amigos.'}
          </p>
        </div>

        {account && (
          <button
            type="button"
            onClick={onSyncNow}
            disabled={syncing}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors disabled:opacity-50 shrink-0"
            title="Sincronizar agora"
            aria-label="Sincronizar conta agora"
          >
            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Sincronizar</span>
          </button>
        )}
      </div>

      {account ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-900/90 border border-zinc-800">
            <div className="flex items-center gap-2 min-w-0">
              {discord?.avatarUrl ? (
                <img
                  src={discord.avatarUrl}
                  alt={discord.name}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover shrink-0"
                />
              ) : (
                <DiscordIcon />
              )}
              <span className="text-xs font-medium text-zinc-100 truncate">
                {discord?.name || account.nick}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium shrink-0">
              <Check className="w-3.5 h-3.5" />
              Conectado
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair da conta</span>
            </button>

            {onDeleteAccount && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-950/30 border border-red-900/50 text-xs font-medium text-red-300 hover:text-red-200 hover:bg-red-950/60 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Apagar conta</span>
              </button>
            )}
          </div>

          {confirmDelete && onDeleteAccount && (
            <div className="rounded-lg bg-red-950/40 border border-red-900/60 p-2.5 space-y-2">
              <p className="text-[11px] text-red-200 leading-snug">
                Tem certeza? Isso apaga sua conta salva, código fixo e amigos do servidor permanentemente.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleConfirmDelete()}
                  disabled={deleting}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-600 text-white text-[11px] font-semibold hover:bg-red-500 transition-colors disabled:opacity-50"
                >
                  {deleting ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Trash2 className="w-3 h-3" />
                  )}
                  <span>Sim, apagar conta</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="px-2.5 py-1.5 rounded-md bg-zinc-800 text-zinc-200 text-[11px] hover:bg-zinc-700 transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onConnect('discord')}
          disabled={connectingProvider !== null}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-100 hover:bg-zinc-800 hover:border-zinc-700 transition-colors disabled:opacity-50"
        >
          {connectingProvider === 'discord' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <DiscordIcon />
          )}
          <span>Entrar com Discord</span>
        </button>
      )}

      {setupPrompt && !account && (
        <div className="rounded-lg bg-amber-950/30 border border-amber-500/30 p-2.5 text-[11px] text-amber-100 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold">
              Falta configurar as chaves OAuth do Discord no servidor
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
              DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET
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

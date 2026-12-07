import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Loader2,
  LogOut,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { OAuthSetupPrompt } from '../hooks/useAccountAuth';
import type { OAuthProvider, SavedAccountProfile } from '../types/room';
import { Avatar } from './Avatar';
import type { LegalTab } from './LegalModal';
import { OwnerName } from './OwnerName';

interface WelcomeAuthScreenProps {
  account: SavedAccountProfile | null;
  loading: boolean;
  connectingProvider: OAuthProvider | null;
  setupPrompt: OAuthSetupPrompt | null;
  invitedRoomCode: string | null;
  onConnectDiscord: () => void;
  onContinueWithAccount: () => void;
  onContinueGuest: () => void;
  onLogout: () => void;
  onDeleteAccount: () => Promise<boolean>;
  onDismissSetupPrompt: () => void;
  onOpenLegal: (tab: LegalTab) => void;
  onReopenCookieBanner: () => void;
}

function DiscordIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.02.06.03.09.02 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z" />
    </svg>
  );
}

export function WelcomeAuthScreen({
  account,
  loading,
  connectingProvider,
  setupPrompt,
  invitedRoomCode,
  onConnectDiscord,
  onContinueWithAccount,
  onContinueGuest,
  onLogout,
  onDeleteAccount,
  onDismissSetupPrompt,
  onOpenLegal,
  onReopenCookieBanner,
}: WelcomeAuthScreenProps) {
  const [mode, setMode] = useState<'create' | 'login'>('create');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const discord = account?.providers.discord;

  const handleConfirmDelete = async () => {
    if (deleting) return;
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

  const handleCreateClick = () => {
    if (!acceptedTerms) {
      setTermsError('Marque a caixinha concordando com os Termos, Privacidade e Cookies antes de criar sua conta.');
      return;
    }
    setTermsError(null);
    onConnectDiscord();
  };

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 bg-[#070709]">
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/cropped_circle_image__1__0b913316.png"
              alt="gang rec"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full object-cover shrink-0"
            />
            <span className="text-lg font-display font-bold tracking-tight text-white">
              gang rec
            </span>
          </div>

          {invitedRoomCode && (
            <div className="px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
              Convite para sala <span className="font-mono font-semibold text-white">{invitedRoomCode}</span>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          {loading ? (
            <div className="rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-8 text-center space-y-3 shadow-2xl">
              <Loader2 className="w-6 h-6 text-zinc-300 animate-spin mx-auto" />
              <p className="text-sm text-zinc-400">Verificando sua conta...</p>
            </div>
          ) : account ? (
            <div className="rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-6 sm:p-7 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Conta pronta no Discord
                </span>
                <span className="text-[11px] font-mono text-zinc-500">{account.userCode}</span>
              </div>

              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-display font-bold text-white">
                  Sua conta voltou!
                </h1>
                <p className="text-xs sm:text-sm text-zinc-400">
                  Seu perfil, código fixo e lista de amigos foram carregados pelo Discord.
                </p>
              </div>

              <div className="rounded-xl bg-[#070709] border border-zinc-800 p-4 flex items-center gap-3.5">
                <Avatar
                  src={account.avatar || discord?.avatarUrl || null}
                  nick={account.nick || discord?.name || 'GR'}
                  size="lg"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <OwnerName
                    nick={account.nick || discord?.name || 'Convidado'}
                    isAppOwner={account.isAppOwner}
                    className="text-base font-semibold text-white"
                  />
                  {account.bio && (
                    <p className="text-xs text-zinc-400 line-clamp-2">{account.bio}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 pt-0.5">
                    {discord && (
                      <span className="inline-flex items-center gap-1 text-zinc-300">
                        <DiscordIcon className="w-3.5 h-3.5 text-[#5865F2]" />
                        <span>{discord.name}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      <span>
                        {account.friendCodes.length}{' '}
                        {account.friendCodes.length === 1 ? 'amigo salvo' : 'amigos salvos'}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onContinueWithAccount}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition-colors"
                >
                  <span>
                    {invitedRoomCode
                      ? `Entrar com esta conta na sala ${invitedRoomCode}`
                      : 'Usar esta conta e entrar'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sair da conta</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-950/30 border border-red-900/50 text-xs font-medium text-red-300 hover:text-red-200 hover:bg-red-950/60 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Apagar conta</span>
                  </button>
                </div>

                {confirmDelete && (
                  <div className="rounded-xl bg-red-950/40 border border-red-900/60 p-3.5 space-y-2.5">
                    <p className="text-xs text-red-200 leading-relaxed">
                      Tem certeza que deseja apagar sua conta? Seu código fixo, perfil e amigos salvos serão removidos permanentemente.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleConfirmDelete()}
                        disabled={deleting}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-500 transition-colors disabled:opacity-50"
                      >
                        {deleting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>Confirmar exclusão</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        disabled={deleting}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 text-xs hover:bg-zinc-700 transition-colors"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-6 sm:p-7 space-y-5 shadow-2xl">
              <div className="space-y-1.5 text-center">
                <h1 className="text-xl sm:text-2xl font-display font-bold text-white">
                  Entre ou crie sua conta
                </h1>
                <p className="text-xs sm:text-sm text-zinc-400">
                  Use seu Discord para salvar seu código fixo, perfil, bio e amigos em qualquer dispositivo.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070709] border border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('create');
                    setTermsError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    mode === 'create'
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Criar conta</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setTermsError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Já tenho conta</span>
                </button>
              </div>

              {mode === 'create' ? (
                <div className="space-y-4">
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    A primeira conta do <strong className="text-zinc-200">gang rec</strong> criada com seu Discord fica salva permanentemente para você recuperar quando quiser.
                  </p>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#070709] border border-zinc-800/90 cursor-pointer select-none hover:border-zinc-700 transition-colors">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={acceptedTerms}
                      onClick={() => {
                        setAcceptedTerms((v) => !v);
                        setTermsError(null);
                      }}
                      className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                        acceptedTerms
                          ? 'bg-white border-white text-black'
                          : 'bg-zinc-900 border-zinc-600 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <span className="text-[11px] sm:text-xs text-zinc-300 leading-relaxed">
                      Li e concordo com os{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onOpenLegal('terms');
                        }}
                        className="underline underline-offset-2 text-white hover:text-zinc-300"
                      >
                        Termos de Uso
                      </button>
                      , a{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onOpenLegal('privacy');
                        }}
                        className="underline underline-offset-2 text-white hover:text-zinc-300"
                      >
                        Política de Privacidade (LGPD)
                      </button>{' '}
                      e a{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onOpenLegal('cookies');
                        }}
                        className="underline underline-offset-2 text-white hover:text-zinc-300"
                      >
                        Política de Cookies
                      </button>
                      .
                    </span>
                  </label>

                  {termsError && (
                    <p className="text-xs text-amber-300 leading-snug">{termsError}</p>
                  )}

                  <button
                    type="button"
                    onClick={handleCreateClick}
                    disabled={connectingProvider !== null}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl bg-[#5865F2] hover:bg-[#4752C4] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {connectingProvider === 'discord' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <DiscordIcon className="w-5 h-5" />
                    )}
                    <span>Criar conta com Discord</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl bg-[#070709] border border-zinc-800/80 p-3.5 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Entre com o mesmo Discord que você usou da primeira vez para puxar sua conta de volta (código fixo, foto, nick, bio e amigos).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onConnectDiscord}
                    disabled={connectingProvider !== null}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl bg-[#5865F2] hover:bg-[#4752C4] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {connectingProvider === 'discord' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <DiscordIcon className="w-5 h-5" />
                    )}
                    <span>Entrar com Discord</span>
                  </button>
                </div>
              )}

              {setupPrompt && (
                <div className="rounded-lg bg-amber-950/30 border border-amber-500/30 p-3 text-[11px] text-amber-100 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">
                      Falta configurar as chaves do Discord no servidor
                    </span>
                    <button
                      type="button"
                      onClick={onDismissSetupPrompt}
                      className="text-amber-300 hover:text-white shrink-0"
                      aria-label="Fechar aviso"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-amber-200/80 leading-relaxed">
                    Adicione <code className="font-mono bg-black/40 px-1 rounded">DISCORD_CLIENT_ID</code> e{' '}
                    <code className="font-mono bg-black/40 px-1 rounded">DISCORD_CLIENT_SECRET</code> e registre:
                  </p>
                  <div className="font-mono text-[10px] bg-black/50 px-2 py-1 rounded break-all select-all text-zinc-200">
                    {setupPrompt.redirectUri}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-zinc-800/80 text-center">
                <button
                  type="button"
                  onClick={onContinueGuest}
                  className="text-xs text-zinc-400 hover:text-white transition-colors"
                >
                  Continuar sem conta (modo visitante)
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-zinc-900 py-5 px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <span>gang rec by bedru</span>
          <nav aria-label="Links legais" className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-zinc-200 transition-colors"
            >
              Política de Privacidade
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-zinc-200 transition-colors"
            >
              Termos de Uso
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('cookies')}
              className="hover:text-zinc-200 transition-colors"
            >
              Política de Cookies
            </button>
            <button
              type="button"
              onClick={onReopenCookieBanner}
              className="hover:text-zinc-200 transition-colors"
            >
              Preferências de cookies
            </button>
          </nav>
        </div>
      </footer>
    </div>
  );
}

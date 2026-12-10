import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bug,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Ghost,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  MonitorUp,
  Palette,
  PhoneOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import type { JoinStatus } from '../hooks/useGangRoom';
import {
  QUICK_ACCOUNT_AVATAR,
  QUICK_ACCOUNT_NICK,
  type AppTheme,
  type LocalSavedAccountSlot,
  type NameEffect,
  type OAuthProvider,
  type PublicRoomItem,
  type SavedAccountProfile,
} from '../types/room';
import type { OAuthSetupPrompt } from '../hooks/useAccountAuth';
import type { FriendProfile, JoinSource, RoomSummary } from '../types/room';
import {
  BANNER_PRESETS,
  checkNickAvailability,
  extractRoomCode,
  generateRoomCode,
  getBannerStyle,
  NAME_COLOR_SWATCHES,
  resizeBannerToDataUrl,
  resizeImageToDataUrl,
  sanitizeHexColor,
  sanitizePublicNameColor,
} from '../utils/avatar';
import { AccountSyncSection } from './AccountSyncSection';
import { Avatar } from './Avatar';
import type { LegalTab } from './LegalModal';
import { OwnerName } from './OwnerName';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSwitcher } from './ThemeSwitcher';
import { TopLeftFriendBar } from './TopLeftFriendBar';

interface LobbyAccountAuthProps {
  account: SavedAccountProfile | null;
  activeSlot: LocalSavedAccountSlot | null;
  savedAccounts: LocalSavedAccountSlot[];
  maxSavedAccounts: number;
  syncing: boolean;
  connectingProvider: OAuthProvider | null;
  setupPrompt: OAuthSetupPrompt | null;
  connectWithProvider: (provider: OAuthProvider) => void;
  createLocalAccount: (
    nick: string
  ) => Promise<{ ok: boolean; error?: string; slot?: LocalSavedAccountSlot }>;
  switchAccount: (slotId: string) => Promise<boolean>;
  syncAccountNow: () => void;
  logoutAccount: (slotId?: string) => void;
  deleteSavedAccount: (slotId?: string) => Promise<boolean>;
  dismissSetupPrompt: () => void;
}

interface LobbyViewProps {
  userCode: string;
  nick: string;
  avatar: string | null;
  banner?: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  hasDiscord?: boolean;
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  invitedRoomCode: string | null;
  pendingRoomId: string | null;
  joinStatus: JoinStatus;
  joinDeclinedReason: string | null;
  friends: FriendProfile[];
  friendFeedback: { type: 'error' | 'success'; text: string } | null;
  publicRooms: PublicRoomItem[];
  nickError?: string | null;
  onClearNickError?: () => void;
  onRefreshPublicRooms: () => void;
  onUpdateProfile: (
    nick: string,
    avatar: string | null,
    bio?: string | null,
    banner?: string | null,
    nameColor?: string | null,
    nameEffect?: NameEffect | null
  ) => void;
  onToggleAppearOffline: (next: boolean) => void;
  onEnterRoom: (
    roomId: string,
    source?: JoinSource,
    options?: { isPublic?: boolean; roomTitle?: string | null }
  ) => void;
  onCancelPendingJoin: () => void;
  onClearInvite: () => void;
  onAddFriend: (code: string) => void;
  onRemoveFriend: (code: string) => void;
  onRequestFriendScreen: (friendCode: string) => void;
  screenRequestCooldowns?: Record<string, number>;
  onClearFriendFeedback: () => void;
  accountAuth: LobbyAccountAuthProps;
  isQuickAccount?: boolean;
  onExitQuickAccount?: () => void;
  onOpenWelcome?: () => void;
  onOpenLegal: (tab: LegalTab) => void;
  onReopenCookieBanner: () => void;
  onOpenThemesStore?: () => void;
  onOpenFeedback?: () => void;
  onOpenSettings?: () => void;
  onOpenDesktopDownload?: () => void;
  activeCallRoomId?: string | null;
  onReturnToCall?: () => void;
  onLeaveActiveCall?: () => void;
}

export function LobbyView({
  userCode,
  nick,
  avatar,
  banner = null,
  bio,
  appearOffline,
  isAppOwner,
  hasRedName = false,
  nameColor = null,
  nameEffect = 'none',
  nameTag = null,
  hasDiscord = false,
  theme,
  onChangeTheme,
  invitedRoomCode,
  pendingRoomId,
  joinStatus,
  joinDeclinedReason,
  friends,
  friendFeedback,
  publicRooms,
  nickError,
  onClearNickError,
  onRefreshPublicRooms,
  onUpdateProfile,
  onToggleAppearOffline,
  onEnterRoom,
  activeCallRoomId = null,
  onReturnToCall,
  onLeaveActiveCall,
  onCancelPendingJoin,
  onClearInvite,
  onAddFriend,
  onRemoveFriend,
  onRequestFriendScreen,
  screenRequestCooldowns,
  onClearFriendFeedback,
  accountAuth,
  isQuickAccount = false,
  onExitQuickAccount,
  onOpenWelcome,
  onOpenLegal,
  onReopenCookieBanner,
  onOpenThemesStore,
  onOpenFeedback,
  onOpenSettings,
  onOpenDesktopDownload,
}: LobbyViewProps) {
  const [roomInput, setRoomInput] = useState('');
  const [useGangPrefix, setUseGangPrefix] = useState(false);
  const [createAsPublic, setCreateAsPublic] = useState(false);
  const [publicRoomTitle, setPublicRoomTitle] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [liveNickError, setLiveNickError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [inviteSummary, setInviteSummary] = useState<RoomSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isQuickAccount) {
      setLiveNickError(null);
      return;
    }
    const trimmed = nick.trim();
    if (!trimmed || trimmed.toLowerCase() === 'convidado') {
      setLiveNickError(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const check = await checkNickAvailability(trimmed, userCode);
      if (!cancelled) {
        setLiveNickError(
          check.available ? null : check.error || 'Esse nome de usuário já está em uso.'
        );
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isQuickAccount, nick, userCode]);

  useEffect(() => {
    if (isQuickAccount) return;
    onRefreshPublicRooms();
  }, [isQuickAccount, onRefreshPublicRooms]);

  useEffect(() => {
    if (!invitedRoomCode) {
      setInviteSummary(null);
      return;
    }

    let cancelled = false;
    setLoadingSummary(true);
    fetch(`/api/rooms/${encodeURIComponent(invitedRoomCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RoomSummary | null) => {
        if (!cancelled && data) {
          setInviteSummary(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSummary(false);
      });

    return () => {
      cancelled = true;
    };
  }, [invitedRoomCode]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Escolha uma imagem PNG, JPG ou WebP.');
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await resizeImageToDataUrl(file, 112);
      onUpdateProfile(nick, dataUrl, bio, banner);
    } catch {
      setUploadError('Não foi possível processar a imagem.');
    }
    e.target.value = '';
  };

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Escolha uma imagem PNG, JPG ou WebP para o banner.');
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await resizeBannerToDataUrl(file, 720, 220);
      onUpdateProfile(nick, avatar, bio, dataUrl);
    } catch {
      setUploadError('Não foi possível processar o banner.');
    }
    e.target.value = '';
  };

  const handleCopyUserCode = async () => {
    try {
      await navigator.clipboard.writeText(userCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const ensureValidNick = async (): Promise<boolean> => {
    if (isQuickAccount) {
      setLiveNickError(null);
      setFormError(null);
      return true;
    }
    if (!nick.trim()) {
      setFormError('Digite seu nick antes de entrar na sala.');
      return false;
    }
    const check = await checkNickAvailability(nick, userCode);
    if (!check.available) {
      const msg = check.error || 'Esse nome de usuário já está em uso. Escolha outro.';
      setLiveNickError(msg);
      setFormError(msg);
      return false;
    }
    setLiveNickError(null);
    setFormError(null);
    return true;
  };

  const handleCreateRoom = async () => {
    if (!(await ensureValidNick())) return;
    const code = generateRoomCode();
    const allowPublic = !isQuickAccount && createAsPublic;
    onEnterRoom(code, 'link', {
      isPublic: allowPublic,
      roomTitle: allowPublic ? publicRoomTitle.trim() || null : null,
    });
  };

  const handleJoinPublicRoom = async (roomId: string) => {
    if (isQuickAccount) {
      setFormError('Conta rápida não tem acesso a servidores públicos.');
      return;
    }
    if (!(await ensureValidNick())) return;
    onEnterRoom(roomId, 'public');
  };

  const handleJoinInvited = async () => {
    if (!invitedRoomCode || !(await ensureValidNick())) return;
    onEnterRoom(invitedRoomCode, 'link');
  };

  const handleJoinByInput = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureValidNick())) return;
    const rawTrimmed = roomInput.trim();
    const looksLikeUrl =
      rawTrimmed.startsWith('http') ||
      rawTrimmed.includes('?sala=') ||
      rawTrimmed.includes('?room=') ||
      rawTrimmed.includes('/sala/');

    let extracted = extractRoomCode(rawTrimmed);
    if (useGangPrefix && !looksLikeUrl) {
      const cleanSuffix = extracted.replace(/^GANG-?/i, '');
      extracted = cleanSuffix ? `GANG-${cleanSuffix}` : '';
    }
    if (!extracted || extracted.length < 2) {
      setFormError('Cole um link de convite válido ou código da sala.');
      return;
    }
    onEnterRoom(extracted, 'link');
  };

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col">
      {/* Pending Approval / Declined Modal when trying to enter via Friends list */}
      {pendingRoomId && (joinStatus === 'pending' || joinStatus === 'declined') && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#101116] border border-zinc-800 p-6 text-center space-y-5 shadow-2xl">
            {joinStatus === 'pending' ? (
              <>
                <div className="mx-auto w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-white animate-spin" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-display font-semibold text-white">
                    Pedindo para entrar na sala{' '}
                    <span className="font-mono">{pendingRoomId}</span>
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Aguardando o anfitrião da call aceitar o seu pedido de entrada.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCancelPendingJoin}
                  className="px-5 py-2.5 rounded-xl bg-zinc-800 text-zinc-200 text-sm font-medium hover:bg-zinc-700 transition-colors"
                >
                  Cancelar pedido
                </button>
              </>
            ) : (
              <>
                <div className="mx-auto w-12 h-12 rounded-2xl bg-red-950/60 border border-red-900/60 flex items-center justify-center">
                  <ShieldAlert className="w-6 h-6 text-red-400" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-display font-semibold text-white">
                    Não foi possível entrar na sala
                  </h2>
                  <p className="text-sm text-zinc-400">
                    {joinDeclinedReason || 'O anfitrião recusou seu pedido.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCancelPendingJoin}
                  className="px-5 py-2.5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition-colors"
                >
                  Voltar
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Top Bar: Top-Left has logo + Add Friend by Code right at upper-left */}
      <header className="border-b border-zinc-800/80 bg-[#070709] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 min-w-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onClearInvite();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              title="Tela inicial do gang rec"
              aria-label="Ir para o topo da tela inicial do gang rec"
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
            >
              <img
                src="/assets/aistudio/cropped_circle_image__1__0b913316.png"
                alt="Logotipo do gang rec"
                width={36}
                height={36}
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full object-cover shrink-0"
              />
              <span className="text-lg font-display font-bold tracking-tight text-white">
                gang rec
              </span>
            </a>

            <TopLeftFriendBar
              userCode={userCode}
              friends={friends}
              friendFeedback={friendFeedback}
              activeRoomId={null}
              isQuickAccount={isQuickAccount}
              onAddFriend={onAddFriend}
              onRemoveFriend={onRemoveFriend}
              onInviteFriend={() => {}}
              onJoinFriendRoom={async (targetRoomId) => {
                if (isQuickAccount) {
                  setFormError('Conta rápida só entra em calls por link.');
                  return;
                }
                if (!(await ensureValidNick())) return;
                onEnterRoom(targetRoomId, 'friends');
              }}
              onRequestFriendScreen={onRequestFriendScreen}
              screenRequestCooldowns={screenRequestCooldowns}
              onClearFeedback={onClearFriendFeedback}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <ThemeSwitcher
              theme={theme}
              onChangeTheme={onChangeTheme}
              onOpenThemesStore={onOpenThemesStore}
              compact
            />
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                title="Configurações de desempenho, áudio, temas e App PC"
                aria-label="Configurações"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span>Configurações</span>
              </button>
            )}
            {onOpenDesktopDownload &&
              !(typeof window !== 'undefined' && window.gangRecDesktop?.isDesktop) && (
                <button
                  type="button"
                  onClick={onOpenDesktopDownload}
                  title="Baixar aplicativo oficial para PC (.exe)"
                  aria-label="Baixar App PC (.exe)"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-emerald-300 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">App PC (.exe)</span>
                </button>
              )}
            {onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                title="Reportar bug ou sugerir melhoria"
                aria-label="Reportar bug ou sugerir melhoria"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Bug className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="hidden lg:inline">Reportar</span>
              </button>
            )}
            {isQuickAccount && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-200 whitespace-nowrap shrink-0">
                <Ghost className="w-3.5 h-3.5 text-zinc-300" />
                <span>Conta rápida</span>
              </span>
            )}
            {(isQuickAccount ? onExitQuickAccount || onOpenWelcome : onOpenWelcome) && (
              <button
                type="button"
                onClick={isQuickAccount ? onExitQuickAccount || onOpenWelcome : onOpenWelcome}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                title={
                  isQuickAccount
                    ? 'Sair do modo conta rápida e voltar para a tela inicial'
                    : 'Voltar para a tela inicial da conta'
                }
              >
                {!isQuickAccount && accountAuth.account && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                )}
                <span>
                  {isQuickAccount
                    ? 'Sair do gang ghost'
                    : accountAuth.account
                      ? 'Minha conta'
                      : 'Tela inicial'}
                </span>
              </button>
            )}
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleCreateRoom}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {isQuickAccount ? 'Criar call' : 'Criar sala'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-6 py-8 md:py-12 space-y-10">
        {activeCallRoomId && (
          <section
            aria-label="Chamada em andamento"
            className="rounded-2xl bg-emerald-950/35 border border-emerald-500/40 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  Você está em uma call ativa na sala{' '}
                  <span className="font-mono text-emerald-300">{activeCallRoomId}</span>
                </p>
                <p className="text-xs text-zinc-300">
                  Seu áudio e compartilhamento continuam ativos em segundo plano.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {onReturnToCall && (
                <button
                  type="button"
                  onClick={onReturnToCall}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black text-xs sm:text-sm font-semibold hover:bg-zinc-200 transition-colors"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Voltar para a call</span>
                </button>
              )}
              {onLeaveActiveCall && (
                <button
                  type="button"
                  onClick={onLeaveActiveCall}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs sm:text-sm font-semibold hover:bg-red-500 transition-colors"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>Sair da call</span>
                </button>
              )}
            </div>
          </section>
        )}

        <section className="max-w-2xl space-y-3">
          <h1
            className="text-3xl sm:text-4xl md:text-5xl font-display font-bold tracking-tight text-white leading-[1.1]"
            style={{ textWrap: 'balance' }}
          >
            Compartilhe a tela do seu PC online com amigos.
          </h1>
          <p className="text-base text-zinc-400 leading-relaxed max-w-xl">
            Crie uma sala privada com controle de anfitrião, ligue sua câmera ou tela, adicione amigos pelo código fixo e converse no minichat da call.
          </p>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Profile + Unchangeable Code Underneath Name + Appear Offline */}
          <div className="lg:col-span-5 rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-display font-semibold text-white">
                    {isQuickAccount ? 'Conta rápida (gang ghost)' : 'Seu perfil'}
                  </h2>
                  <p className="text-sm text-zinc-400">
                    {isQuickAccount
                      ? 'Perfil travado: foto padrão da gang, sem bio e sem adicionar amigos.'
                      : 'Foto, nick, código fixo e visibilidade online.'}
                  </p>
                </div>
                {!isQuickAccount && nick.trim() && (
                  <OwnerName
                    nick={nick.trim()}
                    isAppOwner={isAppOwner}
                    hasRedName={hasRedName}
                    nameColor={nameColor}
                    nameEffect={nameEffect}
                    nameTag={nameTag}
                    hasDiscord={hasDiscord}
                    className="text-sm font-medium max-w-[190px]"
                  />
                )}
              </div>

              {isQuickAccount ? (
                <>
                  <div className="flex items-center gap-4">
                    <Avatar
                      src={QUICK_ACCOUNT_AVATAR}
                      nick={QUICK_ACCOUNT_NICK}
                      size="xl"
                    />
                    <div className="space-y-1.5 min-w-0">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] font-medium text-zinc-300">
                        <Lock className="w-3 h-3 text-zinc-400 shrink-0" />
                        <span>Foto padrão da gang</span>
                      </div>
                      <p className="text-xs text-zinc-500">
                        Não é possível alterar foto, nome ou bio na conta rápida.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <div className="block text-xs font-medium text-zinc-400 mb-1.5">
                        Seu nick
                      </div>
                      <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#070709] border border-zinc-800 text-sm text-white">
                        <span className="font-medium">{QUICK_ACCOUNT_NICK}</span>
                        <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      </div>
                    </div>

                    <div className="px-4 py-2.5 rounded-xl bg-[#070709] border border-zinc-800/80 text-xs text-zinc-500">
                      Sem bio disponível na conta rápida.
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#070709] border border-zinc-800/90 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Ghost className="w-4 h-4 text-zinc-300 mt-0.5 shrink-0" />
                      <div className="text-xs text-zinc-400 leading-relaxed">
                        Modo conta rápida ativo: você pode criar calls privadas e entrar por link, sem adicionar amigos e sem acesso a servidores públicos.
                      </div>
                    </div>
                    {(onExitQuickAccount || onOpenWelcome) && (
                      <button
                        type="button"
                        onClick={onExitQuickAccount || onOpenWelcome}
                        className="w-full py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white transition-colors"
                      >
                        Sair da conta rápida
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-2">
                    <div
                      className="relative h-20 rounded-xl border border-zinc-800/90 overflow-hidden"
                      style={getBannerStyle(banner)}
                    >
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                      <input
                        ref={bannerInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleBannerChange}
                        className="hidden"
                      />
                      <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => bannerInputRef.current?.click()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/75 border border-white/15 text-[11px] font-medium text-white hover:bg-black transition-colors"
                        >
                          <ImagePlus className="w-3 h-3" />
                          <span>{banner ? 'Trocar banner' : 'Banner de fundo'}</span>
                        </button>
                        {banner && (
                          <button
                            type="button"
                            onClick={() => onUpdateProfile(nick, avatar, bio, null)}
                            className="p-1 rounded-lg bg-black/75 border border-white/15 text-zinc-300 hover:text-red-300 transition-colors"
                            title="Remover banner"
                            aria-label="Remover banner"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {BANNER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onUpdateProfile(nick, avatar, bio, preset.id)}
                          className={`h-4 w-7 rounded border transition-transform ${
                            banner === preset.id
                              ? 'border-white scale-105 ring-1 ring-white/50'
                              : 'border-zinc-700 hover:scale-105'
                          }`}
                          style={{ background: preset.gradient }}
                          title={`Banner ${preset.label}`}
                          aria-label={`Banner ${preset.label}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-5">
                    <div className="relative shrink-0">
                      <Avatar src={avatar} nick={nick || 'GR'} size="xl" />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute -bottom-1 -right-1 p-2 rounded-full bg-white text-black hover:bg-zinc-200 transition-colors shadow-md"
                        title="Enviar foto de perfil"
                        aria-label="Enviar foto de perfil"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2 min-w-0">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3.5 py-2 rounded-xl bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 transition-colors whitespace-nowrap"
                        >
                          {avatar ? 'Trocar foto' : 'Escolher foto'}
                        </button>
                        {avatar && (
                          <button
                            type="button"
                            onClick={() => onUpdateProfile(nick, null, bio, banner)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-red-400 hover:bg-zinc-800/70 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remover
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500">
                        JPG, PNG ou WebP · ajustada automaticamente
                      </p>
                      {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label
                        htmlFor="lobby-nick"
                        className="block text-xs font-medium text-zinc-400 mb-1.5"
                      >
                        Seu nick
                      </label>
                      {(() => {
                        const resolvedHex =
                          (isAppOwner
                            ? sanitizeHexColor(nameColor)
                            : sanitizePublicNameColor(nameColor)) ??
                          (hasRedName ? '#f87171' : isAppOwner ? '#c084fc' : null);
                        const isRainbow = nameEffect === 'rainbow';
                        return (
                          <input
                            id="lobby-nick"
                            type="text"
                            value={nick}
                            onChange={(e) => {
                              setFormError(null);
                              setLiveNickError(null);
                              onClearNickError?.();
                              onUpdateProfile(e.target.value, avatar, bio, banner);
                            }}
                            maxLength={24}
                            placeholder="Digite seu nick"
                            className={`w-full px-4 py-3 rounded-xl bg-[#070709] border text-sm placeholder:text-zinc-600 focus:outline-none transition-colors ${
                              liveNickError || nickError
                                ? 'border-red-500/80 focus:border-red-400'
                                : 'border-zinc-800 focus:border-zinc-500'
                            } ${
                              isRainbow
                                ? 'gang-rainbow-name font-semibold'
                                : resolvedHex
                                  ? 'font-semibold'
                                  : 'text-white'
                            }`}
                            style={
                              !isRainbow && resolvedHex
                                ? {
                                    color: resolvedHex,
                                    textShadow:
                                      nameEffect === 'glow'
                                        ? `0 0 10px ${resolvedHex}`
                                        : undefined,
                                  }
                                : undefined
                            }
                          />
                        );
                      })()}
                      {(liveNickError || nickError) && (
                        <p className="mt-1.5 text-xs text-red-400 font-medium">
                          {liveNickError || nickError}
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="lobby-bio"
                          className="block text-xs font-medium text-zinc-400"
                        >
                          Sua bio (opcional)
                        </label>
                        <span className="text-[11px] font-mono text-zinc-600">
                          {(bio ?? '').length}/120
                        </span>
                      </div>
                      <textarea
                        id="lobby-bio"
                        value={bio ?? ''}
                        onChange={(e) => {
                          const next = e.target.value.slice(0, 120);
                          onUpdateProfile(nick, avatar, next || null, banner);
                        }}
                        maxLength={120}
                        rows={2}
                        placeholder="Conte algo sobre você ou o que joga..."
                        className="w-full px-4 py-2.5 rounded-xl bg-[#070709] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition-colors resize-none"
                      />
                    </div>

                    {(() => {
                      const activeHex = isAppOwner
                        ? sanitizeHexColor(nameColor)
                        : sanitizePublicNameColor(nameColor);
                      const activeEffect: NameEffect =
                        nameEffect === 'rainbow'
                          ? 'rainbow'
                          : nameEffect === 'glow'
                            ? 'glow'
                            : 'none';
                      const hasCustomStyle = Boolean(activeHex) || activeEffect !== 'none';
                      return (
                        <div className="rounded-xl bg-[#070709] border border-zinc-800/80 p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                              <Palette className="w-3.5 h-3.5 text-zinc-400" />
                              <span>{isAppOwner ? 'Cor do meu nome (livre)' : 'Cor do meu nome'}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {isAppOwner && (
                                <input
                                  type="color"
                                  value={activeHex ?? '#f87171'}
                                  onChange={(e) =>
                                    onUpdateProfile(
                                      nick,
                                      avatar,
                                      bio,
                                      banner,
                                      e.target.value.toLowerCase(),
                                      activeEffect
                                    )
                                  }
                                  aria-label="Escolher qualquer cor para o seu nome"
                                  className="w-7 h-5 rounded border border-zinc-700 bg-transparent cursor-pointer"
                                />
                              )}
                              {hasCustomStyle && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateProfile(nick, avatar, bio, banner, null, 'none')
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-medium text-zinc-300 hover:text-white transition-colors"
                                  title="Voltar para cor padrão"
                                >
                                  <RotateCcw className="w-2.5 h-2.5" />
                                  <span>Padrão</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {NAME_COLOR_SWATCHES.map((swatch) => {
                              const isSelected = activeHex === swatch;
                              return (
                                <button
                                  key={swatch}
                                  type="button"
                                  onClick={() =>
                                    onUpdateProfile(
                                      nick,
                                      avatar,
                                      bio,
                                      banner,
                                      swatch,
                                      activeEffect === 'rainbow' ? 'none' : activeEffect
                                    )
                                  }
                                  className={`w-5 h-5 rounded-md border transition-transform ${
                                    isSelected
                                      ? 'scale-110 border-white ring-2 ring-white/40'
                                      : 'border-zinc-700 hover:scale-105'
                                  }`}
                                  style={{ backgroundColor: swatch }}
                                  title={`Cor ${swatch}`}
                                  aria-label={`Cor ${swatch}`}
                                />
                              );
                            })}
                          </div>

                          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0D0E13] border border-zinc-800">
                            {(
                              [
                                { id: 'none', label: 'Sólido' },
                                { id: 'glow', label: 'Neon Glow' },
                                { id: 'rainbow', label: 'Arco-íris' },
                              ] as const
                            ).map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() =>
                                  onUpdateProfile(
                                    nick,
                                    avatar,
                                    bio,
                                    banner,
                                    activeHex,
                                    item.id
                                  )
                                }
                                className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors ${
                                  activeEffect === item.id
                                    ? 'bg-white text-black font-semibold'
                                    : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#070709] border border-zinc-800/80">
                      <div className="flex items-center gap-2 min-w-0">
                        <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] text-zinc-500">
                            Seu código de amigo (fixo)
                          </div>
                          <div className="text-sm font-mono font-semibold text-white tracking-wide select-all">
                            {userCode}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyUserCode}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 transition-colors whitespace-nowrap shrink-0"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleAppearOffline(!appearOffline)}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#070709] border border-zinc-800/80 hover:border-zinc-700 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {appearOffline ? (
                          <EyeOff className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                          <Eye className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white">
                            {appearOffline
                              ? 'Invisível (esconder que estou online)'
                              : 'Online visível para amigos'}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {appearOffline
                              ? 'Seus amigos veem você como Offline'
                              : 'Seus amigos veem quando você está online'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-medium px-2.5 py-1 rounded-lg shrink-0 ${
                          appearOffline
                            ? 'bg-zinc-800 text-zinc-200'
                            : 'bg-emerald-950/60 text-emerald-300'
                        }`}
                      >
                        {appearOffline ? 'Invisível' : 'Online'}
                      </span>
                    </button>

                    <AccountSyncSection
                      account={accountAuth.account}
                      activeSlot={accountAuth.activeSlot}
                      savedAccounts={accountAuth.savedAccounts}
                      maxSavedAccounts={accountAuth.maxSavedAccounts}
                      syncing={accountAuth.syncing}
                      connectingProvider={accountAuth.connectingProvider}
                      setupPrompt={accountAuth.setupPrompt}
                      onConnect={accountAuth.connectWithProvider}
                      onCreateLocalAccount={accountAuth.createLocalAccount}
                      onSwitchAccount={accountAuth.switchAccount}
                      onSyncNow={accountAuth.syncAccountNow}
                      onLogout={accountAuth.logoutAccount}
                      onDeleteAccount={accountAuth.deleteSavedAccount}
                      onDismissSetupPrompt={accountAuth.dismissSetupPrompt}
                    />
                  </div>
                </>
              )}
            </div>

            {formError && (
              <p className="text-xs text-red-400 font-medium">{formError}</p>
            )}
          </div>

          {/* Right Column: Room Actions + Public Rooms side-by-side with Profile */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            <div className="rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-6 sm:p-7 flex flex-col gap-5">
              {invitedRoomCode ? (
                <div className="flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <span className="text-xs font-medium text-zinc-400">
                          Convite de sala
                        </span>
                        <h2 className="text-2xl font-display font-bold text-white tracking-tight">
                          Sala <span className="font-mono">{invitedRoomCode}</span>
                        </h2>
                      </div>

                      <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src="/assets/aistudio/cropped_circle_image__1__0b913316.png"
                          alt="Logotipo do gang rec"
                          width={48}
                          height={48}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-full object-cover"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-sm text-zinc-400 py-3 border-y border-zinc-800/80">
                      <Users className="w-4 h-4 text-zinc-400 shrink-0" />
                      {loadingSummary ? (
                        <span>Verificando participantes na sala...</span>
                      ) : inviteSummary && inviteSummary.participantCount > 0 ? (
                        <span>
                          <strong className="text-white font-medium font-mono tabular-nums">
                            {inviteSummary.participantCount}
                            {inviteSummary.maxParticipants !== null
                              ? `/${inviteSummary.maxParticipants}`
                              : ''}
                          </strong>{' '}
                          {inviteSummary.participantCount === 1
                            ? 'pessoa conectada agora'
                            : 'pessoas conectadas agora'}
                          {inviteSummary.activeSharers > 0 &&
                            ` · ${inviteSummary.activeSharers} compartilhando tela`}
                        </span>
                      ) : (
                        <span>Sala aberta · seja o primeiro a entrar</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleJoinInvited}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition-colors"
                    >
                      <span>Entrar na sala {invitedRoomCode}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={onClearInvite}
                        className="text-xs text-zinc-400 hover:text-white transition-colors"
                      >
                        Entrar em outra sala ou criar nova
                      </button>
                      <button
                        type="button"
                        onClick={handleCreateRoom}
                        className="text-xs font-medium text-zinc-300 hover:text-white transition-colors"
                      >
                        Criar nova sala
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  {isQuickAccount ? (
                    <>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] font-medium text-zinc-300">
                            <Ghost className="w-3.5 h-3.5 text-zinc-300" />
                            <span>Conta rápida · gang ghost</span>
                          </div>
                          <h2 className="text-lg font-display font-semibold text-white">
                            Criar call privada ou entrar com link
                          </h2>
                          <p className="text-sm text-zinc-400 leading-relaxed">
                            Na conta rápida você pode abrir uma call privada e mandar o link, ou colar um link existente abaixo. Sem acesso a servidores públicos e sem adicionar amigos.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handleCreateRoom}
                          className="w-full flex items-center justify-between px-5 py-4 rounded-xl bg-white text-black hover:bg-zinc-200 transition-colors group"
                        >
                          <div className="flex items-center gap-3 text-left">
                            <MonitorUp className="w-5 h-5 shrink-0" />
                            <div>
                              <div className="text-sm font-semibold">Criar sala privada</div>
                              <div className="text-xs text-zinc-700">
                                Gera código e link de convite na hora
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-zinc-500">
                        <div className="h-px flex-1 bg-zinc-800/80" />
                        <span>ou entre direto com link ou código</span>
                        <div className="h-px flex-1 bg-zinc-800/80" />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="space-y-4">
                        <div className="space-y-1">
                          <h2 className="text-lg font-display font-semibold text-white">
                            Abrir ou entrar em uma sala
                          </h2>
                          <p className="text-sm text-zinc-400">
                            Escolha criar uma sala privada (só com link/código) ou pública (aberta para todos na lista ao lado/abaixo).
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070709] border border-zinc-800">
                          <button
                            type="button"
                            onClick={() => setCreateAsPublic(false)}
                            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                              !createAsPublic
                                ? 'bg-white text-black'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>Sala privada</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCreateAsPublic(true)}
                            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                              createAsPublic
                                ? 'bg-white text-black'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5 shrink-0" />
                            <span>Sala pública</span>
                          </button>
                        </div>

                        {createAsPublic && (
                          <div>
                            <label
                              htmlFor="public-room-title"
                              className="block text-xs font-medium text-zinc-400 mb-1.5"
                            >
                              Nome da sala pública (opcional)
                            </label>
                            <input
                              id="public-room-title"
                              type="text"
                              value={publicRoomTitle}
                              onChange={(e) => setPublicRoomTitle(e.target.value.slice(0, 40))}
                              maxLength={40}
                              placeholder="Ex: Resenha, Valorant, Assistindo filme..."
                              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070709] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition-colors"
                            />
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={handleCreateRoom}
                          className="w-full flex items-center justify-between px-5 py-4 rounded-xl bg-white text-black hover:bg-zinc-200 transition-colors group"
                        >
                          <div className="flex items-center gap-3 text-left">
                            {createAsPublic ? (
                              <Globe className="w-5 h-5 shrink-0" />
                            ) : (
                              <MonitorUp className="w-5 h-5 shrink-0" />
                            )}
                            <div>
                              <div className="text-sm font-semibold">
                                {createAsPublic ? 'Criar sala pública' : 'Criar sala privada'}
                              </div>
                              <div className="text-xs text-zinc-700">
                                {createAsPublic
                                  ? 'Aparece na lista de salas públicas para qualquer pessoa entrar'
                                  : 'Gera código e link de convite na hora'}
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-zinc-500">
                        <div className="h-px flex-1 bg-zinc-800/80" />
                        <span>ou entre direto com link ou código</span>
                        <div className="h-px flex-1 bg-zinc-800/80" />
                      </div>
                    </>
                  )}

                  <form onSubmit={handleJoinByInput} className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="room-link-input"
                        className="block text-xs font-medium text-zinc-400"
                      >
                        Link ou código da sala
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setUseGangPrefix((prev) => {
                            const next = !prev;
                            if (next) {
                              setRoomInput((curr) => curr.replace(/^\s*GANG-?/i, ''));
                            }
                            return next;
                          });
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                          useGangPrefix
                            ? 'bg-white text-black border-white'
                            : 'bg-[#070709] text-zinc-300 border-zinc-800 hover:border-zinc-600'
                        }`}
                        title="Deixar GANG- já preenchido antes do traço"
                      >
                        <span className="font-mono font-semibold">GANG-</span>
                        <span>{useGangPrefix ? 'ativado' : 'colocar antes'}</span>
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1 flex items-center rounded-xl bg-[#070709] border border-zinc-800 focus-within:border-zinc-500 transition-colors overflow-hidden">
                        {useGangPrefix ? (
                          <span className="pl-3.5 pr-2 py-3 text-sm font-mono font-semibold text-zinc-200 bg-zinc-900/80 border-r border-zinc-800 select-none shrink-0">
                            GANG-
                          </span>
                        ) : (
                          <Link2 className="w-4 h-4 text-zinc-500 ml-3.5 shrink-0 pointer-events-none" />
                        )}
                        <input
                          id="room-link-input"
                          type="text"
                          value={roomInput}
                          onChange={(e) => {
                            setFormError(null);
                            setRoomInput(e.target.value);
                          }}
                          placeholder={
                            useGangPrefix
                              ? 'Digite o código após o traço (ex: 4X9K)'
                              : 'Cole o link da sala ou código (ex: GANG-4X9K)'
                          }
                          className={`w-full px-3 py-3 bg-transparent text-sm text-white placeholder:text-zinc-600 focus:outline-none ${
                            useGangPrefix ? 'font-mono uppercase' : ''
                          }`}
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-5 py-3 rounded-xl bg-zinc-800 text-white text-sm font-semibold hover:bg-zinc-700 transition-colors whitespace-nowrap shrink-0"
                      >
                        Entrar na sala
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Public Rooms Directory right beside the profile */}
            <div className="flex-1 rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-6 sm:p-7 flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {isQuickAccount ? (
                      <Lock className="w-4 h-4 text-zinc-400 shrink-0" />
                    ) : (
                      <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <h2 className="text-lg font-display font-semibold text-white">
                      Salas públicas abertas
                    </h2>
                    {!isQuickAccount && (
                      <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-mono tabular-nums text-zinc-300">
                        {publicRooms.length}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    {isQuickAccount
                      ? 'Bloqueado na conta rápida (gang ghost). Use um link ou código de call.'
                      : 'Entre com um clique em qualquer sala pública ativa agora.'}
                  </p>
                </div>

                {!isQuickAccount && (
                  <button
                    type="button"
                    onClick={onRefreshPublicRooms}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Atualizar</span>
                  </button>
                )}
              </div>

              {isQuickAccount ? (
                <div className="flex-1 rounded-xl bg-[#070709] border border-zinc-800/80 p-6 flex flex-col items-center justify-center text-center space-y-1.5">
                  <p className="text-sm text-zinc-300 font-medium">
                    Sem acesso a servidores públicos no modo gang ghost.
                  </p>
                  <p className="text-xs text-zinc-500">
                    Cole o link de convite de uma call acima para entrar, ou saia da conta rápida para usar uma conta completa.
                  </p>
                </div>
              ) : publicRooms.length === 0 ? (
                <div className="flex-1 rounded-xl bg-[#070709] border border-zinc-800/80 p-6 flex flex-col items-center justify-center text-center space-y-1.5">
                  <p className="text-sm text-zinc-300 font-medium">
                    Nenhuma sala pública aberta no momento.
                  </p>
                  <p className="text-xs text-zinc-500">
                    Selecione <strong className="text-zinc-300">Sala pública</strong> acima para abrir a primeira e aparecer aqui.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {publicRooms.map((room) => {
                    const isFull =
                      room.maxParticipants !== null &&
                      room.participantCount >= room.maxParticipants;
                    return (
                      <div
                        key={room.roomId}
                        className="rounded-xl bg-[#070709] border border-zinc-800/90 p-4 flex flex-col justify-between gap-4 hover:border-zinc-700 transition-colors"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-white truncate">
                                {room.title}
                              </h3>
                              <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                                {room.roomId}
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] font-mono tabular-nums text-zinc-200 shrink-0">
                              <Users className="w-3 h-3 text-zinc-400" />
                              <span>
                                {room.participantCount}
                                {room.maxParticipants !== null ? `/${room.maxParticipants}` : ''}
                              </span>
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Avatar src={room.hostAvatar} nick={room.hostNick} size="xs" />
                              <OwnerName
                                nick={room.hostNick}
                                isAppOwner={room.hostIsAppOwner}
                                hasRedName={room.hostHasRedName}
                                nameColor={room.hostNameColor}
                                nameEffect={room.hostNameEffect}
                                nameTag={room.hostNameTag}
                                hasDiscord={room.hostHasDiscord}
                                className="text-xs text-zinc-300"
                              />
                            </div>
                            {room.activeSharers > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                <span>Ao vivo</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isFull}
                          onClick={() => handleJoinPublicRoom(room.roomId)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <span>{isFull ? 'Sala lotada' : 'Entrar na sala'}</span>
                          {!isFull && <ArrowRight className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* GANG Discord Server Promo Banner */}
        <section aria-label="Servidor GANG no Discord">
          <a
            href="https://discord.gg/R7zMxnQjb"
            target="_blank"
            rel="noopener noreferrer"
            className="group block rounded-2xl bg-black border border-zinc-800/90 hover:border-zinc-600 overflow-hidden transition-colors shadow-xl"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 items-center">
              <div className="md:col-span-7 bg-black gang-keep-black flex items-center justify-center p-4 sm:p-6">
                <img
                  src="/assets/gang_server_banner.png"
                  alt="Banner oficial do servidor GANG no Discord"
                  loading="lazy"
                  decoding="async"
                  className="w-full max-h-52 object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </div>
              <div className="md:col-span-5 p-6 sm:p-7 md:border-l border-t md:border-t-0 border-zinc-800/80 bg-[#0B0C10] flex flex-col justify-center gap-3.5 h-full">
                <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  Comunidade oficial
                </span>
                <div className="space-y-1.5">
                  <h2 className="text-xl sm:text-2xl font-display font-bold text-white tracking-tight">
                    Entre no servidor GANG
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                    Encontre a galera para jogar, abrir call, acompanhar novidades e conversar no nosso Discord.
                  </p>
                </div>
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5865F2] group-hover:bg-[#4752C4] text-white text-xs sm:text-sm font-semibold transition-colors">
                    <span>Entrar no Discord</span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </span>
                  <span className="text-xs font-mono text-zinc-400">
                    discord.gg/R7zMxnQjb
                  </span>
                </div>
              </div>
            </div>
          </a>
        </section>

        <section id="como-funciona" className="pt-4 border-t border-zinc-800/80">
          <div id="recursos" className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <div className="text-xs font-mono text-zinc-500">01</div>
              <h3 className="text-base font-display font-semibold text-white">
                Link direto ou controle de anfitrião
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Quem recebe o link ou código entra direto. Pela aba Amigos o anfitrião (coroa) aprova a entrada, define limite e muta microfones.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono text-zinc-500">02</div>
              <h3 className="text-base font-display font-semibold text-white">
                Tela, câmera, mic e fone
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Compartilhe a tela do seu PC com áudio, ligue sua câmera, mute seu microfone ou fone quando quiser e veja o que seus amigos estão jogando.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono text-zinc-500">03</div>
              <h3 className="text-base font-display font-semibold text-white">
                Minichat temporário da call
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Troque mensagens e links no minichat durante a chamada — todo o histórico é apagado automaticamente quando a call termina.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-900 py-6 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <span className="font-display font-medium text-zinc-300">
              gang rec by bedru
            </span>
            <span aria-hidden="true">·</span>
            <span>Desenvolvido por bedru · Compartilhamento de tela online</span>
          </div>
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
            {onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="hover:text-zinc-200 transition-colors"
              >
                Reportar bug / melhoria
              </button>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}

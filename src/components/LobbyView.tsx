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
  Hash,
  ImagePlus,
  LayoutGrid,
  Link2,
  Loader2,
  Lock,
  Menu,
  MonitorUp,
  Palette,
  PhoneOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  Trash2,
  User,
  Users,
  X,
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

type LobbySection = 'overview' | 'rooms' | 'profile';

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
  const [activeSection, setActiveSection] = useState<LobbySection>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [roomLinkInput, setRoomLinkInput] = useState('');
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

  const isDesktopApp =
    typeof window !== 'undefined' && Boolean(window.gangRecDesktop?.isDesktop);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen]);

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

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureValidNick())) return;
    const rawTrimmed = roomCodeInput.trim();
    if (!rawTrimmed) {
      setFormError('Digite o código da sala para entrar (ex: GANG-4X9K).');
      return;
    }

    const looksLikeUrl =
      /^https?:\/\//i.test(rawTrimmed) ||
      rawTrimmed.includes('?sala=') ||
      rawTrimmed.includes('?room=') ||
      rawTrimmed.includes('/sala/') ||
      rawTrimmed.includes('/room/');
    if (looksLikeUrl) {
      setFormError('Isso parece um link — cole links no campo "Entrar com link" ao lado.');
      return;
    }

    let extracted = extractRoomCode(rawTrimmed);
    if (useGangPrefix) {
      const cleanSuffix = extracted.replace(/^GANG-?/i, '');
      extracted = cleanSuffix ? `GANG-${cleanSuffix}` : '';
    }
    if (!extracted || extracted.length < 2) {
      setFormError('Código da sala inválido. Use letras ou números (ex: GANG-4X9K).');
      return;
    }
    onEnterRoom(extracted, 'link');
  };

  const handleJoinByLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureValidNick())) return;
    const rawTrimmed = roomLinkInput.trim();
    if (!rawTrimmed) {
      setFormError('Cole o link de convite da sala para entrar.');
      return;
    }

    const looksLikeUrl =
      /^https?:\/\//i.test(rawTrimmed) ||
      rawTrimmed.includes('?sala=') ||
      rawTrimmed.includes('?room=') ||
      rawTrimmed.includes('/sala/') ||
      rawTrimmed.includes('/room/') ||
      rawTrimmed.includes('.');
    if (!looksLikeUrl) {
      setFormError('Cole um link de convite válido ou use "Entrar com código".');
      return;
    }

    const extracted = extractRoomCode(rawTrimmed);
    if (!extracted || extracted.length < 2) {
      setFormError('Não foi possível ler a sala nesse link. Verifique o endereço.');
      return;
    }
    onEnterRoom(extracted, 'link');
  };

  const onlineFriendsCount = friends.filter((f) => f.online).length;

  const selectSection = (section: LobbySection) => {
    setActiveSection(section);
    setMobileSidebarOpen(false);
    if (section === 'rooms' && !isQuickAccount) {
      onRefreshPublicRooms();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex flex-col h-full justify-between p-4 gap-5 overflow-y-auto">
      <div className="space-y-5">
        {/* Brand + Mobile Close */}
        <div className="flex items-center justify-between gap-2 px-1">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onClearInvite();
              selectSection('overview');
            }}
            title="Voltar ao início do gang rec"
            className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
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
            <div className="min-w-0">
              <div className="text-base font-display font-bold tracking-tight text-white leading-none">
                gang rec
              </div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                Call &amp; Screen Share
              </div>
            </div>
          </a>

          {isDrawer && (
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              aria-label="Fechar menu lateral"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            void handleCreateRoom();
          }}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition-colors shadow-sm whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{isQuickAccount ? 'Criar call privada' : 'Criar nova sala'}</span>
        </button>

        {/* Workspace Navigation */}
        <div className="space-y-1.5">
          <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Navegação
          </div>
          <nav aria-label="Navegação principal" className="space-y-1">
            <button
              type="button"
              onClick={() => selectSection('overview')}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                activeSection === 'overview'
                  ? 'bg-zinc-900 text-white border border-zinc-800 font-semibold'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <LayoutGrid className="w-4 h-4 shrink-0" />
                <span>Visão geral</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => selectSection('rooms')}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                activeSection === 'rooms'
                  ? 'bg-zinc-900 text-white border border-zinc-800 font-semibold'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Globe className="w-4 h-4 shrink-0" />
                <span>Salas &amp; Entrar</span>
              </span>
              {!isQuickAccount && (
                <span className="px-1.5 py-0.5 rounded-md bg-zinc-800/90 text-[10px] font-mono tabular-nums text-zinc-300">
                  {publicRooms.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => selectSection('profile')}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                activeSection === 'profile'
                  ? 'bg-zinc-900 text-white border border-zinc-800 font-semibold'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                {isQuickAccount ? (
                  <Ghost className="w-4 h-4 shrink-0" />
                ) : (
                  <User className="w-4 h-4 shrink-0" />
                )}
                <span>{isQuickAccount ? 'Conta rápida' : 'Meu perfil'}</span>
              </span>
            </button>
          </nav>
        </div>

        {/* Themes Block */}
        <div className="space-y-2 pt-3 border-t border-zinc-800/80">
          <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Aparência
          </div>
          <ThemeSwitcher
            theme={theme}
            onChangeTheme={onChangeTheme}
            onOpenThemesStore={() => {
              setMobileSidebarOpen(false);
              onOpenThemesStore?.();
            }}
            layout="sidebar"
          />
        </div>

        {/* System & Tools Block */}
        <div className="space-y-1.5 pt-3 border-t border-zinc-800/80">
          <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Sistema
          </div>
          <div className="space-y-1">
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  onOpenSettings();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900/70 transition-colors whitespace-nowrap"
              >
                <Settings className="w-4 h-4 shrink-0 text-zinc-400" />
                <span>Configurações</span>
              </button>
            )}

            {onOpenDesktopDownload && !isDesktopApp && (
              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  onOpenDesktopDownload();
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-emerald-300 hover:text-white hover:bg-zinc-900/70 transition-colors whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Download className="w-4 h-4 shrink-0" />
                  <span>App PC (.exe)</span>
                </span>
                <span className="text-[10px] font-mono text-emerald-400/80">Win</span>
              </button>
            )}

            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  onOpenFeedback();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900/70 transition-colors whitespace-nowrap"
              >
                <Bug className="w-4 h-4 shrink-0 text-amber-400" />
                <span>Reportar bug</span>
              </button>
            )}

            {(isQuickAccount ? onExitQuickAccount || onOpenWelcome : onOpenWelcome) && (
              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  if (isQuickAccount) {
                    (onExitQuickAccount || onOpenWelcome)?.();
                  } else {
                    onOpenWelcome?.();
                  }
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900/70 transition-colors whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-2.5">
                  {!isQuickAccount && accountAuth.account ? (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 ml-1 mr-1" />
                  ) : (
                    <ArrowRight className="w-4 h-4 shrink-0 text-zinc-400" />
                  )}
                  <span>
                    {isQuickAccount
                      ? 'Sair do gang ghost'
                      : accountAuth.account
                        ? 'Minha conta'
                        : 'Tela inicial'}
                  </span>
                </span>
              </button>
            )}

            <div className="pt-1">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar Bottom Mini-Profile Card */}
      <div className="pt-3 border-t border-zinc-800/80">
        <div className="rounded-xl bg-[#0D0E13] border border-zinc-800/90 p-3 space-y-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              src={isQuickAccount ? QUICK_ACCOUNT_AVATAR : avatar}
              nick={isQuickAccount ? QUICK_ACCOUNT_NICK : nick || 'GR'}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate">
                <OwnerName
                  nick={isQuickAccount ? QUICK_ACCOUNT_NICK : nick.trim() || 'Sem nick'}
                  isAppOwner={!isQuickAccount && isAppOwner}
                  hasRedName={!isQuickAccount && hasRedName}
                  nameColor={!isQuickAccount ? nameColor : null}
                  nameEffect={!isQuickAccount ? nameEffect : 'none'}
                  nameTag={!isQuickAccount ? nameTag : null}
                  hasDiscord={!isQuickAccount && hasDiscord}
                  className="text-xs font-semibold text-white"
                />
              </div>
              <div className="text-[11px] font-mono text-zinc-500 truncate">
                {userCode}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyUserCode}
              className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white transition-colors shrink-0"
              title="Copiar seu código fixo"
              aria-label="Copiar seu código fixo"
            >
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {!isQuickAccount ? (
            <button
              type="button"
              onClick={() => onToggleAppearOffline(!appearOffline)}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#070709] border border-zinc-800/80 hover:border-zinc-700 text-[11px] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 text-zinc-300">
                {appearOffline ? (
                  <EyeOff className="w-3 h-3 text-amber-400 shrink-0" />
                ) : (
                  <Eye className="w-3 h-3 text-emerald-400 shrink-0" />
                )}
                <span>{appearOffline ? 'Invisível' : 'Online visível'}</span>
              </span>
              <span className="text-zinc-500">Trocar</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#070709] border border-zinc-800/80 text-[11px] text-zinc-400">
              <Ghost className="w-3 h-3 shrink-0" />
              <span>Modo rápido ativo</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const profileCard = (
    <div className="rounded-2xl bg-[#0D0E13] border border-zinc-800/90 overflow-hidden flex flex-col justify-between">
      {isQuickAccount ? (
        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-display font-semibold text-white">
                Conta rápida (gang ghost)
              </h2>
              <p className="text-sm text-zinc-400">
                Perfil travado: foto padrão da gang, sem bio e sem adicionar amigos.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <Avatar src={QUICK_ACCOUNT_AVATAR} nick={QUICK_ACCOUNT_NICK} size="xl" />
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
                Modo conta rápida ativo: você pode criar calls privadas e entrar por código ou link, sem adicionar amigos e sem acesso a servidores públicos.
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
        </div>
      ) : (
        <>
          {/* Full-bleed edge-to-edge Banner + Overlapping Avatar */}
          <div className="relative">
            <div
              className="relative h-28 w-full border-b border-zinc-800/80"
              style={getBannerStyle(banner)}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                onChange={handleBannerChange}
                className="hidden"
              />
              <div className="absolute top-3 right-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/75 border border-white/15 text-[11px] font-medium text-white hover:bg-black transition-colors whitespace-nowrap"
                >
                  <ImagePlus className="w-3 h-3" />
                  <span>{banner ? 'Trocar banner' : 'Banner'}</span>
                </button>
                {banner && (
                  <button
                    type="button"
                    onClick={() => onUpdateProfile(nick, avatar, bio, null)}
                    className="p-1.5 rounded-lg bg-black/75 border border-white/15 text-zinc-300 hover:text-red-300 transition-colors"
                    title="Remover banner"
                    aria-label="Remover banner"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="px-6 -mt-10 relative z-10 flex items-end justify-between gap-3">
              <div className="relative shrink-0 rounded-full ring-4 ring-[#0D0E13]">
                <Avatar src={avatar} nick={nick || 'GR'} size="xl" />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute -bottom-0.5 -right-0.5 p-2 rounded-full bg-white text-black hover:bg-zinc-200 transition-colors shadow-md"
                  title="Enviar foto de perfil"
                  aria-label="Enviar foto de perfil"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="pb-1 flex flex-wrap items-center justify-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 transition-colors whitespace-nowrap"
                >
                  {avatar ? 'Trocar foto' : 'Escolher foto'}
                </button>
                {avatar && (
                  <button
                    type="button"
                    onClick={() => onUpdateProfile(nick, null, bio, banner)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-zinc-800/80 transition-colors"
                    title="Remover foto"
                    aria-label="Remover foto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="p-6 pt-4 space-y-4">
            {/* Banner presets + preview */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
              <div className="min-w-0">
                <div className="text-xs text-zinc-500">Prévia do seu nome</div>
                {nick.trim() ? (
                  <OwnerName
                    nick={nick.trim()}
                    isAppOwner={isAppOwner}
                    hasRedName={hasRedName}
                    nameColor={nameColor}
                    nameEffect={nameEffect}
                    nameTag={nameTag}
                    hasDiscord={hasDiscord}
                    className="text-base font-semibold mt-0.5"
                  />
                ) : (
                  <span className="text-sm text-zinc-500">Sem nick</span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {BANNER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateProfile(nick, avatar, bio, preset.id)}
                    className={`h-4 w-6 rounded border transition-transform ${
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

            {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}

            {/* Nick & Bio */}
            <div className="space-y-3">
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
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-[#070709] border text-sm placeholder:text-zinc-600 focus:outline-none transition-colors ${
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
                  <span className="text-[11px] font-mono tabular-nums text-zinc-600">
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
                  className="w-full px-3.5 py-2 rounded-xl bg-[#070709] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition-colors resize-none"
                />
              </div>

              {/* Name Color Picker */}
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
                          className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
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

              {/* Fixed Code + Visibility + Account Sync */}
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
          </div>
        </>
      )}
    </div>
  );

  const roomsActionCard = (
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
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] font-medium text-zinc-300">
                  <Ghost className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Conta rápida · gang ghost</span>
                </div>
                <h2 className="text-lg font-display font-semibold text-white">
                  Criar call privada ou entrar na sala
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Abra uma call privada e mande o link ou código, ou entre em uma call existente usando uma das opções separadas abaixo.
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
          ) : (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-display font-semibold text-white">
                  Abrir ou entrar em uma sala
                </h2>
                <p className="text-sm text-zinc-400">
                  Crie uma sala privada ou pública, ou entre diretamente pelo código ou pelo link de convite.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070709] border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setCreateAsPublic(false)}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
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
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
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
          )}

          {/* Separated Join by Code & Join by Link */}
          <div className="pt-4 border-t border-zinc-800/80 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. Join with Code */}
              <form
                onSubmit={handleJoinByCode}
                className="rounded-xl bg-[#070709] border border-zinc-800/90 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="room-code-input"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-white"
                    >
                      <Hash className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span>Entrar com código</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setUseGangPrefix((prev) => {
                          const next = !prev;
                          if (next) {
                            setRoomCodeInput((curr) => curr.replace(/^\s*GANG-?/i, ''));
                          }
                          return next;
                        });
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        useGangPrefix
                          ? 'bg-white text-black border-white'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                      }`}
                      title="Deixar GANG- já preenchido antes do traço"
                    >
                      <span className="font-mono font-semibold">GANG-</span>
                      <span>{useGangPrefix ? 'ativo' : 'prefixo'}</span>
                    </button>
                  </div>

                  <div className="flex items-center rounded-xl bg-[#0D0E13] border border-zinc-800 focus-within:border-zinc-500 transition-colors overflow-hidden">
                    {useGangPrefix ? (
                      <span className="pl-3 pr-2 py-2.5 text-xs font-mono font-semibold text-zinc-200 bg-zinc-900 border-r border-zinc-800 select-none shrink-0">
                        GANG-
                      </span>
                    ) : (
                      <Hash className="w-3.5 h-3.5 text-zinc-500 ml-3 shrink-0 pointer-events-none" />
                    )}
                    <input
                      id="room-code-input"
                      type="text"
                      value={roomCodeInput}
                      onChange={(e) => {
                        setFormError(null);
                        setRoomCodeInput(e.target.value.toUpperCase());
                      }}
                      maxLength={24}
                      placeholder={useGangPrefix ? '4X9K' : 'Ex: GANG-4X9K'}
                      className="w-full px-2.5 py-2.5 bg-transparent text-xs sm:text-sm font-mono uppercase text-white placeholder:text-zinc-600 placeholder:normal-case placeholder:font-sans focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-800 text-white text-xs font-semibold hover:bg-zinc-700 transition-colors whitespace-nowrap"
                >
                  <span>Entrar com código</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </form>

              {/* 2. Join with Link */}
              <form
                onSubmit={handleJoinByLink}
                className="rounded-xl bg-[#070709] border border-zinc-800/90 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="room-link-input"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-white"
                    >
                      <Link2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span>Entrar com link</span>
                    </label>
                    <span className="text-[10px] text-zinc-500 whitespace-nowrap">
                      URL de convite
                    </span>
                  </div>

                  <div className="flex items-center rounded-xl bg-[#0D0E13] border border-zinc-800 focus-within:border-zinc-500 transition-colors overflow-hidden">
                    <Link2 className="w-3.5 h-3.5 text-zinc-500 ml-3 shrink-0 pointer-events-none" />
                    <input
                      id="room-link-input"
                      type="url"
                      value={roomLinkInput}
                      onChange={(e) => {
                        setFormError(null);
                        setRoomLinkInput(e.target.value);
                      }}
                      placeholder="Cole o link da sala aqui..."
                      className="w-full px-2.5 py-2.5 bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-800 text-white text-xs font-semibold hover:bg-zinc-700 transition-colors whitespace-nowrap"
                >
                  <span>Entrar com link</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </form>
            </div>

            {formError && (
              <div className="rounded-xl bg-red-950/50 border border-red-900/60 px-3.5 py-2.5 text-xs text-red-200 font-medium">
                {formError}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const publicRoomsCard = (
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
              ? 'Bloqueado na conta rápida (gang ghost). Entre por código ou link acima.'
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
            Use o código ou link de convite de uma call acima para entrar, ou saia da conta rápida para usar uma conta completa.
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
  );

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex">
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

      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Barra lateral de navegação"
        className="hidden lg:flex lg:flex-col lg:w-72 shrink-0 border-r border-zinc-800/80 bg-[#0A0B0F] sticky top-0 h-screen z-20"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu lateral"
        >
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full bg-[#0A0B0F] border-r border-zinc-800 shadow-2xl z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Fluid Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar */}
        <header className="h-16 border-b border-zinc-800/80 bg-[#070709] sticky top-0 z-30">
          <div className="h-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-[#0D0E13] border border-zinc-800 text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                aria-label="Abrir menu lateral"
              >
                <Menu className="w-4 h-4" />
              </button>

              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onClearInvite();
                  selectSection('overview');
                }}
                className="lg:hidden flex items-center gap-2 shrink-0"
                aria-label="gang rec"
              >
                <img
                  src="/assets/aistudio/cropped_circle_image__1__0b913316.png"
                  alt="Logotipo do gang rec"
                  width={30}
                  height={30}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full object-cover"
                />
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
                    setFormError('Conta rápida só entra em calls por código ou link.');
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

            <div className="flex items-center gap-2 shrink-0">
              {isQuickAccount && (
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0D0E13] border border-zinc-800 text-xs font-medium text-zinc-300 whitespace-nowrap">
                  <Ghost className="w-3.5 h-3.5" />
                  <span>gang ghost</span>
                </span>
              )}

              <button
                type="button"
                onClick={handleCreateRoom}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-7">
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black text-xs sm:text-sm font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>Voltar para a call</span>
                  </button>
                )}
                {onLeaveActiveCall && (
                  <button
                    type="button"
                    onClick={onLeaveActiveCall}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs sm:text-sm font-semibold hover:bg-red-500 transition-colors whitespace-nowrap"
                  >
                    <PhoneOff className="w-3.5 h-3.5" />
                    <span>Sair da call</span>
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Reconstructed Compact Workspace Header + Live Metrics */}
          <section className="rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <h1
                className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Compartilhe a tela do seu PC online com amigos.
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Crie salas privadas ou públicas, ligue câmera ou tela, adicione amigos pelo código fixo e converse no minichat da call.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
              <div className="rounded-xl bg-[#070709] border border-zinc-800/80 px-3.5 py-2.5">
                <div className="text-[11px] text-zinc-500 whitespace-nowrap">Salas públicas</div>
                <div className="text-lg font-mono font-bold tabular-nums text-white mt-0.5">
                  {isQuickAccount ? '—' : publicRooms.length}
                </div>
              </div>
              <div className="rounded-xl bg-[#070709] border border-zinc-800/80 px-3.5 py-2.5">
                <div className="text-[11px] text-zinc-500 whitespace-nowrap">Amigos online</div>
                <div className="text-lg font-mono font-bold tabular-nums text-white mt-0.5">
                  {isQuickAccount ? '—' : `${onlineFriendsCount}/${friends.length}`}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyUserCode}
                className="rounded-xl bg-[#070709] border border-zinc-800/80 hover:border-zinc-700 px-3.5 py-2.5 text-left transition-colors"
                title="Copiar seu código fixo"
              >
                <div className="text-[11px] text-zinc-500 flex items-center justify-between gap-1 whitespace-nowrap">
                  <span>Seu código</span>
                  {copiedCode ? (
                    <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 text-zinc-500 shrink-0" />
                  )}
                </div>
                <div className="text-xs sm:text-sm font-mono font-semibold text-white mt-1 truncate">
                  {userCode}
                </div>
              </button>
            </div>
          </section>

          {/* Main Workspace Views Controlled by Sidebar */}
          {activeSection === 'overview' && (
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-5">{profileCard}</div>
              <div className="xl:col-span-7 flex flex-col gap-6">
                {roomsActionCard}
                {publicRoomsCard}
              </div>
            </section>
          )}

          {activeSection === 'rooms' && (
            <section className="space-y-6">
              {roomsActionCard}
              {publicRoomsCard}
            </section>
          )}

          {activeSection === 'profile' && (
            <section className="max-w-2xl">{profileCard}</section>
          )}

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
                    className="w-full max-h-48 object-contain transition-transform duration-300 group-hover:scale-[1.02]"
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
                    <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5865F2] group-hover:bg-[#4752C4] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap">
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

        <footer className="border-t border-zinc-900 py-6 px-4 sm:px-6 lg:px-8">
          <div className="max-w-[1360px] mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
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
    </div>
  );
}

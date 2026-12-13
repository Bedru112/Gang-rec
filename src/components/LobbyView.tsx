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
  Inbox,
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
  isStylizedNameEffect,
  normalizeNameEffect,
  QUICK_ACCOUNT_AVATAR,
  QUICK_ACCOUNT_NICK,
  type AnyAppTheme,
  type BadgeId,
  type CustomThemeDefinition,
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
import { AppUpdateBanner } from './AppUpdateBanner';
import { Avatar } from './Avatar';
import { BadgeCollectionSection } from './BadgeCollectionSection';
import { LanguageSwitcher } from './LanguageSwitcher';
import type { LegalTab } from './LegalModal';
import { NameEffectPicker } from './NameEffectPicker';
import { getNameEffectClassName, OwnerName } from './OwnerName';
import { PromoBannerCarousel } from './PromoBannerCarousel';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSwitcher } from './ThemeSwitcher';
import { TopLeftFriendBar } from './TopLeftFriendBar';
import { useI18n } from '../i18n/LanguageContext';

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
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  onToggleEquipBadge?: (badgeId: BadgeId) => void;
  pendingUpdateBuildId?: string | null;
  onRestartToUpdate?: () => void;
  onHighlightChristmasEvent?: () => void;
  theme: AnyAppTheme;
  customThemes?: CustomThemeDefinition[];
  onChangeTheme: (theme: AnyAppTheme) => void;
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
  onOpenInbox?: () => void;
  inboxUnreadCount?: number;
  onOpenSettings?: () => void;
  onOpenDesktopDownload?: () => void;
  activeCallRoomId?: string | null;
  onReturnToCall?: () => void;
  onLeaveActiveCall?: () => void;
}

type LobbyTab = 'profile' | 'rooms';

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
  unlockedBadges = [],
  equippedBadges = [],
  onToggleEquipBadge,
  pendingUpdateBuildId = null,
  onRestartToUpdate,
  onHighlightChristmasEvent,
  theme,
  customThemes = [],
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
  onOpenInbox,
  inboxUnreadCount = 0,
  onOpenSettings,
  onOpenDesktopDownload,
}: LobbyViewProps) {
  const { t } = useI18n();
  // Profile must appear first on entry
  const [activeTab, setActiveTab] = useState<LobbyTab>('profile');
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
    if (!trimmed || trimmed.toLowerCase() === 'convidado' || trimmed.toLowerCase() === 'guest') {
      setLiveNickError(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const check = await checkNickAvailability(trimmed, userCode);
      if (!cancelled) {
        setLiveNickError(
          check.available ? null : check.error || t('lobby.nickInUse')
        );
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isQuickAccount, nick, t, userCode]);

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
      setUploadError(t('lobby.invalidImage'));
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await resizeImageToDataUrl(file, 112);
      onUpdateProfile(nick, dataUrl, bio, banner);
    } catch {
      setUploadError(t('lobby.failedImage'));
    }
    e.target.value = '';
  };

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError(t('lobby.invalidBanner'));
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await resizeBannerToDataUrl(file, 720, 220);
      onUpdateProfile(nick, avatar, bio, dataUrl);
    } catch {
      setUploadError(t('lobby.failedBanner'));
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
      setFormError(t('lobby.nickRequired'));
      return false;
    }
    const check = await checkNickAvailability(nick, userCode);
    if (!check.available) {
      const msg = check.error || t('lobby.nickInUseOther');
      setLiveNickError(msg);
      setFormError(msg);
      return false;
    }
    setLiveNickError(null);
    setFormError(null);
    return true;
  };

  const handleCreateRoom = async () => {
    if (!(await ensureValidNick())) {
      setActiveTab('profile');
      return;
    }
    const code = generateRoomCode();
    const allowPublic = !isQuickAccount && createAsPublic;
    onEnterRoom(code, 'link', {
      isPublic: allowPublic,
      roomTitle: allowPublic ? publicRoomTitle.trim() || null : null,
    });
  };

  const handleJoinPublicRoom = async (roomId: string) => {
    if (isQuickAccount) {
      setFormError(t('lobby.publicGhostError'));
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
      setFormError(t('lobby.codeRequired'));
      return;
    }

    const looksLikeUrl =
      /^https?:\/\//i.test(rawTrimmed) ||
      rawTrimmed.includes('?sala=') ||
      rawTrimmed.includes('?room=') ||
      rawTrimmed.includes('/sala/') ||
      rawTrimmed.includes('/room/');
    if (looksLikeUrl) {
      setFormError(t('lobby.linkMustUseLinkField'));
      return;
    }

    let extracted = extractRoomCode(rawTrimmed);
    if (useGangPrefix) {
      const cleanSuffix = extracted.replace(/^GANG-?/i, '');
      extracted = cleanSuffix ? `GANG-${cleanSuffix}` : '';
    }
    if (!extracted || extracted.length < 2) {
      setFormError(t('lobby.invalidCode'));
      return;
    }
    onEnterRoom(extracted, 'link');
  };

  const handleJoinByLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureValidNick())) return;
    const rawTrimmed = roomLinkInput.trim();
    if (!rawTrimmed) {
      setFormError(t('lobby.linkRequired'));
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
      setFormError(t('lobby.mustUseCodeField'));
      return;
    }

    const extracted = extractRoomCode(rawTrimmed);
    if (!extracted || extracted.length < 2) {
      setFormError(t('lobby.linkUnreadable'));
      return;
    }
    onEnterRoom(extracted, 'link');
  };

  const selectTab = (tab: LobbyTab) => {
    setActiveTab(tab);
    setMobileSidebarOpen(false);
    if (tab === 'rooms' && !isQuickAccount) {
      onRefreshPublicRooms();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const needsNickSetup = !isQuickAccount && (!nick.trim() || Boolean(liveNickError || nickError));

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex flex-col h-full">
      {/* Clean Brand Header aligned with main top bar (h-14) */}
      <div className="h-14 shrink-0 px-4 border-b border-zinc-800/80 flex items-center justify-between gap-2">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onClearInvite();
            selectTab('profile');
          }}
          className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
        >
          <img
            src="/assets/aistudio/REC_preview_rev_1_6d6be4fe.png"
            alt="gang rec logo"
            width={28}
            height={28}
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-md object-cover shrink-0"
          />
          <span className="text-sm font-display font-bold tracking-tight text-white">
            gang rec
          </span>
        </a>

        {isDrawer && (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 flex flex-col justify-between p-4 gap-5 overflow-y-auto">
        <div className="space-y-5">
          {/* Primary Action */}
          <button
            type="button"
            onClick={() => {
              setMobileSidebarOpen(false);
              void handleCreateRoom();
            }}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-md bg-white text-black text-xs sm:text-sm font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{isQuickAccount ? t('lobby.createCall') : t('lobby.createRoom')}</span>
          </button>

          {/* Clean 2-Tab Navigation — Profile FIRST */}
          <nav aria-label={t('lobby.navAria')} className="space-y-1.5">
          <button
            type="button"
            onClick={() => selectTab('profile')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'profile'
                ? 'bg-zinc-900 text-white border border-zinc-800 font-semibold'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900/50 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              {isQuickAccount ? (
                <Ghost className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <User className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isQuickAccount ? t('lobby.navQuickAccount') : t('lobby.navProfile')}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('rooms')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'rooms'
                ? 'bg-zinc-900 text-white border border-zinc-800 font-semibold'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900/50 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>{t('lobby.navRooms')}</span>
            </span>
            {!isQuickAccount && publicRooms.length > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                {publicRooms.length}
              </span>
            )}
          </button>
        </nav>

        {/* Theme Switcher — HIDDEN in Ghost / Quick Account */}
        {!isQuickAccount && (
          <div className="pt-4 border-t border-zinc-800/80">
            <ThemeSwitcher
              theme={theme}
              customThemes={customThemes}
              onChangeTheme={onChangeTheme}
              onOpenThemesStore={() => {
                setMobileSidebarOpen(false);
                onOpenThemesStore?.();
              }}
              layout="sidebar"
            />
          </div>
        )}

        {/* Clean System Links */}
        <div className="space-y-1.5 pt-4 border-t border-zinc-800/80">
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                onOpenSettings();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-900/60 transition-colors whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>{t('common.settings')}</span>
            </button>
          )}

          {onOpenDesktopDownload && !isDesktopApp && (
            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                onOpenDesktopDownload();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-emerald-300 hover:text-white hover:bg-zinc-900/60 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{t('lobby.appPc')}</span>
            </button>
          )}

          {onOpenInbox && (
            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                onOpenInbox();
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900/60 transition-colors whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Inbox className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{t('lobby.inboxShort')}</span>
              </span>
              {inboxUnreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-black text-[10px] font-mono font-bold leading-none shrink-0">
                  {inboxUnreadCount > 9 ? '9+' : inboxUnreadCount}
                </span>
              )}
            </button>
          )}

          {onOpenFeedback && (
            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                onOpenFeedback();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-900/60 transition-colors whitespace-nowrap"
            >
              <Bug className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span>{t('lobby.reportShort')}</span>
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
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-900/60 transition-colors whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isQuickAccount
                  ? t('lobby.exitGhost')
                  : accountAuth.account
                    ? t('lobby.myAccount')
                    : t('lobby.welcomeScreen')}
              </span>
            </button>
          )}

          <div className="pt-2">
            <LanguageSwitcher fullWidth />
          </div>

          <div className="pt-1">
            <PWAInstallButton />
          </div>
        </div>
        </div>

        {/* Simple Clickable Bottom Profile Row */}
        <div className="pt-3 border-t border-zinc-800/80">
          <button
            type="button"
            onClick={() => selectTab('profile')}
            className="w-full flex items-center gap-2.5 p-2 rounded-md hover:bg-zinc-900/70 transition-colors text-left"
            title={t('lobby.openProfileTitle')}
          >
            <Avatar
              src={isQuickAccount ? QUICK_ACCOUNT_AVATAR : avatar}
              nick={isQuickAccount ? QUICK_ACCOUNT_NICK : nick || 'GR'}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate">
                <OwnerName
                  nick={isQuickAccount ? QUICK_ACCOUNT_NICK : nick.trim() || t('lobby.noNick')}
                  isAppOwner={!isQuickAccount && isAppOwner}
                  hasRedName={!isQuickAccount && hasRedName}
                  nameColor={!isQuickAccount ? nameColor : null}
                  nameEffect={!isQuickAccount ? nameEffect : 'none'}
                  nameTag={!isQuickAccount ? nameTag : null}
                  hasDiscord={!isQuickAccount && hasDiscord}
                  equippedBadges={!isQuickAccount ? equippedBadges : []}
                  className="text-xs font-semibold text-white"
                />
              </div>
              <div className="text-[11px] font-mono text-zinc-500 truncate">
                {userCode}
              </div>
            </div>
          </button>
        </div>
      </div>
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
          <div className="w-full max-w-md rounded-lg bg-[#0D0E13] border border-zinc-800 p-5 text-center space-y-4 shadow-xl">
            {joinStatus === 'pending' ? (
              <>
                <div className="mx-auto w-10 h-10 rounded-md bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 text-white animate-spin" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-display font-semibold text-white">
                    {t('lobby.pendingJoinTitle')}{' '}
                    <span className="font-mono">{pendingRoomId}</span>
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {t('lobby.pendingJoinDesc')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCancelPendingJoin}
                  className="px-4 py-2 rounded-md bg-zinc-800 text-zinc-200 text-xs font-medium hover:bg-zinc-700 transition-colors"
                >
                  {t('lobby.cancelRequest')}
                </button>
              </>
            ) : (
              <>
                <div className="mx-auto w-10 h-10 rounded-md bg-red-950/60 border border-red-900/60 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5 text-red-400" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-display font-semibold text-white">
                    {t('lobby.declinedTitle')}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {joinDeclinedReason || t('lobby.declinedDefault')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCancelPendingJoin}
                  className="px-4 py-2 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
                >
                  {t('common.back')}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside
        aria-label={t('lobby.sidebarAria')}
        className="hidden lg:flex lg:flex-col lg:w-60 shrink-0 border-r border-zinc-800/80 bg-[#0A0B0F] sticky top-0 h-screen z-20"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label={t('lobby.mobileMenuAria')}
        >
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative w-60 max-w-[85vw] h-full bg-[#0A0B0F] border-r border-zinc-800 shadow-xl z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar aligned with sidebar brand bar */}
        <header className="h-14 border-b border-zinc-800/80 bg-[#070709] sticky top-0 z-30">
          <div className="h-full max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden p-1.5 rounded-md bg-[#0D0E13] border border-zinc-800 text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                aria-label={t('lobby.openMenuAria')}
              >
                <Menu className="w-4 h-4" />
              </button>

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
                    setFormError(t('lobby.friendsGhostError'));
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
              <button
                type="button"
                onClick={handleCopyUserCode}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0D0E13] border border-zinc-800 text-xs font-mono text-zinc-300 hover:text-white transition-colors whitespace-nowrap"
                title={t('lobby.copyCodeTitle')}
              >
                <span>{userCode}</span>
                {copiedCode ? (
                  <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-3 h-3 text-zinc-500 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={handleCreateRoom}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('lobby.createMobile')}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
          {pendingUpdateBuildId && onRestartToUpdate && (
            <AppUpdateBanner
              visible
              onRestartToUpdate={onRestartToUpdate}
            />
          )}

          <PromoBannerCarousel
            isChristmasActive={theme === 'christmas'}
            onHighlightChristmasEvent={onHighlightChristmasEvent}
          />
          {activeCallRoomId && (
            <section
              aria-label={t('lobby.ongoingCallAria')}
              className="rounded-lg bg-[#0D0E13] border border-zinc-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-red-400 shrink-0">
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  <span>REC</span>
                </span>
                <p className="text-xs sm:text-sm font-medium text-white truncate">
                  {t('lobby.inCallInRoom')} <span className="font-mono text-zinc-300">{activeCallRoomId}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onReturnToCall && (
                  <button
                    type="button"
                    onClick={onReturnToCall}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                  >
                    <span>{t('common.back')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {onLeaveActiveCall && (
                  <button
                    type="button"
                    onClick={onLeaveActiveCall}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-500 transition-colors whitespace-nowrap"
                  >
                    <PhoneOff className="w-3.5 h-3.5" />
                    <span>{t('lobby.leave')}</span>
                  </button>
                )}
              </div>
            </section>
          )}

          {invitedRoomCode && activeTab === 'profile' && (
            <section className="rounded-lg bg-[#0D0E13] border border-zinc-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-zinc-300">
                {t('lobby.inviteBanner')}{' '}
                <strong className="font-mono text-white">{invitedRoomCode}</strong>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleJoinInvited}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                >
                  <span>{t('lobby.joinNow')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClearInvite}
                  className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  aria-label={t('common.close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </section>
          )}

          {activeTab === 'profile' ? (
            /* Profile FIRST: Clean, Focused Identity + Account View */
            <div className="max-w-4xl space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-zinc-800/80">
                <div>
                  <h1 className="text-xl sm:text-2xl font-display font-semibold tracking-tight text-white">
                    {isQuickAccount ? t('lobby.ghostTitle') : t('lobby.profileTitle')}
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                    {isQuickAccount
                      ? t('lobby.ghostDesc')
                      : t('lobby.profileDesc')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => selectTab('rooms')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t('lobby.goToRooms')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {isQuickAccount ? (
                <div className="rounded-lg bg-[#0D0E13] border border-zinc-800 p-5 space-y-4 max-w-xl">
                  <div className="flex items-center gap-3.5">
                    <Avatar src={QUICK_ACCOUNT_AVATAR} nick={QUICK_ACCOUNT_NICK} size="xl" />
                    <div className="space-y-1">
                      <div className="text-base font-semibold text-white">
                        {QUICK_ACCOUNT_NICK}
                      </div>
                      <p className="text-xs text-zinc-500">
                        {t('lobby.ghostLocked')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md bg-[#070709] border border-zinc-800">
                    <div>
                      <div className="text-[11px] text-zinc-500">{t('lobby.sessionCode')}</div>
                      <div className="text-sm font-mono font-semibold text-white">
                        {userCode}
                      </div>
                    </div>
                    <Lock className="w-4 h-4 text-zinc-500 shrink-0" />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => selectTab('rooms')}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-3.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                    >
                      <span>{t('lobby.openOrJoinCall')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    {(onExitQuickAccount || onOpenWelcome) && (
                      <button
                        type="button"
                        onClick={onExitQuickAccount || onOpenWelcome}
                        className="py-2 px-3.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                      >
                        {t('lobby.exitQuickAccount')}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Left: Identity Editor */}
                  <div className="lg:col-span-7 rounded-lg bg-[#0D0E13] border border-zinc-800 overflow-hidden">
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
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-black/80 border border-white/15 text-[11px] font-medium text-white hover:bg-black transition-colors whitespace-nowrap"
                          >
                            <ImagePlus className="w-3 h-3" />
                            <span>{banner ? t('lobby.changeBanner') : t('lobby.addBanner')}</span>
                          </button>
                          {banner && (
                            <button
                              type="button"
                              onClick={() => onUpdateProfile(nick, avatar, bio, null)}
                              className="p-1.5 rounded-md bg-black/80 border border-white/15 text-zinc-300 hover:text-red-300 transition-colors"
                              title={t('lobby.removeBanner')}
                              aria-label={t('lobby.removeBanner')}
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
                            title={t('lobby.uploadPhotoTitle')}
                            aria-label={t('lobby.uploadPhotoTitle')}
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="pb-1 flex items-center gap-2">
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
                            className="px-3 py-1.5 rounded-md bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 transition-colors whitespace-nowrap"
                          >
                            {avatar ? t('lobby.changePhoto') : t('lobby.choosePhoto')}
                          </button>
                          {avatar && (
                            <button
                              type="button"
                              onClick={() => onUpdateProfile(nick, null, bio, banner)}
                              className="p-1.5 rounded-md text-zinc-400 hover:text-red-400 hover:bg-zinc-800/80 transition-colors"
                              title={t('lobby.removePhoto')}
                              aria-label={t('lobby.removePhoto')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="p-6 pt-4 space-y-4">
                      {/* Banner presets + Name preview */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
                        <div className="min-w-0">
                          {nick.trim() ? (
                            <OwnerName
                              nick={nick.trim()}
                              isAppOwner={isAppOwner}
                              hasRedName={hasRedName}
                              nameColor={nameColor}
                              nameEffect={nameEffect}
                              nameTag={nameTag}
                              hasDiscord={hasDiscord}
                              equippedBadges={equippedBadges}
                              className="text-base font-semibold"
                            />
                          ) : (
                            <span className="text-sm text-zinc-500">{t('lobby.noNick')}</span>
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
                              title={`${t('lobby.addBanner')} ${preset.label}`}
                              aria-label={`${t('lobby.addBanner')} ${preset.label}`}
                            />
                          ))}
                        </div>
                      </div>

                      {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}

                      {/* Nick */}
                      <div>
                        <label
                          htmlFor="lobby-nick"
                          className="block text-xs font-medium text-zinc-400 mb-1.5"
                        >
                          {t('lobby.yourNick')}
                        </label>
                        {(() => {
                          const resolvedHex =
                            (isAppOwner
                              ? sanitizeHexColor(nameColor)
                              : sanitizePublicNameColor(nameColor)) ??
                            (hasRedName ? '#f87171' : isAppOwner ? '#c084fc' : null);
                          const activeEffect = normalizeNameEffect(nameEffect);
                          const isStylized = isStylizedNameEffect(activeEffect);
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
                              placeholder={t('auth.nickPlaceholder')}
                              className={`w-full px-3 py-2 rounded-md bg-[#070709] border text-sm placeholder:text-zinc-600 focus:outline-none transition-colors ${
                                liveNickError || nickError
                                  ? 'border-red-500/80 focus:border-red-400'
                                  : 'border-zinc-800 focus:border-zinc-500'
                              } ${
                                isStylized
                                  ? `${getNameEffectClassName(activeEffect)} font-semibold`
                                  : resolvedHex
                                    ? 'font-semibold'
                                    : 'text-white'
                              }`}
                              style={
                                !isStylized && (resolvedHex || activeEffect === 'glow')
                                  ? {
                                      ...(resolvedHex ? { color: resolvedHex } : {}),
                                      textShadow:
                                        activeEffect === 'glow'
                                          ? `0 0 6px ${resolvedHex ?? '#ffffff'}, 0 0 14px ${resolvedHex ?? '#ffffff'}cc`
                                          : 'none',
                                    }
                                  : { textShadow: 'none' }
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

                      {/* Bio */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="lobby-bio"
                            className="block text-xs font-medium text-zinc-400"
                          >
                            {t('lobby.bioOptional')}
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
                          placeholder={t('lobby.bioPlaceholder')}
                          className="w-full px-3 py-2 rounded-md bg-[#070709] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition-colors resize-none"
                        />
                      </div>

                      {/* Name Color */}
                      {(() => {
                        const activeHex = isAppOwner
                          ? sanitizeHexColor(nameColor)
                          : sanitizePublicNameColor(nameColor);
                        const activeEffect: NameEffect = normalizeNameEffect(nameEffect);
                        const hasCustomStyle = Boolean(activeHex) || activeEffect !== 'none';
                        return (
                          <div className="rounded-md bg-[#070709] border border-zinc-800 p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                                <Palette className="w-3.5 h-3.5 text-zinc-400" />
                                <span>{isAppOwner ? t('lobby.nameColorFree') : t('lobby.nameColor')}</span>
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
                                        isStylizedNameEffect(activeEffect) ? 'none' : activeEffect
                                      )
                                    }
                                    aria-label={t('lobby.chooseAnyColor')}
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
                                  >
                                    <RotateCcw className="w-2.5 h-2.5" />
                                    <span>{t('lobby.defaultColor')}</span>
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
                                        isStylizedNameEffect(activeEffect) ? 'none' : activeEffect
                                      )
                                    }
                                    className={`w-5 h-5 rounded border transition-transform ${
                                      isSelected
                                        ? 'scale-110 border-white ring-2 ring-white/40'
                                        : 'border-zinc-700 hover:scale-105'
                                    }`}
                                    style={{ backgroundColor: swatch }}
                                    aria-label={t('profile.useColorTitle', { color: swatch })}
                                  />
                                );
                              })}
                            </div>

                            <NameEffectPicker
                              value={activeEffect}
                              onChange={(nextEffect) =>
                                onUpdateProfile(
                                  nick,
                                  avatar,
                                  bio,
                                  banner,
                                  activeHex,
                                  nextEffect
                                )
                              }
                            />
                          </div>
                        );
                      })()}

                      {/* Badges & Collection directly inside User Profile */}
                      <BadgeCollectionSection
                        unlockedBadges={unlockedBadges}
                        equippedBadges={equippedBadges}
                        interactive
                        onToggleEquip={onToggleEquipBadge}
                      />
                    </div>
                  </div>

                  {/* Right: Code, Visibility & Account Sync */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="rounded-lg bg-[#0D0E13] border border-zinc-800 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs text-zinc-400">{t('lobby.fixedCode')}</div>
                          <div className="text-base font-mono font-semibold text-white tracking-wide select-all mt-0.5">
                            {userCode}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyUserCode}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 transition-colors whitespace-nowrap shrink-0"
                        >
                          {copiedCode ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>{t('common.copied')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{t('common.copy')}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleAppearOffline(!appearOffline)}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-[#070709] border border-zinc-800 hover:border-zinc-700 transition-colors text-left"
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-medium text-white">
                          {appearOffline ? (
                            <EyeOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )}
                          <span>{appearOffline ? t('lobby.invisible') : t('lobby.onlineVisible')}</span>
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          {appearOffline ? t('lobby.switchOnline') : t('lobby.switchInvisible')}
                        </span>
                      </button>
                    </div>

                    <div className="rounded-lg bg-[#0D0E13] border border-zinc-800 p-4">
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
                        compact
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Rooms & Join View */
            <>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-zinc-800/80">
                <div>
                  <h1 className="text-xl sm:text-2xl font-display font-semibold tracking-tight text-white">
                    {t('lobby.roomsTitle')}
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                    {t('lobby.roomsDesc')}
                  </p>
                </div>

                {!isQuickAccount && !needsNickSetup && (
                  <button
                    type="button"
                    onClick={() => selectTab('profile')}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#0D0E13] border border-zinc-800 hover:border-zinc-700 transition-colors self-start sm:self-auto"
                    title={t('lobby.editMyProfileTitle')}
                  >
                    <Avatar src={avatar} nick={nick || 'GR'} size="xs" />
                    <OwnerName
                      nick={nick.trim()}
                      isAppOwner={isAppOwner}
                      hasRedName={hasRedName}
                      nameColor={nameColor}
                      nameEffect={nameEffect}
                      nameTag={nameTag}
                      hasDiscord={hasDiscord}
                      equippedBadges={equippedBadges}
                      className="text-xs font-semibold text-white"
                    />
                  </button>
                )}
              </div>

              {needsNickSetup && (
                <div className="rounded-lg bg-[#0D0E13] border border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="home-quick-nick"
                      className="block text-xs font-medium text-zinc-300 mb-1"
                    >
                      {t('auth.nickPlaceholder')}
                    </label>
                    <input
                      id="home-quick-nick"
                      type="text"
                      value={nick}
                      onChange={(e) => {
                        setFormError(null);
                        setLiveNickError(null);
                        onClearNickError?.();
                        onUpdateProfile(e.target.value, avatar, bio, banner);
                      }}
                      maxLength={24}
                      placeholder={t('auth.nickPlaceholder')}
                      className={`w-full px-3 py-2 rounded-md bg-[#070709] border text-sm text-white placeholder:text-zinc-600 focus:outline-none ${
                        liveNickError || nickError ? 'border-red-500/80' : 'border-zinc-800 focus:border-zinc-500'
                      }`}
                    />
                    {(liveNickError || nickError) && (
                      <p className="mt-1 text-xs text-red-400">{liveNickError || nickError}</p>
                    )}
                  </div>
                </div>
              )}

              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left: Create Room + Separated Code & Link Entry */}
                <div className="lg:col-span-6 rounded-lg bg-[#0D0E13] border border-zinc-800 p-5 space-y-5">
                  {invitedRoomCode ? (
                    <div className="space-y-5">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <span className="text-xs text-zinc-400">{t('prompt.invitePrefix')}</span>
                          <h2 className="text-xl font-display font-bold text-white mt-0.5">
                            <span className="font-mono">{invitedRoomCode}</span>
                          </h2>
                        </div>
                        <Users className="w-5 h-5 text-zinc-400 shrink-0" />
                      </div>

                      <div className="text-xs text-zinc-400 py-3 border-y border-zinc-800/80">
                        {loadingSummary ? (
                          <span>{t('lobby.checkingRoom')}</span>
                        ) : inviteSummary && inviteSummary.participantCount > 0 ? (
                          <span>
                            <strong className="text-white font-mono tabular-nums">
                              {inviteSummary.participantCount}
                              {inviteSummary.maxParticipants !== null
                                ? `/${inviteSummary.maxParticipants}`
                                : ''}
                            </strong>{' '}
                            {inviteSummary.participantCount === 1
                              ? t('lobby.personConnected')
                              : t('lobby.peopleConnected')}
                          </span>
                        ) : (
                          <span>{t('lobby.roomOpen')}</span>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={handleJoinInvited}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-white text-black font-semibold text-xs sm:text-sm hover:bg-zinc-200 transition-colors"
                        >
                          <span>{t('lobby.joinNow')} ({invitedRoomCode})</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={onClearInvite}
                          className="w-full py-2 text-xs text-zinc-400 hover:text-white transition-colors"
                        >
                          {t('common.back')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-3.5">
                        <h2 className="text-sm font-display font-semibold text-white">
                          {t('lobby.createRoom')}
                        </h2>

                        {!isQuickAccount && (
                          <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#070709] border border-zinc-800">
                            <button
                              type="button"
                              onClick={() => setCreateAsPublic(false)}
                              className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-[5px] text-xs font-semibold transition-colors whitespace-nowrap ${
                                !createAsPublic
                                  ? 'bg-white text-black'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>{t('lobby.private')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setCreateAsPublic(true)}
                              className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-[5px] text-xs font-semibold transition-colors whitespace-nowrap ${
                                createAsPublic
                                  ? 'bg-white text-black'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              <Globe className="w-3.5 h-3.5 shrink-0" />
                              <span>{t('lobby.public')}</span>
                            </button>
                          </div>
                        )}

                        {!isQuickAccount && createAsPublic && (
                          <input
                            id="public-room-title"
                            type="text"
                            value={publicRoomTitle}
                            onChange={(e) => setPublicRoomTitle(e.target.value.slice(0, 40))}
                            maxLength={40}
                            placeholder={t('lobby.publicRoomPlaceholder')}
                            className="w-full px-3 py-2 rounded-md bg-[#070709] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition-colors"
                          />
                        )}

                        <button
                          type="button"
                          onClick={handleCreateRoom}
                          className="w-full flex items-center justify-between px-4 py-2.5 rounded-md bg-white text-black hover:bg-zinc-200 transition-colors group"
                        >
                          <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold">
                            {!isQuickAccount && createAsPublic ? (
                              <Globe className="w-4 h-4 shrink-0" />
                            ) : (
                              <MonitorUp className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {!isQuickAccount && createAsPublic
                                ? t('lobby.createPublicRoom')
                                : t('lobby.createPrivateRoom')}
                            </span>
                          </span>
                          <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      </div>

                      {/* Clean Separated Join Rows (Code & Link) */}
                      <div className="pt-4 border-t border-zinc-800/80 space-y-3.5">
                        <form onSubmit={handleJoinByCode} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="room-code-input"
                              className="text-xs font-medium text-zinc-300"
                            >
                              {t('lobby.joinByCode')}
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setUseGangPrefix((prev) => {
                                  const next = !prev;
                                  if (next) {
                                    setRoomCodeInput((curr) =>
                                      curr.replace(/^\s*GANG-?/i, '')
                                    );
                                  }
                                  return next;
                                });
                              }}
                              className={`px-2 py-0.5 rounded border text-[11px] font-mono transition-colors whitespace-nowrap ${
                                useGangPrefix
                                  ? 'bg-white text-black border-white font-semibold'
                                  : 'bg-[#070709] text-zinc-400 border-zinc-800 hover:text-white'
                              }`}
                              title={t('lobby.gangPrefixTitle')}
                            >
                              GANG-
                            </button>
                          </div>

                          <div className="flex gap-2">
                            <div className="flex-1 flex items-center rounded-md bg-[#070709] border border-zinc-800 focus-within:border-zinc-500 transition-colors overflow-hidden">
                              {useGangPrefix ? (
                                <span className="pl-3 pr-2 py-2 text-xs font-mono font-semibold text-zinc-200 bg-zinc-900 border-r border-zinc-800 select-none shrink-0">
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
                                placeholder={useGangPrefix ? '4X9K' : t('lobby.codePlaceholder')}
                                className="w-full px-2.5 py-2 bg-transparent text-sm font-mono uppercase text-white placeholder:text-zinc-600 placeholder:normal-case placeholder:font-sans focus:outline-none"
                              />
                            </div>
                            <button
                              type="submit"
                              className="px-4 py-2 rounded-md bg-zinc-800 text-white text-xs font-semibold hover:bg-zinc-700 transition-colors whitespace-nowrap shrink-0"
                            >
                              {t('common.enter')}
                            </button>
                          </div>
                        </form>

                        <form onSubmit={handleJoinByLink} className="space-y-1.5">
                          <label
                            htmlFor="room-link-input"
                            className="block text-xs font-medium text-zinc-300"
                          >
                            {t('lobby.joinByLink')}
                          </label>
                          <div className="flex gap-2">
                            <div className="flex-1 flex items-center rounded-md bg-[#070709] border border-zinc-800 focus-within:border-zinc-500 transition-colors overflow-hidden">
                              <Link2 className="w-3.5 h-3.5 text-zinc-500 ml-3 shrink-0 pointer-events-none" />
                              <input
                                id="room-link-input"
                                type="url"
                                value={roomLinkInput}
                                onChange={(e) => {
                                  setFormError(null);
                                  setRoomLinkInput(e.target.value);
                                }}
                                placeholder={t('lobby.linkPlaceholder')}
                                className="w-full px-2.5 py-2 bg-transparent text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                              />
                            </div>
                            <button
                              type="submit"
                              className="px-4 py-2 rounded-md bg-zinc-800 text-white text-xs font-semibold hover:bg-zinc-700 transition-colors whitespace-nowrap shrink-0"
                            >
                              {t('common.enter')}
                            </button>
                          </div>
                        </form>

                        {formError && (
                          <p className="text-xs text-red-400 font-medium">{formError}</p>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Right: Clean Public Rooms List */}
                <div className="lg:col-span-6 rounded-lg bg-[#0D0E13] border border-zinc-800 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {isQuickAccount ? (
                        <Lock className="w-4 h-4 text-zinc-400 shrink-0" />
                      ) : (
                        <Globe className="w-4 h-4 text-zinc-300 shrink-0" />
                      )}
                      <h2 className="text-sm font-display font-semibold text-white">
                        {t('lobby.publicRooms')}
                      </h2>
                      {!isQuickAccount && (
                        <span className="text-xs font-mono tabular-nums text-zinc-500">
                          {publicRooms.length}
                        </span>
                      )}
                    </div>

                    {!isQuickAccount && (
                      <button
                        type="button"
                        onClick={onRefreshPublicRooms}
                        className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                        title={t('lobby.refreshPublicRooms')}
                        aria-label={t('lobby.refreshPublicRooms')}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {isQuickAccount ? (
                    <div className="rounded-md bg-[#070709] border border-zinc-800 p-5 text-center space-y-1">
                      <p className="text-sm text-zinc-300 font-medium">
                        {t('lobby.unavailableGhost')}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {t('lobby.useCodeOrLink')}
                      </p>
                    </div>
                  ) : publicRooms.length === 0 ? (
                    <div className="rounded-md bg-[#070709] border border-zinc-800 p-6 text-center space-y-1">
                      <p className="text-sm text-zinc-300 font-medium">
                        {t('lobby.noPublicRooms')}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {t('lobby.noPublicRoomsHint')}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-800/80 rounded-md border border-zinc-800 bg-[#070709] overflow-hidden">
                      {publicRooms.map((room) => {
                        const isFull =
                          room.maxParticipants !== null &&
                          room.participantCount >= room.maxParticipants;
                        return (
                          <div
                            key={room.roomId}
                            className="p-3 flex items-center justify-between gap-3 hover:bg-zinc-900/40 transition-colors"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <h3 className="text-sm font-semibold text-white truncate">
                                  {room.title}
                                </h3>
                                {room.activeSharers > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-red-400 font-medium shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                    <span>{t('lobby.live')}</span>
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 text-xs text-zinc-400 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Avatar src={room.hostAvatar} nick={room.hostNick} size="xs" />
                                  <OwnerName
                                    nick={room.hostNick}
                                    isAppOwner={room.hostIsAppOwner}
                                    hasRedName={room.hostHasRedName}
                                    nameColor={room.hostNameColor}
                                    nameEffect={room.hostNameEffect}
                                    nameTag={room.hostNameTag}
                                    hasDiscord={room.hostHasDiscord}
                                    equippedBadges={room.hostEquippedBadges}
                                    className="text-xs text-zinc-300"
                                  />
                                </div>
                                <span className="text-zinc-600">·</span>
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-zinc-400 shrink-0">
                                  <Users className="w-3 h-3" />
                                  {room.participantCount}
                                  {room.maxParticipants !== null ? `/${room.maxParticipants}` : ''}
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={isFull}
                              onClick={() => handleJoinPublicRoom(room.roomId)}
                              className="px-3 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                            >
                              {isFull ? t('lobby.full') : t('common.enter')}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Compact 1-Row Discord Strip */}
              <a
                href="https://discord.gg/sQ5qteARy"
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#0D0E13] border border-zinc-800 hover:border-zinc-700 px-4 py-3 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Users className="w-4 h-4 text-[#7984f7] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">
                      {t('lobby.discordServer')}
                    </div>
                    <div className="text-xs text-zinc-400 truncate">
                      discord.gg/sQ5qteARy
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#5865F2] text-white text-xs font-semibold whitespace-nowrap shrink-0">
                  <span>{t('common.enter')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </a>
            </>
          )}
          </main>

        {/* Minimal Single-Line Footer */}
        <footer className="border-t border-zinc-900 py-4 px-4 sm:px-6">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
            <span className="font-display font-medium text-zinc-400">
              gang rec by bedru
            </span>
            <nav aria-label={t('common.legalLinksAria')} className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="hover:text-zinc-200 transition-colors"
              >
                {t('common.privacy')}
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="hover:text-zinc-200 transition-colors"
              >
                {t('common.terms')}
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('cookies')}
                className="hover:text-zinc-200 transition-colors"
              >
                {t('common.cookies')}
              </button>
              <button
                type="button"
                onClick={onReopenCookieBanner}
                className="hover:text-zinc-200 transition-colors"
              >
                {t('common.preferences')}
              </button>
              {onOpenFeedback && (
                <button
                  type="button"
                  onClick={onOpenFeedback}
                  className="hover:text-zinc-200 transition-colors"
                >
                  {t('common.report')}
                </button>
              )}
            </nav>
          </div>
        </footer>
      </div>
    </div>
  );
}

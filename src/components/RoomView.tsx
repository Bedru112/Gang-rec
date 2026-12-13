import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Gamepad2,
  Globe,
  HeadphoneOff,
  Headphones,
  Link2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  PhoneOff,
  Play,
  ScanSearch,
  Send,
  Settings,
  ShieldCheck,
  Users,
  UserX,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { matchKnownGames } from '../data/gamesCatalog';
import type { ConnectionStatus } from '../hooks/useGangRoom';
import type { OAuthSetupPrompt } from '../hooks/useAccountAuth';
import {
  isStylizedNameEffect,
  type BadgeId,
  type ChatMessage,
  type IncomingJoinRequest,
  type LocalSavedAccountSlot,
  type NameEffect,
  type OAuthProvider,
  type Participant,
  type SavedAccountProfile,
  type ScreenQualityPreset,
  type ScreenReaction,
} from '../types/room';
import {
  buildCurrentOriginRoomUrl,
  buildInviteUrl,
  getCustomInviteBaseUrl,
  normalizeUserCode,
  setCustomInviteBaseUrl,
} from '../utils/avatar';
import { useI18n } from '../i18n/LanguageContext';
import { AppUpdateBanner } from './AppUpdateBanner';
import { Avatar } from './Avatar';
import {
  MediaStage,
  RemoteAudioPlayer,
  type ActiveCameraStream,
  type ActiveScreenStream,
} from './MediaStage';
import { OwnerName } from './OwnerName';
import { ProfileModal } from './ProfileModal';
import { UserProfileModal } from './UserProfileModal';

interface RoomViewProps {
  roomId: string;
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
  isQuickAccount?: boolean;
  currentGame: string | null;
  serverAppUrl: string;
  connectionStatus: ConnectionStatus;
  selfId: string | null;
  hostId: string | null;
  maxParticipants: number | null;
  isRoomPublic: boolean;
  roomTitle: string | null;
  participants: Participant[];
  messages: ChatMessage[];
  incomingJoinRequests: IncomingJoinRequest[];
  screenBlockedByIframe: boolean;
  localScreenStream: MediaStream | null;
  hasLocalScreenAudio: boolean;
  isScreenPaused?: boolean;
  screenPausedAt?: number | null;
  localCameraStream: MediaStream | null;
  localMicStream: MediaStream | null;
  isDeafened: boolean;
  screenQuality: ScreenQualityPreset;
  setScreenQuality: (preset: ScreenQualityPreset) => void;
  remoteStreamsByPeer: Record<string, MediaStream[]>;
  screenReactions: ScreenReaction[];
  reactionsEnabled: boolean;
  reactionCooldownUntil: number;
  onSendScreenReaction: (emoji: string, targetOwnerId?: string | null) => void;
  onToggleReactionsEnabled: (enabled: boolean) => void;
  onSetParticipantRedName: (targetParticipantId: string, enabled: boolean) => void;
  onSetParticipantNameStyle: (
    targetParticipantId: string,
    style: { nameColor: string | null; nameEffect: NameEffect; nameTag: string | null }
  ) => void;
  onSetParticipantBetaThemeAccess?: (targetParticipantId: string, enabled: boolean) => void;
  onRequestPeerMediaSync?: (peerId: string) => void;
  startScreenShare: (preset?: ScreenQualityPreset) => Promise<boolean>;
  stopScreenShare: () => void;
  togglePauseScreenShare?: () => Promise<void>;
  detectOpenGame: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  toggleMic: () => Promise<void>;
  toggleDeafen: () => void;
  updateProfile: (
    nick: string,
    avatar: string | null,
    bio?: string | null,
    banner?: string | null,
    nameColor?: string | null,
    nameEffect?: NameEffect | null
  ) => void;
  onToggleAppearOffline: (next: boolean) => void;
  onUpdateGame: (game: string | null) => void;
  sendChatMessage: (text: string) => void;
  onRequestFriendScreen: (friendCode: string) => void;
  screenRequestCooldowns?: Record<string, number>;
  respondToJoinRequest: (requestId: string, accept: boolean) => void;
  setRoomLimit: (limit: number | null) => void;
  setRoomVisibility: (isPublic: boolean, roomTitle?: string | null) => void;
  transferHost: (targetParticipantId: string) => void;
  muteParticipant: (targetParticipantId: string) => void;
  kickParticipant: (targetParticipantId: string) => void;
  onSaveProfile: (
    nick: string,
    avatar: string | null,
    bio?: string | null,
    banner?: string | null,
    nameColor?: string | null,
    nameEffect?: NameEffect | null
  ) => void;
  hideSelfPreview?: boolean;
  liteVisualMode?: boolean;
  defaultScreenVolumePercent?: number;
  onOpenSettings?: () => void;
  onMinimizeRoom: () => void;
  onLeaveRoom: () => void;
  accountAuth?: {
    account: SavedAccountProfile | null;
    activeSlot?: LocalSavedAccountSlot | null;
    savedAccounts?: LocalSavedAccountSlot[];
    maxSavedAccounts?: number;
    syncing: boolean;
    connectingProvider: OAuthProvider | null;
    setupPrompt: OAuthSetupPrompt | null;
    connectWithProvider: (provider: OAuthProvider) => void;
    createLocalAccount?: (
      nick: string
    ) => Promise<{ ok: boolean; error?: string; slot?: LocalSavedAccountSlot }>;
    switchAccount?: (slotId: string) => Promise<boolean>;
    syncAccountNow: () => void;
    logoutAccount: (slotId?: string) => void;
    deleteSavedAccount: (slotId?: string) => Promise<boolean>;
    dismissSetupPrompt: () => void;
  };
}

const RoomChatForm = memo(function RoomChatForm({
  onSend,
}: {
  onSend: (text: string) => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-3 border-t border-zinc-800/80 flex items-center gap-2 bg-[#070709]"
    >
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={500}
        placeholder={t('room.chatPlaceholder')}
        className="flex-1 min-w-0 px-3 py-2 rounded-md bg-[#0D0E13] border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
      />
      <button
        type="submit"
        disabled={!text.trim()}
        className="p-2 rounded-md bg-white text-black hover:bg-zinc-200 disabled:opacity-40 transition-colors shrink-0"
        aria-label={t('room.sendMessageAria')}
      >
        <Send className="w-4 h-4" />
      </button>
    </form>
  );
});

export function RoomView({
  roomId,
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
  isQuickAccount = false,
  currentGame,
  serverAppUrl,
  connectionStatus,
  selfId,
  hostId,
  maxParticipants,
  isRoomPublic,
  roomTitle,
  participants,
  messages,
  incomingJoinRequests,
  screenBlockedByIframe,
  localScreenStream,
  hasLocalScreenAudio,
  isScreenPaused = false,
  screenPausedAt = null,
  localCameraStream,
  localMicStream,
  isDeafened,
  screenQuality,
  setScreenQuality,
  remoteStreamsByPeer,
  screenReactions,
  reactionsEnabled,
  reactionCooldownUntil,
  onSendScreenReaction,
  onToggleReactionsEnabled,
  onSetParticipantRedName: _onSetParticipantRedName,
  onSetParticipantNameStyle,
  onSetParticipantBetaThemeAccess,
  onRequestPeerMediaSync,
  startScreenShare,
  stopScreenShare,
  togglePauseScreenShare,
  detectOpenGame,
  toggleCamera,
  toggleMic,
  toggleDeafen,
  updateProfile,
  onToggleAppearOffline,
  onUpdateGame,
  sendChatMessage,
  onRequestFriendScreen,
  screenRequestCooldowns,
  respondToJoinRequest,
  setRoomLimit,
  setRoomVisibility,
  transferHost,
  muteParticipant,
  kickParticipant,
  onSaveProfile,
  hideSelfPreview = false,
  liteVisualMode = false,
  defaultScreenVolumePercent = 85,
  onOpenSettings,
  onMinimizeRoom,
  onLeaveRoom,
  accountAuth,
}: RoomViewProps) {
  const { t, language } = useI18n();
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [activeTab, setActiveTab] = useState<'participants' | 'chat'>('participants');
  const [gameDraft, setGameDraft] = useState(currentGame ?? '');
  const [gameFocused, setGameFocused] = useState(false);
  const [gameFeedback, setGameFeedback] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [selectedProfileParticipantId, setSelectedProfileParticipantId] = useState<string | null>(null);
  const [mutedPeerMics, setMutedPeerMics] = useState<Record<string, boolean>>({});
  const [peerVolumes, setPeerVolumes] = useState<Record<string, number>>({});
  const [unreadCount, setUnreadCount] = useState(0);
  const [customInviteBase, setCustomInviteBase] = useState<string>(() =>
    getCustomInviteBaseUrl()
  );
  const [editingInviteBase, setEditingInviteBase] = useState(false);
  const [inviteBaseDraft, setInviteBaseDraft] = useState(() =>
    getCustomInviteBaseUrl()
  );
  const [inviteBaseError, setInviteBaseError] = useState<string | null>(null);
  const [brbNowMs, setBrbNowMs] = useState(() => Date.now());
  const [dismissedEchoBanner, setDismissedEchoBanner] = useState(false);

  const lastMessageCountRef = useRef(messages.length);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!localScreenStream || !hasLocalScreenAudio) {
      setDismissedEchoBanner(false);
    }
  }, [hasLocalScreenAudio, localScreenStream]);

  useEffect(() => {
    if (!isScreenPaused || !screenPausedAt) return;
    setBrbNowMs(Date.now());
    const timer = window.setInterval(() => {
      setBrbNowMs(Date.now());
    }, 500);
    return () => clearInterval(timer);
  }, [isScreenPaused, screenPausedAt]);

  useEffect(() => {
    setGameDraft(currentGame ?? '');
    setGameFeedback(null);
  }, [currentGame]);

  const gameMatch = useMemo(() => matchKnownGames(gameDraft, 12), [gameDraft]);

  const commitGameInput = (raw: string, showInvalidMessage = true) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setGameFeedback(null);
      setGameDraft('');
      if (currentGame !== null) {
        onUpdateGame(null);
      }
      return;
    }

    const res = matchKnownGames(trimmed, 6);
    if (res.isExactRealGame && res.exactCanonical) {
      setGameFeedback(null);
      setGameDraft(res.exactCanonical);
      if (res.exactCanonical !== currentGame) {
        onUpdateGame(res.exactCanonical);
      }
      setGameFocused(false);
      return;
    }

    if (showInvalidMessage) {
      setGameFeedback(
        res.suggestions.length > 0
          ? t('room.gameNotFoundSuggestions')
          : t('room.gameNotFound')
      );
    }
  };

  const isActualHost = Boolean(selfId && hostId && selfId === hostId);
  const isSelfHost = isActualHost || Boolean(isAppOwner && !isQuickAccount);
  const selfParticipant = useMemo(
    () => participants.find((p) => p.id === selfId) ?? null,
    [participants, selfId]
  );
  const selectedProfileParticipant = useMemo(
    () => participants.find((p) => p.id === selectedProfileParticipantId) ?? null,
    [participants, selectedProfileParticipantId]
  );
  const selfEffectiveHasRedName = selfParticipant?.hasRedName ?? hasRedName;
  const selfEffectiveNameColor = selfParticipant?.nameColor ?? nameColor;
  const selfEffectiveNameEffect = selfParticipant?.nameEffect ?? nameEffect;
  const selfEffectiveNameTag = selfParticipant?.nameTag ?? nameTag;
  const selfEffectiveHasDiscord = selfParticipant?.hasDiscord ?? hasDiscord;
  const selfEffectiveEquippedBadges = selfParticipant?.equippedBadges ?? equippedBadges;

  const inviteUrl = useMemo(
    () => buildInviteUrl(roomId, serverAppUrl, customInviteBase),
    [roomId, serverAppUrl, customInviteBase]
  );

  const openTabUrl = useMemo(() => buildCurrentOriginRoomUrl(roomId), [roomId]);

  const isAiStudioUrl =
    inviteUrl.includes('ais-dev-') ||
    inviteUrl.includes('ais-pre-') ||
    inviteUrl.includes('aistudio.google.com');

  useEffect(() => {
    if (messages.length > lastMessageCountRef.current) {
      const diff = messages.length - lastMessageCountRef.current;
      if (!sidebarOpen || activeTab !== 'chat') {
        setUnreadCount((c) => c + diff);
      }
    }
    lastMessageCountRef.current = messages.length;
  }, [messages.length, sidebarOpen, activeTab]);

  useEffect(() => {
    if (sidebarOpen && activeTab === 'chat') {
      setUnreadCount(0);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, sidebarOpen, activeTab]);

  const activeScreenStreams = useMemo<ActiveScreenStream[]>(() => {
    const list: ActiveScreenStream[] = [];
    const selfParticipant = participants.find((p) => p.id === selfId);

    for (const participant of participants) {
      if (participant.id === selfId) continue;
      const streams = remoteStreamsByPeer[participant.id] ?? [];
      const screenStream = streams.find((s) => {
        if (participant.screenStreamId && s.id === participant.screenStreamId) {
          return s.getVideoTracks().some((t) => t.readyState === 'live');
        }
        if (participant.cameraStreamId && s.id === participant.cameraStreamId) {
          return false;
        }
        return s.getVideoTracks().some((t) => t.readyState === 'live');
      });
      if (screenStream && participant.isSharingScreen) {
        list.push({
          owner: participant,
          stream: screenStream,
          isLocal: false,
        });
      }
    }

    if (localScreenStream && selfParticipant) {
      list.push({
        owner: selfParticipant,
        stream: localScreenStream,
        isLocal: true,
      });
    }

    return list;
  }, [participants, selfId, remoteStreamsByPeer, localScreenStream]);

  const activeCameraStreams = useMemo<ActiveCameraStream[]>(() => {
    const list: ActiveCameraStream[] = [];
    const selfParticipant = participants.find((p) => p.id === selfId);

    for (const participant of participants) {
      if (participant.id === selfId) continue;
      if (!participant.isCameraOn) continue;
      const streams = remoteStreamsByPeer[participant.id] ?? [];
      const camStream = streams.find((s) => {
        if (participant.cameraStreamId && s.id === participant.cameraStreamId) {
          return s.getVideoTracks().some((t) => t.readyState === 'live');
        }
        if (participant.screenStreamId && s.id === participant.screenStreamId) {
          return false;
        }
        return !participant.isSharingScreen && s.getVideoTracks().some((t) => t.readyState === 'live');
      });
      if (camStream) {
        list.push({
          owner: participant,
          stream: camStream,
          isLocal: false,
        });
      }
    }

    if (localCameraStream && selfParticipant) {
      list.push({
        owner: selfParticipant,
        stream: localCameraStream,
        isLocal: true,
      });
    }

    return list;
  }, [participants, selfId, remoteStreamsByPeer, localCameraStream]);

  const remoteMicEntries = useMemo(() => {
    const entries: Array<{ peerId: string; stream: MediaStream }> = [];
    for (const participant of participants) {
      if (participant.id === selfId) continue;
      const streams = remoteStreamsByPeer[participant.id] ?? [];
      const micStream = streams.find(
        (s) =>
          (participant.micStreamId && s.id === participant.micStreamId) ||
          (s.getVideoTracks().length === 0 && s.getAudioTracks().length > 0)
      );
      if (micStream && participant.isMicOn) {
        entries.push({ peerId: participant.id, stream: micStream });
      }
    }
    return entries;
  }, [participants, selfId, remoteStreamsByPeer]);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      // Ignore
    }
  };

  const handleCopyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopiedRoomCode(true);
      setTimeout(() => setCopiedRoomCode(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleProfileSave = (
    nextNick: string,
    nextAvatar: string | null,
    nextBio: string | null,
    nextBanner?: string | null,
    nextNameColor?: string | null,
    nextNameEffect?: NameEffect | null
  ) => {
    const resolvedBanner = nextBanner !== undefined ? nextBanner : banner;
    onSaveProfile(nextNick, nextAvatar, nextBio, resolvedBanner, nextNameColor, nextNameEffect);
    updateProfile(nextNick, nextAvatar, nextBio, resolvedBanner, nextNameColor, nextNameEffect);
  };

  const handleStartShareClick = useCallback(() => {
    void startScreenShare();
  }, [startScreenShare]);

  const handleToggleCameraClick = useCallback(() => {
    void toggleCamera();
  }, [toggleCamera]);

  const togglePeerMicMute = (peerId: string) => {
    setMutedPeerMics((prev) => ({
      ...prev,
      [peerId]: !prev[peerId],
    }));
  };

  const setPeerVolume = (peerId: string, nextVol: number) => {
    const clamped = Math.max(0, Math.min(2, nextVol));
    setPeerVolumes((prev) => ({
      ...prev,
      [peerId]: clamped,
    }));
    if (clamped > 0 && mutedPeerMics[peerId]) {
      setMutedPeerMics((prev) => ({
        ...prev,
        [peerId]: false,
      }));
    }
  };

  const playingEntries = useMemo(() => {
    const map = new Map<
      string,
      { userCode: string; nick: string; game: string; isSharing: boolean }
    >();
    for (const p of participants) {
      if (p.id !== selfId && p.currentGame) {
        map.set(p.userCode, {
          userCode: p.userCode,
          nick: p.nick,
          game: p.currentGame,
          isSharing: p.isSharingScreen,
        });
      }
    }
    return Array.from(map.values());
  }, [participants, selfId]);

  const isSharing = Boolean(localScreenStream);
  const isCameraOn = Boolean(localCameraStream);
  const isMicOn = Boolean(localMicStream);

  return (
    <div className="h-[100dvh] bg-[#070709] text-zinc-100 flex flex-col overflow-hidden">
      {remoteMicEntries.map((entry) => (
        <RemoteAudioPlayer
          key={`${entry.peerId}-${entry.stream.id}`}
          stream={entry.stream}
          muted={isDeafened || Boolean(mutedPeerMics[entry.peerId])}
          volume={peerVolumes[entry.peerId] ?? 1}
        />
      ))}

      {/* Room Top Bar */}
      <header className="h-14 shrink-0 border-b border-zinc-800/80 bg-[#0A0B0F] px-3 sm:px-5 flex items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onMinimizeRoom}
            title={t('room.minimizeTitle')}
            aria-label={t('room.minimizeTitle')}
            className="flex items-center gap-2 shrink-0 rounded-md px-1.5 py-1 hover:bg-zinc-900/80 transition-colors"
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
            <span className="font-display font-bold text-white tracking-tight hidden sm:inline">
              gang rec
            </span>
          </button>

          <span className="text-zinc-700 hidden sm:inline" aria-hidden="true">
            /
          </span>

          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleCopyRoomCode}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-mono font-semibold text-white hover:text-zinc-300 transition-colors"
              title={t('room.copyCodeTitle')}
            >
              <span>{roomId}</span>
              {copiedRoomCode ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-zinc-500" />
              )}
            </button>
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium ${
                isRoomPublic
                  ? 'bg-emerald-950/50 border-emerald-800/60 text-emerald-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
              title={roomTitle ? `${isRoomPublic ? t('lobby.public') : t('lobby.private')} · ${roomTitle}` : undefined}
            >
              {isRoomPublic ? (
                <>
                  <Globe className="w-3 h-3" />
                  <span className="max-w-[140px] truncate">{roomTitle || t('lobby.public')}</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  <span>{t('lobby.private')}</span>
                </>
              )}
            </span>
            <span className="text-zinc-700 hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              <span className="text-zinc-400 hidden sm:inline">
                {connectionStatus === 'connected'
                  ? t('room.connected')
                  : connectionStatus === 'reconnecting'
                    ? t('room.reconnecting')
                    : t('room.connecting')}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
          >
            {copiedInvite ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                <span>{t('room.linkCopied')}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('room.copyLink')}</span>
                <span className="sm:hidden">{t('room.linkShort')}</span>
              </>
            )}
          </button>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap"
              title={t('room.settingsTitle')}
              aria-label={t('common.settings')}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{t('common.settings')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap"
            title={t('room.profileTitle')}
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t('room.profileBtn')}</span>
          </button>
        </div>
      </header>

      {pendingUpdateBuildId && onRestartToUpdate && (
        <div className="px-3 sm:px-5 pt-2 shrink-0">
          <AppUpdateBanner
            visible
            compact
            onRestartToUpdate={onRestartToUpdate}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div className="flex-1 flex flex-col min-w-0 p-3 sm:p-4 gap-3">
          <MediaStage
            streams={activeScreenStreams}
            cameraStreams={activeCameraStreams}
            qualityPreset={screenQuality}
            onStartShare={handleStartShareClick}
            onToggleCamera={handleToggleCameraClick}
            onRetryVideo={onRequestPeerMediaSync}
            inviteUrl={inviteUrl}
            openTabUrl={openTabUrl}
            roomId={roomId}
            participantCount={participants.length}
            screenBlockedByIframe={screenBlockedByIframe}
            isDeafened={isDeafened}
            reactions={screenReactions}
            reactionsEnabled={reactionsEnabled}
            reactionCooldownUntil={reactionCooldownUntil}
            isRoomHost={isSelfHost}
            onSendReaction={onSendScreenReaction}
            onToggleReactionsEnabled={onToggleReactionsEnabled}
            hideSelfPreview={hideSelfPreview}
            liteVisualMode={liteVisualMode}
            defaultScreenVolume={defaultScreenVolumePercent / 100}
            onOpenSettings={onOpenSettings}
          />

          {/* Compact Corner Game Presence & Autocomplete Suggestions */}
          <div className="shrink-0 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B0C10] border border-zinc-800/80 text-xs relative">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitGameInput(gameDraft, true);
                }}
                className="flex items-center gap-1.5 min-w-0 relative"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <div className="relative">
                  <input
                    type="text"
                    value={gameDraft}
                    onFocus={() => setGameFocused(true)}
                    onChange={(e) => {
                      setGameFeedback(null);
                      setGameDraft(e.target.value);
                      setGameFocused(true);
                    }}
                    onBlur={() => {
                      window.setTimeout(() => setGameFocused(false), 140);
                      if (!gameDraft.trim()) {
                        if (currentGame !== null) onUpdateGame(null);
                        setGameFeedback(null);
                        return;
                      }
                      const res = matchKnownGames(gameDraft, 6);
                      if (res.isExactRealGame && res.exactCanonical) {
                        setGameFeedback(null);
                        setGameDraft(res.exactCanonical);
                        if (res.exactCanonical !== currentGame) {
                          onUpdateGame(res.exactCanonical);
                        }
                      } else if (gameDraft.trim() !== (currentGame ?? '')) {
                        setGameFeedback(
                          res.suggestions.length > 0
                            ? t('room.gameNotFoundSuggestions')
                            : t('room.gameTypeFromList')
                        );
                      }
                    }}
                    maxLength={40}
                    placeholder={t('room.gamePlaceholder')}
                    aria-label={t('room.gameAria')}
                    className="w-44 sm:w-52 px-2 py-1 rounded-md bg-[#070709] border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                  />

                  {gameFocused && gameMatch.suggestions.length > 0 && !gameMatch.isExactRealGame && (
                    <div
                      role="listbox"
                      aria-label={t('room.suggestedRealGames')}
                      className="absolute left-0 bottom-full mb-1.5 w-72 max-h-60 overflow-y-auto rounded-lg bg-[#0D0E13] border border-zinc-700/90 shadow-2xl p-1.5 z-40 space-y-0.5"
                    >
                      <div className="px-2 py-1 text-[10px] font-medium text-zinc-400">
                        {gameMatch.isLikelyFakeSequel
                          ? t('room.similarRealGame')
                          : t('room.suggestedRealGames')}
                      </div>
                      {gameMatch.suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setGameDraft(suggestion);
                            setGameFeedback(null);
                            setGameFocused(false);
                            onUpdateGame(suggestion);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-md text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{suggestion}</span>
                          <span className="text-[10px] text-emerald-400 shrink-0">{t('room.chooseGame')}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {currentGame && (
                  <button
                    type="button"
                    onClick={() => {
                      setGameDraft('');
                      setGameFeedback(null);
                      onUpdateGame(null);
                    }}
                    className="p-1 rounded-md text-zinc-500 hover:text-white"
                    title={t('room.clearGame')}
                    aria-label={t('room.clearGame')}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void detectOpenGame()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap"
                  title={t('room.detectGameTitle')}
                >
                  <ScanSearch className="w-3 h-3 text-zinc-400" />
                  <span>{t('room.detectGame')}</span>
                </button>
              </form>

              <div className="flex items-center gap-2 overflow-x-auto max-w-full">
                {playingEntries.map((entry) => (
                  <div
                    key={entry.userCode}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#070709] border border-zinc-800 shrink-0"
                  >
                    <span className="text-zinc-300 font-medium truncate max-w-[90px]">
                      {entry.nick}
                    </span>
                    <span className="text-zinc-200 truncate max-w-[120px]">
                      {entry.game}
                    </span>
                    {!entry.isSharing && (() => {
                      const until = screenRequestCooldowns?.[normalizeUserCode(entry.userCode)] ?? 0;
                      const cooldownSec = until > Date.now() ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : 0;
                      return (
                        <button
                          type="button"
                          disabled={cooldownSec > 0}
                          onClick={() => onRequestFriendScreen(entry.userCode)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors tabular-nums ${
                            cooldownSec > 0
                              ? 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
                              : 'bg-white text-black hover:bg-zinc-200'
                          }`}
                          title={
                            cooldownSec > 0
                              ? t('friends.waitSecTitle', { sec: cooldownSec })
                              : t('friends.askScreenTitle', { nick: entry.nick })
                          }
                        >
                          <MonitorUp className="w-3 h-3" />
                          <span>{cooldownSec > 0 ? t('userModal.waitSec', { sec: cooldownSec }) : t('room.askScreen')}</span>
                        </button>
                      );
                    })()}
                  </div>
                ))}
              </div>
            </div>

            {gameFeedback && (
              <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-950/40 border border-amber-500/35 text-[11px] text-amber-200">
                <span>{gameFeedback}</span>
                {gameMatch.suggestions.slice(0, 6).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setGameDraft(suggestion);
                      setGameFeedback(null);
                      onUpdateGame(suggestion);
                    }}
                    className="px-2 py-0.5 rounded bg-white text-black font-semibold hover:bg-zinc-200 transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isSharing && hasLocalScreenAudio && !dismissedEchoBanner && (
            <div
              role="status"
              className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-amber-950/50 border border-amber-500/35 text-xs text-amber-100"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{t('room.externalAudioEchoWarning')}</span>
              </div>
              <button
                type="button"
                onClick={() => setDismissedEchoBanner(true)}
                className="p-1 rounded text-amber-300 hover:text-white hover:bg-amber-900/50 transition-colors shrink-0"
                aria-label={t('common.close')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isSharing && !hasLocalScreenAudio && (
            <div
              role="status"
              className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-zinc-900/90 border border-zinc-700/80 text-xs text-zinc-200"
            >
              <div className="flex items-center gap-2 min-w-0">
                <VolumeX className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {t('room.noAudioBannerPre')} <strong>{t('room.noAudioBannerFullScreen')}</strong> {t('room.noAudioBannerAnd')} <strong>{t('room.noAudioBannerSystemAudio')}</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void startScreenShare()}
                className="px-2.5 py-1 rounded-md bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
              >
                {t('room.reshareWithAudio')}
              </button>
            </div>
          )}

          {screenQuality === '1080p60' && (
            <div
              role="alert"
              className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-amber-950/70 border border-amber-500/40 text-xs text-amber-100"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{t('room.tip1080p')}</span>
              </div>
              <button
                type="button"
                onClick={() => setScreenQuality('720p30')}
                className="px-2.5 py-1 rounded-md bg-amber-400 text-black text-[11px] font-semibold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                {t('room.use720p30')}
              </button>
            </div>
          )}

          {/* Bottom Control Bar */}
          <div className="shrink-0 rounded-xl bg-[#0D0E13] border border-zinc-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => selfId && setSelectedProfileParticipantId(selfId)}
                className="flex items-center gap-2.5 text-left rounded-md hover:opacity-85 transition-opacity"
                title={t('room.viewProfileCardTitle')}
              >
                <Avatar src={avatar} nick={nick} size="sm" />
                <div className="min-w-0 hidden sm:block">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white max-w-[190px]">
                    {isSelfHost && (
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label={t('userModal.host')} />
                    )}
                    <OwnerName
                      nick={nick}
                      isAppOwner={!isQuickAccount && isAppOwner}
                      hasRedName={selfEffectiveHasRedName}
                      nameColor={selfEffectiveNameColor}
                      nameEffect={selfEffectiveNameEffect}
                      nameTag={selfEffectiveNameTag}
                      hasDiscord={selfEffectiveHasDiscord}
                      equippedBadges={!isQuickAccount ? selfEffectiveEquippedBadges : []}
                      showCallSantaHat={!isQuickAccount}
                    />
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-mono text-zinc-500">
                    <Lock className="w-2.5 h-2.5" />
                    <span>{userCode}</span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onToggleAppearOffline(!appearOffline)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                  appearOffline
                    ? 'bg-zinc-900 border-zinc-700 text-amber-300 hover:bg-zinc-800'
                    : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:bg-zinc-900'
                }`}
                title={
                  appearOffline
                    ? t('room.hideOnlineTitle')
                    : t('room.showOnlineTitle')
                }
              >
                {appearOffline ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">{t('lobby.invisible')}</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="hidden md:inline">{t('room.visible')}</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap justify-center">
              <select
                value={screenQuality}
                onChange={(e) => setScreenQuality(e.target.value as ScreenQualityPreset)}
                aria-label={t('room.streamQualityAria')}
                title={t('room.streamQualityTitle')}
                className="px-2.5 py-1.5 rounded-md bg-[#070709] border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-600 cursor-pointer"
              >
                <option value="1080p60">1080p · 60fps</option>
                <option value="1080p30">1080p · 30fps</option>
                <option value="720p60">720p · 60fps</option>
                <option value="720p30">720p · 30fps</option>
                <option value="480p24">{t('room.quality480Light')}</option>
              </select>

              {isSharing ? (
                <>
                  {togglePauseScreenShare && (() => {
                    const remainingSec =
                      isScreenPaused && screenPausedAt
                        ? Math.max(0, Math.ceil((120_000 - Math.max(0, brbNowMs - screenPausedAt)) / 1000))
                        : 120;
                    const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
                    const ss = String(remainingSec % 60).padStart(2, '0');
                    return (
                      <button
                        type="button"
                        onClick={() => void togglePauseScreenShare()}
                        title={isScreenPaused ? t('room.resumeScreenTitle') : t('room.pauseScreenTitle')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap tabular-nums ${
                          isScreenPaused
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 hover:bg-amber-500/30'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                        }`}
                      >
                        {isScreenPaused ? (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>{t('room.resumeScreenBrb', { time: `${mm}:${ss}` })}</span>
                          </>
                        ) : (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>{t('room.pauseScreenBrb')}</span>
                          </>
                        )}
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={stopScreenShare}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-red-600 text-white text-xs sm:text-sm font-semibold hover:bg-red-500 transition-colors whitespace-nowrap"
                  >
                    <MonitorOff className="w-4 h-4" />
                    <span>{t('room.stopScreen')}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void startScreenShare()}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-white text-black text-xs sm:text-sm font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                >
                  <MonitorUp className="w-4 h-4" />
                  <span>{t('room.shareScreen')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void toggleCamera()}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                  isCameraOn
                    ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {isCameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                <span className="hidden sm:inline">{isCameraOn ? t('room.cameraActive') : t('room.camera')}</span>
              </button>

              <span className="hidden md:block h-5 w-px bg-zinc-800 mx-0.5" aria-hidden="true" />

              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                  isMicOn
                    ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                    : 'bg-red-600/20 border-red-500/40 text-red-300 hover:bg-red-600/30'
                }`}
              >
                {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span className="hidden sm:inline">{isMicOn ? t('room.micOn') : t('room.microphone')}</span>
              </button>

              <button
                type="button"
                onClick={toggleDeafen}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                  isDeafened
                    ? 'bg-red-600/20 border-red-500/40 text-red-300 hover:bg-red-600/30'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
                title={isDeafened ? t('room.unmuteHeadphoneTitle') : t('room.muteHeadphoneTitle')}
                aria-label={isDeafened ? t('room.unmuteHeadphoneTitle') : t('room.muteHeadphoneTitle')}
              >
                {isDeafened ? (
                  <HeadphoneOff className="w-4 h-4" />
                ) : (
                  <Headphones className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">{isDeafened ? t('room.headphoneMuted') : t('room.headphone')}</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSidebarOpen((open) => !open)}
                className="relative inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap"
                title={sidebarOpen ? t('room.collapsePanel') : t('room.openPanel')}
              >
                {sidebarOpen ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
                <span className="hidden md:inline font-mono tabular-nums">
                  {t('room.inCallCount', {
                    count: `${participants.length}${maxParticipants !== null ? `/${maxParticipants}` : ''}`,
                  })}
                </span>
                {!sidebarOpen && (unreadCount > 0 || incomingJoinRequests.length > 0) && (
                  <span className="px-1.5 py-0.5 rounded bg-white text-black text-[10px] font-mono font-bold tabular-nums">
                    {unreadCount + incomingJoinRequests.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-red-600 text-white text-xs sm:text-sm font-semibold hover:bg-red-500 transition-colors whitespace-nowrap"
                title={t('room.leaveCallTitle')}
              >
                <PhoneOff className="w-4 h-4 shrink-0" />
                <span>{t('room.leaveCall')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Sidebar: Call | Minichat */}
        {sidebarOpen && (
          <aside className="w-full sm:w-88 shrink-0 border-l border-zinc-800/80 bg-[#0A0B0F] flex flex-col absolute sm:static inset-0 z-20">
            <div className="p-3 border-b border-zinc-800/80 flex items-center justify-between gap-2">
              <div className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#070709] border border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => setActiveTab('participants')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === 'participants'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('room.tabCall')} ({participants.length}
                    {maxParticipants !== null ? `/${maxParticipants}` : ''})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === 'chat'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('room.tabMinichat')}</span>
                  {unreadCount > 0 && activeTab !== 'chat' && (
                    <span className="font-mono text-[10px] text-white">({unreadCount})</span>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="sm:hidden p-2 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800"
                aria-label={t('room.closePanelAria')}
              >
                <PanelRightClose className="w-4 h-4" />
              </button>
            </div>

            {activeTab === 'participants' && (
              <div className="flex-1 flex flex-col min-h-0">
                {/* Host Settings Bar: Participant limit & Public/Private toggle */}
                <div className="px-3.5 py-2.5 border-b border-zinc-800/60 bg-[#090A0D] space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-zinc-400">
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>
                        {isSelfHost
                          ? isActualHost
                            ? t('room.youAreHost')
                            : t('room.hostOwner')
                          : t('room.roomLimit')}
                      </span>
                    </div>

                    {isSelfHost ? (
                      <select
                        value={maxParticipants ?? 0}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setRoomLimit(v === 0 ? null : v);
                        }}
                        aria-label={t('room.limitAria')}
                        className="px-2.5 py-1 rounded-md bg-[#070709] border border-zinc-800 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-zinc-600 cursor-pointer"
                      >
                        <option value={0}>{t('room.noLimit')}</option>
                        <option value={2}>{t('room.maxPeople', { n: 2 })}</option>
                        <option value={3}>{t('room.maxPeople', { n: 3 })}</option>
                        <option value={4}>{t('room.maxPeople', { n: 4 })}</option>
                        <option value={5}>{t('room.maxPeople', { n: 5 })}</option>
                        <option value={8}>{t('room.maxPeople', { n: 8 })}</option>
                        <option value={10}>{t('room.maxPeople', { n: 10 })}</option>
                        <option value={15}>{t('room.maxPeople', { n: 15 })}</option>
                        <option value={20}>{t('room.maxPeople', { n: 20 })}</option>
                      </select>
                    ) : (
                      <span className="font-mono text-[11px] text-zinc-300">
                        {maxParticipants === null ? t('room.noLimit') : t('room.maxShort', { n: maxParticipants })}
                      </span>
                    )}
                  </div>

                  {isSelfHost && !isQuickAccount && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800/60">
                      <span className="inline-flex items-center gap-1.5 text-zinc-400">
                        {isRoomPublic ? (
                          <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        )}
                        <span>{t('room.visibility')}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setRoomVisibility(!isRoomPublic, roomTitle)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                          isRoomPublic
                            ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300 hover:bg-emerald-900/50'
                            : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:bg-zinc-900'
                        }`}
                      >
                        {isRoomPublic ? t('room.publicSwitchToPrivate') : t('room.privateOpenPublic')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Join Requests for Host */}
                {isSelfHost && incomingJoinRequests.length > 0 && (
                  <div className="p-3 border-b border-amber-500/30 bg-amber-950/20 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{t('room.joinRequestsTitle', { count: incomingJoinRequests.length })}</span>
                    </div>
                    {incomingJoinRequests.map((req) => (
                      <div
                        key={req.requestId}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#0D0E13] border border-zinc-800"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar src={req.avatar} nick={req.nick} size="xs" />
                          <div className="min-w-0">
                            <OwnerName
                              nick={req.nick}
                              isAppOwner={req.isAppOwner}
                              hasRedName={req.hasRedName}
                              nameColor={req.nameColor}
                              nameEffect={req.nameEffect}
                              nameTag={req.nameTag}
                              hasDiscord={req.hasDiscord}
                              equippedBadges={req.equippedBadges}
                              className="text-xs font-medium text-white block"
                            />
                            <div className="text-[10px] font-mono text-zinc-500">
                              {req.userCode}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => respondToJoinRequest(req.requestId, true)}
                            className="px-2 py-1 rounded bg-white text-black text-[11px] font-semibold hover:bg-zinc-200"
                          >
                            {t('notif.accept')}
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToJoinRequest(req.requestId, false)}
                            className="px-2 py-1 rounded bg-zinc-800 text-zinc-300 text-[11px] hover:bg-zinc-700"
                          >
                            {t('notif.decline')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                  {participants.map((p) => {
                    const isSelf = p.id === selfId;
                    const isParticipantHost = p.isHost || p.id === hostId;
                    const peerMuted = Boolean(mutedPeerMics[p.id]);
                    const peerVol = peerVolumes[p.id] ?? 1;
                    const effectivePercent = peerMuted ? 0 : Math.round(peerVol * 100);
                    const normalizedCode = normalizeUserCode(p.userCode);
                    const canStyleParticipant =
                      !isQuickAccount && (isSelf || (isAppOwner && !p.isAppOwner));

                    return (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-lg hover:bg-zinc-900/70 transition-colors space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedProfileParticipantId(p.id)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-md focus:outline-none group/card"
                            title={t('room.viewFullProfileTitle', { nick: p.nick })}
                          >
                            <Avatar src={p.avatar} nick={p.nick} size="md" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                {isParticipantHost && (
                                  <span title={t('userModal.host')} className="shrink-0">
                                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                                  </span>
                                )}
                                <OwnerName
                                  nick={p.nick}
                                  isAppOwner={p.isAppOwner}
                                  hasRedName={p.hasRedName}
                                  nameColor={p.nameColor}
                                  nameEffect={p.nameEffect}
                                  nameTag={p.nameTag}
                                  hasDiscord={p.hasDiscord}
                                  equippedBadges={p.equippedBadges}
                                  showCallSantaHat
                                  className="text-sm font-medium text-white"
                                />
                                {isSelf && (
                                  <span className="text-[11px] text-zinc-500 shrink-0">{t('room.you')}</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 flex-wrap">
                                <span className="font-mono text-zinc-400 group-hover/card:text-zinc-200 transition-colors">
                                  {p.userCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                {p.isSharingScreen ? (
                                  <span className="text-zinc-200">{t('room.statusScreen')}</span>
                                ) : p.isCameraOn ? (
                                  <span className="text-emerald-400">{t('room.statusCamera')}</span>
                                ) : p.isMicOn ? (
                                  <span className="text-emerald-400">{t('room.statusMic')}</span>
                                ) : (
                                  <span>{t('room.statusInCall')}</span>
                                )}
                                {p.currentGame && (
                                  <span className="inline-flex items-center gap-1 text-zinc-300 truncate max-w-[130px]">
                                    · <Gamepad2 className="w-3 h-3 shrink-0" /> {p.currentGame}
                                  </span>
                                )}
                              </div>
                              {p.bio && (
                                <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                  {p.bio}
                                </p>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0 opacity-85 hover:opacity-100 transition-opacity">
                            {!isSelf && !p.isSharingScreen && p.userCode && (() => {
                              const until = screenRequestCooldowns?.[normalizedCode] ?? 0;
                              const cooldownSec = until > Date.now() ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : 0;
                              return (
                                <button
                                  type="button"
                                  disabled={cooldownSec > 0}
                                  onClick={() => onRequestFriendScreen(p.userCode)}
                                  className={`inline-flex items-center gap-1 p-1.5 rounded-md transition-colors ${
                                    cooldownSec > 0
                                      ? 'text-zinc-500 bg-zinc-900 cursor-not-allowed'
                                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                                  }`}
                                  title={
                                    cooldownSec > 0
                                      ? t('friends.waitSecTitle', { sec: cooldownSec })
                                      : t('friends.askScreenTitle', { nick: p.nick })
                                  }
                                  aria-label={
                                    cooldownSec > 0
                                      ? t('friends.waitSecTitle', { sec: cooldownSec })
                                      : t('friends.askScreenTitle', { nick: p.nick })
                                  }
                                >
                                  <MonitorUp className="w-3.5 h-3.5" />
                                  {cooldownSec > 0 && (
                                    <span className="text-[10px] font-mono leading-none">
                                      {cooldownSec}s
                                    </span>
                                  )}
                                </button>
                              );
                            })()}

                            {/* Open Name Color & Effect Studio (self for anyone non-quick; App Owner for non-owner peers) */}
                            {canStyleParticipant && (
                              <button
                                type="button"
                                onClick={() => setSelectedProfileParticipantId(p.id)}
                                className={`p-1.5 rounded-md transition-colors ${
                                  p.nameColor || isStylizedNameEffect(p.nameEffect) || p.hasRedName
                                    ? 'bg-zinc-800 text-white border border-zinc-700 hover:bg-zinc-700'
                                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                                }`}
                                title={
                                  isSelf
                                    ? t('room.styleSelfTitle')
                                    : t('room.styleOtherTitle', { nick: p.nick })
                                }
                                aria-label={
                                  isSelf
                                    ? t('room.styleSelfTitle')
                                    : t('room.styleOtherTitle', { nick: p.nick })
                                }
                              >
                                <Palette className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Host power: Pass host crown */}
                            {isSelfHost && !isSelf && p.id !== hostId && (
                              <button
                                type="button"
                                onClick={() => transferHost(p.id)}
                                className="p-1.5 rounded-md text-zinc-400 hover:text-amber-400 hover:bg-zinc-800 transition-colors"
                                title={t('room.transferHostTitle', { nick: p.nick })}
                                aria-label={t('room.transferHostTitle', { nick: p.nick })}
                              >
                                <Crown className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Host power: Force mute participant's mic */}
                            {isSelfHost && !isSelf && p.isMicOn && (
                              <button
                                type="button"
                                onClick={() => muteParticipant(p.id)}
                                className="p-1.5 rounded-md text-red-400 hover:text-red-300 hover:bg-red-950/60 transition-colors"
                                title={t('room.muteMicAllTitle', { nick: p.nick })}
                                aria-label={t('room.muteMicAllTitle', { nick: p.nick })}
                              >
                                <MicOff className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Host power: Kick participant from room */}
                            {isSelfHost && !isSelf && (
                              <button
                                type="button"
                                onClick={() => kickParticipant(p.id)}
                                className="p-1.5 rounded-md text-red-400 hover:text-white hover:bg-red-600/80 transition-colors"
                                title={t('room.kickTitle', { nick: p.nick })}
                                aria-label={t('room.kickTitle', { nick: p.nick })}
                              >
                                <UserX className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {p.isSharingScreen && (
                              <span className="p-1 text-zinc-200" title={t('room.transmittingScreenTitle')}>
                                <MonitorUp className="w-3.5 h-3.5" />
                              </span>
                            )}

                            {p.isCameraOn && (
                              <span className="p-1 text-emerald-400" title={t('userModal.cameraOn')}>
                                <Video className="w-3.5 h-3.5" />
                              </span>
                            )}

                            {p.isDeafened && (
                              <span className="p-1 text-red-400" title={t('room.headphoneMuted')}>
                                <HeadphoneOff className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Local per-user audio volume (only affects your own device, available to everyone) */}
                        {!isSelf && (
                          <div
                            className="flex items-center gap-2 pl-1 pt-1 border-t border-zinc-800/50"
                            title={t('userModal.volumeForYou')}
                          >
                            <button
                              type="button"
                              onClick={() => togglePeerMicMute(p.id)}
                              className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                              title={peerMuted || peerVol === 0 ? t('userModal.unmuteForYou') : t('userModal.muteForYou')}
                              aria-label={peerMuted || peerVol === 0 ? t('userModal.unmuteForYou') : t('userModal.muteForYou')}
                            >
                              {peerMuted || peerVol === 0 ? (
                                <VolumeX className="w-3.5 h-3.5 text-red-400" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                            </button>

                            <input
                              type="range"
                              min={0}
                              max={200}
                              step={5}
                              value={effectivePercent}
                              onChange={(e) => setPeerVolume(p.id, Number(e.target.value) / 100)}
                              aria-label={`${t('userModal.volumeForYou')} — ${p.nick}`}
                              className="flex-1 min-w-0 accent-white h-1 cursor-pointer"
                            />

                            <span
                              className={`text-[10px] font-mono w-10 text-right shrink-0 ${
                                effectivePercent > 100
                                  ? 'text-amber-300 font-semibold'
                                  : 'text-zinc-400'
                              }`}
                            >
                              {effectivePercent}%
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-3.5 border-t border-zinc-800/80 space-y-2.5 bg-[#090A0D]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-zinc-400">{t('room.roomInvite')}</span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setInviteBaseDraft(customInviteBase);
                          setInviteBaseError(null);
                          setEditingInviteBase((v) => !v);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 hover:text-white transition-colors"
                        title={t('room.changeLinkTitle')}
                      >
                        <Link2 className="w-3 h-3" />
                        <span>{editingInviteBase ? t('common.close') : t('room.changeLink')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        className="font-mono text-zinc-200 hover:text-white"
                      >
                        {copiedRoomCode ? t('room.codeCopied') : t('room.codeLabel', { roomId })}
                      </button>
                    </div>
                  </div>

                  {editingInviteBase && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        try {
                          const saved = setCustomInviteBaseUrl(inviteBaseDraft);
                          setCustomInviteBase(saved);
                          setInviteBaseDraft(saved);
                          setInviteBaseError(null);
                          setEditingInviteBase(false);
                        } catch (err) {
                          setInviteBaseError(
                            err instanceof Error ? err.message : t('room.invalidUrl')
                          );
                        }
                      }}
                      className="p-2.5 rounded-lg bg-[#070709] border border-zinc-800 space-y-2"
                    >
                      <label className="block text-[11px] text-zinc-400">
                        {t('room.baseSiteLabel')}
                      </label>
                      <input
                        type="text"
                        value={inviteBaseDraft}
                        onChange={(e) => {
                          setInviteBaseError(null);
                          setInviteBaseDraft(e.target.value);
                        }}
                        placeholder="Ex: https://gang-rec.onrender.com"
                        className="w-full px-2.5 py-1.5 rounded-md bg-[#0A0B0F] border border-zinc-800 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                      />
                      {inviteBaseError && (
                        <p className="text-[11px] text-red-400">{inviteBaseError}</p>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const reset = setCustomInviteBaseUrl('');
                            setCustomInviteBase(reset);
                            setInviteBaseDraft('');
                            setInviteBaseError(null);
                            setEditingInviteBase(false);
                          }}
                          className="text-[11px] text-zinc-400 hover:text-white"
                        >
                          {t('room.useAuto')}
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 rounded-md bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 transition-colors"
                        >
                          {t('room.saveLink')}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={inviteUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label={t('room.inviteUrlAria')}
                      className="flex-1 min-w-0 px-3 py-2 rounded-md bg-[#070709] border border-zinc-800 text-xs font-mono text-zinc-300 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="p-2 rounded-md bg-zinc-800 text-white hover:bg-zinc-700 transition-colors shrink-0"
                      title={t('room.copyLink')}
                      aria-label={t('room.copyLink')}
                    >
                      {copiedInvite ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {isAiStudioUrl && (
                    <p className="text-[11px] text-amber-300/90 leading-snug">
                      {t('room.aiStudioUrlWarning')}
                    </p>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'chat' && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-3.5 py-2 border-b border-zinc-800/60 bg-[#090A0D] text-[11px] text-zinc-500">
                  {t('room.minichatTempNotice')}
                </div>

                <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                  {messages.length === 0 ? (
                    <div className="text-center py-10 text-xs text-zinc-500">
                      {t('room.noMessagesYet')}
                    </div>
                  ) : (
                    messages.map((m) =>
                      m.kind === 'system' ? (
                        <div
                          key={m.id}
                          className="text-[11px] text-zinc-500 text-center py-1"
                        >
                          {m.text}
                        </div>
                      ) : (
                        <div key={m.id} className="flex items-start gap-2.5">
                          <Avatar src={m.senderAvatar} nick={m.senderNick} size="xs" className="mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline gap-2">
                              <OwnerName
                                nick={m.senderNick}
                                isAppOwner={m.senderIsAppOwner}
                                hasRedName={m.senderHasRedName}
                                nameColor={m.senderNameColor}
                                nameEffect={m.senderNameEffect}
                                nameTag={m.senderNameTag}
                                hasDiscord={m.senderHasDiscord}
                                equippedBadges={m.senderEquippedBadges}
                                showCallSantaHat
                                className="text-xs font-semibold text-zinc-200"
                              />
                              <span className="text-[10px] font-mono text-zinc-600 shrink-0">
                                {new Date(m.createdAt).toLocaleTimeString(
                                  language === 'en'
                                    ? 'en-US'
                                    : language === 'es'
                                      ? 'es-ES'
                                      : language === 'fr'
                                        ? 'fr-FR'
                                        : 'pt-BR',
                                  {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  }
                                )}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-300 leading-relaxed break-words mt-0.5">
                              {m.text}
                            </p>
                          </div>
                        </div>
                      )
                    )
                  )}
                  <div ref={chatBottomRef} />
                </div>

                <RoomChatForm onSend={sendChatMessage} />
              </div>
            )}
          </aside>
        )}
      </div>

      <ProfileModal
        isOpen={profileModalOpen}
        userCode={userCode}
        initialNick={nick}
        initialAvatar={avatar}
        initialBanner={banner}
        initialBio={bio}
        initialNameColor={selfEffectiveNameColor}
        initialNameEffect={selfEffectiveNameEffect}
        appearOffline={appearOffline}
        isAppOwner={isAppOwner}
        isQuickAccount={isQuickAccount}
        unlockedBadges={unlockedBadges}
        equippedBadges={selfEffectiveEquippedBadges}
        onToggleEquipBadge={onToggleEquipBadge}
        onClose={() => setProfileModalOpen(false)}
        onSave={handleProfileSave}
        onToggleAppearOffline={onToggleAppearOffline}
        accountAuth={accountAuth}
      />

      <UserProfileModal
        isOpen={Boolean(selectedProfileParticipant)}
        participant={selectedProfileParticipant}
        isSelf={Boolean(selectedProfileParticipant && selectedProfileParticipant.id === selfId)}
        isSelfHost={isSelfHost}
        isAppOwner={isAppOwner}
        isQuickAccount={isQuickAccount}
        hostId={hostId}
        isAlreadyFriend={false}
        friendRequestSent={false}
        peerVolume={
          selectedProfileParticipant ? (peerVolumes[selectedProfileParticipant.id] ?? 1) : 1
        }
        peerMuted={
          selectedProfileParticipant ? Boolean(mutedPeerMics[selectedProfileParticipant.id]) : false
        }
        screenRequestCooldownSec={(() => {
          if (!selectedProfileParticipant?.userCode) return 0;
          const until =
            screenRequestCooldowns?.[normalizeUserCode(selectedProfileParticipant.userCode)] ?? 0;
          return until > Date.now() ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : 0;
        })()}
        onClose={() => setSelectedProfileParticipantId(null)}
        onOpenSelfEditor={() => setProfileModalOpen(true)}
        onRequestScreen={onRequestFriendScreen}
        onTogglePeerMute={togglePeerMicMute}
        onChangePeerVolume={setPeerVolume}
        onTransferHost={transferHost}
        onMuteParticipant={muteParticipant}
        onKickParticipant={kickParticipant}
        onSetNameStyle={onSetParticipantNameStyle}
        onSetBetaThemeAccess={onSetParticipantBetaThemeAccess}
      />
    </div>
  );
}

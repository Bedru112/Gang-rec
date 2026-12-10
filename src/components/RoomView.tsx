import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bug,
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
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Music2,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  ScanSearch,
  Send,
  ShieldCheck,
  UserPlus,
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
import type {
  AppTheme,
  ChatMessage,
  FriendProfile,
  IncomingJoinRequest,
  JoinSource,
  LocalSavedAccountSlot,
  MusicSourceType,
  NameEffect,
  OAuthProvider,
  Participant,
  RoomMusicState,
  SavedAccountProfile,
  ScreenQualityPreset,
  ScreenReaction,
} from '../types/room';
import {
  buildCurrentOriginRoomUrl,
  buildInviteUrl,
  getCustomInviteBaseUrl,
  normalizeUserCode,
  setCustomInviteBaseUrl,
} from '../utils/avatar';
import { Avatar } from './Avatar';
import {
  MediaStage,
  RemoteAudioPlayer,
  type ActiveCameraStream,
  type ActiveScreenStream,
} from './MediaStage';
import { OwnerName } from './OwnerName';
import { ProfileModal } from './ProfileModal';
import { RoomMusicModal, useSyncedRoomMusicPlayback } from './RoomMusicModal';
import { ThemeSwitcher } from './ThemeSwitcher';
import { TopLeftFriendBar } from './TopLeftFriendBar';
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
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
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
  friends: FriendProfile[];
  sentFriendRequestCodes?: string[];
  friendFeedback: { type: 'error' | 'success'; text: string } | null;
  localScreenStream: MediaStream | null;
  hasLocalScreenAudio: boolean;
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
  musicState: RoomMusicState | null;
  onUpdateRoomMusic: (payload: {
    action: 'set' | 'play' | 'pause' | 'seek' | 'stop';
    trackId?: string;
    title?: string;
    artist?: string;
    sourceType?: MusicSourceType;
    sourceValue?: string;
    positionSec?: number;
  }) => void;
  onSetParticipantRedName: (targetParticipantId: string, enabled: boolean) => void;
  onSetParticipantNameStyle: (
    targetParticipantId: string,
    style: { nameColor: string | null; nameEffect: NameEffect; nameTag: string | null }
  ) => void;
  onRequestPeerMediaSync?: (peerId: string) => void;
  onOpenThemesStore?: () => void;
  onOpenFeedback?: () => void;
  startScreenShare: (preset?: ScreenQualityPreset) => Promise<boolean>;
  stopScreenShare: () => void;
  detectOpenGame: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  toggleMic: () => Promise<void>;
  toggleDeafen: () => void;
  updateProfile: (
    nick: string,
    avatar: string | null,
    bio?: string | null,
    banner?: string | null
  ) => void;
  onToggleAppearOffline: (next: boolean) => void;
  onUpdateGame: (game: string | null) => void;
  sendChatMessage: (text: string) => void;
  addFriendByCode: (code: string) => void;
  removeFriend: (code: string) => void;
  inviteFriendToRoom: (friendCode: string, roomId: string) => void;
  onRequestFriendScreen: (friendCode: string) => void;
  screenRequestCooldowns?: Record<string, number>;
  respondToJoinRequest: (requestId: string, accept: boolean) => void;
  setRoomLimit: (limit: number | null) => void;
  setRoomVisibility: (isPublic: boolean, roomTitle?: string | null) => void;
  transferHost: (targetParticipantId: string) => void;
  muteParticipant: (targetParticipantId: string) => void;
  kickParticipant: (targetParticipantId: string) => void;
  clearFriendFeedback: () => void;
  onSaveProfile: (
    nick: string,
    avatar: string | null,
    bio?: string | null,
    banner?: string | null
  ) => void;
  onSwitchRoom: (newRoomId: string, source?: JoinSource) => void;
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
  theme,
  onChangeTheme,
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
  friends,
  sentFriendRequestCodes = [],
  friendFeedback,
  localScreenStream,
  hasLocalScreenAudio,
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
  musicState,
  onUpdateRoomMusic,
  onSetParticipantRedName: _onSetParticipantRedName,
  onSetParticipantNameStyle,
  onRequestPeerMediaSync,
  onOpenThemesStore,
  onOpenFeedback,
  startScreenShare,
  stopScreenShare,
  detectOpenGame,
  toggleCamera,
  toggleMic,
  toggleDeafen,
  updateProfile,
  onToggleAppearOffline,
  onUpdateGame,
  sendChatMessage,
  addFriendByCode,
  removeFriend,
  inviteFriendToRoom,
  onRequestFriendScreen,
  screenRequestCooldowns,
  respondToJoinRequest,
  setRoomLimit,
  setRoomVisibility,
  transferHost,
  muteParticipant,
  kickParticipant,
  clearFriendFeedback,
  onSaveProfile,
  onSwitchRoom,
  onLeaveRoom,
  accountAuth,
}: RoomViewProps) {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [activeTab, setActiveTab] = useState<'participants' | 'chat'>('participants');
  const [chatText, setChatText] = useState('');
  const [gameDraft, setGameDraft] = useState(currentGame ?? '');
  const [gameFocused, setGameFocused] = useState(false);
  const [gameFeedback, setGameFeedback] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [selectedProfileParticipantId, setSelectedProfileParticipantId] = useState<string | null>(null);
  const [musicModalOpen, setMusicModalOpen] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.35);
  const [musicMuted, setMusicMuted] = useState(false);
  const [confirmGoHomeOpen, setConfirmGoHomeOpen] = useState(false);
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

  const lastMessageCountRef = useRef(messages.length);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useSyncedRoomMusicPlayback(musicState, musicVolume, musicMuted, isDeafened);

  useEffect(() => {
    setGameDraft(currentGame ?? '');
    setGameFeedback(null);
  }, [currentGame]);

  const gameMatch = useMemo(() => matchKnownGames(gameDraft, 6), [gameDraft]);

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

    const res = matchKnownGames(trimmed, 5);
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
          ? 'Esse jogo não existe na lista. Você quis dizer um destes?'
          : 'Jogo não reconhecido. Digite o nome de um jogo real.'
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
    nextBanner?: string | null
  ) => {
    const resolvedBanner = nextBanner !== undefined ? nextBanner : banner;
    onSaveProfile(nextNick, nextAvatar, nextBio, resolvedBanner);
    updateProfile(nextNick, nextAvatar, nextBio, resolvedBanner);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    sendChatMessage(chatText);
    setChatText('');
  };

  const togglePeerMicMute = (peerId: string) => {
    setMutedPeerMics((prev) => ({
      ...prev,
      [peerId]: !prev[peerId],
    }));
  };

  const setPeerVolume = (peerId: string, nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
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

  const friendCodeSet = useMemo(
    () => new Set(friends.map((f) => normalizeUserCode(f.userCode))),
    [friends]
  );

  const sentFriendRequestSet = useMemo(
    () => new Set(sentFriendRequestCodes.map(normalizeUserCode)),
    [sentFriendRequestCodes]
  );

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
    for (const f of friends) {
      if (f.online && f.currentGame && !map.has(f.userCode)) {
        map.set(f.userCode, {
          userCode: f.userCode,
          nick: f.nick,
          game: f.currentGame,
          isSharing: Boolean(f.isSharingScreen),
        });
      }
    }
    return Array.from(map.values());
  }, [participants, selfId, friends]);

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

      {/* Room Top Bar: Top-Left has logo + Add Friend by Code + Room Info */}
      <header className="min-h-14 py-1.5 shrink-0 border-b border-zinc-800/80 bg-[#0A0B0F] px-3 sm:px-4 flex flex-wrap items-center justify-between gap-3 z-30">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setConfirmGoHomeOpen(true)}
            title="Voltar para a tela inicial"
            aria-label="Voltar para a tela inicial do gang rec"
            className="flex items-center gap-2 shrink-0 hover:opacity-85 transition-opacity"
          >
            <img
              src="/assets/aistudio/cropped_circle_image__1__0b913316.png"
              alt="Logotipo do gang rec"
              width={32}
              height={32}
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover shrink-0"
            />
            <span className="font-display font-bold text-white tracking-tight hidden lg:inline">
              gang rec
            </span>
          </button>

          <TopLeftFriendBar
            userCode={userCode}
            friends={friends}
            friendFeedback={friendFeedback}
            activeRoomId={roomId}
            isQuickAccount={isQuickAccount}
            onAddFriend={addFriendByCode}
            onRemoveFriend={removeFriend}
            onInviteFriend={inviteFriendToRoom}
            onJoinFriendRoom={(targetRoomId) => onSwitchRoom(targetRoomId, 'friends')}
            onRequestFriendScreen={onRequestFriendScreen}
            screenRequestCooldowns={screenRequestCooldowns}
            onClearFeedback={clearFriendFeedback}
          />

          <span className="text-zinc-700 hidden md:inline" aria-hidden="true">
            /
          </span>

          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleCopyRoomCode}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-mono font-semibold text-white hover:text-zinc-300 transition-colors"
              title="Copiar código da sala"
            >
              <span>{roomId}</span>
              {copiedRoomCode ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-zinc-500" />
              )}
            </button>
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                isRoomPublic
                  ? 'bg-emerald-950/50 border-emerald-800/60 text-emerald-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
              title={roomTitle ? `${isRoomPublic ? 'Pública' : 'Privada'} · ${roomTitle}` : undefined}
            >
              {isRoomPublic ? (
                <>
                  <Globe className="w-3 h-3" />
                  <span>{roomTitle || 'Pública'}</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  <span>Privada</span>
                </>
              )}
            </span>
            <span className="text-zinc-700" aria-hidden="true">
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
                  ? 'Conectado'
                  : connectionStatus === 'reconnecting'
                    ? 'Reconectando...'
                    : 'Conectando...'}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeSwitcher
            theme={theme}
            onChangeTheme={onChangeTheme}
            onOpenThemesStore={onOpenThemesStore}
            compact
          />
          <button
            type="button"
            onClick={() => setMusicModalOpen(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
              musicState?.isPlaying
                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300 hover:bg-emerald-900/60'
                : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
            }`}
            title="Ouvir músicas juntos na call"
            aria-label="Abrir player de música da sala"
          >
            <Music2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline max-w-[110px] truncate">
              {musicState ? musicState.title : 'Música'}
            </span>
          </button>
          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-amber-300 hover:bg-zinc-800 transition-colors shrink-0"
              title="Reportar bug ou sugerir melhoria"
              aria-label="Reportar bug ou sugerir melhoria"
            >
              <Bug className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
          >
            {copiedInvite ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                <span>Link copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copiar link</span>
                <span className="sm:hidden">Link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap"
            title="Editar nick e foto"
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Perfil</span>
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs font-medium hover:text-red-400 hover:border-red-900/50 transition-colors whitespace-nowrap"
            title="Sair da call"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div className="flex-1 flex flex-col min-w-0 p-3 sm:p-4 gap-3">
          <MediaStage
            streams={activeScreenStreams}
            cameraStreams={activeCameraStreams}
            qualityPreset={screenQuality}
            onStartShare={() => void startScreenShare()}
            onToggleCamera={() => void toggleCamera()}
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
          />

          {/* Compact Corner Game Presence, Autocomplete Suggestions & Music Strip */}
          <div className="shrink-0 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B0C10] border border-zinc-800/80 text-xs relative">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitGameInput(gameDraft, true);
                }}
                className="flex items-center gap-1.5 min-w-0 relative"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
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
                      const res = matchKnownGames(gameDraft, 5);
                      if (res.isExactRealGame && res.exactCanonical) {
                        setGameFeedback(null);
                        setGameDraft(res.exactCanonical);
                        if (res.exactCanonical !== currentGame) {
                          onUpdateGame(res.exactCanonical);
                        }
                      } else if (gameDraft.trim() !== (currentGame ?? '')) {
                        setGameFeedback(
                          res.suggestions.length > 0
                            ? 'Esse jogo não existe na lista. Você quis dizer um destes?'
                            : 'Digite ou selecione um jogo real da lista.'
                        );
                      }
                    }}
                    maxLength={40}
                    placeholder="Qual jogo você está jogando?"
                    aria-label="Nome do jogo que você está jogando"
                    className="w-44 sm:w-52 px-2 py-1 rounded-lg bg-[#070709] border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                  />

                  {gameFocused && gameMatch.suggestions.length > 0 && !gameMatch.isExactRealGame && (
                    <div
                      role="listbox"
                      aria-label="Sugestões de jogos reais"
                      className="absolute left-0 bottom-full mb-1.5 w-64 max-h-52 overflow-y-auto rounded-xl bg-[#0D0E13] border border-zinc-700/90 shadow-2xl p-1.5 z-40 space-y-0.5"
                    >
                      <div className="px-2 py-1 text-[10px] font-medium text-zinc-400">
                        {gameMatch.isLikelyFakeSequel
                          ? 'Jogo parecido real:'
                          : 'Jogos reais sugeridos:'}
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
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{suggestion}</span>
                          <span className="text-[10px] text-emerald-400 shrink-0">Escolher</span>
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
                    title="Limpar jogo"
                    aria-label="Limpar jogo"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void detectOpenGame()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap"
                  title="Detectar automaticamente pela janela aberta do jogo"
                >
                  <ScanSearch className="w-3 h-3 text-violet-400" />
                  <span>Detectar jogo</span>
                </button>
              </form>

              <div className="flex items-center gap-2 overflow-x-auto max-w-full">
                {musicState && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#070709] border border-emerald-700/40 shrink-0">
                    <Music2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    <button
                      type="button"
                      onClick={() => setMusicModalOpen(true)}
                      className="text-zinc-200 font-medium truncate max-w-[130px] hover:text-white"
                      title="Abrir player da sala"
                    >
                      {musicState.title}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRoomMusic({ action: musicState.isPlaying ? 'pause' : 'play' })
                      }
                      className="p-0.5 rounded text-zinc-300 hover:text-white"
                      aria-label={musicState.isPlaying ? 'Pausar música' : 'Tocar música'}
                    >
                      {musicState.isPlaying ? (
                        <Pause className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMusicMuted((m) => !m)}
                      className="p-0.5 rounded text-zinc-400 hover:text-white"
                      aria-label={musicMuted ? 'Ativar música para mim' : 'Mutar música para mim'}
                    >
                      {musicMuted || isDeafened ? (
                        <VolumeX className="w-3 h-3 text-red-400" />
                      ) : (
                        <Volume2 className="w-3 h-3 text-emerald-400" />
                      )}
                    </button>
                  </div>
                )}

                {playingEntries.map((entry) => (
                  <div
                    key={entry.userCode}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#070709] border border-zinc-800 shrink-0"
                  >
                    <span className="text-zinc-300 font-medium truncate max-w-[90px]">
                      {entry.nick}
                    </span>
                    <span className="text-violet-300 truncate max-w-[120px]">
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
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                            cooldownSec > 0
                              ? 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
                              : 'bg-white text-black hover:bg-zinc-200'
                          }`}
                          title={
                            cooldownSec > 0
                              ? `Aguarde ${cooldownSec}s para pedir a tela novamente`
                              : `Pedir para ${entry.nick} compartilhar a tela`
                          }
                        >
                          <MonitorUp className="w-3 h-3" />
                          <span>{cooldownSec > 0 ? `Aguarde ${cooldownSec}s` : 'Pedir tela'}</span>
                        </button>
                      );
                    })()}
                  </div>
                ))}
              </div>
            </div>

            {gameFeedback && (
              <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-950/40 border border-amber-500/35 text-[11px] text-amber-200">
                <span>{gameFeedback}</span>
                {gameMatch.suggestions.slice(0, 4).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setGameDraft(suggestion);
                      setGameFeedback(null);
                      onUpdateGame(suggestion);
                    }}
                    className="px-2 py-0.5 rounded-md bg-white text-black font-semibold hover:bg-zinc-200 transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isSharing && !hasLocalScreenAudio && (
            <div
              role="status"
              className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-zinc-900/90 border border-zinc-700/80 text-xs text-zinc-200"
            >
              <div className="flex items-center gap-2 min-w-0">
                <VolumeX className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Sua tela está sem áudio. No Chrome, para jogos com som ou ao usar call em outro app, escolha <strong>Tela inteira</strong> e marque <strong>Compartilhar áudio do sistema</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void startScreenShare()}
                className="px-2.5 py-1 rounded-lg bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
              >
                Recompartilhar com áudio
              </button>
            </div>
          )}

          {screenQuality === '1080p60' && (
            <div
              role="alert"
              className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-950/70 border border-amber-500/40 text-xs text-amber-100"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  <strong>Aviso:</strong> 1080p · 60fps pode acabar travando a transmissão. Recomendamos usar <strong>720p · 30fps</strong>.
                </span>
              </div>
              {!isSharing && (
                <button
                  type="button"
                  onClick={() => setScreenQuality('720p30')}
                  className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[11px] font-semibold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
                >
                  Usar 720p · 30fps
                </button>
              )}
            </div>
          )}

          {/* Bottom Control Bar */}
          <div className="shrink-0 rounded-2xl bg-[#0D0E13] border border-zinc-800/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => selfId && setSelectedProfileParticipantId(selfId)}
                className="flex items-center gap-2.5 text-left rounded-lg hover:opacity-85 transition-opacity"
                title="Ver seu card de perfil"
              >
                <Avatar src={avatar} nick={nick} size="sm" />
                <div className="min-w-0 hidden sm:block">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white max-w-[190px]">
                    {isSelfHost && (
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Anfitrião" />
                    )}
                    <OwnerName
                      nick={nick}
                      isAppOwner={isAppOwner}
                      hasRedName={selfEffectiveHasRedName}
                      nameColor={selfEffectiveNameColor}
                      nameEffect={selfEffectiveNameEffect}
                      nameTag={selfEffectiveNameTag}
                      hasDiscord={selfEffectiveHasDiscord}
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
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap ${
                  appearOffline
                    ? 'bg-zinc-900 border-zinc-700 text-amber-300 hover:bg-zinc-800'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-900'
                }`}
                title={
                  appearOffline
                    ? 'Você está escondendo que está online (clique para ficar visível)'
                    : 'Clique para esconder que você está online'
                }
              >
                {appearOffline ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Invisível</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="hidden md:inline">Visível</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-center">
              <select
                value={screenQuality}
                onChange={(e) => setScreenQuality(e.target.value as ScreenQualityPreset)}
                disabled={isSharing}
                aria-label="Qualidade da transmissão"
                className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-600 disabled:opacity-50 cursor-pointer"
              >
                <option value="1080p60">1080p · 60fps</option>
                <option value="1080p30">1080p · 30fps</option>
                <option value="720p30">720p · 30fps</option>
              </select>

              {isSharing ? (
                <button
                  type="button"
                  onClick={stopScreenShare}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs sm:text-sm font-semibold hover:bg-red-500 transition-colors whitespace-nowrap"
                >
                  <MonitorOff className="w-4 h-4" />
                  <span>Parar tela</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startScreenShare()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white text-black text-xs sm:text-sm font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                >
                  <MonitorUp className="w-4 h-4" />
                  <span>Compartilhar tela</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void toggleCamera()}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                  isCameraOn
                    ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {isCameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                <span className="hidden sm:inline">{isCameraOn ? 'Câmera ativa' : 'Câmera'}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                  isMicOn
                    ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span className="hidden sm:inline">{isMicOn ? 'Mic ligado' : 'Microfone'}</span>
              </button>

              <button
                type="button"
                onClick={toggleDeafen}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                  isDeafened
                    ? 'bg-red-600/20 border-red-500/40 text-red-300 hover:bg-red-600/30'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
                title={isDeafened ? 'Desmutar seu fone' : 'Mutar seu próprio fone'}
                aria-label={isDeafened ? 'Desmutar fone' : 'Mutar fone'}
              >
                {isDeafened ? (
                  <HeadphoneOff className="w-4 h-4" />
                ) : (
                  <Headphones className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">{isDeafened ? 'Fone mutado' : 'Fone'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen((open) => !open)}
                className="relative inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap"
                title={sidebarOpen ? 'Recolher painel' : 'Abrir call, amigos e minichat'}
              >
                {sidebarOpen ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
                <span className="hidden md:inline font-mono">
                  {participants.length}
                  {maxParticipants !== null ? `/${maxParticipants}` : ''} na call
                </span>
                {!sidebarOpen && (unreadCount > 0 || incomingJoinRequests.length > 0) && (
                  <span className="px-1.5 py-0.5 rounded-md bg-white text-black text-[10px] font-mono font-bold">
                    {unreadCount + incomingJoinRequests.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Sidebar: Call | Minichat (Amigos fica na barra superior) */}
        {sidebarOpen && (
          <aside className="w-full sm:w-88 shrink-0 border-l border-zinc-800/80 bg-[#0B0C10] flex flex-col absolute sm:static inset-0 z-20">
            <div className="p-3 border-b border-zinc-800/80 flex items-center justify-between gap-2">
              <div className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-950 border border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => setActiveTab('participants')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === 'participants'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Call ({participants.length}
                    {maxParticipants !== null ? `/${maxParticipants}` : ''})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === 'chat'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>Minichat</span>
                  {unreadCount > 0 && activeTab !== 'chat' && (
                    <span className="font-mono text-[10px] text-white">({unreadCount})</span>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="sm:hidden p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                aria-label="Fechar painel"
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
                            ? 'Você é o anfitrião'
                            : 'Anfitrião (Dono)'
                          : 'Limite da sala'}
                      </span>
                    </div>

                    {isSelfHost ? (
                      <select
                        value={maxParticipants ?? 0}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setRoomLimit(v === 0 ? null : v);
                        }}
                        aria-label="Limite máximo de pessoas na sala"
                        className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-zinc-600 cursor-pointer"
                      >
                        <option value={0}>Sem limite</option>
                        <option value={2}>Máx 2 pessoas</option>
                        <option value={3}>Máx 3 pessoas</option>
                        <option value={4}>Máx 4 pessoas</option>
                        <option value={5}>Máx 5 pessoas</option>
                        <option value={8}>Máx 8 pessoas</option>
                        <option value={10}>Máx 10 pessoas</option>
                        <option value={15}>Máx 15 pessoas</option>
                        <option value={20}>Máx 20 pessoas</option>
                      </select>
                    ) : (
                      <span className="font-mono text-[11px] text-zinc-300">
                        {maxParticipants === null ? 'Sem limite' : `Máx ${maxParticipants}`}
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
                        <span>Visibilidade</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setRoomVisibility(!isRoomPublic, roomTitle)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                          isRoomPublic
                            ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300 hover:bg-emerald-900/50'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-900'
                        }`}
                      >
                        {isRoomPublic ? 'Pública (mudar para privada)' : 'Privada (abrir como pública)'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Join Requests for Host */}
                {isSelfHost && incomingJoinRequests.length > 0 && (
                  <div className="p-3 border-b border-amber-500/30 bg-amber-950/20 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Pedidos para entrar ({incomingJoinRequests.length})</span>
                    </div>
                    {incomingJoinRequests.map((req) => (
                      <div
                        key={req.requestId}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#0D0E13] border border-zinc-800"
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
                            className="px-2 py-1 rounded-md bg-white text-black text-[11px] font-semibold hover:bg-zinc-200"
                          >
                            Aceitar
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToJoinRequest(req.requestId, false)}
                            className="px-2 py-1 rounded-md bg-zinc-800 text-zinc-300 text-[11px] hover:bg-zinc-700"
                          >
                            Recusar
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
                    const isAlreadyFriend = friendCodeSet.has(normalizedCode);
                    const isFriendRequestSent = sentFriendRequestSet.has(normalizedCode);
                    const canOwnerStyle = isAppOwner && !isQuickAccount && (isSelf || !p.isAppOwner);

                    return (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-xl hover:bg-zinc-900/70 transition-colors space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedProfileParticipantId(p.id)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-lg focus:outline-none group/card"
                            title={`Ver perfil completo de ${p.nick}`}
                          >
                            <Avatar src={p.avatar} nick={p.nick} size="md" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                {isParticipantHost && (
                                  <span title="Anfitrião da sala" className="shrink-0">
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
                                  className="text-sm font-medium text-white"
                                />
                                {isSelf && (
                                  <span className="text-[11px] text-zinc-500 shrink-0">(você)</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 flex-wrap">
                                <span className="font-mono text-zinc-400 group-hover/card:text-zinc-200 transition-colors">
                                  {p.userCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                {p.isSharingScreen ? (
                                  <span className="text-zinc-200">Tela</span>
                                ) : p.isCameraOn ? (
                                  <span className="text-emerald-400">Câmera</span>
                                ) : p.isMicOn ? (
                                  <span className="text-emerald-400">Mic</span>
                                ) : (
                                  <span>Na call</span>
                                )}
                                {p.currentGame && (
                                  <span className="inline-flex items-center gap-1 text-violet-300 truncate max-w-[130px]">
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

                          <div className="flex items-center gap-1 shrink-0">
                            {!isQuickAccount && !isSelf && !isAlreadyFriend && p.userCode && (
                              isFriendRequestSent ? (
                                <span
                                  className="p-1.5 rounded-lg bg-emerald-950/50 border border-emerald-700/40 text-emerald-300 cursor-default"
                                  title={`Pedido de amizade enviado para ${p.nick}`}
                                  aria-label={`Pedido de amizade enviado para ${p.nick}`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => addFriendByCode(p.userCode)}
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                                  title={`Enviar convite de amizade para ${p.nick}`}
                                  aria-label={`Enviar convite de amizade para ${p.nick}`}
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}

                            {!isSelf && !p.isSharingScreen && p.userCode && (() => {
                              const until = screenRequestCooldowns?.[normalizedCode] ?? 0;
                              const cooldownSec = until > Date.now() ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : 0;
                              return (
                                <button
                                  type="button"
                                  disabled={cooldownSec > 0}
                                  onClick={() => onRequestFriendScreen(p.userCode)}
                                  className={`inline-flex items-center gap-1 p-1.5 rounded-lg transition-colors ${
                                    cooldownSec > 0
                                      ? 'text-zinc-500 bg-zinc-900 cursor-not-allowed'
                                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                                  }`}
                                  title={
                                    cooldownSec > 0
                                      ? `Aguarde ${cooldownSec}s para pedir novamente`
                                      : `Pedir para ${p.nick} compartilhar a tela`
                                  }
                                  aria-label={
                                    cooldownSec > 0
                                      ? `Aguarde ${cooldownSec} segundos para pedir tela de ${p.nick}`
                                      : `Pedir tela de ${p.nick}`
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

                            {/* App Owner power: Open Any-Color & Style Studio */}
                            {canOwnerStyle && (
                              <button
                                type="button"
                                onClick={() => setSelectedProfileParticipantId(p.id)}
                                className={`p-1.5 rounded-lg transition-colors ${
                                  p.nameColor || p.nameEffect === 'rainbow' || p.hasRedName
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40 hover:bg-purple-500/30'
                                    : 'text-zinc-400 hover:text-purple-300 hover:bg-zinc-800'
                                }`}
                                title={`Personalizar cor, efeito e tag de ${p.nick}`}
                                aria-label={`Personalizar cor, efeito e tag de ${p.nick}`}
                              >
                                <Palette className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Host power: Pass host crown */}
                            {isSelfHost && !isSelf && p.id !== hostId && (
                              <button
                                type="button"
                                onClick={() => transferHost(p.id)}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-400 hover:bg-zinc-800 transition-colors"
                                title={`Passar anfitrião para ${p.nick}`}
                                aria-label={`Passar anfitrião para ${p.nick}`}
                              >
                                <Crown className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Host power: Force mute participant's mic */}
                            {isSelfHost && !isSelf && p.isMicOn && (
                              <button
                                type="button"
                                onClick={() => muteParticipant(p.id)}
                                className="p-1.5 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-950/60 transition-colors"
                                title={`Mutar microfone de ${p.nick} para todos`}
                                aria-label={`Mutar microfone de ${p.nick}`}
                              >
                                <MicOff className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Host power: Kick participant from room */}
                            {isSelfHost && !isSelf && (
                              <button
                                type="button"
                                onClick={() => kickParticipant(p.id)}
                                className="p-1.5 rounded-lg text-red-400 hover:text-white hover:bg-red-600/80 transition-colors"
                                title={`Expulsar ${p.nick} da sala`}
                                aria-label={`Expulsar ${p.nick} da sala`}
                              >
                                <UserX className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {p.isSharingScreen && (
                              <span className="p-1 text-zinc-200" title="Transmitindo tela">
                                <MonitorUp className="w-3.5 h-3.5" />
                              </span>
                            )}

                            {p.isCameraOn && (
                              <span className="p-1 text-emerald-400" title="Câmera ligada">
                                <Video className="w-3.5 h-3.5" />
                              </span>
                            )}

                            {p.isDeafened && (
                              <span className="p-1 text-red-400" title="Fone mutado">
                                <HeadphoneOff className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Local per-user audio volume (only affects your own device, available to everyone) */}
                        {!isSelf && (
                          <div
                            className="flex items-center gap-2 pl-1 pt-1 border-t border-zinc-800/50"
                            title="Ajustar volume deste usuário apenas para você"
                          >
                            <button
                              type="button"
                              onClick={() => togglePeerMicMute(p.id)}
                              className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                              title={peerMuted || peerVol === 0 ? 'Desmutar só para você' : 'Silenciar só para você'}
                              aria-label={peerMuted || peerVol === 0 ? `Desmutar ${p.nick} para você` : `Silenciar ${p.nick} para você`}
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
                              max={100}
                              step={5}
                              value={effectivePercent}
                              onChange={(e) => setPeerVolume(p.id, Number(e.target.value) / 100)}
                              aria-label={`Volume de ${p.nick} só para você`}
                              className="flex-1 min-w-0 accent-white h-1 cursor-pointer"
                            />

                            <span className="text-[10px] font-mono text-zinc-400 w-9 text-right shrink-0">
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
                    <span className="font-medium text-zinc-400">Convite da sala</span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setInviteBaseDraft(customInviteBase);
                          setInviteBaseError(null);
                          setEditingInviteBase((v) => !v);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 hover:text-white transition-colors"
                        title="Alterar domínio/link base usado nos convites das calls"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>{editingInviteBase ? 'Fechar' : 'Mudar link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        className="font-mono text-zinc-200 hover:text-white"
                      >
                        {copiedRoomCode ? 'Código copiado' : `Código: ${roomId}`}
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
                            err instanceof Error ? err.message : 'URL inválida.'
                          );
                        }
                      }}
                      className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2"
                    >
                      <label className="block text-[11px] text-zinc-400">
                        Site base para os links de convite
                      </label>
                      <input
                        type="text"
                        value={inviteBaseDraft}
                        onChange={(e) => {
                          setInviteBaseError(null);
                          setInviteBaseDraft(e.target.value);
                        }}
                        placeholder="Ex: https://gangrec.onrender.com"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#070709] border border-zinc-800 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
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
                          Usar automático
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 rounded-lg bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 transition-colors"
                        >
                          Salvar link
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
                      aria-label="Link de convite da sala"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-mono text-zinc-300 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="p-2 rounded-xl bg-zinc-800 text-white hover:bg-zinc-700 transition-colors shrink-0"
                      title="Copiar link"
                      aria-label="Copiar link"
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
                      Links do AI Studio podem dar erro 403 para quem não tem acesso ao projeto. Hospede fora do AI Studio ou clique em <strong className="text-amber-200">Mudar link</strong> para usar seu próprio domínio.
                    </p>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'chat' && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-3.5 py-2 border-b border-zinc-800/60 bg-[#090A0D] text-[11px] text-zinc-500">
                  Minichat temporário · mensagens excluídas quando a call acabar
                </div>

                <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                  {messages.length === 0 ? (
                    <div className="text-center py-10 text-xs text-zinc-500">
                      Nenhuma mensagem ainda. Mande um oi na call.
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
                                className="text-xs font-semibold text-zinc-200"
                              />
                              <span className="text-[10px] font-mono text-zinc-600 shrink-0">
                                {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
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

                <form
                  onSubmit={handleSendChat}
                  className="p-3 border-t border-zinc-800/80 flex items-center gap-2 bg-[#090A0D]"
                >
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    maxLength={500}
                    placeholder="Mensagem na call..."
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                  />
                  <button
                    type="submit"
                    disabled={!chatText.trim()}
                    className="p-2 rounded-xl bg-white text-black hover:bg-zinc-200 disabled:opacity-40 transition-colors shrink-0"
                    aria-label="Enviar mensagem"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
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
        appearOffline={appearOffline}
        isQuickAccount={isQuickAccount}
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
        isAlreadyFriend={
          selectedProfileParticipant
            ? friendCodeSet.has(normalizeUserCode(selectedProfileParticipant.userCode))
            : false
        }
        friendRequestSent={
          selectedProfileParticipant
            ? sentFriendRequestSet.has(normalizeUserCode(selectedProfileParticipant.userCode))
            : false
        }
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
        onAddFriend={addFriendByCode}
        onRequestScreen={onRequestFriendScreen}
        onTogglePeerMute={togglePeerMicMute}
        onChangePeerVolume={setPeerVolume}
        onTransferHost={transferHost}
        onMuteParticipant={muteParticipant}
        onKickParticipant={kickParticipant}
        onSetNameStyle={onSetParticipantNameStyle}
      />

      <RoomMusicModal
        isOpen={musicModalOpen}
        musicState={musicState}
        localVolume={musicVolume}
        localMuted={musicMuted}
        isDeafened={isDeafened}
        onChangeLocalVolume={(vol) => {
          setMusicVolume(vol);
          if (vol > 0 && musicMuted) setMusicMuted(false);
        }}
        onToggleLocalMute={() => setMusicMuted((m) => !m)}
        onUpdateRoomMusic={onUpdateRoomMusic}
        onClose={() => setMusicModalOpen(false)}
      />

      {confirmGoHomeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-go-home-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#0D0E13] border border-zinc-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="confirm-go-home-title"
                  className="text-base font-display font-bold text-white"
                >
                  Sair da call e ir ao início?
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Você está em uma chamada ativa. Deseja encerrar a conexão com a sala e voltar para a tela inicial?
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmGoHomeOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                aria-label="Fechar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmGoHomeOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 transition-colors"
              >
                Continuar na call
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmGoHomeOpen(false);
                  onLeaveRoom();
                }}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-semibold transition-colors"
              >
                Sair e ir ao início
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

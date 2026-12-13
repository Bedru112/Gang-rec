import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SCREEN_REACTION_EMOJIS,
  normalizeBadgeList,
  normalizeEquippedBadges,
  type BadgeId,
  type ChatMessage,
  type ClientToServerMessage,
  type FriendProfile,
  type IncomingFriendRequest,
  type IncomingJoinRequest,
  type IncomingRoomInvite,
  type IncomingScreenRequest,
  type JoinSource,
  type NameEffect,
  type Participant,
  type PerformanceMode,
  type PublicRoomItem,
  type ScreenFocusMode,
  type ScreenQualityPreset,
  type ScreenReaction,
  type ServerToClientMessage,
  type VideoCodecPreference,
} from '../types/room';
import { matchDetectedWindowToKnownGame } from '../data/gamesCatalog';
import { normalizeUserCode } from '../utils/avatar';
import {
  playCallJoinSound,
  playCallLeaveSound,
  playCameraSound,
  playDeafenSound,
  playFriendRequestSound,
  playJoinRequestSound,
  playMicSound,
  playRoomInviteSound,
  playScreenNudgeSound,
  playScreenShareSound,
} from '../utils/sounds';

declare global {
  interface Window {
    gangRecDesktop?: {
      isDesktop?: boolean;
      detectGame?: () => Promise<string | null>;
      reloadApp?: () => Promise<boolean>;
      getVersion?: () => Promise<string>;
    };
  }
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 4,
  bundlePolicy: 'max-bundle',
};

const FRIENDS_STORAGE_KEY = 'gangrec_friends_v1';
const FRIENDS_CACHE_STORAGE_KEY = 'gangrec_friends_cache_v1';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';
export type JoinStatus = 'idle' | 'pending' | 'joined' | 'declined';

const SCREEN_REQUEST_COOLDOWN_MS = 15_000;
const SCREEN_REACTION_COOLDOWN_MS = 1_800;

interface PeerEntry {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  pendingNegotiation: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  screenSenders: RTCRtpSender[];
  cameraSenders: RTCRtpSender[];
  micSenders: RTCRtpSender[];
}

interface ScreenAudioGuardState {
  ctx: AudioContext;
  duckGain: GainNode;
  voiceNotch: BiquadFilterNode;
  mixerGain: GainNode;
  analyser: AnalyserNode;
  timeBuffer: Float32Array<ArrayBuffer>;
  connectedStreams: Map<string, MediaStreamAudioSourceNode>;
  timerId: number;
  holdUntil: number;
}

function getScreenBitrateBps(
  preset: ScreenQualityPreset,
  performanceMode: PerformanceMode = 'balanced'
): number {
  let base = 1_650_000;
  if (preset === '480p24') base = 850_000;
  else if (preset === '720p30') base = 1_650_000;
  else if (preset === '720p60') base = 2_400_000;
  else if (preset === '1080p30') base = 2_800_000;
  else if (preset === '1080p60') base = 4_200_000;

  if (performanceMode === 'lite') {
    return Math.max(550_000, Math.round(base * 0.78));
  }
  if (performanceMode === 'ultra') {
    return Math.min(5_500_000, Math.round(base * 1.2));
  }
  return base;
}

function getScreenTargetHeight(preset: ScreenQualityPreset): number {
  if (preset === '480p24') return 480;
  if (preset === '1080p30' || preset === '1080p60') return 1080;
  return 720;
}

function getScreenTargetFps(preset: ScreenQualityPreset): number {
  if (preset === '480p24') return 24;
  if (preset === '720p60' || preset === '1080p60') return 60;
  return 30;
}

function getEffectiveScreenTrackHint(
  focus: ScreenFocusMode,
  preset: ScreenQualityPreset
): 'detail' | 'motion' {
  if (focus === 'detail') return 'detail';
  if (focus === 'motion') return 'motion';
  return getScreenTargetFps(preset) >= 60 ? 'motion' : 'detail';
}

function getDegradationPreference(focus: ScreenFocusMode): RTCDegradationPreference {
  if (focus === 'detail') return 'maintain-resolution';
  if (focus === 'motion') return 'maintain-framerate';
  return 'balanced';
}

function applyPreferredVideoCodecs(
  pc: RTCPeerConnection,
  preferredCodec: VideoCodecPreference = 'vp8'
) {
  try {
    if (typeof RTCRtpSender === 'undefined' || typeof RTCRtpSender.getCapabilities !== 'function') {
      return;
    }
    const caps = RTCRtpSender.getCapabilities('video');
    if (!caps?.codecs || caps.codecs.length === 0) return;

    const getPriority = (mimeType: string): number | null => {
      const m = mimeType.toLowerCase();
      if (m !== 'video/vp8' && m !== 'video/vp9' && m !== 'video/h264' && m !== 'video/av1') {
        return null;
      }
      if (preferredCodec === 'h264') {
        if (m === 'video/h264') return 0;
        if (m === 'video/vp8') return 1;
        if (m === 'video/vp9') return 2;
        return 3;
      }
      if (preferredCodec === 'vp9') {
        if (m === 'video/vp9') return 0;
        if (m === 'video/vp8') return 1;
        if (m === 'video/h264') return 2;
        return 3;
      }
      if (m === 'video/vp8') return 0;
      if (m === 'video/h264') return 1;
      if (m === 'video/vp9') return 2;
      return 3;
    };

    const primary = caps.codecs
      .filter((c) => getPriority(c.mimeType) !== null)
      .sort((a, b) => (getPriority(a.mimeType) ?? 9) - (getPriority(b.mimeType) ?? 9));
    const auxiliary = caps.codecs.filter((c) => getPriority(c.mimeType) === null);
    const ordered = [...primary, ...auxiliary];

    for (const transceiver of pc.getTransceivers()) {
      if (
        (transceiver.sender.track?.kind === 'video' || transceiver.receiver.track?.kind === 'video') &&
        typeof transceiver.setCodecPreferences === 'function'
      ) {
        try {
          transceiver.setCodecPreferences(ordered);
        } catch {
          // Ignore unsupported codec subset on specific transceivers
        }
      }
    }
  } catch {
    // Ignore if browser rejects codec preference reordering
  }
}

async function applyVideoSenderLimits(
  sender: RTCRtpSender,
  maxBitrate: number,
  maxFramerate?: number,
  options?: {
    degradationPreference?: RTCDegradationPreference;
    scaleResolutionDownBy?: number;
    highPriority?: boolean;
  }
) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    const enc = params.encodings[0] as RTCRtpEncodingParameters & { networkPriority?: string };
    enc.maxBitrate = maxBitrate;
    if (maxFramerate) {
      enc.maxFramerate = maxFramerate;
    }
    if (options?.scaleResolutionDownBy && options.scaleResolutionDownBy >= 1) {
      enc.scaleResolutionDownBy = options.scaleResolutionDownBy;
    }
    if (options?.highPriority) {
      enc.priority = 'high';
      enc.networkPriority = 'high';
    }
    params.degradationPreference = options?.degradationPreference ?? 'balanced';
    await sender.setParameters(params);
  } catch {
    // Ignore if browser rejects parameter update
  }
}

async function applyAudioSenderLimits(sender: RTCRtpSender, maxBitrate = 128_000) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = maxBitrate;
    await sender.setParameters(params);
  } catch {
    // Ignore if browser rejects parameter update
  }
}

interface UseGangRoomOptions {
  roomId: string | null;
  joinSource: JoinSource;
  requestedRoomPublic: boolean;
  requestedRoomTitle: string | null;
  userCode: string;
  nick: string;
  avatar: string | null;
  banner: string | null;
  bio: string | null;
  appearOffline: boolean;
  isQuickAccount?: boolean;
  authToken?: string | null;
  iceServers?: RTCIceServer[];
  currentGame: string | null;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  defaultScreenQuality?: ScreenQualityPreset;
  performanceMode?: PerformanceMode;
  screenFocus?: ScreenFocusMode;
  preferredCodec?: VideoCodecPreference;
  screenBitrateKbps?: number;
  screenFramerateCap?: 0 | 15 | 24 | 30 | 60;
  screenResolutionScale?: 1 | 1.33 | 2;
  adaptiveBitrateEnabled?: boolean;
  autoDetectGame?: boolean;
  micGainPercent?: number;
  micDeviceId?: string;
  micNoiseSuppression?: boolean;
  micEchoCancellation?: boolean;
  micAutoGainControl?: boolean;
  screenAudioEchoGuard?: boolean;
  onSyncSelfNameStyle?: (nameColor: string | null, nameEffect: NameEffect | null) => void;
  onSyncSelfBadges?: (unlockedBadges: BadgeId[], equippedBadges: BadgeId[]) => void;
  onAutoSetGame: (game: string) => void;
  onUnlockAppOwner: () => void;
  onTriggerJumpscare: () => void;
  onKickedFromRoom?: (roomId: string, byNick: string) => void;
}

function areFriendListsEqual(a: FriendProfile[], b: FriendProfile[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const fa = a[i];
    const fb = b[i];
    if (
      fa.userCode !== fb.userCode ||
      fa.nick !== fb.nick ||
      fa.avatar !== fb.avatar ||
      (fa.banner ?? null) !== (fb.banner ?? null) ||
      (fa.bio ?? null) !== (fb.bio ?? null) ||
      fa.isAppOwner !== fb.isAppOwner ||
      Boolean(fa.hasRedName) !== Boolean(fb.hasRedName) ||
      (fa.nameColor ?? null) !== (fb.nameColor ?? null) ||
      (fa.nameEffect ?? null) !== (fb.nameEffect ?? null) ||
      (fa.nameTag ?? null) !== (fb.nameTag ?? null) ||
      Boolean(fa.hasDiscord) !== Boolean(fb.hasDiscord) ||
      JSON.stringify(fa.equippedBadges ?? []) !== JSON.stringify(fb.equippedBadges ?? []) ||
      JSON.stringify(fa.unlockedBadges ?? []) !== JSON.stringify(fb.unlockedBadges ?? []) ||
      fa.online !== fb.online ||
      fa.currentRoomId !== fb.currentRoomId ||
      fa.currentGame !== fb.currentGame ||
      Boolean(fa.isSharingScreen) !== Boolean(fb.isSharingScreen)
    ) {
      return false;
    }
  }
  return true;
}

function extractGameNameFromTrackLabel(label: string): string | null {
  let cleaned = label.trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (
    lower.startsWith('screen:') ||
    lower.startsWith('window:') ||
    lower.startsWith('web-contents-media-stream') ||
    lower.includes('entire screen') ||
    lower.includes('tela inteira') ||
    lower === 'monitor' ||
    lower.startsWith('monitor ') ||
    lower.startsWith('display ') ||
    lower === 'tab' ||
    lower.startsWith('tab:') ||
    lower.includes('gang rec')
  ) {
    return null;
  }
  cleaned = cleaned
    .replace(/\s*[-–—]\s*(Google Chrome|Microsoft Edge|Mozilla Firefox|Opera|Brave)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  return matchDetectedWindowToKnownGame(cleaned);
}

function getDisplayVideoConstraints(
  preset: ScreenQualityPreset,
  fpsCap = 0
): MediaTrackConstraints {
  const capFps = (fps: number) => (fpsCap > 0 ? Math.min(fps, fpsCap) : fps);
  if (preset === '480p24') {
    const fps = capFps(24);
    return {
      width: { ideal: 854, max: 854 },
      height: { ideal: 480, max: 480 },
      frameRate: { ideal: fps, max: fps },
    };
  }
  if (preset === '720p60') {
    const fps = capFps(60);
    return {
      width: { ideal: 1280, max: 1280 },
      height: { ideal: 720, max: 720 },
      frameRate: { ideal: fps, max: fps },
    };
  }
  if (preset === '1080p60') {
    const fps = capFps(60);
    return {
      width: { ideal: 1920, max: 1920 },
      height: { ideal: 1080, max: 1080 },
      frameRate: { ideal: fps, max: fps },
    };
  }
  if (preset === '1080p30') {
    const fps = capFps(30);
    return {
      width: { ideal: 1920, max: 1920 },
      height: { ideal: 1080, max: 1080 },
      frameRate: { ideal: fps, max: fps },
    };
  }
  const fps = capFps(30);
  return {
    width: { ideal: 1280, max: 1280 },
    height: { ideal: 720, max: 720 },
    frameRate: { ideal: fps, max: fps },
  };
}

function supportsRestrictOwnAudioConstraint(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getSupportedConstraints) {
      return false;
    }
    const supported = navigator.mediaDevices.getSupportedConstraints() as Record<string, boolean>;
    return Boolean(supported?.restrictOwnAudio);
  } catch {
    return false;
  }
}

function getDisplayConstraints(
  preset: ScreenQualityPreset,
  enableEchoGuard: boolean,
  fpsCap = 0
): DisplayMediaStreamOptions {
  const video = getDisplayVideoConstraints(preset, fpsCap);
  const audio: MediaTrackConstraints & Record<string, unknown> = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    suppressLocalAudioPlayback: false,
  };
  if (enableEchoGuard && supportsRestrictOwnAudioConstraint()) {
    audio.restrictOwnAudio = true;
  }

  return {
    video,
    audio,
    systemAudio: 'include',
    windowAudio: 'window',
  } as DisplayMediaStreamOptions;
}

function loadStoredFriendCodes(): string[] {
  try {
    const raw = localStorage.getItem(FRIENDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((c) => normalizeUserCode(String(c))).filter(Boolean);
    }
  } catch {
    // ignore
  }
  return [];
}

function saveStoredFriendCodes(codes: string[]) {
  try {
    localStorage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify(codes));
  } catch {
    // ignore
  }
}

function loadCachedFriendsMap(): Record<string, FriendProfile> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(FRIENDS_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, FriendProfile> = {};
    for (const [rawCode, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Partial<FriendProfile>;
      const code = normalizeUserCode(typeof item.userCode === 'string' ? item.userCode : rawCode);
      if (!code) continue;
      out[code] = {
        userCode: code,
        nick: typeof item.nick === 'string' && item.nick.trim() ? item.nick : code,
        avatar: typeof item.avatar === 'string' && item.avatar.trim() ? item.avatar : null,
        banner: typeof item.banner === 'string' && item.banner.trim() ? item.banner : null,
        bio: typeof item.bio === 'string' && item.bio.trim() ? item.bio : null,
        isAppOwner: Boolean(item.isAppOwner),
        hasRedName: Boolean(item.hasRedName),
        nameColor: typeof item.nameColor === 'string' ? item.nameColor : null,
        nameEffect: item.nameEffect ?? null,
        nameTag: typeof item.nameTag === 'string' ? item.nameTag : null,
        hasDiscord: Boolean(item.hasDiscord),
        online: false,
        currentRoomId: null,
        currentGame: null,
        isSharingScreen: false,
      };
    }
    return out;
  } catch {
    return {};
  }
}

function saveCachedFriends(list: FriendProfile[]) {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadCachedFriendsMap();
    for (const f of list) {
      const code = normalizeUserCode(f.userCode);
      if (!code) continue;
      if (f.profileKnown === false && existing[code]) continue;
      if (f.nick === code && !f.avatar && existing[code]) continue;
      existing[code] = {
        userCode: code,
        nick: f.nick,
        avatar: f.avatar ?? null,
        banner: f.banner ?? null,
        bio: f.bio ?? null,
        isAppOwner: Boolean(f.isAppOwner),
        hasRedName: Boolean(f.hasRedName),
        nameColor: f.nameColor ?? null,
        nameEffect: f.nameEffect ?? null,
        nameTag: f.nameTag ?? null,
        hasDiscord: Boolean(f.hasDiscord),
        online: false,
        currentRoomId: null,
        currentGame: null,
        isSharingScreen: false,
      };
    }
    const keys = Object.keys(existing);
    if (keys.length > 100) {
      for (const k of keys.slice(0, keys.length - 100)) {
        delete existing[k];
      }
    }
    localStorage.setItem(FRIENDS_CACHE_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage quota errors
  }
}

function mergeFriendProfilesWithCache(
  incomingList: FriendProfile[],
  prevList: FriendProfile[]
): FriendProfile[] {
  const cachedMap = loadCachedFriendsMap();
  const prevMap = new Map(prevList.map((f) => [normalizeUserCode(f.userCode), f]));
  return incomingList.map((incoming) => {
    const code = normalizeUserCode(incoming.userCode);
    const cached = prevMap.get(code) ?? cachedMap[code];
    const isUnknownPlaceholder =
      incoming.profileKnown === false ||
      (incoming.nick === code && !incoming.avatar);
    if (isUnknownPlaceholder && cached) {
      return {
        ...cached,
        online: incoming.online,
        currentRoomId: incoming.currentRoomId,
        currentGame: incoming.currentGame,
        isSharingScreen: incoming.isSharingScreen,
      };
    }
    if (!incoming.avatar && cached?.avatar && incoming.nick === code) {
      return {
        ...incoming,
        nick: cached.nick || incoming.nick,
        avatar: cached.avatar,
        banner: incoming.banner ?? cached.banner ?? null,
        bio: incoming.bio ?? cached.bio ?? null,
      };
    }
    return incoming;
  });
}

function createBrbCanvasStream(): MediaStream {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bg.addColorStop(0, '#07080D');
    bg.addColorStop(0.55, '#0F111A');
    bg.addColorStop(1, '#090A10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, canvas.width - 88, canvas.height - 88);

    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 110, canvas.height / 2 - 122, 220, 42, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FCD34D';
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JÁ VOLTO', canvas.width / 2, canvas.height / 2 - 101);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 44px system-ui, -apple-system, sans-serif';
    ctx.fillText('Tela pausada temporariamente', canvas.width / 2, canvas.height / 2 - 14);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      'Modo privacidade ativo · áudio da tela silenciado',
      canvas.width / 2,
      canvas.height / 2 + 44
    );

    ctx.fillStyle = '#71717A';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      'Retorna em instantes (encerra automaticamente após 2 min)',
      canvas.width / 2,
      canvas.height / 2 + 96
    );
  }
  const stream = canvas.captureStream(1);
  const track = stream.getVideoTracks()[0];
  if (track) {
    try {
      track.contentHint = 'text';
    } catch {
      // ignore
    }
  }
  return stream;
}

export function useGangRoom({
  roomId,
  joinSource,
  requestedRoomPublic,
  requestedRoomTitle,
  userCode,
  nick,
  avatar,
  banner,
  bio,
  appearOffline,
  isQuickAccount = false,
  authToken = null,
  iceServers,
  currentGame,
  nameColor = null,
  nameEffect = 'none',
  unlockedBadges = [],
  equippedBadges = [],
  defaultScreenQuality = '720p30',
  performanceMode = 'balanced',
  screenFocus = 'detail',
  preferredCodec = 'vp8',
  screenBitrateKbps = 0,
  screenFramerateCap = 0,
  screenResolutionScale = 1,
  adaptiveBitrateEnabled = true,
  autoDetectGame = true,
  micGainPercent = 100,
  micDeviceId = 'default',
  micNoiseSuppression = true,
  micEchoCancellation = true,
  micAutoGainControl = true,
  screenAudioEchoGuard = true,
  onSyncSelfNameStyle,
  onSyncSelfBadges,
  onAutoSetGame,
  onUnlockAppOwner,
  onTriggerJumpscare,
  onKickedFromRoom,
}: UseGangRoomOptions) {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [joinStatus, setJoinStatus] = useState<JoinStatus>('idle');
  const [joinDeclinedReason, setJoinDeclinedReason] = useState<string | null>(null);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [hostId, setHostId] = useState<string | null>(null);
  const [maxParticipants, setMaxParticipants] = useState<number | null>(null);
  const [isRoomPublic, setIsRoomPublic] = useState<boolean>(false);
  const [roomTitle, setRoomTitle] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomItem[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nickError, setNickError] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [screenBlockedByIframe, setScreenBlockedByIframe] = useState(false);

  const [canCreateThemes, setCanCreateThemes] = useState(false);
  const [friendCodes, setFriendCodes] = useState<string[]>(() => loadStoredFriendCodes());
  const [friends, setFriends] = useState<FriendProfile[]>(() => {
    if (isQuickAccount) return [];
    const codes = loadStoredFriendCodes();
    const cached = loadCachedFriendsMap();
    return codes
      .map((code) => cached[normalizeUserCode(code)])
      .filter((item): item is FriendProfile => Boolean(item));
  });
  const [sentFriendRequestCodes, setSentFriendRequestCodes] = useState<string[]>([]);
  const [friendFeedback, setFriendFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<IncomingFriendRequest[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<IncomingRoomInvite[]>([]);
  const [incomingJoinRequests, setIncomingJoinRequests] = useState<IncomingJoinRequest[]>([]);
  const [incomingScreenRequests, setIncomingScreenRequests] = useState<IncomingScreenRequest[]>([]);
  const [screenRequestCooldowns, setScreenRequestCooldowns] = useState<Record<string, number>>({});

  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [hasLocalScreenAudio, setHasLocalScreenAudio] = useState(false);
  const [isScreenPaused, setIsScreenPaused] = useState(false);
  const [screenPausedAt, setScreenPausedAt] = useState<number | null>(null);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localMicStream, setLocalMicStream] = useState<MediaStream | null>(null);
  const [isDeafened, setIsDeafened] = useState(false);
  const [screenQuality, setScreenQuality] = useState<ScreenQualityPreset>(defaultScreenQuality);
  const [remoteStreamsByPeer, setRemoteStreamsByPeer] = useState<Record<string, MediaStream[]>>({});
  const [screenReactions, setScreenReactions] = useState<ScreenReaction[]>([]);
  const [reactionsEnabled, setReactionsEnabled] = useState<boolean>(true);
  const [reactionCooldownUntil, setReactionCooldownUntil] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const selfIdRef = useRef<string | null>(null);
  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const rtcConfigRef = useRef<RTCConfiguration>(RTC_CONFIG);
  const syncRequestThrottleRef = useRef<Record<string, number>>({});
  const localScreenRef = useRef<MediaStream | null>(null);
  const unpausedScreenRef = useRef<MediaStream | null>(null);
  const rawLocalScreenRef = useRef<MediaStream | null>(null);
  const pauseCanvasStreamRef = useRef<MediaStream | null>(null);
  const pauseAutoStopTimerRef = useRef<number | null>(null);
  const isScreenPausedRef = useRef<boolean>(false);
  const screenPausedAtRef = useRef<number | null>(null);
  const autoMicTriggeredForRoomRef = useRef<string | null>(null);
  const screenAudioGuardRef = useRef<ScreenAudioGuardState | null>(null);
  const remoteStreamsByPeerRef = useRef<Record<string, MediaStream[]>>({});
  const participantsRef = useRef<Participant[]>([]);
  const localCameraRef = useRef<MediaStream | null>(null);
  const localMicRef = useRef<MediaStream | null>(null);
  const rawLocalMicRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micSourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micGainNodeRef = useRef<GainNode | null>(null);
  const micDestNodeRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const activeMicDeviceRef = useRef<string>(micDeviceId);
  const isDeafenedRef = useRef(false);
  const screenQualityRef = useRef<ScreenQualityPreset>(defaultScreenQuality);
  const performanceModeRef = useRef<PerformanceMode>(performanceMode);
  const screenFocusRef = useRef<ScreenFocusMode>(screenFocus);
  const preferredCodecRef = useRef<VideoCodecPreference>(preferredCodec);
  const screenBitrateKbpsRef = useRef<number>(screenBitrateKbps);
  const screenFramerateCapRef = useRef<number>(screenFramerateCap);
  const screenResolutionScaleRef = useRef<number>(screenResolutionScale);
  const adaptiveBitrateEnabledRef = useRef<boolean>(adaptiveBitrateEnabled);
  const autoDetectGameRef = useRef<boolean>(autoDetectGame);
  const micGainPercentRef = useRef<number>(micGainPercent);
  const micDeviceIdRef = useRef<string>(micDeviceId);
  const micNoiseSuppressionRef = useRef<boolean>(micNoiseSuppression);
  const micEchoCancellationRef = useRef<boolean>(micEchoCancellation);
  const micAutoGainControlRef = useRef<boolean>(micAutoGainControl);
  const screenAudioEchoGuardRef = useRef<boolean>(screenAudioEchoGuard);
  const roomIdRef = useRef<string | null>(roomId);
  const joinSourceRef = useRef<JoinSource>(joinSource);
  const requestedRoomPublicRef = useRef<boolean>(requestedRoomPublic);
  const requestedRoomTitleRef = useRef<string | null>(requestedRoomTitle);
  const prevRoomIdRef = useRef<string | null>(null);
  const playedJoinForRoomRef = useRef<string | null>(null);
  const userCodeRef = useRef(userCode);
  const nickRef = useRef(nick);
  const avatarRef = useRef(avatar);
  const bannerRef = useRef(banner);
  const bioRef = useRef(bio);
  const appearOfflineRef = useRef(appearOffline);
  const isQuickAccountRef = useRef(isQuickAccount);
  const authTokenRef = useRef(authToken);
  const currentGameRef = useRef(currentGame);
  const nameColorRef = useRef(nameColor);
  const nameEffectRef = useRef(nameEffect);
  const unlockedBadgesRef = useRef(unlockedBadges);
  const equippedBadgesRef = useRef(equippedBadges);
  const onSyncSelfNameStyleRef = useRef(onSyncSelfNameStyle);
  const onSyncSelfBadgesRef = useRef(onSyncSelfBadges);
  const friendCodesRef = useRef(friendCodes);
  const onKickedFromRoomRef = useRef(onKickedFromRoom);
  const reconnectTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const lastRegisteredCodeRef = useRef(userCode);
  const lastRegisteredQuickRef = useRef(isQuickAccount);
  const lastRegisteredAuthTokenRef = useRef(authToken);
  const screenRequestCooldownsRef = useRef<Record<string, number>>({});
  const reactionCooldownUntilRef = useRef<number>(0);
  const reactionsEnabledRef = useRef<boolean>(true);
  const screenAdaptiveStepRef = useRef<number>(0);
  const screenCongestionTicksRef = useRef<number>(0);
  const screenRecoveryTicksRef = useRef<number>(0);
  const adaptiveNoticeShownRef = useRef<boolean>(false);
  const reactionTimersRef = useRef<Map<string, number>>(new Map());

  roomIdRef.current = roomId;
  joinSourceRef.current = joinSource;
  requestedRoomPublicRef.current = requestedRoomPublic;
  requestedRoomTitleRef.current = requestedRoomTitle;
  userCodeRef.current = userCode;
  nickRef.current = nick;
  avatarRef.current = avatar;
  bannerRef.current = banner;
  bioRef.current = bio;
  appearOfflineRef.current = appearOffline;
  isQuickAccountRef.current = isQuickAccount;
  authTokenRef.current = authToken;
  currentGameRef.current = currentGame;
  nameColorRef.current = nameColor;
  nameEffectRef.current = nameEffect;
  unlockedBadgesRef.current = unlockedBadges;
  equippedBadgesRef.current = equippedBadges;
  onSyncSelfNameStyleRef.current = onSyncSelfNameStyle;
  onSyncSelfBadgesRef.current = onSyncSelfBadges;
  friendCodesRef.current = friendCodes;
  onKickedFromRoomRef.current = onKickedFromRoom;
  screenQualityRef.current = screenQuality;
  performanceModeRef.current = performanceMode;
  screenFocusRef.current = screenFocus;
  preferredCodecRef.current = preferredCodec;
  screenBitrateKbpsRef.current = screenBitrateKbps;
  screenFramerateCapRef.current = screenFramerateCap;
  screenResolutionScaleRef.current = screenResolutionScale;
  adaptiveBitrateEnabledRef.current = adaptiveBitrateEnabled;
  autoDetectGameRef.current = autoDetectGame;
  micGainPercentRef.current = micGainPercent;
  micDeviceIdRef.current = micDeviceId;
  micNoiseSuppressionRef.current = micNoiseSuppression;
  micEchoCancellationRef.current = micEchoCancellation;
  micAutoGainControlRef.current = micAutoGainControl;
  screenAudioEchoGuardRef.current = screenAudioEchoGuard;
  remoteStreamsByPeerRef.current = remoteStreamsByPeer;
  participantsRef.current = participants;
  isDeafenedRef.current = isDeafened;
  rtcConfigRef.current =
    iceServers && iceServers.length > 0
      ? {
          ...RTC_CONFIG,
          iceServers: [...(RTC_CONFIG.iceServers ?? []), ...iceServers],
        }
      : RTC_CONFIG;

  const showNotice = useCallback((text: string) => {
    setNoticeMsg(text);
    if (noticeTimerRef.current !== null) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setNoticeMsg(null);
    }, 3800);
  }, []);

  const clearNotice = useCallback(() => {
    if (noticeTimerRef.current !== null) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNoticeMsg(null);
  }, []);

  const sendWs = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const syncMediaStateToServer = useCallback(() => {
    const screen = localScreenRef.current;
    const liveUnpaused = unpausedScreenRef.current;
    const camera = localCameraRef.current;
    const mic = localMicRef.current;
    const hasLiveScreen = Boolean(
      (screen && screen.getVideoTracks().some((t) => t.readyState === 'live')) ||
        (liveUnpaused && liveUnpaused.getVideoTracks().some((t) => t.readyState === 'live'))
    );
    sendWs({
      type: 'media:state',
      payload: {
        isSharingScreen: hasLiveScreen,
        isScreenPaused: hasLiveScreen ? isScreenPausedRef.current : false,
        screenPausedAt: hasLiveScreen && isScreenPausedRef.current ? screenPausedAtRef.current : null,
        isCameraOn: Boolean(camera && camera.getVideoTracks().some((t) => t.readyState === 'live')),
        isMicOn: Boolean(mic && mic.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled)),
        isDeafened: isDeafenedRef.current,
        screenStreamId: screen ? screen.id : null,
        cameraStreamId: camera ? camera.id : null,
        micStreamId: mic ? mic.id : null,
        screenQuality: hasLiveScreen ? screenQualityRef.current : null,
      },
    });
  }, [sendWs]);

  const removePeer = useCallback((peerId: string) => {
    const entry = peersRef.current.get(peerId);
    if (entry) {
      entry.pc.onnegotiationneeded = null;
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.oniceconnectionstatechange = null;
      entry.pc.close();
      peersRef.current.delete(peerId);
    }
    setRemoteStreamsByPeer((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const cleanupScreenAudioGuard = useCallback(() => {
    const guard = screenAudioGuardRef.current;
    if (!guard) return;
    screenAudioGuardRef.current = null;
    window.clearInterval(guard.timerId);
    for (const src of guard.connectedStreams.values()) {
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    }
    guard.connectedStreams.clear();
    try {
      guard.mixerGain.disconnect();
      guard.analyser.disconnect();
      guard.voiceNotch.disconnect();
      guard.duckGain.disconnect();
    } catch {
      // ignore
    }
    void guard.ctx.close().catch(() => {});
  }, []);

  const syncScreenAudioGuardRemoteMics = useCallback(
    (peersMap: Record<string, MediaStream[]>, roomParticipants: Participant[]) => {
      const guard = screenAudioGuardRef.current;
      if (!guard) return;

      const activeStreams = new Map<string, MediaStream>();
      if (!isDeafenedRef.current) {
        for (const p of roomParticipants) {
          if (p.id === selfIdRef.current || !p.isMicOn) continue;
          const peerStreams = peersMap[p.id] ?? [];
          const micStream = peerStreams.find(
            (s) =>
              (p.micStreamId && s.id === p.micStreamId) ||
              (s.getVideoTracks().length === 0 && s.getAudioTracks().length > 0)
          );
          if (micStream && micStream.getAudioTracks().some((t) => t.readyState === 'live')) {
            activeStreams.set(micStream.id, micStream);
          }
        }
      }

      for (const [streamId, src] of guard.connectedStreams.entries()) {
        if (!activeStreams.has(streamId)) {
          try {
            src.disconnect();
          } catch {
            // ignore
          }
          guard.connectedStreams.delete(streamId);
        }
      }

      for (const [streamId, stream] of activeStreams.entries()) {
        if (guard.connectedStreams.has(streamId)) continue;
        try {
          const liveTracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
          if (liveTracks.length === 0) continue;
          const src = guard.ctx.createMediaStreamSource(new MediaStream(liveTracks));
          src.connect(guard.mixerGain);
          guard.connectedStreams.set(streamId, src);
        } catch {
          // ignore stream source errors
        }
      }
    },
    []
  );

  const clearScreenPauseArtifacts = useCallback(() => {
    if (pauseAutoStopTimerRef.current !== null) {
      clearTimeout(pauseAutoStopTimerRef.current);
      pauseAutoStopTimerRef.current = null;
    }
    if (pauseCanvasStreamRef.current) {
      for (const t of pauseCanvasStreamRef.current.getTracks()) {
        t.onended = null;
        t.stop();
      }
      pauseCanvasStreamRef.current = null;
    }
    isScreenPausedRef.current = false;
    screenPausedAtRef.current = null;
    setIsScreenPaused(false);
    setScreenPausedAt(null);
  }, []);

  const cleanupAllRoomMediaAndPeers = useCallback(() => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      removePeer(peerId);
    }
    cleanupScreenAudioGuard();
    clearScreenPauseArtifacts();
    if (unpausedScreenRef.current && unpausedScreenRef.current !== localScreenRef.current) {
      for (const t of unpausedScreenRef.current.getTracks()) {
        t.onended = null;
        t.stop();
      }
    }
    unpausedScreenRef.current = null;
    if (localScreenRef.current) {
      for (const t of localScreenRef.current.getTracks()) {
        t.onended = null;
        t.stop();
      }
      localScreenRef.current = null;
      setLocalScreenStream(null);
    }
    if (rawLocalScreenRef.current && rawLocalScreenRef.current !== localScreenRef.current) {
      for (const t of rawLocalScreenRef.current.getTracks()) {
        t.onended = null;
        t.stop();
      }
    }
    rawLocalScreenRef.current = null;
    setHasLocalScreenAudio(false);
    if (localCameraRef.current) {
      for (const t of localCameraRef.current.getTracks()) {
        t.onended = null;
        t.stop();
      }
      localCameraRef.current = null;
      setLocalCameraStream(null);
    }
    if (rawLocalMicRef.current && rawLocalMicRef.current !== localMicRef.current) {
      for (const t of rawLocalMicRef.current.getTracks()) {
        t.stop();
      }
    }
    rawLocalMicRef.current = null;
    if (micSourceNodeRef.current) {
      try {
        micSourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceNodeRef.current = null;
    }
    if (micGainNodeRef.current) {
      try {
        micGainNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      micGainNodeRef.current = null;
    }
    micDestNodeRef.current = null;
    if (micAudioCtxRef.current) {
      void micAudioCtxRef.current.close().catch(() => {});
      micAudioCtxRef.current = null;
    }
    if (localMicRef.current) {
      for (const t of localMicRef.current.getTracks()) {
        t.stop();
      }
      localMicRef.current = null;
      setLocalMicStream(null);
    }
    for (const timer of reactionTimersRef.current.values()) {
      clearTimeout(timer);
    }
    reactionTimersRef.current.clear();
    setScreenReactions([]);
    setReactionsEnabled(true);
    reactionsEnabledRef.current = true;
    setParticipants([]);
    setMessages([]);
    setIncomingJoinRequests([]);
    setIsDeafened(false);
    isDeafenedRef.current = false;
    setSelfId(null);
    setHostId(null);
    setMaxParticipants(null);
    setIsRoomPublic(false);
    setRoomTitle(null);
    selfIdRef.current = null;
    setScreenBlockedByIframe(false);
  }, [cleanupScreenAudioGuard, clearScreenPauseArtifacts, removePeer]);

  const applyScreenEncodingForStep = useCallback((sender: RTCRtpSender, step: number) => {
    const preset = screenQualityRef.current;
    const perfMode = performanceModeRef.current;
    const focus = screenFocusRef.current;
    const customBitrateKbps = screenBitrateKbpsRef.current;
    const customFpsCap = screenFramerateCapRef.current;
    const customScale = screenResolutionScaleRef.current;
    const baseBitrate =
      customBitrateKbps >= 400
        ? customBitrateKbps * 1000
        : getScreenBitrateBps(preset, perfMode);
    const presetFps = getScreenTargetFps(preset);
    const baseFps = customFpsCap > 0 ? Math.min(presetFps, customFpsCap) : presetFps;
    const targetHeight = getScreenTargetHeight(preset);
    const trackHeight = sender.track?.getSettings().height ?? 0;

    let scaleDown = customScale > 1 ? customScale : 1;
    if (trackHeight > targetHeight + 16) {
      scaleDown = Math.min(4, Math.max(scaleDown, Number((trackHeight / targetHeight).toFixed(2))));
    }
    if (step >= 2 && adaptiveBitrateEnabledRef.current) {
      scaleDown = Math.min(4, Math.max(scaleDown, 1.5));
    }

    // Scale per-peer upload bitrate by active viewer count so 3+ viewer mesh calls don't starve late peers
    const peerCount = Math.max(1, peersRef.current.size);
    const peerFactor = peerCount <= 1 ? 1 : peerCount === 2 ? 0.8 : peerCount === 3 ? 0.64 : 0.52;
    const activeStep = adaptiveBitrateEnabledRef.current ? step : 0;
    const stepFactor = activeStep >= 2 ? 0.58 : activeStep === 1 ? 0.78 : 1;
    const effectiveBitrate = Math.max(400_000, Math.round(baseBitrate * peerFactor * stepFactor));
    const effectiveFps = activeStep >= 2 ? Math.min(baseFps, 24) : baseFps;

    void applyVideoSenderLimits(sender, effectiveBitrate, effectiveFps, {
      degradationPreference: getDegradationPreference(focus),
      scaleResolutionDownBy: scaleDown,
      highPriority: true,
    });
  }, []);

  const syncLocalTracksToPeer = useCallback(
    (entry: PeerEntry) => {
      const { pc } = entry;

      const screen = localScreenRef.current;
      for (const sender of entry.screenSenders) {
        try {
          pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
      entry.screenSenders = [];
      if (screen) {
        const step = screenAdaptiveStepRef.current;
        for (const track of screen.getTracks()) {
          if (track.readyState === 'live') {
            const sender = pc.addTrack(track, screen);
            entry.screenSenders.push(sender);
            if (track.kind === 'video') {
              applyScreenEncodingForStep(sender, step);
            } else if (track.kind === 'audio') {
              void applyAudioSenderLimits(sender, 128_000);
            }
          }
        }
      }

      const camera = localCameraRef.current;
      for (const sender of entry.cameraSenders) {
        try {
          pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
      entry.cameraSenders = [];
      if (camera) {
        for (const track of camera.getVideoTracks()) {
          if (track.readyState === 'live') {
            const sender = pc.addTrack(track, camera);
            entry.cameraSenders.push(sender);
            void applyVideoSenderLimits(sender, 450_000, 24, {
              degradationPreference: 'balanced',
            });
          }
        }
      }

      const mic = localMicRef.current;
      for (const sender of entry.micSenders) {
        try {
          pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
      entry.micSenders = [];
      if (mic) {
        for (const track of mic.getAudioTracks()) {
          if (track.readyState === 'live') {
            entry.micSenders.push(pc.addTrack(track, mic));
          }
        }
      }

      applyPreferredVideoCodecs(pc, preferredCodecRef.current);
    },
    [applyScreenEncodingForStep]
  );

  const negotiatePeer = useCallback(
    async (peerId: string, entry: PeerEntry, options?: { iceRestart?: boolean }) => {
      const { pc } = entry;
      if (pc.signalingState === 'closed') return;
      if (entry.makingOffer || pc.signalingState !== 'stable') {
        entry.pendingNegotiation = true;
        return;
      }
      try {
        entry.makingOffer = true;
        entry.pendingNegotiation = false;
        applyPreferredVideoCodecs(pc, preferredCodecRef.current);
        const offer = await pc.createOffer(
          options?.iceRestart ? { iceRestart: true } : undefined
        );
        if ((pc.signalingState as RTCSignalingState) === 'closed') return;
        await pc.setLocalDescription(offer);
        if (pc.localDescription) {
          sendWs({
            type: 'rtc:signal',
            payload: {
              targetId: peerId,
              description: {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              },
            },
          });
        }
      } catch (err) {
        console.error('Negotiation error with peer', peerId, err);
      } finally {
        entry.makingOffer = false;
        if (entry.pendingNegotiation && pc.signalingState === 'stable') {
          entry.pendingNegotiation = false;
          void negotiatePeer(peerId, entry);
        }
      }
    },
    [sendWs]
  );

  const getOrCreatePeer = useCallback(
    (peerId: string): PeerEntry => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(rtcConfigRef.current);
      const entry: PeerEntry = {
        pc,
        makingOffer: false,
        pendingNegotiation: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        pendingCandidates: [],
        screenSenders: [],
        cameraSenders: [],
        micSenders: [],
      };

      pc.onnegotiationneeded = () => {
        void negotiatePeer(peerId, entry);
      };

      pc.onicecandidate = ({ candidate }) => {
        if (candidate) {
          sendWs({
            type: 'rtc:signal',
            payload: {
              targetId: peerId,
              candidate: candidate.toJSON(),
            },
          });
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed') {
          pc.restartIce();
          void negotiatePeer(peerId, entry, { iceRestart: true });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          void negotiatePeer(peerId, entry, { iceRestart: true });
        } else if (pc.connectionState === 'connected' && localScreenRef.current) {
          for (const sender of entry.screenSenders) {
            if (sender.track?.kind === 'video') {
              applyScreenEncodingForStep(sender, screenAdaptiveStepRef.current);
            }
          }
        }
      };

      pc.ontrack = (event) => {
        const incomingStream = event.streams[0] ?? new MediaStream([event.track]);

        const refreshPeerStreams = (forceNotify = false) => {
          setRemoteStreamsByPeer((prev) => {
            const currentList = prev[peerId] ?? [];
            const activeStreams = currentList.filter((s) =>
              s.getTracks().some((t) => t.readyState === 'live')
            );
            const exists = activeStreams.some((s) => s.id === incomingStream.id);
            const nextList = exists ? [...activeStreams] : [...activeStreams, incomingStream];
            if (
              !forceNotify &&
              nextList.length === currentList.length &&
              nextList.every((s, idx) => s.id === currentList[idx]?.id)
            ) {
              return prev;
            }
            return {
              ...prev,
              [peerId]: nextList,
            };
          });
        };

        const pruneDeadStreams = () => {
          setRemoteStreamsByPeer((prev) => {
            const currentList = prev[peerId];
            if (!currentList || currentList.length === 0) return prev;
            const filtered = currentList.filter((s) =>
              s.getTracks().some((t) => t.readyState === 'live')
            );
            if (filtered.length === currentList.length) return prev;
            return { ...prev, [peerId]: filtered };
          });
        };

        refreshPeerStreams(false);

        incomingStream.onaddtrack = (ev) => {
          ev.track.onunmute = () => {
            refreshPeerStreams(true);
          };
          ev.track.onended = () => {
            pruneDeadStreams();
          };
          refreshPeerStreams(true);
        };

        incomingStream.onremovetrack = () => {
          pruneDeadStreams();
        };

        event.track.onunmute = () => {
          refreshPeerStreams(true);
        };

        event.track.onended = () => {
          pruneDeadStreams();
        };
      };

      peersRef.current.set(peerId, entry);

      if (localScreenRef.current || localCameraRef.current || localMicRef.current) {
        syncLocalTracksToPeer(entry);
      }

      return entry;
    },
    [applyScreenEncodingForStep, negotiatePeer, sendWs, syncLocalTracksToPeer]
  );

  const handleRtcSignal = useCallback(
    async (
      fromId: string,
      description?: { type: 'offer' | 'answer' | 'pranswer' | 'rollback'; sdp?: string },
      candidate?: RTCIceCandidateInit
    ) => {
      const entry = getOrCreatePeer(fromId);
      const { pc } = entry;
      const myId = selfIdRef.current ?? '';
      const polite = myId < fromId;

      try {
        if (description) {
          const readyForOffer =
            !entry.makingOffer &&
            (pc.signalingState === 'stable' || entry.isSettingRemoteAnswerPending);
          const offerCollision = description.type === 'offer' && !readyForOffer;

          entry.ignoreOffer = !polite && offerCollision;
          if (entry.ignoreOffer) {
            return;
          }

          if (offerCollision && polite && pc.signalingState !== 'stable') {
            if (
              entry.screenSenders.length > 0 ||
              entry.cameraSenders.length > 0 ||
              entry.micSenders.length > 0
            ) {
              entry.pendingNegotiation = true;
            }
            try {
              await pc.setLocalDescription({ type: 'rollback' });
            } catch {
              // Ignore if implicit rollback applies
            }
          }

          entry.isSettingRemoteAnswerPending = description.type === 'answer';
          await pc.setRemoteDescription(description);
          entry.isSettingRemoteAnswerPending = false;

          if (entry.pendingCandidates.length > 0) {
            const queued = [...entry.pendingCandidates];
            entry.pendingCandidates = [];
            for (const c of queued) {
              try {
                await pc.addIceCandidate(c);
              } catch {
                // ignore stale candidate
              }
            }
          }

          if (description.type === 'offer') {
            applyPreferredVideoCodecs(pc, preferredCodecRef.current);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription) {
              sendWs({
                type: 'rtc:signal',
                payload: {
                  targetId: fromId,
                  description: {
                    type: pc.localDescription.type,
                    sdp: pc.localDescription.sdp,
                  },
                },
              });
            }
          }

          if (entry.pendingNegotiation && pc.signalingState === 'stable') {
            entry.pendingNegotiation = false;
            void negotiatePeer(fromId, entry);
          }
        } else if (candidate) {
          if (!pc.remoteDescription) {
            entry.pendingCandidates.push(candidate);
            return;
          }
          try {
            await pc.addIceCandidate(candidate);
          } catch (err) {
            if (!entry.ignoreOffer) {
              throw err;
            }
          }
        }
      } catch (err) {
        entry.isSettingRemoteAnswerPending = false;
        console.error('Error handling RTC signal from', fromId, err);
      }
    },
    [getOrCreatePeer, negotiatePeer, sendWs]
  );

  const requestPeerMediaSync = useCallback(
    (targetId: string) => {
      if (!targetId || targetId === selfIdRef.current) return;
      const now = Date.now();
      const last = syncRequestThrottleRef.current[targetId] ?? 0;
      if (now - last < 2500) return;
      syncRequestThrottleRef.current[targetId] = now;
      sendWs({
        type: 'rtc:sync-request',
        payload: { targetId },
      });
    },
    [sendWs]
  );

  const resyncLocalMediaToPeer = useCallback(
    (peerId: string) => {
      if (!localScreenRef.current && !localCameraRef.current && !localMicRef.current) return;
      const entry = getOrCreatePeer(peerId);
      const { pc } = entry;
      const currentSenders = pc.getSenders();
      let changed = false;

      const screen = localScreenRef.current;
      if (screen) {
        for (const track of screen.getTracks()) {
          if (track.readyState === 'live' && !currentSenders.some((s) => s.track?.id === track.id)) {
            const sender = pc.addTrack(track, screen);
            entry.screenSenders.push(sender);
            if (track.kind === 'video') {
              applyScreenEncodingForStep(sender, screenAdaptiveStepRef.current);
            } else if (track.kind === 'audio') {
              void applyAudioSenderLimits(sender, 128_000);
            }
            changed = true;
          }
        }
      }

      const camera = localCameraRef.current;
      if (camera) {
        for (const track of camera.getVideoTracks()) {
          if (track.readyState === 'live' && !currentSenders.some((s) => s.track?.id === track.id)) {
            const sender = pc.addTrack(track, camera);
            entry.cameraSenders.push(sender);
            void applyVideoSenderLimits(sender, 450_000, 24, {
              degradationPreference: 'balanced',
            });
            changed = true;
          }
        }
      }

      const mic = localMicRef.current;
      if (mic) {
        for (const track of mic.getAudioTracks()) {
          if (track.readyState === 'live' && !currentSenders.some((s) => s.track?.id === track.id)) {
            entry.micSenders.push(pc.addTrack(track, mic));
            changed = true;
          }
        }
      }

      if (changed) {
        applyPreferredVideoCodecs(pc, preferredCodecRef.current);
      }

      const needsIce =
        pc.iceConnectionState === 'disconnected' ||
        pc.iceConnectionState === 'failed' ||
        pc.connectionState === 'failed' ||
        pc.connectionState === 'disconnected';
      void negotiatePeer(peerId, entry, { iceRestart: needsIce });
    },
    [applyScreenEncodingForStep, getOrCreatePeer, negotiatePeer]
  );

  const stopScreenShare = useCallback(() => {
    screenAdaptiveStepRef.current = 0;
    screenCongestionTicksRef.current = 0;
    screenRecoveryTicksRef.current = 0;
    adaptiveNoticeShownRef.current = false;
    cleanupScreenAudioGuard();
    clearScreenPauseArtifacts();
    const current = localScreenRef.current;
    const unpausedCurrent = unpausedScreenRef.current;
    const rawCurrent = rawLocalScreenRef.current;
    if (unpausedCurrent && unpausedCurrent !== current) {
      for (const track of unpausedCurrent.getTracks()) {
        track.onended = null;
        track.stop();
      }
    }
    unpausedScreenRef.current = null;
    if (rawCurrent && rawCurrent !== current && rawCurrent !== unpausedCurrent) {
      for (const track of rawCurrent.getTracks()) {
        track.onended = null;
        track.stop();
      }
    }
    rawLocalScreenRef.current = null;
    if (current || unpausedCurrent) {
      if (current) {
        for (const track of current.getTracks()) {
          track.onended = null;
          track.stop();
        }
      }
      localScreenRef.current = null;
      setLocalScreenStream(null);
      setHasLocalScreenAudio(false);
      for (const entry of peersRef.current.values()) {
        for (const sender of entry.screenSenders) {
          try {
            entry.pc.removeTrack(sender);
          } catch {
            // ignore
          }
        }
        entry.screenSenders = [];
      }
      playScreenShareSound(false);
      syncMediaStateToServer();
    }
  }, [cleanupScreenAudioGuard, clearScreenPauseArtifacts, syncMediaStateToServer]);

  const startScreenShare = useCallback(
    async (preset?: ScreenQualityPreset) => {
      const targetPreset = preset ?? screenQualityRef.current;
      if (preset) {
        setScreenQuality(preset);
        screenQualityRef.current = preset;
      }

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        showNotice(
          'Seu navegador não suporta compartilhar tela neste dispositivo.'
        );
        return false;
      }

      try {
        setScreenBlockedByIframe(false);

        let rawStream: MediaStream;
        const echoGuardEnabled = screenAudioEchoGuardRef.current;
        const hasRestrictSupport = supportsRestrictOwnAudioConstraint();
        try {
          rawStream = await navigator.mediaDevices.getDisplayMedia(
            getDisplayConstraints(targetPreset, echoGuardEnabled, screenFramerateCapRef.current)
          );
        } catch (firstErr) {
          const firstName = firstErr instanceof Error ? firstErr.name : '';
          if (
            firstName === 'OverconstrainedError' ||
            firstName === 'NotSupportedError' ||
            firstName === 'TypeError'
          ) {
            try {
              rawStream = await navigator.mediaDevices.getDisplayMedia({
                video: getDisplayVideoConstraints(targetPreset, screenFramerateCapRef.current),
                audio: {
                  echoCancellation: false,
                  noiseSuppression: false,
                  autoGainControl: false,
                  ...(echoGuardEnabled && hasRestrictSupport
                    ? { restrictOwnAudio: true }
                    : {}),
                } as MediaTrackConstraints,
              });
            } catch (secondErr) {
              const secondName = secondErr instanceof Error ? secondErr.name : '';
              if (
                secondName === 'OverconstrainedError' ||
                secondName === 'NotSupportedError' ||
                secondName === 'TypeError'
              ) {
                try {
                  rawStream = await navigator.mediaDevices.getDisplayMedia({
                    video: true,
                    audio: true,
                  });
                } catch (thirdErr) {
                  const thirdName = thirdErr instanceof Error ? thirdErr.name : '';
                  if (
                    thirdName === 'OverconstrainedError' ||
                    thirdName === 'NotSupportedError' ||
                    thirdName === 'TypeError'
                  ) {
                    rawStream = await navigator.mediaDevices.getDisplayMedia({
                      video: true,
                      audio: false,
                    });
                  } else {
                    throw thirdErr;
                  }
                }
              } else {
                throw secondErr;
              }
            }
          } else {
            throw firstErr;
          }
        }

        cleanupScreenAudioGuard();
        clearScreenPauseArtifacts();
        if (unpausedScreenRef.current && unpausedScreenRef.current !== localScreenRef.current) {
          for (const t of unpausedScreenRef.current.getTracks()) {
            t.onended = null;
            t.stop();
          }
        }
        unpausedScreenRef.current = null;
        if (localScreenRef.current) {
          for (const t of localScreenRef.current.getTracks()) {
            t.onended = null;
            t.stop();
          }
        }
        if (rawLocalScreenRef.current && rawLocalScreenRef.current !== localScreenRef.current) {
          for (const t of rawLocalScreenRef.current.getTracks()) {
            t.onended = null;
            t.stop();
          }
        }

        rawLocalScreenRef.current = rawStream;

        const rawAudioTracks = rawStream.getAudioTracks();
        const liveRawAudioTrack = rawAudioTracks.find((t) => t.readyState === 'live') ?? null;
        const hasAudio = Boolean(liveRawAudioTrack);
        setHasLocalScreenAudio(hasAudio);

        for (const audioTrack of rawAudioTracks) {
          try {
            audioTrack.contentHint = 'music';
          } catch {
            // ignore
          }
          void audioTrack
            .applyConstraints({
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
              ...(echoGuardEnabled && hasRestrictSupport
                ? { restrictOwnAudio: true }
                : {}),
            } as MediaTrackConstraints)
            .catch(() => {});
          audioTrack.onended = () => {
            cleanupScreenAudioGuard();
            setHasLocalScreenAudio(
              rawStream.getAudioTracks().some((t) => t.readyState === 'live')
            );
          };
        }

        let stream: MediaStream = rawStream;
        const isElectronDesktop =
          typeof window !== 'undefined' && Boolean(window.gangRecDesktop?.isDesktop);
        const trackRestrictSetting = liveRawAudioTrack
          ? (liveRawAudioTrack.getSettings?.() as Record<string, unknown> | undefined)
              ?.restrictOwnAudio
          : undefined;
        const osExcludedOwnAudio = !isElectronDesktop && trackRestrictSetting === true;

        if (liveRawAudioTrack && echoGuardEnabled && !osExcludedOwnAudio) {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            try {
              const ctx = new AudioCtx({ latencyHint: 'interactive' });
              void ctx.resume().catch(() => {});

              const screenSource = ctx.createMediaStreamSource(new MediaStream([liveRawAudioTrack]));
              const voiceNotch = ctx.createBiquadFilter();
              voiceNotch.type = 'peaking';
              voiceNotch.frequency.value = 1150;
              voiceNotch.Q.value = 0.85;
              voiceNotch.gain.value = 0;

              const duckGain = ctx.createGain();
              duckGain.gain.value = 1;

              const dest = ctx.createMediaStreamDestination();
              screenSource.connect(voiceNotch);
              voiceNotch.connect(duckGain);
              duckGain.connect(dest);

              const mixerGain = ctx.createGain();
              mixerGain.gain.value = 1;
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 512;
              analyser.smoothingTimeConstant = 0.25;
              const silentSink = ctx.createGain();
              silentSink.gain.value = 0;

              mixerGain.connect(analyser);
              analyser.connect(silentSink);
              silentSink.connect(ctx.destination);

              const timeBuffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
              const guardState: ScreenAudioGuardState = {
                ctx,
                duckGain,
                voiceNotch,
                mixerGain,
                analyser,
                timeBuffer,
                connectedStreams: new Map(),
                timerId: 0,
                holdUntil: 0,
              };

              guardState.timerId = window.setInterval(() => {
                const activeGuard = screenAudioGuardRef.current;
                if (!activeGuard) return;
                if (
                  !screenAudioEchoGuardRef.current ||
                  isDeafenedRef.current ||
                  activeGuard.connectedStreams.size === 0
                ) {
                  activeGuard.duckGain.gain.setTargetAtTime(1.0, activeGuard.ctx.currentTime, 0.05);
                  activeGuard.voiceNotch.gain.setTargetAtTime(0, activeGuard.ctx.currentTime, 0.05);
                  return;
                }
                activeGuard.analyser.getFloatTimeDomainData(activeGuard.timeBuffer);
                let sumSq = 0;
                for (let i = 0; i < activeGuard.timeBuffer.length; i++) {
                  const sample = activeGuard.timeBuffer[i];
                  sumSq += sample * sample;
                }
                const rms = Math.sqrt(sumSq / activeGuard.timeBuffer.length);
                const nowMs = performance.now();
                if (rms > 0.0055) {
                  activeGuard.holdUntil = nowMs + 450;
                  activeGuard.duckGain.gain.setTargetAtTime(0.0, activeGuard.ctx.currentTime, 0.003);
                  activeGuard.voiceNotch.gain.setTargetAtTime(-18, activeGuard.ctx.currentTime, 0.004);
                } else if (nowMs > activeGuard.holdUntil) {
                  activeGuard.duckGain.gain.setTargetAtTime(1.0, activeGuard.ctx.currentTime, 0.07);
                  activeGuard.voiceNotch.gain.setTargetAtTime(0, activeGuard.ctx.currentTime, 0.07);
                }
              }, 16);

              screenAudioGuardRef.current = guardState;
              syncScreenAudioGuardRemoteMics(
                remoteStreamsByPeerRef.current,
                participantsRef.current
              );

              const processedTracks = dest.stream.getAudioTracks();
              if (processedTracks.length > 0) {
                stream = new MediaStream([...rawStream.getVideoTracks(), ...processedTracks]);
              }
            } catch {
              cleanupScreenAudioGuard();
              stream = rawStream;
            }
          }
        }

        unpausedScreenRef.current = stream;
        localScreenRef.current = stream;
        setLocalScreenStream(stream);

        screenAdaptiveStepRef.current = 0;
        screenCongestionTicksRef.current = 0;
        screenRecoveryTicksRef.current = 0;
        adaptiveNoticeShownRef.current = false;

        const videoTrack = rawStream.getVideoTracks()[0];
        let displaySurface: string | undefined;
        if (videoTrack) {
          try {
            videoTrack.contentHint = getEffectiveScreenTrackHint(
              screenFocusRef.current,
              targetPreset
            );
          } catch {
            // Ignore unsupported hint
          }
          videoTrack.onended = () => {
            stopScreenShare();
          };
          const settings = videoTrack.getSettings() as MediaTrackSettings & {
            displaySurface?: string;
          };
          displaySurface = settings.displaySurface;
          if (videoTrack.label && autoDetectGameRef.current) {
            const detected = extractGameNameFromTrackLabel(videoTrack.label);
            if (detected && (settings.displaySurface === 'window' || !currentGameRef.current)) {
              onAutoSetGame(detected);
              sendWs({
                type: 'presence:game',
                payload: { currentGame: detected },
              });
            }
          }
        }

        for (const entry of peersRef.current.values()) {
          for (const sender of entry.screenSenders) {
            try {
              entry.pc.removeTrack(sender);
            } catch {
              // ignore
            }
          }
          entry.screenSenders = [];
          for (const track of stream.getTracks()) {
            const sender = entry.pc.addTrack(track, stream);
            entry.screenSenders.push(sender);
            if (track.kind === 'video') {
              applyScreenEncodingForStep(sender, 0);
            } else if (track.kind === 'audio') {
              void applyAudioSenderLimits(sender, 128_000);
            }
          }
          applyPreferredVideoCodecs(entry.pc, preferredCodecRef.current);
        }

        if (!hasAudio) {
          if (displaySurface === 'window') {
            showNotice(
              'Tela compartilhada sem áudio. No Chrome, janelas de jogos muitas vezes não enviam som: use "Tela inteira" e marque "Compartilhar áudio do sistema".'
            );
          } else {
            showNotice(
              'Tela compartilhada sem áudio. Marque "Compartilhar áudio do sistema" na janela do navegador para enviar o som.'
            );
          }
        }

        playScreenShareSound(true);
        syncMediaStateToServer();
        return true;
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        const errMsg = err instanceof Error ? err.message.toLowerCase() : '';
        const inIframe = typeof window !== 'undefined' && window.self !== window.top;

        if (
          errMsg.includes('policy') ||
          errMsg.includes('disallowed') ||
          (inIframe && (errName === 'NotAllowedError' || errName === 'SecurityError'))
        ) {
          setScreenBlockedByIframe(true);
          showNotice(
            'Compartilhamento bloqueado nesta janela incorporada. Use "Abrir em nova aba".'
          );
        } else if (
          errName === 'NotAllowedError' ||
          errName === 'AbortError' ||
          errName === 'PermissionDeniedError' ||
          errMsg.includes('denied') ||
          errMsg.includes('cancel')
        ) {
          showNotice('Compartilhamento de tela negado pelo sistema ou cancelado.');
        } else {
          showNotice('Não foi possível compartilhar a tela neste dispositivo.');
        }
        return false;
      }
    },
    [
      applyScreenEncodingForStep,
      cleanupScreenAudioGuard,
      clearScreenPauseArtifacts,
      onAutoSetGame,
      sendWs,
      showNotice,
      stopScreenShare,
      syncMediaStateToServer,
      syncScreenAudioGuardRemoteMics,
    ]
  );

  const togglePauseScreenShare = useCallback(async () => {
    const liveStream = unpausedScreenRef.current ?? localScreenRef.current;
    if (!liveStream) return;

    if (isScreenPausedRef.current) {
      const originalVideoTrack = liveStream
        .getVideoTracks()
        .find((t) => t.readyState === 'live');
      if (!originalVideoTrack) {
        stopScreenShare();
        return;
      }

      if (pauseAutoStopTimerRef.current !== null) {
        clearTimeout(pauseAutoStopTimerRef.current);
        pauseAutoStopTimerRef.current = null;
      }

      for (const t of liveStream.getAudioTracks()) {
        t.enabled = true;
      }
      if (rawLocalScreenRef.current) {
        for (const t of rawLocalScreenRef.current.getAudioTracks()) {
          t.enabled = true;
        }
      }

      for (const entry of peersRef.current.values()) {
        for (const sender of entry.screenSenders) {
          if (sender.track?.kind === 'video') {
            try {
              await sender.replaceTrack(originalVideoTrack);
              applyScreenEncodingForStep(sender, screenAdaptiveStepRef.current);
            } catch {
              // ignore
            }
          }
        }
      }

      if (pauseCanvasStreamRef.current) {
        for (const t of pauseCanvasStreamRef.current.getTracks()) {
          t.onended = null;
          t.stop();
        }
        pauseCanvasStreamRef.current = null;
      }

      isScreenPausedRef.current = false;
      screenPausedAtRef.current = null;
      setIsScreenPaused(false);
      setScreenPausedAt(null);
      localScreenRef.current = liveStream;
      setLocalScreenStream(liveStream);
      syncMediaStateToServer();
      return;
    }

    unpausedScreenRef.current = liveStream;
    for (const t of liveStream.getAudioTracks()) {
      t.enabled = false;
    }
    if (rawLocalScreenRef.current) {
      for (const t of rawLocalScreenRef.current.getAudioTracks()) {
        t.enabled = false;
      }
    }

    const pauseCanvasStream = createBrbCanvasStream();
    pauseCanvasStreamRef.current = pauseCanvasStream;
    const pausedVideoTrack = pauseCanvasStream.getVideoTracks()[0];
    if (!pausedVideoTrack) return;

    for (const entry of peersRef.current.values()) {
      for (const sender of entry.screenSenders) {
        if (sender.track?.kind === 'video') {
          try {
            await sender.replaceTrack(pausedVideoTrack);
          } catch {
            // ignore
          }
        }
      }
    }

    const pausedPreviewStream = new MediaStream([
      pausedVideoTrack,
      ...liveStream.getAudioTracks(),
    ]);
    localScreenRef.current = pausedPreviewStream;
    setLocalScreenStream(pausedPreviewStream);

    const pausedAt = Date.now();
    isScreenPausedRef.current = true;
    screenPausedAtRef.current = pausedAt;
    setIsScreenPaused(true);
    setScreenPausedAt(pausedAt);

    if (pauseAutoStopTimerRef.current !== null) {
      clearTimeout(pauseAutoStopTimerRef.current);
    }
    pauseAutoStopTimerRef.current = window.setTimeout(() => {
      pauseAutoStopTimerRef.current = null;
      if (!isScreenPausedRef.current) return;
      stopScreenShare();
      showNotice(
        'Compartilhamento encerrado automaticamente após 2 minutos pausado no modo "Já volto".'
      );
    }, 120_000);

    syncMediaStateToServer();
  }, [applyScreenEncodingForStep, showNotice, stopScreenShare, syncMediaStateToServer]);

  const detectOpenGame = useCallback(async () => {
    if (typeof window !== 'undefined' && window.gangRecDesktop?.detectGame) {
      try {
        const desktopGame = await window.gangRecDesktop.detectGame();
        if (desktopGame) {
          onAutoSetGame(desktopGame);
          sendWs({
            type: 'presence:game',
            payload: { currentGame: desktopGame },
          });
          return;
        }
      } catch {
        // Fallback to display picker below
      }
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      showNotice('Seu navegador não suporta detectar a janela do jogo aberto.');
      return;
    }

    try {
      const probeStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const track = probeStream.getVideoTracks()[0];
      const detected = track?.label ? extractGameNameFromTrackLabel(track.label) : null;
      for (const t of probeStream.getTracks()) {
        t.stop();
      }

      if (detected) {
        onAutoSetGame(detected);
        sendWs({
          type: 'presence:game',
          payload: { currentGame: detected },
        });
      } else {
        showNotice(
          'Selecione a janela do jogo (não a tela inteira) ou digite o nome manualmente.'
        );
      }
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      const errMsg = err instanceof Error ? err.message.toLowerCase() : '';
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      if (
        errMsg.includes('policy') ||
        errMsg.includes('disallowed') ||
        (inIframe && (errName === 'NotAllowedError' || errName === 'SecurityError'))
      ) {
        setScreenBlockedByIframe(true);
        showNotice('Detecção bloqueada nesta janela incorporada.');
      } else {
        showNotice('Detecção de jogo negada pelo sistema ou cancelada.');
      }
    }
  }, [onAutoSetGame, sendWs, showNotice]);

  const stopCamera = useCallback(() => {
    const existing = localCameraRef.current;
    if (!existing) return;
    for (const t of existing.getTracks()) {
      t.onended = null;
      t.stop();
    }
    localCameraRef.current = null;
    setLocalCameraStream(null);
    for (const entry of peersRef.current.values()) {
      for (const sender of entry.cameraSenders) {
        try {
          entry.pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
      entry.cameraSenders = [];
    }
    playCameraSound(false);
    syncMediaStateToServer();
  }, [syncMediaStateToServer]);

  const toggleCamera = useCallback(async () => {
    if (localCameraRef.current) {
      stopCamera();
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      showNotice('Câmera não disponível neste navegador.');
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 360 },
          frameRate: { ideal: 24, max: 24 },
        },
        audio: false,
      });

      localCameraRef.current = camStream;
      setLocalCameraStream(camStream);

      const videoTrack = camStream.getVideoTracks()[0];
      if (videoTrack) {
        try {
          videoTrack.contentHint = 'motion';
        } catch {
          // ignore
        }
        videoTrack.onended = () => {
          stopCamera();
        };
      }

      for (const entry of peersRef.current.values()) {
        for (const sender of entry.cameraSenders) {
          try {
            entry.pc.removeTrack(sender);
          } catch {
            // ignore
          }
        }
        entry.cameraSenders = [];
        for (const track of camStream.getVideoTracks()) {
          const sender = entry.pc.addTrack(track, camStream);
          entry.cameraSenders.push(sender);
          void applyVideoSenderLimits(sender, 450_000, 24);
        }
      }

      playCameraSound(true);
      syncMediaStateToServer();
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        showNotice('Nenhuma câmera encontrada neste dispositivo.');
      } else if (errName === 'NotReadableError') {
        showNotice('A câmera está sendo usada por outro aplicativo.');
      } else {
        showNotice('Acesso à câmera negado pelo sistema.');
      }
    }
  }, [showNotice, stopCamera, syncMediaStateToServer]);

  const forceMuteLocalMic = useCallback(() => {
    const rawExisting = rawLocalMicRef.current;
    const existing = localMicRef.current;
    if (rawExisting && rawExisting !== existing) {
      for (const t of rawExisting.getTracks()) {
        t.stop();
      }
    }
    rawLocalMicRef.current = null;
    if (micSourceNodeRef.current) {
      try {
        micSourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceNodeRef.current = null;
    }
    if (micGainNodeRef.current) {
      try {
        micGainNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      micGainNodeRef.current = null;
    }
    micDestNodeRef.current = null;
    if (micAudioCtxRef.current) {
      void micAudioCtxRef.current.close().catch(() => {});
      micAudioCtxRef.current = null;
    }
    if (!existing) return;
    for (const t of existing.getTracks()) {
      t.stop();
    }
    localMicRef.current = null;
    setLocalMicStream(null);
    for (const entry of peersRef.current.values()) {
      for (const sender of entry.micSenders) {
        try {
          entry.pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
      entry.micSenders = [];
    }
  }, []);

  const acquireRawMicStream = useCallback(async (deviceId: string): Promise<MediaStream> => {
    const baseConstraints: MediaTrackConstraints = {
      echoCancellation: micEchoCancellationRef.current,
      noiseSuppression: micNoiseSuppressionRef.current,
      autoGainControl: micAutoGainControlRef.current,
    };
    if (deviceId && deviceId !== 'default') {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: { ...baseConstraints, deviceId: { exact: deviceId } },
          video: false,
        });
      } catch {
        // Fallback to default device if selected mic was unplugged
      }
    }
    return navigator.mediaDevices.getUserMedia({
      audio: baseConstraints,
      video: false,
    });
  }, []);

  const toggleMic = useCallback(
    async (options?: { silentOnDenied?: boolean }) => {
      if (localMicRef.current) {
        forceMuteLocalMic();
        playMicSound(false);
        syncMediaStateToServer();
        return;
      }

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        if (!options?.silentOnDenied) {
          showNotice('Microfone não disponível neste navegador.');
        }
        return;
      }

      try {
        const targetDevice = micDeviceIdRef.current;
        const rawMicStream = await acquireRawMicStream(targetDevice);
        activeMicDeviceRef.current = targetDevice;
        rawLocalMicRef.current = rawMicStream;

        let publishedStream: MediaStream = rawMicStream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          try {
            const ctx = new AudioCtx({ latencyHint: 'interactive' });
            void ctx.resume().catch(() => {});
            const source = ctx.createMediaStreamSource(rawMicStream);
            const gainNode = ctx.createGain();
            gainNode.gain.value = Math.max(0, Math.min(2, micGainPercentRef.current / 100));

            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -4;
            compressor.knee.value = 8;
            compressor.ratio.value = 6;
            compressor.attack.value = 0.003;
            compressor.release.value = 0.14;

            const dest = ctx.createMediaStreamDestination();
            source.connect(gainNode);
            gainNode.connect(compressor);
            compressor.connect(dest);

            micAudioCtxRef.current = ctx;
            micSourceNodeRef.current = source;
            micGainNodeRef.current = gainNode;
            micDestNodeRef.current = dest;
            if (dest.stream.getAudioTracks().length > 0) {
              publishedStream = dest.stream;
            }
          } catch {
            // Fallback cleanly to raw stream
          }
        }

        localMicRef.current = publishedStream;
        setLocalMicStream(publishedStream);

        for (const entry of peersRef.current.values()) {
          for (const sender of entry.micSenders) {
            try {
              entry.pc.removeTrack(sender);
            } catch {
              // ignore
            }
          }
          entry.micSenders = [];
          for (const track of publishedStream.getAudioTracks()) {
            entry.micSenders.push(entry.pc.addTrack(track, publishedStream));
          }
        }

        playMicSound(true);
        syncMediaStateToServer();
      } catch (err) {
        if (!options?.silentOnDenied) {
          const errName = err instanceof Error ? err.name : '';
          if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
            showNotice('Nenhum microfone encontrado neste dispositivo.');
          } else if (errName === 'NotReadableError') {
            showNotice('O microfone está sendo usado por outro aplicativo.');
          } else {
            showNotice('Acesso ao microfone negado pelo sistema.');
          }
        }
      }
    },
    [acquireRawMicStream, forceMuteLocalMic, showNotice, syncMediaStateToServer]
  );

  useEffect(() => {
    if (!roomId || joinStatus !== 'joined') {
      if (!roomId) {
        autoMicTriggeredForRoomRef.current = null;
      }
      return;
    }
    if (autoMicTriggeredForRoomRef.current === roomId) return;
    autoMicTriggeredForRoomRef.current = roomId;
    if (!localMicRef.current) {
      void toggleMic({ silentOnDenied: true });
    }
  }, [joinStatus, roomId, toggleMic]);

  const toggleDeafen = useCallback(() => {
    const next = !isDeafenedRef.current;
    isDeafenedRef.current = next;
    setIsDeafened(next);
    playDeafenSound(next);
    syncMediaStateToServer();
  }, [syncMediaStateToServer]);

  const updateProfile = useCallback(
    (
      nextNick: string,
      nextAvatar: string | null,
      nextBio?: string | null,
      nextBanner?: string | null,
      nextNameColor?: string | null,
      nextNameEffect?: NameEffect | null,
      nextUnlockedBadges?: BadgeId[],
      nextEquippedBadges?: BadgeId[]
    ) => {
      setNickError(null);
      const resolvedUnlocked =
        nextUnlockedBadges !== undefined ? nextUnlockedBadges : unlockedBadgesRef.current;
      const resolvedEquipped =
        nextEquippedBadges !== undefined ? nextEquippedBadges : equippedBadgesRef.current;
      sendWs({
        type: 'profile:update',
        payload: {
          nick: nextNick,
          avatar: nextAvatar,
          banner: nextBanner !== undefined ? nextBanner : bannerRef.current,
          bio: nextBio !== undefined ? nextBio : bioRef.current,
          nameColor: nextNameColor !== undefined ? nextNameColor : nameColorRef.current,
          nameEffect: nextNameEffect !== undefined ? nextNameEffect : nameEffectRef.current,
          unlockedBadges: resolvedUnlocked,
          equippedBadges: normalizeEquippedBadges(resolvedEquipped, resolvedUnlocked),
        },
      });
    },
    [sendWs]
  );

  const setVisibility = useCallback(
    (nextAppearOffline: boolean) => {
      sendWs({
        type: 'presence:visibility',
        payload: { appearOffline: nextAppearOffline },
      });
    },
    [sendWs]
  );

  const updateGamePresence = useCallback(
    (nextGame: string | null) => {
      sendWs({
        type: 'presence:game',
        payload: { currentGame: nextGame },
      });
    },
    [sendWs]
  );

  const sendChatMessage = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      sendWs({
        type: 'chat:send',
        payload: { text: cleaned },
      });
    },
    [sendWs]
  );

  const addFriendByCode = useCallback(
    (rawCode: string) => {
      if (isQuickAccountRef.current) {
        setFriendFeedback({
          type: 'error',
          text: 'Conta rápida (gang ghost) não pode adicionar amigos.',
        });
        return;
      }
      const normalized = normalizeUserCode(rawCode);

      if (normalized.startsWith('GH-')) {
        setFriendFeedback(null);
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (authTokenRef.current) {
          headers.Authorization = `Bearer ${authTokenRef.current}`;
        }
        void fetch('/api/owner/claim', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            passcode: rawCode.trim(),
            userCode: userCodeRef.current,
          }),
        })
          .then(async (res) => {
            const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
            if (res.ok && data?.ok) {
              onUnlockAppOwner();
              showNotice('Selo de dono verificado e ativado.');
              return;
            }
            setFriendFeedback({
              type: 'error',
              text: data?.error || 'Código de verificação inválido.',
            });
          })
          .catch(() => {
            setFriendFeedback({
              type: 'error',
              text: 'Não foi possível validar o código agora.',
            });
          });
        return;
      }

      if (normalized === 'HE-4255I') {
        onTriggerJumpscare();
        setFriendFeedback(null);
        return;
      }

      if (normalized.length < 4) {
        setFriendFeedback({ type: 'error', text: 'Digite um código válido (ex: GR-7K4M92).' });
        return;
      }
      if (normalized === userCodeRef.current) {
        setFriendFeedback({ type: 'error', text: 'Esse é o seu próprio código.' });
        return;
      }
      setFriendFeedback(null);
      sendWs({
        type: 'friend:request',
        payload: { friendCode: normalized },
      });
    },
    [onUnlockAppOwner, onTriggerJumpscare, sendWs, showNotice]
  );

  const respondToFriendRequest = useCallback(
    (requestId: string, accept: boolean) => {
      setIncomingFriendRequests((prev) => prev.filter((r) => r.id !== requestId));
      if (isQuickAccountRef.current) return;
      sendWs({
        type: 'friend:respond',
        payload: { requestId, accept },
      });
    },
    [sendWs]
  );

  const removeFriend = useCallback((targetCode: string) => {
    const nextCodes = friendCodesRef.current.filter((c) => c !== targetCode);
    setFriendCodes(nextCodes);
    saveStoredFriendCodes(nextCodes);
    setFriends((prev) => prev.filter((f) => f.userCode !== targetCode));
  }, []);

  const inviteFriendToRoom = useCallback(
    (friendCode: string, targetRoomId: string) => {
      if (isQuickAccountRef.current) return;
      sendWs({
        type: 'friend:invite',
        payload: { friendCode, roomId: targetRoomId },
      });
    },
    [sendWs]
  );

  const dismissInvite = useCallback((inviteId: string) => {
    setIncomingInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
  }, []);

  const requestFriendScreenShare = useCallback(
    (friendCode: string, targetRoomId?: string | null) => {
      const normalized = normalizeUserCode(friendCode);
      if (!normalized) return;
      const now = Date.now();
      const until = screenRequestCooldownsRef.current[normalized] ?? 0;
      if (until > now) {
        const remaining = Math.max(1, Math.ceil((until - now) / 1000));
        setFriendFeedback({
          type: 'error',
          text: `Aguarde ${remaining}s para pedir a tela desse usuário novamente.`,
        });
        showNotice(`Aguarde ${remaining}s antes de pedir a tela novamente.`);
        return;
      }
      const nextUntil = now + SCREEN_REQUEST_COOLDOWN_MS;
      const nextMap = { ...screenRequestCooldownsRef.current, [normalized]: nextUntil };
      screenRequestCooldownsRef.current = nextMap;
      setScreenRequestCooldowns(nextMap);

      sendWs({
        type: 'friend:request-screen',
        payload: { friendCode: normalized, roomId: targetRoomId ?? roomIdRef.current },
      });
    },
    [sendWs, showNotice]
  );

  const dismissScreenRequest = useCallback((requestId: string) => {
    setIncomingScreenRequests((prev) => prev.filter((r) => r.id !== requestId));
  }, []);

  // Host powers
  const respondToJoinRequest = useCallback(
    (requestId: string, accept: boolean) => {
      setIncomingJoinRequests((prev) => prev.filter((r) => r.requestId !== requestId));
      sendWs({
        type: 'room:respond-join',
        payload: { requestId, accept },
      });
    },
    [sendWs]
  );

  const setRoomLimit = useCallback(
    (limit: number | null) => {
      sendWs({
        type: 'room:set-limit',
        payload: { maxParticipants: limit },
      });
    },
    [sendWs]
  );

  const setRoomVisibility = useCallback(
    (nextPublic: boolean, nextTitle?: string | null) => {
      sendWs({
        type: 'room:set-visibility',
        payload: { isPublic: nextPublic, roomTitle: nextTitle },
      });
    },
    [sendWs]
  );

  const refreshPublicRooms = useCallback(() => {
    sendWs({
      type: 'rooms:list-public',
      payload: {},
    });
    fetch('/api/rooms/public', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { rooms?: PublicRoomItem[] } | null) => {
        if (data && Array.isArray(data.rooms)) {
          setPublicRooms(data.rooms);
        }
      })
      .catch(() => {});
  }, [sendWs]);

  const transferHost = useCallback(
    (targetParticipantId: string) => {
      sendWs({
        type: 'room:transfer-host',
        payload: { targetParticipantId },
      });
    },
    [sendWs]
  );

  const muteParticipant = useCallback(
    (targetParticipantId: string) => {
      sendWs({
        type: 'room:mute-participant',
        payload: { targetParticipantId },
      });
    },
    [sendWs]
  );

  const kickParticipant = useCallback(
    (targetParticipantId: string) => {
      sendWs({
        type: 'room:kick-participant',
        payload: { targetParticipantId },
      });
    },
    [sendWs]
  );

  const setParticipantRedName = useCallback(
    (targetParticipantId: string, enabled: boolean) => {
      sendWs({
        type: 'room:set-red-name',
        payload: { targetParticipantId, enabled },
      });
    },
    [sendWs]
  );

  const setParticipantNameStyle = useCallback(
    (
      targetParticipantId: string,
      style: {
        nameColor: string | null;
        nameEffect?: NameEffect | null;
        nameTag?: string | null;
      }
    ) => {
      sendWs({
        type: 'room:set-name-style',
        payload: {
          targetParticipantId,
          nameColor: style.nameColor,
          nameEffect: style.nameEffect ?? 'none',
          nameTag: style.nameTag ?? null,
        },
      });
    },
    [sendWs]
  );

  const setParticipantBetaThemeAccess = useCallback(
    (targetParticipantId: string, enabled: boolean, targetUserCode?: string) => {
      sendWs({
        type: 'room:set-beta-themes',
        payload: {
          targetParticipantId,
          targetUserCode,
          enabled,
        },
      });
    },
    [sendWs]
  );

  const sendScreenReaction = useCallback(
    (emoji: string, targetOwnerId?: string | null) => {
      if (!roomIdRef.current) return;
      if (!reactionsEnabledRef.current) {
        showNotice('As reações estão bloqueadas pelo anfitrião nesta sala.');
        return;
      }
      if (!(SCREEN_REACTION_EMOJIS as readonly string[]).includes(emoji)) return;
      const now = Date.now();
      if (reactionCooldownUntilRef.current > now) {
        return;
      }
      const nextUntil = now + SCREEN_REACTION_COOLDOWN_MS;
      reactionCooldownUntilRef.current = nextUntil;
      setReactionCooldownUntil(nextUntil);

      sendWs({
        type: 'room:screen-reaction',
        payload: {
          emoji,
          targetOwnerId: targetOwnerId ?? null,
        },
      });
    },
    [sendWs, showNotice]
  );

  const setRoomReactionsEnabled = useCallback(
    (enabled: boolean) => {
      sendWs({
        type: 'room:set-reactions-enabled',
        payload: { enabled },
      });
    },
    [sendWs]
  );

  const cancelPendingJoin = useCallback(() => {
    if (roomIdRef.current) {
      sendWs({
        type: 'room:cancel-join',
        payload: { roomId: roomIdRef.current },
      });
    }
    setJoinStatus('idle');
    setJoinDeclinedReason(null);
  }, [sendWs]);

  // Persistent WebSocket connection
  useEffect(() => {
    let disposed = false;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      setConnectionStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setConnectionStatus('connected');
        setErrorMsg(null);

        ws.send(
          JSON.stringify({
            type: 'user:register',
            payload: {
              userCode: userCodeRef.current,
              nick: nickRef.current.trim() || 'Convidado',
              avatar: avatarRef.current,
              banner: bannerRef.current,
              bio: bioRef.current,
              appearOffline: appearOfflineRef.current,
              isQuickAccount: isQuickAccountRef.current,
              currentGame: currentGameRef.current,
              nameColor: nameColorRef.current,
              nameEffect: nameEffectRef.current,
              unlockedBadges: unlockedBadgesRef.current,
              equippedBadges: equippedBadgesRef.current,
              authToken: authTokenRef.current,
            },
          } satisfies ClientToServerMessage)
        );

        if (!isQuickAccountRef.current && friendCodesRef.current.length > 0) {
          ws.send(
            JSON.stringify({
              type: 'friends:sync',
              payload: { friendCodes: friendCodesRef.current },
            } satisfies ClientToServerMessage)
          );
        }

        if (roomIdRef.current) {
          ws.send(
            JSON.stringify({
              type: 'room:join',
              payload: {
                roomId: roomIdRef.current,
                userCode: userCodeRef.current,
                nick: nickRef.current.trim() || 'Convidado',
                avatar: avatarRef.current,
                banner: bannerRef.current,
                bio: bioRef.current,
                appearOffline: appearOfflineRef.current,
                isQuickAccount: isQuickAccountRef.current,
                currentGame: currentGameRef.current,
                nameColor: nameColorRef.current,
                nameEffect: nameEffectRef.current,
                unlockedBadges: unlockedBadgesRef.current,
                equippedBadges: equippedBadgesRef.current,
                joinSource: joinSourceRef.current,
                isPublic: requestedRoomPublicRef.current,
                roomTitle: requestedRoomTitleRef.current,
                authToken: authTokenRef.current,
              },
            } satisfies ClientToServerMessage)
          );
        } else if (!isQuickAccountRef.current) {
          ws.send(
            JSON.stringify({
              type: 'rooms:list-public',
              payload: {},
            } satisfies ClientToServerMessage)
          );
        }
      };

      ws.onmessage = (event) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(event.data) as ServerToClientMessage;
        } catch {
          return;
        }

        if (msg.type === 'friend:request-sent') {
          setSentFriendRequestCodes((prev) =>
            prev.includes(msg.payload.friendCode) ? prev : [...prev, msg.payload.friendCode]
          );
          setFriendFeedback({
            type: 'success',
            text: `Convite de amizade enviado para ${msg.payload.friendNick}.`,
          });
          showNotice(`Convite de amizade enviado para ${msg.payload.friendNick}.`);
          return;
        }

        if (msg.type === 'friend:request-received') {
          const req = msg.payload.request;
          setIncomingFriendRequests((prev) => {
            if (prev.some((r) => r.id === req.id)) return prev;
            playFriendRequestSound();
            return [req, ...prev];
          });
          return;
        }

        if (msg.type === 'friend:added') {
          const added = msg.payload.friend;
          setSentFriendRequestCodes((prev) => prev.filter((c) => c !== added.userCode));
          setFriendCodes((prev) => {
            if (prev.includes(added.userCode)) return prev;
            const next = [added.userCode, ...prev];
            saveStoredFriendCodes(next);
            return next;
          });
          setFriends((prev) => {
            const exists = prev.some((f) => f.userCode === added.userCode);
            const next = exists
              ? prev.map((f) => (f.userCode === added.userCode ? added : f))
              : [added, ...prev];
            saveCachedFriends(next);
            return next;
          });
          setFriendFeedback({
            type: 'success',
            text: `${added.nick} (${added.userCode}) agora está na sua lista de amigos.`,
          });
          showNotice(`${added.nick} agora está na sua lista de amigos!`);
          return;
        }

        if (msg.type === 'friend:error') {
          setFriendFeedback({ type: 'error', text: msg.payload.message });
          showNotice(msg.payload.message);
          return;
        }

        if (msg.type === 'friends:status') {
          setFriends((prev) => {
            const merged = mergeFriendProfilesWithCache(msg.payload.friends, prev);
            saveCachedFriends(merged);
            return areFriendListsEqual(prev, merged) ? prev : merged;
          });
          return;
        }

        if (msg.type === 'friend:updated') {
          const updatedFriend = msg.payload.friend;
          setFriends((prev) => {
            const exists = prev.some((f) => f.userCode === updatedFriend.userCode);
            if (!exists) return prev;
            const next = prev.map((f) =>
              f.userCode === updatedFriend.userCode ? updatedFriend : f
            );
            saveCachedFriends(next);
            return areFriendListsEqual(prev, next) ? prev : next;
          });
          return;
        }

        if (msg.type === 'friend:invite-received') {
          const inv = msg.payload.invite;
          setIncomingInvites((prev) => {
            if (prev.some((i) => i.id === inv.id)) return prev;
            playRoomInviteSound();
            return [inv, ...prev];
          });
          return;
        }

        if (msg.type === 'friend:invite-sent') {
          setFriendFeedback({
            type: 'success',
            text: `Convite enviado para ${msg.payload.friendNick}.`,
          });
          return;
        }

        if (msg.type === 'friend:screen-requested') {
          const req = msg.payload.request;
          setIncomingScreenRequests((prev) => {
            const existingIdx = prev.findIndex((r) => r.fromUserCode === req.fromUserCode);
            if (existingIdx !== -1) {
              const copy = [...prev];
              copy[existingIdx] = req;
              return copy;
            }
            if (prev.some((r) => r.id === req.id)) return prev;
            playScreenNudgeSound();
            return [req, ...prev];
          });
          return;
        }

        if (msg.type === 'friend:screen-request-sent') {
          setFriendFeedback({
            type: 'success',
            text: `Pedido de tela enviado para ${msg.payload.friendNick}.`,
          });
          return;
        }

        if (msg.type === 'room:pending') {
          setJoinStatus('pending');
          setJoinDeclinedReason(null);
          return;
        }

        if (msg.type === 'room:join-declined') {
          setJoinStatus('declined');
          setJoinDeclinedReason(msg.payload.reason);
          return;
        }

        if (msg.type === 'room:join-request') {
          const req = msg.payload.request;
          setIncomingJoinRequests((prev) => {
            if (prev.some((r) => r.requestId === req.requestId)) return prev;
            playJoinRequestSound();
            return [req, ...prev];
          });
          return;
        }

        if (msg.type === 'room:join-request-resolved') {
          setIncomingJoinRequests((prev) =>
            prev.filter((r) => r.requestId !== msg.payload.requestId)
          );
          return;
        }

        if (msg.type === 'rooms:public-list') {
          setPublicRooms(msg.payload.rooms);
          return;
        }

        if (msg.type === 'user:registered') {
          if (msg.payload.canCreateThemes !== undefined) {
            setCanCreateThemes(Boolean(msg.payload.canCreateThemes));
          } else {
            setCanCreateThemes(false);
          }
          if (msg.payload.nameColor !== undefined || msg.payload.nameEffect !== undefined) {
            onSyncSelfNameStyleRef.current?.(
              msg.payload.nameColor ?? null,
              msg.payload.nameEffect ?? 'none'
            );
          }
          if (msg.payload.unlockedBadges !== undefined || msg.payload.equippedBadges !== undefined) {
            const nextUnlocked = normalizeBadgeList(msg.payload.unlockedBadges);
            const nextEquipped = normalizeEquippedBadges(msg.payload.equippedBadges, nextUnlocked);
            onSyncSelfBadgesRef.current?.(nextUnlocked, nextEquipped);
          }
          return;
        }

        if (msg.type === 'user:beta-access') {
          const enabled = Boolean(msg.payload.canCreateThemes);
          setCanCreateThemes(enabled);
          showNotice(
            enabled
              ? 'Criador de temas (Beta) liberado para sua conta!'
              : 'Seu acesso ao criador de temas (Beta) foi revogado.'
          );
          return;
        }

        if (msg.type === 'room:state') {
          selfIdRef.current = msg.payload.selfId;
          setSelfId(msg.payload.selfId);
          setHostId(msg.payload.hostId);
          setMaxParticipants(msg.payload.maxParticipants);
          setIsRoomPublic(Boolean(msg.payload.isPublic));
          setRoomTitle(msg.payload.roomTitle ?? null);
          const nextReactionsEnabled = msg.payload.reactionsEnabled !== false;
          reactionsEnabledRef.current = nextReactionsEnabled;
          setReactionsEnabled(nextReactionsEnabled);
          setJoinStatus('joined');
          setJoinDeclinedReason(null);
          setParticipants(msg.payload.participants);
          setMessages(msg.payload.messages);

          const selfParticipant = msg.payload.participants.find(
            (p) => p.id === msg.payload.selfId
          );
          if (selfParticipant) {
            onSyncSelfNameStyleRef.current?.(
              selfParticipant.nameColor ?? null,
              selfParticipant.nameEffect ?? 'none'
            );
          }

          if (playedJoinForRoomRef.current !== msg.payload.roomId) {
            playedJoinForRoomRef.current = msg.payload.roomId;
            playCallJoinSound();
          }

          const activePeerIds = new Set<string>();
          for (const p of msg.payload.participants) {
            if (p.id !== msg.payload.selfId) {
              activePeerIds.add(p.id);
              getOrCreatePeer(p.id);
            }
          }
          for (const existingPeerId of Array.from(peersRef.current.keys())) {
            if (!activePeerIds.has(existingPeerId)) {
              removePeer(existingPeerId);
            }
          }
          if (localScreenRef.current || localCameraRef.current || localMicRef.current) {
            syncMediaStateToServer();
          }
          return;
        }

        if (msg.type === 'room:settings') {
          setHostId(msg.payload.hostId);
          setMaxParticipants(msg.payload.maxParticipants);
          setIsRoomPublic(Boolean(msg.payload.isPublic));
          setRoomTitle(msg.payload.roomTitle ?? null);
          if (msg.payload.reactionsEnabled !== undefined) {
            const nextReactionsEnabled = Boolean(msg.payload.reactionsEnabled);
            reactionsEnabledRef.current = nextReactionsEnabled;
            setReactionsEnabled(nextReactionsEnabled);
          }
          return;
        }

        if (msg.type === 'media:force-mute') {
          forceMuteLocalMic();
          playMicSound(false);
          showNotice(`O anfitrião ${msg.payload.byNick} silenciou o seu microfone.`);
          return;
        }

        if (msg.type === 'room:kicked') {
          playedJoinForRoomRef.current = null;
          autoMicTriggeredForRoomRef.current = null;
          playCallLeaveSound();
          cleanupAllRoomMediaAndPeers();
          setJoinStatus('idle');
          setErrorMsg(
            `Você foi expulso da sala ${msg.payload.roomId} pelo anfitrião ${msg.payload.byNick}.`
          );
          onKickedFromRoomRef.current?.(msg.payload.roomId, msg.payload.byNick);
          return;
        }

        if (msg.type === 'user:joined') {
          const joined = msg.payload.participant;
          setParticipants((prev) => {
            if (prev.some((p) => p.id === joined.id)) {
              return prev.map((p) => (p.id === joined.id ? joined : p));
            }
            return [...prev, joined];
          });
          if (joined.id !== selfIdRef.current) {
            playCallJoinSound();
            getOrCreatePeer(joined.id);
          }
          return;
        }

        if (msg.type === 'user:updated') {
          const updated = msg.payload.participant;
          setParticipants((prev) =>
            prev.map((p) => (p.id === updated.id ? updated : p))
          );
          if (updated.id === selfIdRef.current) {
            onSyncSelfNameStyleRef.current?.(
              updated.nameColor ?? null,
              updated.nameEffect ?? 'none'
            );
            if (updated.unlockedBadges !== undefined || updated.equippedBadges !== undefined) {
              const nextUnlocked = normalizeBadgeList(updated.unlockedBadges);
              const nextEquipped = normalizeEquippedBadges(updated.equippedBadges, nextUnlocked);
              onSyncSelfBadgesRef.current?.(nextUnlocked, nextEquipped);
            }
          } else {
            setRemoteStreamsByPeer((prev) => {
              const streams = prev[updated.id];
              if (!streams || streams.length === 0) return prev;
              const filtered = streams.filter((s) => {
                if (updated.screenStreamId && s.id === updated.screenStreamId) {
                  return updated.isSharingScreen && s.getTracks().some((t) => t.readyState === 'live');
                }
                if (updated.cameraStreamId && s.id === updated.cameraStreamId) {
                  return updated.isCameraOn && s.getTracks().some((t) => t.readyState === 'live');
                }
                if (updated.micStreamId && s.id === updated.micStreamId) {
                  return updated.isMicOn && s.getTracks().some((t) => t.readyState === 'live');
                }
                const hasVideo = s.getVideoTracks().length > 0;
                if (hasVideo && !updated.isSharingScreen && !updated.isCameraOn) return false;
                if (!hasVideo && !updated.isMicOn) return false;
                return s.getTracks().some((t) => t.readyState === 'live');
              });
              if (filtered.length === streams.length) return prev;
              return { ...prev, [updated.id]: filtered };
            });
          }
          return;
        }

        if (msg.type === 'user:left') {
          const leftId = msg.payload.participantId;
          setParticipants((prev) => prev.filter((p) => p.id !== leftId));
          if (leftId !== selfIdRef.current) {
            playCallLeaveSound();
          }
          removePeer(leftId);
          return;
        }

        if (msg.type === 'chat:message') {
          const chatMsg = msg.payload.message;
          setMessages((prev) => {
            if (prev.some((m) => m.id === chatMsg.id)) return prev;
            return [...prev, chatMsg];
          });
          return;
        }

        if (msg.type === 'room:screen-reaction') {
          if (!reactionsEnabledRef.current) return;
          const reaction = msg.payload.reaction;
          setScreenReactions((prev) => {
            if (prev.some((r) => r.id === reaction.id)) return prev;
            const next = [...prev, reaction];
            return next.length > 8 ? next.slice(next.length - 8) : next;
          });
          const timer = window.setTimeout(() => {
            reactionTimersRef.current.delete(reaction.id);
            setScreenReactions((prev) => prev.filter((r) => r.id !== reaction.id));
          }, 2150);
          reactionTimersRef.current.set(reaction.id, timer);
          return;
        }

        if (msg.type === 'rtc:sync-request') {
          resyncLocalMediaToPeer(msg.payload.fromId);
          return;
        }

        if (msg.type === 'rtc:signal') {
          void handleRtcSignal(
            msg.payload.fromId,
            msg.payload.description,
            msg.payload.candidate
          );
          return;
        }

        if (msg.type === 'profile:error') {
          setNickError(msg.payload.message);
          if (roomIdRef.current) {
            showNotice(msg.payload.message);
          }
          return;
        }

        if (msg.type === 'error') {
          setErrorMsg(msg.payload.message);
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        attempt += 1;
        setConnectionStatus('reconnecting');
        const delay = Math.min(1000 * Math.pow(1.5, attempt), 6000);
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        setConnectionStatus('reconnecting');
      };
    };

    connect();

    const syncFriendsNow = () => {
      if (
        !isQuickAccountRef.current &&
        friendCodesRef.current.length > 0 &&
        document.visibilityState === 'visible'
      ) {
        sendWs({
          type: 'friends:sync',
          payload: { friendCodes: friendCodesRef.current },
        });
      }
    };

    const friendsSyncTimer = window.setInterval(syncFriendsNow, 18000);
    document.addEventListener('visibilitychange', syncFriendsNow);

    return () => {
      disposed = true;
      clearInterval(friendsSyncTimer);
      document.removeEventListener('visibilitychange', syncFriendsNow);
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (noticeTimerRef.current !== null) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      cleanupAllRoomMediaAndPeers();
    };
  }, [cleanupAllRoomMediaAndPeers, forceMuteLocalMic, getOrCreatePeer, handleRtcSignal, removePeer, resyncLocalMediaToPeer, sendWs, showNotice, syncMediaStateToServer]);

  useEffect(() => {
    const prevRoomId = prevRoomIdRef.current;
    prevRoomIdRef.current = roomId;

    if (roomId) {
      setJoinStatus('pending');
      setJoinDeclinedReason(null);
      sendWs({
        type: 'room:join',
        payload: {
          roomId,
          userCode: userCodeRef.current,
          nick: nickRef.current.trim() || 'Convidado',
          avatar: avatarRef.current,
          banner: bannerRef.current,
          bio: bioRef.current,
          appearOffline: appearOfflineRef.current,
          isQuickAccount: isQuickAccountRef.current,
          currentGame: currentGameRef.current,
          nameColor: nameColorRef.current,
          nameEffect: nameEffectRef.current,
          unlockedBadges: unlockedBadgesRef.current,
          equippedBadges: equippedBadgesRef.current,
          joinSource: joinSourceRef.current,
          isPublic: requestedRoomPublicRef.current,
          roomTitle: requestedRoomTitleRef.current,
          authToken: authTokenRef.current,
        },
      });
    } else {
      if (prevRoomId && playedJoinForRoomRef.current === prevRoomId) {
        playedJoinForRoomRef.current = null;
        playCallLeaveSound();
      }
      setJoinStatus('idle');
      setJoinDeclinedReason(null);
      sendWs({ type: 'room:leave', payload: {} });
      cleanupAllRoomMediaAndPeers();
    }
  }, [roomId, sendWs, cleanupAllRoomMediaAndPeers]);

  const replaceFriendCodes = useCallback(
    (nextCodes: string[]) => {
      const cleaned = Array.from(
        new Set(nextCodes.map((c) => normalizeUserCode(String(c))).filter((c) => c.length >= 4))
      );
      setFriendCodes(cleaned);
      friendCodesRef.current = cleaned;
      saveStoredFriendCodes(cleaned);
      if (cleaned.length > 0) {
        const cached = loadCachedFriendsMap();
        setFriends((prev) => {
          const prevMap = new Map(prev.map((f) => [normalizeUserCode(f.userCode), f]));
          const restored: FriendProfile[] = [];
          for (const code of cleaned) {
            const item = prevMap.get(code) ?? cached[code];
            if (item) restored.push(item);
          }
          return restored;
        });
        sendWs({
          type: 'friends:sync',
          payload: { friendCodes: cleaned },
        });
      } else {
        setFriends([]);
      }
    },
    [sendWs]
  );

  useEffect(() => {
    if (
      lastRegisteredCodeRef.current === userCode &&
      lastRegisteredQuickRef.current === isQuickAccount &&
      lastRegisteredAuthTokenRef.current === authToken
    ) {
      return;
    }
    lastRegisteredCodeRef.current = userCode;
    lastRegisteredQuickRef.current = isQuickAccount;
    lastRegisteredAuthTokenRef.current = authToken;
    sendWs({
      type: 'user:register',
      payload: {
        userCode,
        nick: nickRef.current.trim() || 'Convidado',
        avatar: avatarRef.current,
        banner: bannerRef.current,
        bio: bioRef.current,
        appearOffline: appearOfflineRef.current,
        isQuickAccount,
        currentGame: currentGameRef.current,
        nameColor: nameColorRef.current,
        nameEffect: nameEffectRef.current,
        unlockedBadges: unlockedBadgesRef.current,
        equippedBadges: equippedBadgesRef.current,
        authToken,
      },
    });
    if (!isQuickAccount && friendCodesRef.current.length > 0) {
      sendWs({
        type: 'friends:sync',
        payload: { friendCodes: friendCodesRef.current },
      });
    }
  }, [userCode, isQuickAccount, authToken, sendWs]);

  const deleteLocalUser = useCallback(
    (targetUserCode: string) => {
      sendWs({
        type: 'user:delete-local',
        payload: { userCode: targetUserCode },
      });
    },
    [sendWs]
  );

  useEffect(() => {
    const activeCooldownEntries = Object.values(screenRequestCooldowns).some(
      (until) => until > Date.now()
    );
    if (!activeCooldownEntries) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const next: Record<string, number> = {};
      let changed = false;
      for (const [code, until] of Object.entries(screenRequestCooldownsRef.current)) {
        if (until > now) {
          next[code] = until;
        } else {
          changed = true;
        }
      }
      if (changed) {
        screenRequestCooldownsRef.current = next;
      }
      setScreenRequestCooldowns(next);
    }, 1000);
    return () => clearInterval(timer);
  }, [screenRequestCooldowns]);

  useEffect(() => {
    const activeStream = localScreenStream;
    if (!activeStream) return;
    const applyAllSenderSettings = () => {
      for (const entry of peersRef.current.values()) {
        applyPreferredVideoCodecs(entry.pc, preferredCodec);
        for (const sender of entry.screenSenders) {
          if (sender.track?.kind === 'video') {
            applyScreenEncodingForStep(sender, screenAdaptiveStepRef.current);
          }
        }
      }
    };
    const videoTrack = activeStream.getVideoTracks()[0];
    if (videoTrack && videoTrack.readyState === 'live' && !isScreenPausedRef.current) {
      try {
        videoTrack.contentHint = getEffectiveScreenTrackHint(screenFocus, screenQuality);
      } catch {
        // Ignore unsupported hint
      }
      void videoTrack
        .applyConstraints(getDisplayVideoConstraints(screenQuality, screenFramerateCap))
        .catch(() => {})
        .finally(() => {
          applyAllSenderSettings();
        });
    } else {
      applyAllSenderSettings();
    }
    syncMediaStateToServer();
  }, [
    adaptiveBitrateEnabled,
    applyScreenEncodingForStep,
    localScreenStream,
    performanceMode,
    preferredCodec,
    screenBitrateKbps,
    screenFocus,
    screenFramerateCap,
    screenQuality,
    screenResolutionScale,
    syncMediaStateToServer,
  ]);

  useEffect(() => {
    syncScreenAudioGuardRemoteMics(remoteStreamsByPeer, participants);
  }, [isDeafened, participants, remoteStreamsByPeer, syncScreenAudioGuardRemoteMics]);

  useEffect(() => {
    const gainNode = micGainNodeRef.current;
    const ctx = micAudioCtxRef.current;
    if (!gainNode || !ctx) return;
    const targetGain = Math.max(0, Math.min(2, micGainPercent / 100));
    gainNode.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.02);
  }, [localMicStream, micGainPercent]);

  useEffect(() => {
    const rawMic = rawLocalMicRef.current ?? localMicStream;
    if (!rawMic) return;
    for (const track of rawMic.getAudioTracks()) {
      if (track.readyState === 'live') {
        void track
          .applyConstraints({
            echoCancellation: micEchoCancellation,
            noiseSuppression: micNoiseSuppression,
            autoGainControl: micAutoGainControl,
          })
          .catch(() => {});
      }
    }
  }, [localMicStream, micAutoGainControl, micEchoCancellation, micNoiseSuppression]);

  useEffect(() => {
    if (!localMicStream) return;
    if (activeMicDeviceRef.current === micDeviceId) return;
    let cancelled = false;
    void (async () => {
      try {
        const nextRaw = await acquireRawMicStream(micDeviceId);
        if (cancelled || !localMicRef.current) {
          for (const t of nextRaw.getTracks()) t.stop();
          return;
        }
        activeMicDeviceRef.current = micDeviceId;
        const prevRaw = rawLocalMicRef.current;
        rawLocalMicRef.current = nextRaw;

        const ctx = micAudioCtxRef.current;
        const gainNode = micGainNodeRef.current;
        if (ctx && gainNode) {
          if (micSourceNodeRef.current) {
            try {
              micSourceNodeRef.current.disconnect();
            } catch {
              // ignore
            }
          }
          const nextSrc = ctx.createMediaStreamSource(nextRaw);
          nextSrc.connect(gainNode);
          micSourceNodeRef.current = nextSrc;
        } else {
          const nextTrack = nextRaw.getAudioTracks()[0] ?? null;
          if (nextTrack) {
            localMicRef.current = nextRaw;
            setLocalMicStream(nextRaw);
            for (const entry of peersRef.current.values()) {
              for (const sender of entry.micSenders) {
                try {
                  await sender.replaceTrack(nextTrack);
                } catch {
                  // ignore
                }
              }
            }
          }
        }

        if (prevRaw && prevRaw !== localMicRef.current) {
          for (const t of prevRaw.getTracks()) t.stop();
        }
      } catch {
        // Keep current active device if switching fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [acquireRawMicStream, localMicStream, micDeviceId]);

  useEffect(() => {
    if (!localScreenStream || !adaptiveBitrateEnabled) {
      screenAdaptiveStepRef.current = 0;
      screenCongestionTicksRef.current = 0;
      screenRecoveryTicksRef.current = 0;
      return;
    }
    let cancelled = false;
    const monitorTimer = window.setInterval(() => {
      if (cancelled || !adaptiveBitrateEnabledRef.current) return;
      void (async () => {
        let congested = false;
        let hasConnectedPeer = false;

        for (const entry of peersRef.current.values()) {
          if (entry.pc.connectionState !== 'connected' && entry.pc.iceConnectionState !== 'connected') {
            continue;
          }
          for (const sender of entry.screenSenders) {
            if (sender.track?.kind !== 'video') continue;
            hasConnectedPeer = true;
            try {
              const stats = await sender.getStats();
              stats.forEach((report) => {
                if (report.type === 'outbound-rtp') {
                  const r = report as RTCOutboundRtpStreamStats & {
                    qualityLimitationReason?: string;
                  };
                  // Only step down bitrate when WebRTC actually reports real CPU or bandwidth bottleneck
                  if (
                    r.qualityLimitationReason === 'cpu' ||
                    r.qualityLimitationReason === 'bandwidth'
                  ) {
                    congested = true;
                  }
                }
              });
            } catch {
              // Ignore stats read error
            }
          }
        }

        if (!hasConnectedPeer || cancelled) return;

        if (congested) {
          screenRecoveryTicksRef.current = 0;
          screenCongestionTicksRef.current += 1;
          if (screenCongestionTicksRef.current >= 2 && screenAdaptiveStepRef.current < 2) {
            const nextStep = screenAdaptiveStepRef.current + 1;
            screenAdaptiveStepRef.current = nextStep;
            screenCongestionTicksRef.current = 0;
            for (const entry of peersRef.current.values()) {
              for (const sender of entry.screenSenders) {
                if (sender.track?.kind === 'video') {
                  applyScreenEncodingForStep(sender, nextStep);
                }
              }
            }
            if (!adaptiveNoticeShownRef.current) {
              adaptiveNoticeShownRef.current = true;
              showNotice('Ajustamos o envio da tela automaticamente para evitar travamentos.');
            }
          }
        } else {
          screenCongestionTicksRef.current = 0;
          if (screenAdaptiveStepRef.current > 0) {
            screenRecoveryTicksRef.current += 1;
            if (screenRecoveryTicksRef.current >= 3) {
              const nextStep = screenAdaptiveStepRef.current - 1;
              screenAdaptiveStepRef.current = nextStep;
              screenRecoveryTicksRef.current = 0;
              for (const entry of peersRef.current.values()) {
                for (const sender of entry.screenSenders) {
                  if (sender.track?.kind === 'video') {
                    applyScreenEncodingForStep(sender, nextStep);
                  }
                }
              }
            }
          }
        }
      })();
    }, 4500);

    return () => {
      cancelled = true;
      clearInterval(monitorTimer);
    };
  }, [adaptiveBitrateEnabled, applyScreenEncodingForStep, localScreenStream, showNotice]);

  useEffect(() => {
    if (reactionCooldownUntil <= Date.now()) return;
    const delay = Math.max(50, reactionCooldownUntil - Date.now() + 20);
    const timer = window.setTimeout(() => {
      setReactionCooldownUntil(0);
    }, delay);
    return () => clearTimeout(timer);
  }, [reactionCooldownUntil]);

  return {
    connectionStatus,
    joinStatus,
    joinDeclinedReason,
    selfId,
    hostId,
    maxParticipants,
    isRoomPublic,
    roomTitle,
    publicRooms,
    participants,
    messages,
    errorMsg,
    nickError,
    noticeMsg,
    screenBlockedByIframe,
    canCreateThemes,
    friends,
    friendCodes,
    sentFriendRequestCodes,
    friendFeedback,
    incomingFriendRequests,
    incomingInvites,
    incomingJoinRequests,
    incomingScreenRequests,
    screenRequestCooldowns,
    localScreenStream,
    hasLocalScreenAudio,
    isScreenPaused,
    screenPausedAt,
    localCameraStream,
    localMicStream,
    isDeafened,
    screenQuality,
    setScreenQuality,
    remoteStreamsByPeer,
    screenReactions,
    reactionsEnabled,
    reactionCooldownUntil,
    startScreenShare,
    stopScreenShare,
    togglePauseScreenShare,
    detectOpenGame,
    toggleCamera,
    toggleMic,
    toggleDeafen,
    updateProfile,
    setVisibility,
    updateGamePresence,
    sendChatMessage,
    addFriendByCode,
    respondToFriendRequest,
    removeFriend,
    replaceFriendCodes,
    inviteFriendToRoom,
    dismissInvite,
    requestFriendScreenShare,
    dismissScreenRequest,
    respondToJoinRequest,
    setRoomLimit,
    setRoomVisibility,
    refreshPublicRooms,
    transferHost,
    muteParticipant,
    kickParticipant,
    setParticipantRedName,
    setParticipantNameStyle,
    setParticipantBetaThemeAccess,
    requestPeerMediaSync,
    sendScreenReaction,
    setRoomReactionsEnabled,
    cancelPendingJoin,
    deleteLocalUser,
    clearFriendFeedback: () => setFriendFeedback(null),
    clearNickError: () => setNickError(null),
    showNotice,
    clearNotice,
    clearError: () => {
      setErrorMsg(null);
      setScreenBlockedByIframe(false);
    },
  };
}

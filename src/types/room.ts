export type AppTheme =
  | 'dark'
  | 'light'
  | 'cyber'
  | 'pink'
  | 'gaming'
  | 'cs2'
  | 'blue'
  | 'christmas'
  | 'gang'
  | 'red'
  | 'orange'
  | 'gtavi'
  | 'emerald'
  | 'gold'
  | 'violet'
  | 'synthwave'
  | 'matrix'
  | 'arctic'
  | 'sakura'
  | 'minecraft'
  | 'valorant'
  | 'lol'
  | 'fortnite'
  | 'halloween'
  | 'coffee'
  | 'dracula'
  | 'nord'
  | 'matcha'
  | 'lavender'
  | 'royal'
  | 'midnight'
  | 'toxic'
  | 'obsidian_rose'
  | 'crimson_gold'
  | 'oceanic'
  | 'slate_mono'
  | 'cobalt'
  | 'sunset'
  | 'cherry'
  | 'aurora';

export const ALL_APP_THEMES: AppTheme[] = [
  'dark',
  'light',
  'cyber',
  'pink',
  'gaming',
  'cs2',
  'blue',
  'christmas',
  'gang',
  'red',
  'orange',
  'gtavi',
  'emerald',
  'gold',
  'violet',
  'synthwave',
  'matrix',
  'arctic',
  'sakura',
  'minecraft',
  'valorant',
  'lol',
  'fortnite',
  'halloween',
  'coffee',
  'dracula',
  'nord',
  'matcha',
  'lavender',
  'royal',
  'midnight',
  'toxic',
  'obsidian_rose',
  'crimson_gold',
  'oceanic',
  'slate_mono',
  'cobalt',
  'sunset',
  'cherry',
  'aurora',
];
export type CustomThemeId = `custom:${string}`;
export type AnyAppTheme = AppTheme | CustomThemeId;

export function isCustomThemeId(theme: unknown): theme is CustomThemeId {
  return typeof theme === 'string' && theme.startsWith('custom:') && theme.length > 7;
}

export interface CustomThemeDefinition {
  id: CustomThemeId;
  name: string;
  badge: string;
  tagline: string;
  isLight: boolean;
  bg: string;
  surface: string;
  border: string;
  text: string;
  accent: string;
  createdAt: number;
  updatedAt: number;
}

export type BadgeId = 'christmas_santa';

export const ALL_BADGE_IDS: readonly BadgeId[] = ['christmas_santa'] as const;

export const MAX_EQUIPPED_BADGES = 2;

export type SyncedLanguage = 'pt-BR' | 'en' | 'es' | 'fr';

export function normalizeBadgeList(raw: unknown): BadgeId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<BadgeId>();
  for (const item of raw) {
    if (typeof item === 'string' && (ALL_BADGE_IDS as readonly string[]).includes(item)) {
      seen.add(item as BadgeId);
    }
  }
  return Array.from(seen);
}

export function normalizeEquippedBadges(raw: unknown, unlocked?: readonly BadgeId[]): BadgeId[] {
  const list = normalizeBadgeList(raw);
  const allowed = unlocked ? new Set<BadgeId>(unlocked) : null;
  const filtered = allowed ? list.filter((id) => allowed.has(id)) : list;
  return filtered.slice(0, MAX_EQUIPPED_BADGES);
}

export type NameEffect =
  | 'none'
  | 'glow'
  | 'rainbow'
  | 'rainbow-pastel'
  | 'rainbow-neon'
  | 'rainbow-fire'
  | 'gradient-sunset'
  | 'gradient-ocean'
  | 'gradient-aurora'
  | 'gradient-cyber'
  | 'gradient-gold'
  | 'gradient-crimson';

export const ALL_NAME_EFFECTS: readonly NameEffect[] = [
  'none',
  'glow',
  'rainbow',
  'rainbow-pastel',
  'rainbow-neon',
  'rainbow-fire',
  'gradient-sunset',
  'gradient-ocean',
  'gradient-aurora',
  'gradient-cyber',
  'gradient-gold',
  'gradient-crimson',
];

export function normalizeNameEffect(raw: unknown): NameEffect {
  if (typeof raw === 'string' && (ALL_NAME_EFFECTS as readonly string[]).includes(raw)) {
    return raw as NameEffect;
  }
  return 'none';
}

export function isStylizedNameEffect(effect: NameEffect | null | undefined): boolean {
  return Boolean(effect && effect !== 'none' && effect !== 'glow');
}

export const SCREEN_REACTION_EMOJIS = ['🔥', '😢', '😡', '😎', '😂', '👏', '💀', '❤️'] as const;

export interface ScreenReaction {
  id: string;
  emoji: string;
  senderId: string;
  senderNick: string;
  targetOwnerId: string | null;
  createdAt: number;
}

export type ReportCategory = 'bug' | 'melhoria';

export interface BugReportItem {
  id: string;
  category: ReportCategory;
  title: string;
  description: string;
  authorNick: string;
  authorUserCode: string;
  theme: AnyAppTheme;
  roomId: string | null;
  createdAt: number;
  ownerReply?: string | null;
  ownerReplyAt?: number | null;
  ownerReplyNick?: string | null;
  isPublicReply?: boolean;
}

export interface InboxUpdateItem {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  tag?: string;
}

export interface Participant {
  id: string;
  userCode: string;
  nick: string;
  avatar: string | null;
  banner?: string | null;
  bio?: string | null;
  isAppOwner: boolean;
  canCreateThemes?: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  hasDiscord?: boolean;
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  isHost: boolean;
  isSharingScreen: boolean;
  isScreenPaused?: boolean;
  screenPausedAt?: number | null;
  isCameraOn: boolean;
  isMicOn: boolean;
  isDeafened: boolean;
  currentGame: string | null;
  screenStreamId: string | null;
  cameraStreamId: string | null;
  micStreamId: string | null;
  screenQuality: string | null;
  joinedAt: number;
}

export interface FriendProfile {
  userCode: string;
  nick: string;
  avatar: string | null;
  banner?: string | null;
  bio?: string | null;
  isAppOwner: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  hasDiscord?: boolean;
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  online: boolean;
  currentRoomId: string | null;
  currentGame: string | null;
  isSharingScreen?: boolean;
  profileKnown?: boolean;
}

export interface IncomingFriendRequest {
  id: string;
  fromUserCode: string;
  fromNick: string;
  fromAvatar: string | null;
  fromBanner?: string | null;
  fromIsAppOwner: boolean;
  fromHasRedName?: boolean;
  fromNameColor?: string | null;
  fromNameEffect?: NameEffect | null;
  fromNameTag?: string | null;
  fromHasDiscord?: boolean;
  fromEquippedBadges?: BadgeId[];
  createdAt: number;
}

export interface IncomingRoomInvite {
  id: string;
  roomId: string;
  fromUserCode: string;
  fromNick: string;
  fromAvatar: string | null;
  createdAt: number;
}

export interface IncomingJoinRequest {
  requestId: string;
  roomId: string;
  requesterId: string;
  userCode: string;
  nick: string;
  avatar: string | null;
  isAppOwner: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  hasDiscord?: boolean;
  equippedBadges?: BadgeId[];
  createdAt: number;
}

export interface IncomingScreenRequest {
  id: string;
  fromUserCode: string;
  fromNick: string;
  fromAvatar: string | null;
  fromIsAppOwner: boolean;
  fromHasRedName?: boolean;
  fromNameColor?: string | null;
  fromNameEffect?: NameEffect | null;
  fromNameTag?: string | null;
  fromHasDiscord?: boolean;
  fromEquippedBadges?: BadgeId[];
  roomId: string | null;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderNick: string;
  senderAvatar: string | null;
  senderIsAppOwner?: boolean;
  senderHasRedName?: boolean;
  senderNameColor?: string | null;
  senderNameEffect?: NameEffect | null;
  senderNameTag?: string | null;
  senderHasDiscord?: boolean;
  senderEquippedBadges?: BadgeId[];
  text: string;
  createdAt: number;
  kind: 'user' | 'system';
}

export interface RoomSummary {
  roomId: string;
  participantCount: number;
  activeSharers: number;
  maxParticipants: number | null;
  isPublic?: boolean;
  title?: string | null;
}

export interface PublicRoomItem {
  roomId: string;
  title: string;
  hostNick: string;
  hostAvatar: string | null;
  hostIsAppOwner: boolean;
  hostHasRedName?: boolean;
  hostNameColor?: string | null;
  hostNameEffect?: NameEffect | null;
  hostNameTag?: string | null;
  hostHasDiscord?: boolean;
  hostEquippedBadges?: BadgeId[];
  participantCount: number;
  maxParticipants: number | null;
  activeSharers: number;
  createdAt: number;
}

export type ScreenQualityPreset = '480p24' | '720p30' | '720p60' | '1080p30' | '1080p60';
export type PerformanceMode = 'lite' | 'balanced' | 'ultra';
export type ScreenFocusMode = 'balanced' | 'detail' | 'motion';
export type VideoCodecPreference = 'vp8' | 'h264' | 'vp9';

export interface AppSettings {
  performanceMode: PerformanceMode;
  defaultScreenQuality: ScreenQualityPreset;
  screenFocus: ScreenFocusMode;
  preferredCodec: VideoCodecPreference;
  screenBitrateKbps: number; // 0 = auto from preset
  screenFramerateCap: 0 | 15 | 24 | 30 | 60; // 0 = auto from preset
  screenResolutionScale: 1 | 1.33 | 2; // 1 = 100%, 1.33 = 75%, 2 = 50%
  adaptiveBitrateEnabled: boolean;
  autoDetectGame: boolean;
  hideSelfPreview: boolean;
  liteVisualMode: boolean;
  micGainPercent: number; // 0 to 200
  micDeviceId: string; // 'default' or specific deviceId
  micNoiseSuppression: boolean;
  micEchoCancellation: boolean;
  micAutoGainControl: boolean;
  screenAudioEchoGuard: boolean;
  defaultScreenVolumePercent: number; // 0 to 100
  sfxVolumePercent: number; // 0 to 100
  soundEffectsEnabled: boolean;
}

export type JoinSource = 'link' | 'friends' | 'public';

export const QUICK_ACCOUNT_NICK = 'gang ghost';
export const QUICK_ACCOUNT_AVATAR = '/assets/aistudio/REC_preview_rev_1_6d6be4fe.png';

export type OAuthProvider = 'discord';

export interface LinkedProviderSummary {
  provider: OAuthProvider;
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  linkedAt: number;
}

export interface SavedAccountProfile {
  accountId: string;
  userCode: string;
  nick: string;
  avatar: string | null;
  banner?: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  canCreateThemes?: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  preferredTheme?: AnyAppTheme | null;
  customThemes?: CustomThemeDefinition[];
  preferredLanguage?: SyncedLanguage | null;
  appSettings?: AppSettings | null;
  friendCodes: string[];
  providers: {
    discord?: LinkedProviderSummary;
  };
  updatedAt: number;
}

export interface LocalSavedAccountSlot {
  slotId: string;
  kind: 'discord' | 'local';
  accountId?: string;
  userCode: string;
  nick: string;
  avatar: string | null;
  banner?: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  canCreateThemes?: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  preferredTheme?: AnyAppTheme | null;
  customThemes?: CustomThemeDefinition[];
  preferredLanguage?: SyncedLanguage | null;
  appSettings?: AppSettings | null;
  friendCodes: string[];
  providers: {
    discord?: LinkedProviderSummary;
  };
  updatedAt: number;
}

export interface AuthProvidersAvailability {
  discord: boolean;
  callbackUrls: {
    discord: string;
  };
}

export type ClientToServerMessage =
  | {
      type: 'user:register';
      payload: {
        userCode: string;
        nick: string;
        avatar: string | null;
        banner?: string | null;
        bio?: string | null;
        nameColor?: string | null;
        nameEffect?: NameEffect | null;
        unlockedBadges?: BadgeId[];
        equippedBadges?: BadgeId[];
        appearOffline: boolean;
        isQuickAccount?: boolean;
        currentGame?: string | null;
        authToken?: string | null;
      };
    }
  | {
      type: 'user:delete-local';
      payload: {
        userCode: string;
      };
    }
  | {
      type: 'presence:visibility';
      payload: {
        appearOffline: boolean;
      };
    }
  | {
      type: 'presence:game';
      payload: {
        currentGame: string | null;
      };
    }
  | {
      type: 'friend:request';
      payload: {
        friendCode: string;
      };
    }
  | {
      type: 'friend:respond';
      payload: {
        requestId: string;
        accept: boolean;
      };
    }
  | {
      type: 'friends:sync';
      payload: {
        friendCodes: string[];
      };
    }
  | {
      type: 'friend:invite';
      payload: {
        friendCode: string;
        roomId: string;
      };
    }
  | {
      type: 'friend:request-screen';
      payload: {
        friendCode: string;
        roomId?: string | null;
      };
    }
  | {
      type: 'room:join';
      payload: {
        roomId: string;
        userCode: string;
        nick: string;
        avatar: string | null;
        banner?: string | null;
        bio?: string | null;
        nameColor?: string | null;
        nameEffect?: NameEffect | null;
        unlockedBadges?: BadgeId[];
        equippedBadges?: BadgeId[];
        appearOffline: boolean;
        isQuickAccount?: boolean;
        currentGame?: string | null;
        joinSource?: JoinSource;
        isPublic?: boolean;
        roomTitle?: string | null;
        authToken?: string | null;
      };
    }
  | {
      type: 'room:cancel-join';
      payload: {
        roomId: string;
      };
    }
  | {
      type: 'room:respond-join';
      payload: {
        requestId: string;
        accept: boolean;
      };
    }
  | {
      type: 'room:set-limit';
      payload: {
        maxParticipants: number | null;
      };
    }
  | {
      type: 'room:set-visibility';
      payload: {
        isPublic: boolean;
        roomTitle?: string | null;
      };
    }
  | {
      type: 'rooms:list-public';
      payload: Record<string, never>;
    }
  | {
      type: 'room:transfer-host';
      payload: {
        targetParticipantId: string;
      };
    }
  | {
      type: 'room:mute-participant';
      payload: {
        targetParticipantId: string;
      };
    }
  | {
      type: 'room:kick-participant';
      payload: {
        targetParticipantId: string;
      };
    }
  | {
      type: 'room:set-red-name';
      payload: {
        targetParticipantId: string;
        enabled: boolean;
      };
    }
  | {
      type: 'room:set-name-style';
      payload: {
        targetParticipantId: string;
        nameColor: string | null;
        nameEffect?: NameEffect | null;
        nameTag?: string | null;
      };
    }
  | {
      type: 'room:set-beta-themes';
      payload: {
        targetParticipantId?: string;
        targetUserCode?: string;
        enabled: boolean;
      };
    }
  | {
      type: 'room:screen-reaction';
      payload: {
        emoji: string;
        targetOwnerId?: string | null;
      };
    }
  | {
      type: 'room:set-reactions-enabled';
      payload: {
        enabled: boolean;
      };
    }
  | {
      type: 'room:leave';
      payload: Record<string, never>;
    }
  | {
      type: 'profile:update';
      payload: {
        nick: string;
        avatar: string | null;
        banner?: string | null;
        bio?: string | null;
        nameColor?: string | null;
        nameEffect?: NameEffect | null;
        unlockedBadges?: BadgeId[];
        equippedBadges?: BadgeId[];
      };
    }
  | {
      type: 'media:state';
      payload: {
        isSharingScreen: boolean;
        isScreenPaused?: boolean;
        screenPausedAt?: number | null;
        isCameraOn: boolean;
        isMicOn: boolean;
        isDeafened: boolean;
        screenStreamId: string | null;
        cameraStreamId: string | null;
        micStreamId: string | null;
        screenQuality: string | null;
      };
    }
  | {
      type: 'chat:send';
      payload: {
        text: string;
      };
    }
  | {
      type: 'rtc:sync-request';
      payload: {
        targetId: string;
      };
    }
  | {
      type: 'rtc:signal';
      payload: {
        targetId: string;
        description?: {
          type: 'offer' | 'answer' | 'pranswer' | 'rollback';
          sdp?: string;
        };
        candidate?: {
          candidate?: string;
          sdpMid?: string | null;
          sdpMLineIndex?: number | null;
          usernameFragment?: string | null;
        };
      };
    };

export type ServerToClientMessage =
  | {
      type: 'user:registered';
      payload: {
        userCode: string;
        nameColor?: string | null;
        nameEffect?: NameEffect | null;
        canCreateThemes?: boolean;
        unlockedBadges?: BadgeId[];
        equippedBadges?: BadgeId[];
      };
    }
  | {
      type: 'user:beta-access';
      payload: {
        canCreateThemes: boolean;
      };
    }
  | {
      type: 'friend:request-sent';
      payload: {
        friendCode: string;
        friendNick: string;
      };
    }
  | {
      type: 'friend:request-received';
      payload: {
        request: IncomingFriendRequest;
      };
    }
  | {
      type: 'friend:added';
      payload: {
        friend: FriendProfile;
      };
    }
  | {
      type: 'friend:error';
      payload: {
        message: string;
      };
    }
  | {
      type: 'friends:status';
      payload: {
        friends: FriendProfile[];
      };
    }
  | {
      type: 'friend:updated';
      payload: {
        friend: FriendProfile;
      };
    }
  | {
      type: 'friend:invite-received';
      payload: {
        invite: IncomingRoomInvite;
      };
    }
  | {
      type: 'friend:invite-sent';
      payload: {
        friendCode: string;
        friendNick: string;
      };
    }
  | {
      type: 'friend:screen-requested';
      payload: {
        request: IncomingScreenRequest;
      };
    }
  | {
      type: 'friend:screen-request-sent';
      payload: {
        friendCode: string;
        friendNick: string;
      };
    }
  | {
      type: 'room:pending';
      payload: {
        roomId: string;
      };
    }
  | {
      type: 'room:join-declined';
      payload: {
        roomId: string;
        reason: string;
      };
    }
  | {
      type: 'room:join-request';
      payload: {
        request: IncomingJoinRequest;
      };
    }
  | {
      type: 'room:join-request-resolved';
      payload: {
        requestId: string;
      };
    }
  | {
      type: 'room:state';
      payload: {
        roomId: string;
        selfId: string;
        hostId: string;
        maxParticipants: number | null;
        isPublic: boolean;
        roomTitle: string | null;
        reactionsEnabled?: boolean;
        participants: Participant[];
        messages: ChatMessage[];
      };
    }
  | {
      type: 'room:settings';
      payload: {
        hostId: string;
        maxParticipants: number | null;
        isPublic: boolean;
        roomTitle: string | null;
        reactionsEnabled?: boolean;
      };
    }
  | {
      type: 'rooms:public-list';
      payload: {
        rooms: PublicRoomItem[];
      };
    }
  | {
      type: 'media:force-mute';
      payload: {
        byNick: string;
      };
    }
  | {
      type: 'room:kicked';
      payload: {
        roomId: string;
        byNick: string;
      };
    }
  | {
      type: 'user:joined';
      payload: {
        participant: Participant;
      };
    }
  | {
      type: 'user:updated';
      payload: {
        participant: Participant;
      };
    }
  | {
      type: 'user:left';
      payload: {
        participantId: string;
      };
    }
  | {
      type: 'chat:message';
      payload: {
        message: ChatMessage;
      };
    }
  | {
      type: 'room:screen-reaction';
      payload: {
        reaction: ScreenReaction;
      };
    }
  | {
      type: 'rtc:sync-request';
      payload: {
        fromId: string;
      };
    }
  | {
      type: 'rtc:signal';
      payload: {
        fromId: string;
        description?: {
          type: 'offer' | 'answer' | 'pranswer' | 'rollback';
          sdp?: string;
        };
        candidate?: {
          candidate?: string;
          sdpMid?: string | null;
          sdpMLineIndex?: number | null;
          usernameFragment?: string | null;
        };
      };
    }
  | {
      type: 'profile:error';
      payload: {
        message: string;
        rejectedNick?: string;
      };
    }
  | {
      type: 'error';
      payload: {
        message: string;
      };
    };

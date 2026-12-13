import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import { ChristmasExperience } from './components/ChristmasExperience';
import {
  CookieConsentBanner,
  loadCookieConsent,
  saveCookieConsent,
  type CookieConsentLevel,
} from './components/CookieConsentBanner';
import { ErrorScreen, type ErrorStatusCode } from './components/ErrorScreen';
import type { LegalTab } from './components/LegalModal';
import type { SettingsTab } from './components/SettingsModal';
import { LobbyView } from './components/LobbyView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { IncomingNotificationsStack } from './components/TopLeftFriendBar';
import { AppDownloadPromptScreen } from './components/AppDownloadPromptScreen';
import { WelcomeAuthScreen } from './components/WelcomeAuthScreen';
import { useAccountAuth } from './hooks/useAccountAuth';
import { useAppSettings } from './hooks/useAppSettings';
import { useAppTheme, applyAppThemeToDocument } from './hooks/useAppTheme';
import { useGangRoom } from './hooks/useGangRoom';
import { useI18n } from './i18n/LanguageContext';
import {
  isCustomThemeId,
  MAX_EQUIPPED_BADGES,
  normalizeBadgeList,
  normalizeEquippedBadges,
  normalizeNameEffect,
  QUICK_ACCOUNT_AVATAR,
  QUICK_ACCOUNT_NICK,
  type AnyAppTheme,
  type BadgeId,
  type IncomingScreenRequest,
  type JoinSource,
  type NameEffect,
  type SavedAccountProfile,
  type SyncedLanguage,
} from './types/room';

const RoomView = lazy(() =>
  import('./components/RoomView').then((m) => ({ default: m.RoomView }))
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const ThemesModal = lazy(() =>
  import('./components/ThemesModal').then((m) => ({ default: m.ThemesModal }))
);
const FeedbackModal = lazy(() =>
  import('./components/FeedbackModal').then((m) => ({ default: m.FeedbackModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const JumpscareOverlay = lazy(() =>
  import('./components/JumpscareOverlay').then((m) => ({ default: m.JumpscareOverlay }))
);
import { findCanonicalKnownGame } from './data/gamesCatalog';
import {
  buildCurrentOriginRoomUrl,
  extractRoomCode,
  generateFreshUserCode,
  getOrCreatePermanentUserCode,
  sanitizeHexColor,
  sanitizePublicNameColor,
  setPermanentUserCode,
} from './utils/avatar';

interface SavedProfile {
  nick: string;
  avatar: string | null;
  banner: string | null;
  bio: string | null;
  nameColor: string | null;
  nameEffect: NameEffect;
}

const PROFILE_STORAGE_KEY = 'gangrec_profile_v1';
const APPEAR_OFFLINE_STORAGE_KEY = 'gangrec_appear_offline_v1';
const APP_OWNER_STORAGE_KEY = 'gangrec_app_owner_v1';
const CURRENT_GAME_STORAGE_KEY = 'gangrec_current_game_v1';
const ENTERED_APP_SESSION_KEY = 'gangrec_entered_app_v1';
const SKIP_APP_PROMPT_SESSION_KEY = 'gangrec_skip_app_prompt_v1';
const HIDE_APP_PROMPT_STORAGE_KEY = 'gangrec_hide_app_prompt_v1';
const APPLIED_BUILD_SESSION_KEY = 'gangrec_applied_build_v1';
const LAST_SEEN_BUILD_STORAGE_KEY = 'gangrec_last_seen_build_id_v1';
const BADGES_STORAGE_KEY = 'gangrec_badges_v1';
const INBOX_SEEN_AT_STORAGE_KEY = 'gangrec_inbox_seen_at_v1';
const INBOX_CLEARED_AT_STORAGE_KEY = 'gangrec_inbox_cleared_at_v1';

interface SavedBadgeState {
  unlocked: BadgeId[];
  equipped: BadgeId[];
}

function loadSavedBadges(): SavedBadgeState {
  try {
    const raw = localStorage.getItem(BADGES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedBadgeState>;
      const unlocked = normalizeBadgeList(parsed.unlocked);
      const equipped = normalizeEquippedBadges(parsed.equipped, unlocked);
      return { unlocked, equipped };
    }
  } catch {
    // ignore storage read error
  }
  return { unlocked: [], equipped: [] };
}

function loadInboxSeenAt(): number {
  try {
    const raw = localStorage.getItem(INBOX_SEEN_AT_STORAGE_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function loadInboxClearedAt(): number {
  try {
    const raw = localStorage.getItem(INBOX_CLEARED_AT_STORAGE_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function isRunningDesktopOrStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.gangRecDesktop?.isDesktop) return true;
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  } catch {
    // ignore
  }
  return false;
}

function isOAuthCallbackUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const url = new URL(window.location.href);
    const cleanPath = url.pathname.replace(/\/+$/, '');
    if (cleanPath === '/auth/discord/callback' && url.searchParams.get('code')) {
      return true;
    }
    return Boolean(url.searchParams.get('auth_code') || url.searchParams.get('auth_error'));
  } catch {
    return false;
  }
}

function loadSavedProfile(): SavedProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedProfile>;
      return {
        nick: typeof parsed.nick === 'string' ? parsed.nick : '',
        avatar: typeof parsed.avatar === 'string' ? parsed.avatar : null,
        banner: typeof parsed.banner === 'string' ? parsed.banner : null,
        bio: typeof parsed.bio === 'string' ? parsed.bio.slice(0, 120) : null,
        nameColor: sanitizeHexColor(parsed.nameColor),
        nameEffect: normalizeNameEffect(parsed.nameEffect),
      };
    }
  } catch {
    // Ignore storage read error
  }
  return { nick: '', avatar: null, banner: null, bio: null, nameColor: null, nameEffect: 'none' };
}

function loadAppearOffline(): boolean {
  try {
    return localStorage.getItem(APPEAR_OFFLINE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadAppOwner(): boolean {
  try {
    return localStorage.getItem(APP_OWNER_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadCurrentGame(): string | null {
  try {
    const raw = localStorage.getItem(CURRENT_GAME_STORAGE_KEY);
    if (!raw || !raw.trim()) return null;
    const canonical = findCanonicalKnownGame(raw.trim().slice(0, 40));
    if (!canonical) {
      localStorage.removeItem(CURRENT_GAME_STORAGE_KEY);
      return null;
    }
    return canonical;
  } catch {
    return null;
  }
}

function getRoomCodeFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const sala = params.get('sala') || params.get('room');
  if (sala) {
    const code = extractRoomCode(sala);
    return code.length >= 2 ? code : null;
  }
  const pathMatch = window.location.pathname.match(/\/(?:sala|room)\/([A-Za-z0-9_-]+)/i);
  if (pathMatch?.[1]) {
    const code = extractRoomCode(pathMatch[1]);
    return code.length >= 2 ? code : null;
  }
  return null;
}

function isKnownAppRoute(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/auth/discord/callback') {
    return true;
  }
  return /^\/(?:sala|room)\/[A-Za-z0-9_-]{2,}$/i.test(clean);
}

export default function App() {
  const {
    t,
    language,
    setLanguage,
    currentOption,
    partialNoticeDismissed,
    dismissPartialNotice,
  } = useI18n();
  const {
    theme,
    installedThemes,
    customThemes,
    setTheme,
    installTheme,
    uninstallTheme,
    saveCustomTheme,
    deleteCustomTheme,
    syncThemeState,
  } = useAppTheme();
  const {
    settings: appSettings,
    updateSettings: updateAppSettings,
    applyPerformancePreset,
    resetSettings: resetAppSettings,
    replaceSettings,
  } = useAppSettings();
  const [userCode, setUserCode] = useState<string>(() => getOrCreatePermanentUserCode());
  const [profile, setProfile] = useState<SavedProfile>(() => loadSavedProfile());
  const [badgeState, setBadgeState] = useState<SavedBadgeState>(() => loadSavedBadges());
  const [santaBurstCount, setSantaBurstCount] = useState<number>(0);
  const [appearOffline, setAppearOffline] = useState<boolean>(() => loadAppearOffline());
  const [isAppOwner, setIsAppOwner] = useState<boolean>(() => loadAppOwner());
  const [currentGame, setCurrentGame] = useState<string | null>(() => loadCurrentGame());
  const [jumpscareActive, setJumpscareActive] = useState(false);

  const [cookieConsentMissing, setCookieConsentMissing] = useState<boolean>(
    () => loadCookieConsent() === null
  );
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalTab>('privacy');
  const [themesModalOpen, setThemesModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [feedbackInitialTab, setFeedbackInitialTab] = useState<'submit' | 'inbox'>('submit');
  const [inboxSeenAt, setInboxSeenAt] = useState<number>(() => loadInboxSeenAt());
  const [inboxClearedAt, setInboxClearedAt] = useState<number>(() => loadInboxClearedAt());
  const [inboxActivityTimes, setInboxActivityTimes] = useState<number[]>([]);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('performance');

  const [invitedRoomCode, setInvitedRoomCode] = useState<string | null>(() =>
    getRoomCodeFromUrl()
  );
  const [isNotFoundRoute, setIsNotFoundRoute] = useState<boolean>(
    () => !isKnownAppRoute(window.location.pathname)
  );
  const [isOffline, setIsOffline] = useState<boolean>(
    () => (typeof navigator !== 'undefined' ? !navigator.onLine : false)
  );
  const [isQuickAccount, setIsQuickAccount] = useState<boolean>(false);
  const [quickUserCode, setQuickUserCode] = useState<string>(() => generateFreshUserCode());
  const [hasEnteredApp, setHasEnteredApp] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ENTERED_APP_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [hasSkippedAppPrompt, setHasSkippedAppPrompt] = useState<boolean>(() => {
    if (isRunningDesktopOrStandalone() || isOAuthCallbackUrl()) {
      return true;
    }
    try {
      return (
        sessionStorage.getItem(SKIP_APP_PROMPT_SESSION_KEY) === '1' ||
        localStorage.getItem(HIDE_APP_PROMPT_STORAGE_KEY) === '1'
      );
    } catch {
      return false;
    }
  });
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [isCallMinimized, setIsCallMinimized] = useState<boolean>(false);
  const [joinSource, setJoinSource] = useState<JoinSource>('link');
  const [requestedRoomPublic, setRequestedRoomPublic] = useState<boolean>(false);
  const [requestedRoomTitle, setRequestedRoomTitle] = useState<string | null>(null);
  const [serverAppUrl, setServerAppUrl] = useState<string>('');
  const [iceServers, setIceServers] = useState<RTCIceServer[] | undefined>(undefined);
  const [sessionAuthToken, setSessionAuthToken] = useState<string | null>(null);
  const [updateAvailableBuildId, setUpdateAvailableBuildId] = useState<string | null>(null);
  const initialBuildIdRef = useRef<string | null>(null);
  const isJoinedInRoomRef = useRef<boolean>(false);
  const updatingBuildRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      sessionStorage.removeItem('gangrec_quick_account_v1');
      sessionStorage.removeItem('gangrec_quick_code_v1');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (isQuickAccount) {
      setThemesModalOpen(false);
    }
  }, [isQuickAccount]);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { appUrl?: string; iceServers?: RTCIceServer[] } | null) => {
        if (data?.appUrl) {
          setServerAppUrl(data.appUrl);
        }
        if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
          setIceServers(data.iceServers);
        }
      })
      .catch(() => {});
  }, []);

  const handleUnlockAppOwner = useCallback(() => {
    setIsAppOwner(true);
    try {
      localStorage.setItem(APP_OWNER_STORAGE_KEY, 'true');
    } catch {
      // ignore
    }
  }, []);

  const handleTriggerJumpscare = useCallback(() => {
    setJumpscareActive(true);
  }, []);

  const handleAutoSetGame = useCallback((game: string) => {
    const canonical = findCanonicalKnownGame(game);
    if (!canonical) return;
    setCurrentGame(canonical);
    try {
      localStorage.setItem(CURRENT_GAME_STORAGE_KEY, canonical);
    } catch {
      // ignore
    }
  }, []);

  const handleKickedFromRoom = useCallback(() => {
    setActiveRoomId(null);
    setIsCallMinimized(false);
    setInvitedRoomCode(null);
    const url = new URL(window.location.href);
    url.pathname = '/';
    url.search = '';
    window.history.replaceState({}, '', url.toString());
  }, []);

  const effectiveUserCode = isQuickAccount ? quickUserCode : userCode;
  const effectiveNick = isQuickAccount
    ? QUICK_ACCOUNT_NICK
    : profile.nick.trim() || t('common.guest');
  const effectiveAvatar = isQuickAccount ? QUICK_ACCOUNT_AVATAR : profile.avatar;
  const effectiveBanner = isQuickAccount ? null : profile.banner;
  const effectiveBio = isQuickAccount
    ? null
    : profile.bio
      ? profile.bio.trim() || null
      : null;
  const effectiveIsAppOwner = isQuickAccount ? false : isAppOwner;
  const effectiveNameColor = isQuickAccount
    ? null
    : effectiveIsAppOwner
      ? sanitizeHexColor(profile.nameColor)
      : sanitizePublicNameColor(profile.nameColor);
  const effectiveNameEffect: NameEffect = isQuickAccount ? 'none' : profile.nameEffect;
  const effectiveUnlockedBadges: BadgeId[] = isQuickAccount ? [] : badgeState.unlocked;
  const effectiveEquippedBadges: BadgeId[] = isQuickAccount ? [] : badgeState.equipped;

  const handleSyncSelfNameStyle = useCallback(
    (nextColor: string | null, nextEffect: NameEffect | null) => {
      if (isQuickAccount) return;
      const sanitizedColor = effectiveIsAppOwner
        ? sanitizeHexColor(nextColor)
        : sanitizePublicNameColor(nextColor);
      const sanitizedEffect: NameEffect = normalizeNameEffect(nextEffect);
      setProfile((prev) => {
        if (prev.nameColor === sanitizedColor && prev.nameEffect === sanitizedEffect) {
          return prev;
        }
        const updated: SavedProfile = {
          ...prev,
          nameColor: sanitizedColor,
          nameEffect: sanitizedEffect,
        };
        try {
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
    },
    [effectiveIsAppOwner, isQuickAccount]
  );

  const handleSyncSelfBadges = useCallback(
    (nextUnlocked: BadgeId[], nextEquipped: BadgeId[]) => {
      if (isQuickAccount) return;
      const cleanUnlocked = normalizeBadgeList(nextUnlocked);
      const cleanEquipped = normalizeEquippedBadges(nextEquipped, cleanUnlocked);
      setBadgeState((prev) => {
        if (
          prev.unlocked.length === cleanUnlocked.length &&
          prev.unlocked.every((b, idx) => b === cleanUnlocked[idx]) &&
          prev.equipped.length === cleanEquipped.length &&
          prev.equipped.every((b, idx) => b === cleanEquipped[idx])
        ) {
          return prev;
        }
        const updated = { unlocked: cleanUnlocked, equipped: cleanEquipped };
        try {
          localStorage.setItem(BADGES_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
    },
    [isQuickAccount]
  );

  const roomState = useGangRoom({
    roomId: activeRoomId,
    joinSource,
    requestedRoomPublic,
    requestedRoomTitle,
    userCode: effectiveUserCode,
    nick: effectiveNick,
    avatar: effectiveAvatar,
    banner: effectiveBanner,
    bio: effectiveBio,
    appearOffline,
    isQuickAccount,
    authToken: sessionAuthToken,
    iceServers,
    currentGame,
    nameColor: effectiveNameColor,
    nameEffect: effectiveNameEffect,
    unlockedBadges: effectiveUnlockedBadges,
    equippedBadges: effectiveEquippedBadges,
    defaultScreenQuality: appSettings.defaultScreenQuality,
    performanceMode: appSettings.performanceMode,
    screenFocus: appSettings.screenFocus,
    preferredCodec: appSettings.preferredCodec,
    screenBitrateKbps: appSettings.screenBitrateKbps,
    screenFramerateCap: appSettings.screenFramerateCap,
    screenResolutionScale: appSettings.screenResolutionScale,
    adaptiveBitrateEnabled: appSettings.adaptiveBitrateEnabled,
    autoDetectGame: appSettings.autoDetectGame,
    micGainPercent: appSettings.micGainPercent,
    micDeviceId: appSettings.micDeviceId,
    micNoiseSuppression: appSettings.micNoiseSuppression,
    micEchoCancellation: appSettings.micEchoCancellation,
    micAutoGainControl: appSettings.micAutoGainControl,
    screenAudioEchoGuard: appSettings.screenAudioEchoGuard,
    onSyncSelfNameStyle: handleSyncSelfNameStyle,
    onSyncSelfBadges: handleSyncSelfBadges,
    onAutoSetGame: handleAutoSetGame,
    onUnlockAppOwner: handleUnlockAppOwner,
    onTriggerJumpscare: handleTriggerJumpscare,
    onKickedFromRoom: handleKickedFromRoom,
  });

  const handleToggleEquipBadge = useCallback(
    (badgeId: BadgeId) => {
      if (isQuickAccount) return;
      if (!badgeState.unlocked.includes(badgeId)) return;
      const alreadyEquipped = badgeState.equipped.includes(badgeId);
      let nextEquipped: BadgeId[];
      if (alreadyEquipped) {
        nextEquipped = badgeState.equipped.filter((b) => b !== badgeId);
      } else {
        if (badgeState.equipped.length >= MAX_EQUIPPED_BADGES) {
          showNoticeRef.current(t('badges.limitNotice', { max: MAX_EQUIPPED_BADGES }));
          return;
        }
        nextEquipped = [...badgeState.equipped, badgeId];
      }
      const nextState: SavedBadgeState = {
        unlocked: badgeState.unlocked,
        equipped: nextEquipped,
      };
      setBadgeState(nextState);
      try {
        localStorage.setItem(BADGES_STORAGE_KEY, JSON.stringify(nextState));
      } catch {
        // ignore
      }
      roomState.updateProfile(
        effectiveNick,
        effectiveAvatar,
        effectiveBio,
        effectiveBanner,
        effectiveNameColor,
        effectiveNameEffect,
        nextState.unlocked,
        nextState.equipped
      );
    },
    [
      badgeState.equipped,
      badgeState.unlocked,
      effectiveAvatar,
      effectiveBanner,
      effectiveBio,
      effectiveNameColor,
      effectiveNameEffect,
      effectiveNick,
      isQuickAccount,
      roomState,
      t,
    ]
  );

  const handleTriggerSanta = useCallback(() => {
    installTheme('christmas', true);
    setSantaBurstCount((prev) => prev + 1);
    if (isQuickAccount) return;

    const nextUnlocked = normalizeBadgeList([...badgeState.unlocked, 'christmas_santa']);
    let nextEquipped = [...badgeState.equipped];
    if (!nextEquipped.includes('christmas_santa') && nextEquipped.length < MAX_EQUIPPED_BADGES) {
      nextEquipped = [...nextEquipped, 'christmas_santa'];
    }
    const cleanEquipped = normalizeEquippedBadges(nextEquipped, nextUnlocked);
    const nextState: SavedBadgeState = {
      unlocked: nextUnlocked,
      equipped: cleanEquipped,
    };
    setBadgeState(nextState);
    try {
      localStorage.setItem(BADGES_STORAGE_KEY, JSON.stringify(nextState));
    } catch {
      // ignore
    }
    roomState.updateProfile(
      effectiveNick,
      effectiveAvatar,
      effectiveBio,
      effectiveBanner,
      effectiveNameColor,
      effectiveNameEffect,
      nextState.unlocked,
      nextState.equipped
    );
  }, [
    badgeState.equipped,
    badgeState.unlocked,
    effectiveAvatar,
    effectiveBanner,
    effectiveBio,
    effectiveNameColor,
    effectiveNameEffect,
    effectiveNick,
    installTheme,
    isQuickAccount,
    roomState,
  ]);

  const handleHighlightChristmasEvent = useCallback(() => {
    showNoticeRef.current(t('christmas.eventHintNotice'));
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    const headers: Record<string, string> = {};
    if (sessionAuthToken) {
      headers.Authorization = `Bearer ${sessionAuthToken}`;
    }
    fetch(`/api/reports/inbox?userCode=${encodeURIComponent(effectiveUserCode || '')}`, {
      credentials: 'include',
      headers,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            updates?: Array<{ createdAt?: number }>;
            items?: Array<{ createdAt?: number; ownerReplyAt?: number | null }>;
          } | null
        ) => {
          if (cancelled || !data) return;
          const times: number[] = [];
          if (Array.isArray(data.updates)) {
            for (const u of data.updates) {
              if (typeof u.createdAt === 'number') times.push(u.createdAt);
            }
          }
          if (Array.isArray(data.items)) {
            for (const item of data.items) {
              const ts =
                typeof item.ownerReplyAt === 'number' && item.ownerReplyAt > 0
                  ? item.ownerReplyAt
                  : typeof item.createdAt === 'number'
                    ? item.createdAt
                    : 0;
              if (ts > 0) times.push(ts);
            }
          }
          setInboxActivityTimes(times);
        }
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [effectiveUserCode, sessionAuthToken]);

  const inboxUnreadCount = useMemo(() => {
    const threshold = Math.max(inboxSeenAt, inboxClearedAt);
    return inboxActivityTimes.filter((ts) => ts > threshold).length;
  }, [inboxActivityTimes, inboxClearedAt, inboxSeenAt]);

  const handleInboxSeen = useCallback((latestAt: number) => {
    setInboxSeenAt((prev) => {
      const next = Math.max(prev, latestAt, Date.now());
      try {
        localStorage.setItem(INBOX_SEEN_AT_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleClearInbox = useCallback((clearedAt: number) => {
    const next = Math.max(clearedAt, Date.now());
    setInboxClearedAt(next);
    setInboxSeenAt((prev) => {
      const updated = Math.max(prev, next);
      try {
        localStorage.setItem(INBOX_SEEN_AT_STORAGE_KEY, String(updated));
      } catch {
        // ignore
      }
      return updated;
    });
    try {
      localStorage.setItem(INBOX_CLEARED_AT_STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
  }, []);

  const replaceFriendCodesRef = useRef(roomState.replaceFriendCodes);
  replaceFriendCodesRef.current = roomState.replaceFriendCodes;
  const showNoticeRef = useRef(roomState.showNotice);
  showNoticeRef.current = roomState.showNotice;
  const deleteLocalUserRef = useRef(roomState.deleteLocalUser);
  deleteLocalUserRef.current = roomState.deleteLocalUser;
  const syncThemeStateRef = useRef(syncThemeState);
  syncThemeStateRef.current = syncThemeState;
  const replaceSettingsRef = useRef(replaceSettings);
  replaceSettingsRef.current = replaceSettings;
  const setLanguageRef = useRef(setLanguage);
  setLanguageRef.current = setLanguage;

  const handleRestoreAccount = useCallback((saved: SavedAccountProfile) => {
    setIsQuickAccount(false);
    const restoredCode = setPermanentUserCode(saved.userCode);
    setUserCode(restoredCode);
    const sanitizedColor = saved.isAppOwner
      ? sanitizeHexColor(saved.nameColor)
      : sanitizePublicNameColor(saved.nameColor);
    const sanitizedEffect: NameEffect = normalizeNameEffect(saved.nameEffect);
    const nextProfile: SavedProfile = {
      nick: saved.nick,
      avatar: saved.avatar,
      banner: saved.banner ?? null,
      bio: saved.bio,
      nameColor: sanitizedColor,
      nameEffect: sanitizedEffect,
    };
    const nextUnlocked = normalizeBadgeList(saved.unlockedBadges);
    const nextEquipped = normalizeEquippedBadges(saved.equippedBadges, nextUnlocked);
    const nextBadges: SavedBadgeState = {
      unlocked: nextUnlocked,
      equipped: nextEquipped,
    };
    setProfile(nextProfile);
    setBadgeState(nextBadges);
    setAppearOffline(saved.appearOffline);
    setIsAppOwner(saved.isAppOwner);
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
      localStorage.setItem(BADGES_STORAGE_KEY, JSON.stringify(nextBadges));
      localStorage.setItem(APPEAR_OFFLINE_STORAGE_KEY, String(saved.appearOffline));
      localStorage.setItem(APP_OWNER_STORAGE_KEY, String(saved.isAppOwner));
    } catch {
      // ignore
    }
    if (saved.preferredTheme || (Array.isArray(saved.customThemes) && saved.customThemes.length > 0)) {
      syncThemeStateRef.current(saved.preferredTheme ?? undefined, saved.customThemes);
    }
    if (
      saved.preferredLanguage === 'pt-BR' ||
      saved.preferredLanguage === 'en' ||
      saved.preferredLanguage === 'es' ||
      saved.preferredLanguage === 'fr'
    ) {
      setLanguageRef.current(saved.preferredLanguage);
    }
    if (saved.appSettings) {
      replaceSettingsRef.current(saved.appSettings);
    }
    replaceFriendCodesRef.current(saved.friendCodes);
  }, []);

  const localAccountSnapshot = useMemo(
    () => ({
      userCode,
      nick: profile.nick,
      avatar: profile.avatar,
      banner: profile.banner,
      bio: profile.bio,
      appearOffline,
      isAppOwner,
      nameColor: effectiveNameColor,
      nameEffect: effectiveNameEffect,
      unlockedBadges: badgeState.unlocked,
      equippedBadges: badgeState.equipped,
      preferredTheme: theme,
      customThemes,
      preferredLanguage: language as SyncedLanguage,
      appSettings,
      friendCodes: roomState.friendCodes,
    }),
    [
      userCode,
      profile.nick,
      profile.avatar,
      profile.banner,
      profile.bio,
      appearOffline,
      isAppOwner,
      effectiveNameColor,
      effectiveNameEffect,
      badgeState.unlocked,
      badgeState.equipped,
      theme,
      customThemes,
      language,
      appSettings,
      roomState.friendCodes,
    ]
  );

  const accountAuth = useAccountAuth({
    localSnapshot: localAccountSnapshot,
    onRestoreAccount: handleRestoreAccount,
    onDeleteLocalUser: roomState.deleteLocalUser,
    onAuthTokenChange: setSessionAuthToken,
    onNotice: (msg) => showNoticeRef.current(msg),
  });

  const effectiveCanCreateThemes =
    !isQuickAccount &&
    (effectiveIsAppOwner ||
      Boolean(accountAuth.account?.canCreateThemes) ||
      roomState.canCreateThemes);

  const effectiveActiveTheme: AnyAppTheme =
    isQuickAccount || (!effectiveCanCreateThemes && isCustomThemeId(theme)) ? 'dark' : theme;

  useEffect(() => {
    applyAppThemeToDocument(effectiveActiveTheme, customThemes);
  }, [customThemes, effectiveActiveTheme]);

  const handleOpenLegal = useCallback((tab: LegalTab) => {
    setLegalModalTab(tab);
    setLegalModalOpen(true);
  }, []);

  const handleAcceptCookies = useCallback((level: CookieConsentLevel) => {
    saveCookieConsent(level);
    setCookieConsentMissing(false);
  }, []);

  const handleEnterLobby = useCallback(() => {
    setHasEnteredApp(true);
    try {
      sessionStorage.setItem(ENTERED_APP_SESSION_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const handleOpenWelcome = useCallback(() => {
    setHasEnteredApp(false);
    try {
      sessionStorage.removeItem(ENTERED_APP_SESSION_KEY);
    } catch {
      // ignore
    }
  }, []);

  const handleContinueOnWebsiteFromPrompt = useCallback((dontAskAgain: boolean) => {
    setHasSkippedAppPrompt(true);
    try {
      sessionStorage.setItem(SKIP_APP_PROMPT_SESSION_KEY, '1');
      if (dontAskAgain) {
        localStorage.setItem(HIDE_APP_PROMPT_STORAGE_KEY, '1');
      }
    } catch {
      // ignore
    }
  }, []);

  const handleOpenPerformanceSettings = useCallback(() => {
    setSettingsInitialTab('performance');
    setSettingsModalOpen(true);
  }, []);

  const handleOpenDesktopSettings = useCallback(() => {
    setSettingsInitialTab('desktop');
    setSettingsModalOpen(true);
  }, []);

  const handleDeleteLocalData = useCallback(() => {
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
      localStorage.removeItem(BADGES_STORAGE_KEY);
      localStorage.removeItem(APPEAR_OFFLINE_STORAGE_KEY);
      localStorage.removeItem(APP_OWNER_STORAGE_KEY);
      localStorage.removeItem(CURRENT_GAME_STORAGE_KEY);
      localStorage.removeItem('gangrec_friends_v1');
      localStorage.removeItem('gangrec_permanent_code_v1');
      localStorage.removeItem('gangrec_cookie_consent_v1');
    } catch {
      // ignore
    }
    setIsQuickAccount(false);
    const freshCode = getOrCreatePermanentUserCode();
    setUserCode(freshCode);
    setProfile({ nick: '', avatar: null, banner: null, bio: null, nameColor: null, nameEffect: 'none' });
    setBadgeState({ unlocked: [], equipped: [] });
    setAppearOffline(false);
    setIsAppOwner(false);
    setCurrentGame(null);
    replaceFriendCodesRef.current([]);
    setCookieConsentMissing(true);
    showNoticeRef.current(t('app.localDataErased'));
  }, [t]);

  const resetSessionAfterAccountExit = useCallback((clearCookieConsent: boolean) => {
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
      localStorage.removeItem(BADGES_STORAGE_KEY);
      localStorage.removeItem(APPEAR_OFFLINE_STORAGE_KEY);
      localStorage.removeItem(APP_OWNER_STORAGE_KEY);
      localStorage.removeItem(CURRENT_GAME_STORAGE_KEY);
      localStorage.removeItem('gangrec_friends_v1');
      localStorage.removeItem('gangrec_permanent_code_v1');
      if (clearCookieConsent) {
        localStorage.removeItem('gangrec_cookie_consent_v1');
      }
      sessionStorage.removeItem(ENTERED_APP_SESSION_KEY);
    } catch {
      // ignore
    }
    setIsQuickAccount(false);
    const freshCode = getOrCreatePermanentUserCode();
    setUserCode(freshCode);
    setProfile({ nick: '', avatar: null, banner: null, bio: null, nameColor: null, nameEffect: 'none' });
    setBadgeState({ unlocked: [], equipped: [] });
    setAppearOffline(false);
    setIsAppOwner(false);
    setCurrentGame(null);
    replaceFriendCodesRef.current([]);
    if (clearCookieConsent) {
      setCookieConsentMissing(true);
    }
    setActiveRoomId(null);
    setIsCallMinimized(false);
    setInvitedRoomCode(null);
    setHasEnteredApp(false);
    const url = new URL(window.location.href);
    url.pathname = '/';
    url.search = '';
    window.history.replaceState({}, '', url.toString());
  }, []);

  const handleSwitchAccount = useCallback(
    async (targetSlotId: string) => {
      const switched = await accountAuth.switchAccount(targetSlotId);
      if (switched && activeRoomId) {
        setActiveRoomId(null);
        setIsCallMinimized(false);
        setInvitedRoomCode(null);
        const url = new URL(window.location.href);
        url.pathname = '/';
        url.search = '';
        window.history.replaceState({}, '', url.toString());
      }
      return switched;
    },
    [accountAuth, activeRoomId]
  );

  const handleLogoutAccount = useCallback(
    async (targetSlotId?: string) => {
      const removingActive =
        !targetSlotId || targetSlotId === accountAuth.activeSlot?.slotId;
      await accountAuth.logoutAccount(targetSlotId);
      if (removingActive) {
        resetSessionAfterAccountExit(false);
      }
    },
    [accountAuth, resetSessionAfterAccountExit]
  );

  const handleDeleteSavedAccount = useCallback(
    async (targetSlotId?: string) => {
      const removingActive =
        !targetSlotId || targetSlotId === accountAuth.activeSlot?.slotId;
      const ok = await accountAuth.deleteSavedAccount(targetSlotId);
      if (ok && removingActive) {
        resetSessionAfterAccountExit(true);
      }
      return ok;
    },
    [accountAuth, resetSessionAfterAccountExit]
  );

  const handleContinueGuest = useCallback(() => {
    setIsQuickAccount(false);
    const ownsActiveCode =
      Boolean(accountAuth.activeSlot) ||
      accountAuth.savedAccounts.some((s) => s.userCode === userCode);
    if (ownsActiveCode) {
      accountAuth.enterGuestMode();
      try {
        localStorage.removeItem(PROFILE_STORAGE_KEY);
        localStorage.removeItem(BADGES_STORAGE_KEY);
        localStorage.removeItem(APPEAR_OFFLINE_STORAGE_KEY);
        localStorage.removeItem(APP_OWNER_STORAGE_KEY);
        localStorage.removeItem(CURRENT_GAME_STORAGE_KEY);
        localStorage.removeItem('gangrec_friends_v1');
        localStorage.removeItem('gangrec_permanent_code_v1');
      } catch {
        // ignore
      }
      const freshCode = getOrCreatePermanentUserCode();
      setUserCode(freshCode);
      setProfile({ nick: '', avatar: null, banner: null, bio: null, nameColor: null, nameEffect: 'none' });
      setBadgeState({ unlocked: [], equipped: [] });
      setAppearOffline(false);
      setIsAppOwner(false);
      setCurrentGame(null);
      replaceFriendCodesRef.current([]);
    }
    handleEnterLobby();
  }, [accountAuth, handleEnterLobby, userCode]);

  const handleEnterQuickAccount = useCallback(() => {
    if (accountAuth.activeSlot) {
      accountAuth.enterGuestMode();
    }
    try {
      sessionStorage.removeItem(ENTERED_APP_SESSION_KEY);
    } catch {
      // ignore
    }
    const freshQuickCode = generateFreshUserCode();
    setQuickUserCode(freshQuickCode);
    setIsQuickAccount(true);
    setHasEnteredApp(true);
  }, [accountAuth]);

  const handleExitQuickAccount = useCallback(() => {
    deleteLocalUserRef.current(quickUserCode);
    setIsQuickAccount(false);
    setQuickUserCode(generateFreshUserCode());
    setActiveRoomId(null);
    setIsCallMinimized(false);
    setInvitedRoomCode(null);
    const url = new URL(window.location.href);
    url.pathname = '/';
    url.search = '';
    window.history.replaceState({}, '', url.toString());
    handleOpenWelcome();
  }, [handleOpenWelcome, quickUserCode]);

  const appAccountAuth = useMemo(
    () => ({
      ...accountAuth,
      switchAccount: handleSwitchAccount,
      logoutAccount: (slotId?: string) => void handleLogoutAccount(slotId),
      deleteSavedAccount: handleDeleteSavedAccount,
    }),
    [accountAuth, handleDeleteSavedAccount, handleLogoutAccount, handleSwitchAccount]
  );

  const effectiveHasDiscord =
    !isQuickAccount &&
    (accountAuth.activeSlot?.kind === 'discord' || Boolean(accountAuth.account?.providers.discord));
  const effectiveHasRedName =
    !isQuickAccount && (Boolean(accountAuth.account?.hasRedName) || effectiveNameColor === '#f87171');
  const effectiveNameTag = !isQuickAccount ? accountAuth.account?.nameTag ?? null : null;

  const handleUpdateProfile = useCallback(
    (
      nextNick: string,
      nextAvatar: string | null,
      nextBio?: string | null,
      nextBanner?: string | null,
      nextNameColor?: string | null,
      nextNameEffect?: NameEffect | null
    ) => {
      if (isQuickAccount) return;
      const resolvedBio =
        nextBio !== undefined
          ? nextBio
            ? nextBio.slice(0, 120)
            : null
          : profile.bio;
      const resolvedBanner =
        nextBanner !== undefined ? nextBanner : profile.banner;
      const resolvedNameColor =
        nextNameColor !== undefined
          ? effectiveIsAppOwner
            ? sanitizeHexColor(nextNameColor)
            : sanitizePublicNameColor(nextNameColor)
          : effectiveNameColor;
      const resolvedNameEffect: NameEffect =
        nextNameEffect !== undefined ? normalizeNameEffect(nextNameEffect) : effectiveNameEffect;
      const next: SavedProfile = {
        nick: nextNick,
        avatar: nextAvatar,
        banner: resolvedBanner,
        bio: resolvedBio,
        nameColor: resolvedNameColor,
        nameEffect: resolvedNameEffect,
      };
      setProfile(next);
      try {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota error
      }
      roomState.updateProfile(
        nextNick.trim() || t('common.guest'),
        nextAvatar,
        resolvedBio ? resolvedBio.trim() || null : null,
        resolvedBanner,
        resolvedNameColor,
        resolvedNameEffect
      );
    },
    [
      effectiveIsAppOwner,
      effectiveNameColor,
      effectiveNameEffect,
      isQuickAccount,
      profile.banner,
      profile.bio,
      roomState,
      t,
    ]
  );

  const handleToggleAppearOffline = useCallback(
    (next: boolean) => {
      setAppearOffline(next);
      try {
        localStorage.setItem(APPEAR_OFFLINE_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      roomState.setVisibility(next);
    },
    [roomState]
  );

  const handleUpdateGame = useCallback(
    (nextGame: string | null) => {
      const cleanedRaw = nextGame ? nextGame.trim().slice(0, 40) : null;
      const cleaned = cleanedRaw ? findCanonicalKnownGame(cleanedRaw) : null;
      if (cleanedRaw && !cleaned) return;
      setCurrentGame(cleaned);
      try {
        if (cleaned) {
          localStorage.setItem(CURRENT_GAME_STORAGE_KEY, cleaned);
        } else {
          localStorage.removeItem(CURRENT_GAME_STORAGE_KEY);
        }
      } catch {
        // ignore
      }
      roomState.updateGamePresence(cleaned);
    },
    [roomState]
  );

  const handleEnterRoom = useCallback(
    (
      roomId: string,
      source: JoinSource = 'link',
      options?: { isPublic?: boolean; roomTitle?: string | null }
    ) => {
      if (isQuickAccount && (source !== 'link' || options?.isPublic)) {
        showNoticeRef.current(t('app.quickAccountLinkOnly'));
        return;
      }
      const cleanCode = extractRoomCode(roomId);
      if (!cleanCode) return;

      const url = new URL(window.location.href);
      url.pathname = '/';
      url.search = '';
      url.searchParams.set('sala', cleanCode);
      window.history.pushState({ roomId: cleanCode }, '', url.toString());

      setRequestedRoomPublic(isQuickAccount ? false : Boolean(options?.isPublic));
      setRequestedRoomTitle(isQuickAccount ? null : options?.roomTitle ?? null);
      setJoinSource(source);
      setInvitedRoomCode(cleanCode);
      setIsCallMinimized(false);
      setActiveRoomId(cleanCode);
    },
    [isQuickAccount, t]
  );

  const handleLeaveRoom = useCallback(() => {
    setActiveRoomId(null);
    setIsCallMinimized(false);
    setInvitedRoomCode(null);
    const url = new URL(window.location.href);
    url.pathname = '/';
    url.search = '';
    window.history.pushState({}, '', url.toString());
  }, []);

  const handleCancelPendingJoin = useCallback(() => {
    roomState.cancelPendingJoin();
    setActiveRoomId(null);
    setIsCallMinimized(false);
  }, [roomState]);

  const handleClearInvite = useCallback(() => {
    setInvitedRoomCode(null);
    const url = new URL(window.location.href);
    url.pathname = '/';
    url.search = '';
    window.history.replaceState({}, '', url.toString());
  }, []);

  const handleAcceptScreenRequest = useCallback(
    (req: IncomingScreenRequest) => {
      roomState.dismissScreenRequest(req.id);
      if (activeRoomId) {
        setIsCallMinimized(false);
        void roomState.startScreenShare();
      } else if (req.roomId) {
        handleEnterRoom(req.roomId, 'link');
      }
    },
    [activeRoomId, handleEnterRoom, roomState]
  );

  useEffect(() => {
    const onPopState = () => {
      setIsNotFoundRoute(!isKnownAppRoute(window.location.pathname));
      const code = getRoomCodeFromUrl();
      if (!code) {
        setActiveRoomId(null);
        setIsCallMinimized(false);
        setInvitedRoomCode(null);
      } else {
        setInvitedRoomCode(code);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const isJoinedInRoom = Boolean(activeRoomId && roomState.joinStatus === 'joined');

  useEffect(() => {
    isJoinedInRoomRef.current = isJoinedInRoom;
  }, [isJoinedInRoom]);

  const purgeServiceWorkerAndCaches = useCallback(async (): Promise<boolean> => {
    let purged = false;
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        if (regs.length > 0) {
          purged = true;
          await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
        }
      }
      if ('caches' in window) {
        const keys = await window.caches.keys();
        if (keys.length > 0) {
          purged = true;
          await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
        }
      }
    } catch {
      // ignore cache purge errors
    }
    return purged;
  }, []);

  const performFreshAppUpdate = useCallback(
    async (targetBuildId: string, force = false) => {
      if (updatingBuildRef.current) return;
      try {
        if (!force && sessionStorage.getItem(APPLIED_BUILD_SESSION_KEY) === targetBuildId) {
          return;
        }
        sessionStorage.setItem(APPLIED_BUILD_SESSION_KEY, targetBuildId);
        localStorage.setItem(LAST_SEEN_BUILD_STORAGE_KEY, targetBuildId);
      } catch {
        // ignore storage errors
      }
      updatingBuildRef.current = true;
      await purgeServiceWorkerAndCaches();
      if (window.gangRecDesktop?.reloadApp) {
        try {
          await window.gangRecDesktop.reloadApp();
          return;
        } catch {
          // fallback to standard reload
        }
      }
      window.location.reload();
    },
    [purgeServiceWorkerAndCaches]
  );

  const checkLiveBuildVersion = useCallback(
    async (manualTrigger = false): Promise<'updated' | 'up-to-date'> => {
      if (manualTrigger && window.gangRecDesktop?.reloadApp) {
        await purgeServiceWorkerAndCaches();
        try {
          await window.gangRecDesktop.reloadApp();
          return 'updated';
        } catch {
          // fallback below
        }
      }
      try {
        const res = await fetch(`/api/health?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!res.ok) return 'up-to-date';
        const data = (await res.json()) as { buildId?: string } | null;
        const nextBuildId = typeof data?.buildId === 'string' ? data.buildId.trim() : '';
        if (!nextBuildId) return 'up-to-date';

        let lastSeenBuild: string | null = null;
        try {
          lastSeenBuild = localStorage.getItem(LAST_SEEN_BUILD_STORAGE_KEY);
          if (!lastSeenBuild) {
            localStorage.setItem(LAST_SEEN_BUILD_STORAGE_KEY, nextBuildId);
            lastSeenBuild = nextBuildId;
          }
        } catch {
          // ignore storage errors
        }

        if (!initialBuildIdRef.current) {
          initialBuildIdRef.current = nextBuildId;
        }

        const differsFromStored = Boolean(lastSeenBuild && lastSeenBuild !== nextBuildId);
        const differsFromInitial = nextBuildId !== initialBuildIdRef.current;

        if (differsFromStored || differsFromInitial) {
          if (manualTrigger) {
            await performFreshAppUpdate(nextBuildId, true);
            return 'updated';
          }
          setUpdateAvailableBuildId(nextBuildId);
          return 'updated';
        }

        if (manualTrigger) {
          const swPurged = await purgeServiceWorkerAndCaches();
          if (swPurged) {
            await performFreshAppUpdate(nextBuildId, true);
            return 'updated';
          }
        }
      } catch {
        // ignore offline/transient health check errors
      }
      return 'up-to-date';
    },
    [performFreshAppUpdate, purgeServiceWorkerAndCaches]
  );

  useEffect(() => {
    void checkLiveBuildVersion(false);
    const interval = window.setInterval(() => {
      void checkLiveBuildVersion(false);
    }, 45_000);
    const onFocus = () => {
      void checkLiveBuildVersion(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkLiveBuildVersion(false);
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [checkLiveBuildVersion]);

  useEffect(() => {
    if (!isJoinedInRoom) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isJoinedInRoom]);

  useEffect(() => {
    if (!isQuickAccount) return;
    const handleGhostPageHide = () => {
      deleteLocalUserRef.current(quickUserCode);
      setIsQuickAccount(false);
      setHasEnteredApp(false);
    };
    window.addEventListener('pagehide', handleGhostPageHide);
    return () => window.removeEventListener('pagehide', handleGhostPageHide);
  }, [isQuickAccount, quickUserCode]);

  const resolvedErrorStatus: ErrorStatusCode = isOffline
    ? 'offline'
    : roomState.screenBlockedByIframe ||
        (roomState.errorMsg &&
          (roomState.errorMsg.toLowerCase().includes('expulso') ||
            roomState.errorMsg.toLowerCase().includes('kicked')))
      ? 403
      : activeRoomId
        ? 'room'
        : 'generic';

  const handleRestartToUpdate = useCallback(() => {
    if (updateAvailableBuildId) {
      void performFreshAppUpdate(updateAvailableBuildId, true);
    }
  }, [performFreshAppUpdate, updateAvailableBuildId]);

  if (isNotFoundRoute) {
    return (
      <ErrorScreen
        statusCode={404}
        title={t('error.404Title')}
        message={t('error.404Message')}
        onGoHome={() => {
          setIsNotFoundRoute(false);
          setActiveRoomId(null);
          setInvitedRoomCode(null);
          const url = new URL(window.location.href);
          url.pathname = '/';
          url.search = '';
          window.history.replaceState({}, '', url.toString());
        }}
        onReload={() => window.location.reload()}
      />
    );
  }

  return (
    <>
      {hasEnteredApp && currentOption.isPartial && !partialNoticeDismissed && (
        <div
          role="status"
          className="bg-amber-950/90 border-b border-amber-500/30 px-4 py-1.5 text-[11px] text-amber-200 flex items-center justify-center gap-3 z-40 relative"
        >
          <span>{t('lang.partialNotice')}</span>
          <button
            type="button"
            onClick={dismissPartialNotice}
            className="text-amber-300 hover:text-white p-0.5 rounded transition-colors shrink-0"
            aria-label={t('common.close')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {isJoinedInRoom && activeRoomId && (
        <div className={isCallMinimized ? 'hidden' : 'contents'}>
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#070709] text-zinc-400 flex items-center justify-center text-sm font-medium">
                {t('app.loadingRoom')}
              </div>
            }
          >
            <RoomView
              roomId={activeRoomId}
              userCode={effectiveUserCode}
              nick={effectiveNick}
              avatar={effectiveAvatar}
              banner={effectiveBanner}
              bio={effectiveBio}
              appearOffline={appearOffline}
              isAppOwner={effectiveIsAppOwner}
              hasRedName={effectiveHasRedName}
              nameColor={effectiveNameColor}
              nameEffect={effectiveNameEffect}
              nameTag={effectiveNameTag}
              hasDiscord={effectiveHasDiscord}
              unlockedBadges={effectiveUnlockedBadges}
              equippedBadges={effectiveEquippedBadges}
              onToggleEquipBadge={handleToggleEquipBadge}
              pendingUpdateBuildId={updateAvailableBuildId}
              onRestartToUpdate={handleRestartToUpdate}
              isQuickAccount={isQuickAccount}
              currentGame={currentGame}
              serverAppUrl={serverAppUrl}
              connectionStatus={roomState.connectionStatus}
              selfId={roomState.selfId}
              hostId={roomState.hostId}
              maxParticipants={roomState.maxParticipants}
              isRoomPublic={roomState.isRoomPublic}
              roomTitle={roomState.roomTitle}
              participants={roomState.participants}
              messages={roomState.messages}
              incomingJoinRequests={roomState.incomingJoinRequests}
              screenBlockedByIframe={roomState.screenBlockedByIframe}
              localScreenStream={roomState.localScreenStream}
              hasLocalScreenAudio={roomState.hasLocalScreenAudio}
              isScreenPaused={roomState.isScreenPaused}
              screenPausedAt={roomState.screenPausedAt}
              localCameraStream={roomState.localCameraStream}
              localMicStream={roomState.localMicStream}
              isDeafened={roomState.isDeafened}
              screenQuality={roomState.screenQuality}
              setScreenQuality={roomState.setScreenQuality}
              remoteStreamsByPeer={roomState.remoteStreamsByPeer}
              screenReactions={roomState.screenReactions}
              reactionsEnabled={roomState.reactionsEnabled}
              reactionCooldownUntil={roomState.reactionCooldownUntil}
              onSendScreenReaction={roomState.sendScreenReaction}
              onToggleReactionsEnabled={roomState.setRoomReactionsEnabled}
              onSetParticipantRedName={roomState.setParticipantRedName}
              onSetParticipantNameStyle={roomState.setParticipantNameStyle}
              onSetParticipantBetaThemeAccess={roomState.setParticipantBetaThemeAccess}
              onRequestPeerMediaSync={roomState.requestPeerMediaSync}
              startScreenShare={roomState.startScreenShare}
              stopScreenShare={roomState.stopScreenShare}
              togglePauseScreenShare={roomState.togglePauseScreenShare}
              detectOpenGame={roomState.detectOpenGame}
              toggleCamera={roomState.toggleCamera}
              toggleMic={roomState.toggleMic}
              toggleDeafen={roomState.toggleDeafen}
              updateProfile={roomState.updateProfile}
              onToggleAppearOffline={handleToggleAppearOffline}
              onUpdateGame={handleUpdateGame}
              sendChatMessage={roomState.sendChatMessage}
              onRequestFriendScreen={roomState.requestFriendScreenShare}
              screenRequestCooldowns={roomState.screenRequestCooldowns}
              respondToJoinRequest={roomState.respondToJoinRequest}
              setRoomLimit={roomState.setRoomLimit}
              setRoomVisibility={roomState.setRoomVisibility}
              transferHost={roomState.transferHost}
              muteParticipant={roomState.muteParticipant}
              kickParticipant={roomState.kickParticipant}
              onSaveProfile={handleUpdateProfile}
              hideSelfPreview={appSettings.hideSelfPreview}
              liteVisualMode={appSettings.liteVisualMode}
              defaultScreenVolumePercent={appSettings.defaultScreenVolumePercent}
              onOpenSettings={handleOpenPerformanceSettings}
              onMinimizeRoom={() => {
                setHasEnteredApp(true);
                setIsCallMinimized(true);
              }}
              onLeaveRoom={handleLeaveRoom}
              accountAuth={appAccountAuth}
            />
          </Suspense>
        </div>
      )}

      {!(isJoinedInRoom && activeRoomId) || isCallMinimized ? (
        !hasEnteredApp ? (
          !hasSkippedAppPrompt && !isRunningDesktopOrStandalone() ? (
            <AppDownloadPromptScreen
              invitedRoomCode={invitedRoomCode}
              theme={effectiveActiveTheme}
              customThemes={customThemes}
              pendingUpdateBuildId={updateAvailableBuildId}
              onRestartToUpdate={handleRestartToUpdate}
              onHighlightChristmasEvent={handleHighlightChristmasEvent}
              onChangeTheme={setTheme}
              onOpenThemesStore={() => setThemesModalOpen(true)}
              onOpenSettings={handleOpenPerformanceSettings}
              onContinueOnWebsite={handleContinueOnWebsiteFromPrompt}
            />
          ) : (
            <WelcomeAuthScreen
              account={accountAuth.account}
              activeSlot={accountAuth.activeSlot}
              savedAccounts={accountAuth.savedAccounts}
              maxSavedAccounts={accountAuth.maxSavedAccounts}
              loading={accountAuth.loading}
              connectingProvider={accountAuth.connectingProvider}
              setupPrompt={accountAuth.setupPrompt}
              invitedRoomCode={invitedRoomCode}
              onConnectDiscord={() => void accountAuth.connectWithProvider('discord')}
              onCreateLocalAccount={accountAuth.createLocalAccount}
              onSwitchAccount={handleSwitchAccount}
              onContinueWithAccount={handleEnterLobby}
              onContinueGuest={handleContinueGuest}
              onEnterQuickAccount={handleEnterQuickAccount}
              onLogout={(slotId) => void handleLogoutAccount(slotId)}
              onDeleteAccount={handleDeleteSavedAccount}
              onDismissSetupPrompt={accountAuth.dismissSetupPrompt}
              onOpenLegal={handleOpenLegal}
              onReopenCookieBanner={() => setCookieConsentMissing(true)}
              theme={effectiveActiveTheme}
              customThemes={customThemes}
              pendingUpdateBuildId={updateAvailableBuildId}
              onRestartToUpdate={handleRestartToUpdate}
              onHighlightChristmasEvent={handleHighlightChristmasEvent}
              onChangeTheme={setTheme}
              onOpenThemesStore={() => setThemesModalOpen(true)}
              onOpenFeedback={() => {
                setFeedbackInitialTab('submit');
                setFeedbackModalOpen(true);
              }}
              onOpenSettings={handleOpenPerformanceSettings}
            />
          )
        ) : (
          <LobbyView
            userCode={effectiveUserCode}
            nick={isQuickAccount ? QUICK_ACCOUNT_NICK : profile.nick}
            avatar={effectiveAvatar}
            banner={effectiveBanner}
            bio={effectiveBio}
            appearOffline={appearOffline}
            isAppOwner={effectiveIsAppOwner}
            hasRedName={effectiveHasRedName}
            nameColor={effectiveNameColor}
            nameEffect={effectiveNameEffect}
            nameTag={effectiveNameTag}
            hasDiscord={effectiveHasDiscord}
            unlockedBadges={effectiveUnlockedBadges}
            equippedBadges={effectiveEquippedBadges}
            onToggleEquipBadge={handleToggleEquipBadge}
            pendingUpdateBuildId={updateAvailableBuildId}
            onRestartToUpdate={handleRestartToUpdate}
            onHighlightChristmasEvent={handleHighlightChristmasEvent}
            theme={effectiveActiveTheme}
            customThemes={customThemes}
            onChangeTheme={setTheme}
            isQuickAccount={isQuickAccount}
            invitedRoomCode={invitedRoomCode}
            pendingRoomId={activeRoomId}
            joinStatus={roomState.joinStatus}
            joinDeclinedReason={roomState.joinDeclinedReason}
            friends={isQuickAccount ? [] : roomState.friends}
            friendFeedback={roomState.friendFeedback}
            publicRooms={roomState.publicRooms}
            nickError={roomState.nickError}
            onClearNickError={roomState.clearNickError}
            onRefreshPublicRooms={roomState.refreshPublicRooms}
            onUpdateProfile={handleUpdateProfile}
            onToggleAppearOffline={handleToggleAppearOffline}
            onEnterRoom={handleEnterRoom}
            activeCallRoomId={isJoinedInRoom ? activeRoomId : null}
            onReturnToCall={() => setIsCallMinimized(false)}
            onLeaveActiveCall={handleLeaveRoom}
            onCancelPendingJoin={handleCancelPendingJoin}
            onClearInvite={handleClearInvite}
            onAddFriend={roomState.addFriendByCode}
            onRemoveFriend={roomState.removeFriend}
            onRequestFriendScreen={roomState.requestFriendScreenShare}
            screenRequestCooldowns={roomState.screenRequestCooldowns}
            onClearFriendFeedback={roomState.clearFriendFeedback}
            accountAuth={appAccountAuth}
            onExitQuickAccount={handleExitQuickAccount}
            onOpenWelcome={handleOpenWelcome}
            onOpenLegal={handleOpenLegal}
            onReopenCookieBanner={() => setCookieConsentMissing(true)}
            onOpenThemesStore={isQuickAccount ? undefined : () => setThemesModalOpen(true)}
            onOpenFeedback={() => {
              setFeedbackInitialTab('submit');
              setFeedbackModalOpen(true);
            }}
            onOpenInbox={() => {
              setFeedbackInitialTab('inbox');
              setFeedbackModalOpen(true);
            }}
            inboxUnreadCount={inboxUnreadCount}
            onOpenSettings={handleOpenPerformanceSettings}
            onOpenDesktopDownload={handleOpenDesktopSettings}
          />
        )
      ) : null}

      <IncomingNotificationsStack
        friendRequests={isQuickAccount ? [] : roomState.incomingFriendRequests}
        roomInvites={isQuickAccount ? [] : roomState.incomingInvites}
        joinRequests={isJoinedInRoom ? roomState.incomingJoinRequests : []}
        screenRequests={roomState.incomingScreenRequests}
        activeRoomId={isJoinedInRoom ? activeRoomId : null}
        onRespondFriendRequest={roomState.respondToFriendRequest}
        onAcceptRoomInvite={(targetRoomId, inviteId) => {
          roomState.dismissInvite(inviteId);
          handleEnterRoom(targetRoomId, 'link');
        }}
        onDismissRoomInvite={roomState.dismissInvite}
        onRespondJoinRequest={roomState.respondToJoinRequest}
        onAcceptScreenRequest={handleAcceptScreenRequest}
        onDismissScreenRequest={roomState.dismissScreenRequest}
      />

      {roomState.noticeMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-lg bg-[#0D0E13] border border-zinc-700 px-4 py-3 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="w-4 h-4 text-zinc-300 shrink-0" />
            <p className="text-xs sm:text-sm text-zinc-100 leading-snug">
              {roomState.noticeMsg}
            </p>
          </div>
          <button
            type="button"
            onClick={roomState.clearNotice}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
            aria-label={t('app.closeNoticeAria')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {roomState.errorMsg && (
        <ErrorScreen
          statusCode={resolvedErrorStatus}
          title={
            roomState.screenBlockedByIframe
              ? t('error.iframeBlockedTitle')
              : resolvedErrorStatus === 'offline'
                ? t('error.noInternetTitle')
                : resolvedErrorStatus === 403
                  ? t('error.roomBlockedTitle')
                  : t('error.appGenericTitle')
          }
          message={roomState.errorMsg}
          actionUrl={
            roomState.screenBlockedByIframe
              ? buildCurrentOriginRoomUrl(activeRoomId || 'GANG-0001')
              : undefined
          }
          actionLabel={t('error.openNewTab')}
          onDismiss={roomState.clearError}
          onGoHome={() => {
            roomState.clearError();
            handleLeaveRoom();
          }}
          onReload={() => window.location.reload()}
        />
      )}

      <Suspense fallback={null}>
        {jumpscareActive && (
          <JumpscareOverlay
            active={jumpscareActive}
            onFinish={() => setJumpscareActive(false)}
          />
        )}

        {legalModalOpen && (
          <LegalModal
            isOpen={legalModalOpen}
            initialTab={legalModalTab}
            userCode={userCode}
            account={accountAuth.account}
            onClose={() => setLegalModalOpen(false)}
            onDeleteLocalData={handleDeleteLocalData}
            onDeleteSavedAccount={handleDeleteSavedAccount}
          />
        )}

        {themesModalOpen && !isQuickAccount && (
          <ThemesModal
            isOpen={themesModalOpen}
            activeTheme={effectiveActiveTheme}
            installedThemes={installedThemes}
            customThemes={customThemes}
            canCreateThemes={effectiveCanCreateThemes}
            isAppOwner={effectiveIsAppOwner}
            userCode={effectiveUserCode}
            authToken={sessionAuthToken}
            onClose={() => setThemesModalOpen(false)}
            onSelectTheme={setTheme}
            onInstallTheme={installTheme}
            onUninstallTheme={uninstallTheme}
            onSaveCustomTheme={saveCustomTheme}
            onDeleteCustomTheme={deleteCustomTheme}
            onNotice={roomState.showNotice}
          />
        )}

        {feedbackModalOpen && (
          <FeedbackModal
            isOpen={feedbackModalOpen}
            initialTab={feedbackInitialTab}
            authorNick={effectiveNick}
            authorUserCode={effectiveUserCode}
            theme={effectiveActiveTheme}
            roomId={isJoinedInRoom ? activeRoomId : null}
            isAppOwner={effectiveIsAppOwner}
            authToken={sessionAuthToken}
            clearedAt={inboxClearedAt}
            onClearInbox={handleClearInbox}
            onInboxSeen={handleInboxSeen}
            onClose={() => setFeedbackModalOpen(false)}
          />
        )}

        {settingsModalOpen && (
          <SettingsModal
            isOpen={settingsModalOpen}
            initialTab={settingsInitialTab}
            settings={appSettings}
            activeTheme={effectiveActiveTheme}
            isSharingScreen={Boolean(roomState.localScreenStream)}
            isQuickAccount={isQuickAccount}
            onClose={() => setSettingsModalOpen(false)}
            onUpdateSettings={updateAppSettings}
            onApplyPerformancePreset={applyPerformancePreset}
            onResetSettings={resetAppSettings}
            onApplyScreenQuality={(preset) => roomState.setScreenQuality(preset)}
            onChangeTheme={setTheme}
            onOpenThemesStore={isQuickAccount ? undefined : () => setThemesModalOpen(true)}
            onOpenFeedback={() => {
              setFeedbackInitialTab('submit');
              setFeedbackModalOpen(true);
            }}
            onCheckAppUpdate={() => checkLiveBuildVersion(true)}
          />
        )}
      </Suspense>

      <ChristmasExperience
        isChristmasTheme={effectiveActiveTheme === 'christmas'}
        liteVisualMode={appSettings.liteVisualMode}
        triggerBurstCount={santaBurstCount}
        onTriggerSanta={handleTriggerSanta}
      />

      <CookieConsentBanner
        visible={cookieConsentMissing}
        onAccept={handleAcceptCookies}
        onOpenLegal={handleOpenLegal}
      />

      <OfflineIndicator />
    </>
  );
}

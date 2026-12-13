import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  normalizeBadgeList,
  normalizeEquippedBadges,
  normalizeNameEffect,
  type AnyAppTheme,
  type AppSettings,
  type AuthProvidersAvailability,
  type BadgeId,
  type CustomThemeDefinition,
  type LocalSavedAccountSlot,
  type NameEffect,
  type OAuthProvider,
  type SavedAccountProfile,
  type SyncedLanguage,
} from '../types/room';
import { checkNickAvailability, generateFreshUserCode } from '../utils/avatar';

const OAUTH_CHANNEL_NAME = 'gangrec_oauth_channel';
const SAVED_SLOTS_STORAGE_KEY = 'gangrec_saved_accounts_v1';
const ACTIVE_SLOT_STORAGE_KEY = 'gangrec_active_account_id_v1';
export const MAX_SAVED_ACCOUNTS = 3;

interface LocalSnapshot {
  userCode: string;
  nick: string;
  avatar: string | null;
  banner: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  preferredTheme?: AnyAppTheme | null;
  customThemes?: CustomThemeDefinition[];
  preferredLanguage?: SyncedLanguage | null;
  appSettings?: AppSettings | null;
  friendCodes: string[];
}

interface UseAccountAuthOptions {
  localSnapshot: LocalSnapshot;
  onRestoreAccount: (account: SavedAccountProfile) => void;
  onDeleteLocalUser?: (userCode: string) => void;
  onAuthTokenChange?: (token: string | null) => void;
  onNotice: (message: string) => void;
}

export interface OAuthSetupPrompt {
  provider: OAuthProvider;
  redirectUri: string;
}

interface OAuthPopupMessage {
  type?: string;
  provider?: OAuthProvider;
  token?: string;
  isNewAccount?: boolean;
  message?: string;
}

function buildSnapshotHash(data: {
  nick: string;
  avatar: string | null;
  banner?: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  preferredTheme?: AnyAppTheme | null;
  customThemes?: CustomThemeDefinition[];
  preferredLanguage?: SyncedLanguage | null;
  appSettings?: AppSettings | null;
  friendCodes: string[];
}) {
  const unlockedBadges = normalizeBadgeList(data.unlockedBadges);
  const equippedBadges = normalizeEquippedBadges(data.equippedBadges, unlockedBadges);
  return JSON.stringify({
    nick: data.nick.trim() || 'Convidado',
    avatar: data.avatar,
    banner: data.banner ?? null,
    bio: data.bio ? data.bio.trim() || null : null,
    appearOffline: data.appearOffline,
    isAppOwner: data.isAppOwner,
    nameColor: data.nameColor ?? null,
    nameEffect: data.nameEffect ?? 'none',
    unlockedBadges,
    equippedBadges,
    preferredTheme: data.preferredTheme ?? null,
    customThemes: data.customThemes ?? [],
    preferredLanguage: data.preferredLanguage ?? null,
    appSettings: data.appSettings ?? null,
    friendCodes: data.friendCodes,
  });
}

function isRunningInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function hasOAuthCallbackParams(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const url = new URL(window.location.href);
    const normalizedPath = url.pathname.replace(/\/+$/, '');
    const isDiscordCallbackPath = normalizedPath === '/auth/discord/callback';
    if (isDiscordCallbackPath && url.searchParams.get('code') && url.searchParams.get('state')) {
      return true;
    }
    return Boolean(url.searchParams.get('auth_code'));
  } catch {
    return false;
  }
}

function loadSavedSlotsFromStorage(): LocalSavedAccountSlot[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_SLOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: LocalSavedAccountSlot[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.slotId !== 'string' || typeof item.userCode !== 'string') continue;
      valid.push({
        slotId: item.slotId,
        kind: item.kind === 'discord' ? 'discord' : 'local',
        accountId: typeof item.accountId === 'string' ? item.accountId : undefined,
        userCode: item.userCode,
        nick: typeof item.nick === 'string' && item.nick.trim() ? item.nick : 'Convidado',
        avatar: typeof item.avatar === 'string' ? item.avatar : null,
        banner: typeof item.banner === 'string' ? item.banner : null,
        bio: typeof item.bio === 'string' ? item.bio : null,
        appearOffline: Boolean(item.appearOffline),
        isAppOwner: Boolean(item.isAppOwner),
        canCreateThemes: Boolean(item.canCreateThemes),
        hasRedName: Boolean(item.hasRedName),
        nameColor: typeof item.nameColor === 'string' ? item.nameColor : null,
        nameEffect: normalizeNameEffect(item.nameEffect),
        nameTag: typeof item.nameTag === 'string' ? item.nameTag : null,
        unlockedBadges: normalizeBadgeList(item.unlockedBadges),
        equippedBadges: normalizeEquippedBadges(
          item.equippedBadges,
          normalizeBadgeList(item.unlockedBadges)
        ),
        preferredTheme: typeof item.preferredTheme === 'string' ? (item.preferredTheme as AnyAppTheme) : null,
        customThemes: Array.isArray(item.customThemes)
          ? (item.customThemes as CustomThemeDefinition[])
          : undefined,
        preferredLanguage:
          item.preferredLanguage === 'pt-BR' ||
          item.preferredLanguage === 'en' ||
          item.preferredLanguage === 'es' ||
          item.preferredLanguage === 'fr'
            ? item.preferredLanguage
            : null,
        appSettings:
          item.appSettings && typeof item.appSettings === 'object'
            ? (item.appSettings as AppSettings)
            : null,
        friendCodes: Array.isArray(item.friendCodes)
          ? item.friendCodes.filter((c: unknown): c is string => typeof c === 'string')
          : [],
        providers: item.providers && typeof item.providers === 'object' ? item.providers : {},
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      });
      if (valid.length >= MAX_SAVED_ACCOUNTS) break;
    }
    return valid;
  } catch {
    return [];
  }
}

function persistSavedSlots(slots: LocalSavedAccountSlot[]) {
  try {
    localStorage.setItem(
      SAVED_SLOTS_STORAGE_KEY,
      JSON.stringify(slots.slice(0, MAX_SAVED_ACCOUNTS))
    );
  } catch {
    // ignore storage quota errors
  }
}

function loadActiveSlotIdFromStorage(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = localStorage.getItem(ACTIVE_SLOT_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function persistActiveSlotId(slotId: string | null) {
  try {
    if (slotId) {
      localStorage.setItem(ACTIVE_SLOT_STORAGE_KEY, slotId);
    } else {
      localStorage.removeItem(ACTIVE_SLOT_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

function toSlotFromServerAccount(acc: SavedAccountProfile): LocalSavedAccountSlot {
  const unlockedBadges = normalizeBadgeList(acc.unlockedBadges);
  return {
    slotId: acc.accountId,
    kind: 'discord',
    accountId: acc.accountId,
    userCode: acc.userCode,
    nick: acc.nick,
    avatar: acc.avatar,
    banner: acc.banner ?? null,
    bio: acc.bio,
    appearOffline: acc.appearOffline,
    isAppOwner: acc.isAppOwner,
    canCreateThemes: Boolean(acc.isAppOwner) || Boolean(acc.canCreateThemes),
    hasRedName: Boolean(acc.hasRedName),
    nameColor: acc.nameColor ?? null,
    nameEffect: normalizeNameEffect(acc.nameEffect),
    nameTag: acc.nameTag ?? null,
    unlockedBadges,
    equippedBadges: normalizeEquippedBadges(acc.equippedBadges, unlockedBadges),
    preferredTheme: acc.preferredTheme ?? null,
    customThemes: acc.customThemes ?? [],
    preferredLanguage: acc.preferredLanguage ?? null,
    appSettings: acc.appSettings ?? null,
    friendCodes: acc.friendCodes,
    providers: acc.providers,
    updatedAt: acc.updatedAt || Date.now(),
  };
}

function toSavedProfileFromSlot(slot: LocalSavedAccountSlot): SavedAccountProfile {
  const unlockedBadges = normalizeBadgeList(slot.unlockedBadges);
  return {
    accountId: slot.accountId || slot.slotId,
    userCode: slot.userCode,
    nick: slot.nick,
    avatar: slot.avatar,
    banner: slot.banner ?? null,
    bio: slot.bio,
    appearOffline: slot.appearOffline,
    isAppOwner: slot.isAppOwner,
    canCreateThemes: Boolean(slot.isAppOwner) || Boolean(slot.canCreateThemes),
    hasRedName: Boolean(slot.hasRedName),
    nameColor: slot.nameColor ?? null,
    nameEffect: normalizeNameEffect(slot.nameEffect),
    nameTag: slot.nameTag ?? null,
    unlockedBadges,
    equippedBadges: normalizeEquippedBadges(slot.equippedBadges, unlockedBadges),
    preferredTheme: slot.preferredTheme ?? null,
    customThemes: slot.customThemes ?? [],
    preferredLanguage: slot.preferredLanguage ?? null,
    appSettings: slot.appSettings ?? null,
    friendCodes: slot.friendCodes,
    providers: slot.providers,
    updatedAt: slot.updatedAt,
  };
}

function upsertAccountSlot(
  slots: LocalSavedAccountSlot[],
  incoming: LocalSavedAccountSlot
): { nextSlots: LocalSavedAccountSlot[]; added: boolean; limitReached: boolean } {
  const existingIdx = slots.findIndex(
    (s) =>
      s.slotId === incoming.slotId ||
      s.userCode === incoming.userCode ||
      (incoming.accountId && s.accountId === incoming.accountId)
  );
  if (existingIdx >= 0) {
    const next = [...slots];
    next[existingIdx] = incoming;
    return { nextSlots: next, added: false, limitReached: false };
  }
  if (slots.length >= MAX_SAVED_ACCOUNTS) {
    return { nextSlots: slots, added: false, limitReached: true };
  }
  return { nextSlots: [...slots, incoming], added: true, limitReached: false };
}

export function useAccountAuth({
  localSnapshot,
  onRestoreAccount,
  onDeleteLocalUser,
  onAuthTokenChange,
  onNotice,
}: UseAccountAuthOptions) {
  const [savedAccounts, setSavedAccounts] = useState<LocalSavedAccountSlot[]>(() =>
    loadSavedSlotsFromStorage()
  );
  const [activeSlotId, setActiveSlotId] = useState<string | null>(() => {
    const storedSlots = loadSavedSlotsFromStorage();
    const storedId = loadActiveSlotIdFromStorage();
    if (storedId && storedSlots.some((s) => s.slotId === storedId)) {
      return storedId;
    }
    return null;
  });
  const [providers, setProviders] = useState<AuthProvidersAvailability | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(() => hasOAuthCallbackParams());
  const [syncing, setSyncing] = useState(false);
  const [connectingProvider, setConnectingProvider] = useState<OAuthProvider | null>(null);
  const [setupPrompt, setSetupPrompt] = useState<OAuthSetupPrompt | null>(null);

  const activeSlot = useMemo(
    () => savedAccounts.find((s) => s.slotId === activeSlotId) ?? null,
    [savedAccounts, activeSlotId]
  );

  const account = useMemo<SavedAccountProfile | null>(
    () => (activeSlot ? toSavedProfileFromSlot(activeSlot) : null),
    [activeSlot]
  );

  const authTokenRef = useRef<string | null>(authToken);
  const localSnapshotRef = useRef(localSnapshot);
  const savedAccountsRef = useRef(savedAccounts);
  const activeSlotIdRef = useRef(activeSlotId);
  const activeSlotRef = useRef(activeSlot);
  const onRestoreRef = useRef(onRestoreAccount);
  const onDeleteLocalUserRef = useRef(onDeleteLocalUser);
  const onAuthTokenChangeRef = useRef(onAuthTokenChange);
  const onNoticeRef = useRef(onNotice);
  const lastSyncedHashRef = useRef<string>('');
  const lastHandledTokenRef = useRef<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const activePollIdRef = useRef<string | null>(null);
  const connectingProviderRef = useRef<OAuthProvider | null>(connectingProvider);

  authTokenRef.current = authToken;
  localSnapshotRef.current = localSnapshot;
  savedAccountsRef.current = savedAccounts;
  activeSlotIdRef.current = activeSlotId;
  activeSlotRef.current = activeSlot;
  onRestoreRef.current = onRestoreAccount;
  onDeleteLocalUserRef.current = onDeleteLocalUser;
  onAuthTokenChangeRef.current = onAuthTokenChange;
  onNoticeRef.current = onNotice;
  connectingProviderRef.current = connectingProvider;

  useEffect(() => {
    onAuthTokenChangeRef.current?.(authToken);
  }, [authToken]);

  // Immediately align initial profile state with cached active slot (0ms load)
  const restoredInitialRef = useRef(false);
  useEffect(() => {
    if (restoredInitialRef.current) return;
    restoredInitialRef.current = true;
    const initialSlot = activeSlotRef.current;
    if (initialSlot && !hasOAuthCallbackParams()) {
      const profile = toSavedProfileFromSlot(initialSlot);
      lastSyncedHashRef.current = buildSnapshotHash(profile);
      if (
        localSnapshotRef.current.userCode !== initialSlot.userCode ||
        (!localSnapshotRef.current.avatar && Boolean(initialSlot.avatar))
      ) {
        onRestoreRef.current(profile);
      }
    }
  }, []);

  const updateSavedSlots = useCallback(
    (updater: (prev: LocalSavedAccountSlot[]) => LocalSavedAccountSlot[]) => {
      const next = updater(savedAccountsRef.current).slice(0, MAX_SAVED_ACCOUNTS);
      savedAccountsRef.current = next;
      persistSavedSlots(next);
      setSavedAccounts(next);
    },
    []
  );

  const selectActiveSlotId = useCallback((nextId: string | null) => {
    activeSlotIdRef.current = nextId;
    setActiveSlotId(nextId);
    persistActiveSlotId(nextId);
  }, []);

  const buildHeaders = useCallback((tokenOverride?: string | null): HeadersInit => {
    const token = tokenOverride ?? authTokenRef.current;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, []);

  const syncAccountNow = useCallback(
    async (
      tokenOverride?: string | null,
      silent = true,
      nickFallback?: string,
      expectedUserCode?: string
    ) => {
      const snap = localSnapshotRef.current;
      const targetCode = expectedUserCode || snap.userCode;
      const resolvedNick = snap.nick.trim() || nickFallback?.trim() || 'Convidado';
      try {
        setSyncing(true);
        const res = await fetch('/api/account/sync', {
          method: 'PUT',
          credentials: 'include',
          signal: AbortSignal.timeout(6000),
          headers: buildHeaders(tokenOverride),
          body: JSON.stringify({
            userCode: targetCode,
            nick: resolvedNick,
            avatar: snap.avatar,
            banner: snap.banner ?? null,
            bio: snap.bio ? snap.bio.trim() || null : null,
            appearOffline: snap.appearOffline,
            nameColor: snap.nameColor ?? null,
            nameEffect: snap.nameEffect ?? 'none',
            unlockedBadges: normalizeBadgeList(snap.unlockedBadges),
            equippedBadges: normalizeEquippedBadges(
              snap.equippedBadges,
              normalizeBadgeList(snap.unlockedBadges)
            ),
            preferredTheme: snap.preferredTheme ?? null,
            customThemes: snap.customThemes ?? [],
            preferredLanguage: snap.preferredLanguage ?? null,
            appSettings: snap.appSettings ?? null,
            friendCodes: snap.friendCodes,
          }),
        });
        if (!res.ok) {
          if (res.status === 409 && !silent) {
            const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
            onNoticeRef.current(
              errJson?.error || 'Esse nome de usuário já está em uso. Escolha outro.'
            );
          }
          return null;
        }
        const data = (await res.json()) as { account?: SavedAccountProfile | null };
        if (data.account) {
          const latestSnap = localSnapshotRef.current;
          const serverAccount = data.account;
          const hasNewerLocalAvatar =
            latestSnap.userCode === serverAccount.userCode &&
            (latestSnap.avatar !== serverAccount.avatar ||
              latestSnap.banner !== (serverAccount.banner ?? null)) &&
            (latestSnap.avatar !== snap.avatar ||
              latestSnap.banner !== (snap.banner ?? null));
          const effectiveAccount = hasNewerLocalAvatar
            ? {
                ...serverAccount,
                avatar: latestSnap.avatar,
                banner: latestSnap.banner,
              }
            : serverAccount;
          if (!hasNewerLocalAvatar) {
            lastSyncedHashRef.current = buildSnapshotHash(serverAccount);
          }
          const slot = toSlotFromServerAccount(effectiveAccount);
          updateSavedSlots((prev) => upsertAccountSlot(prev, slot).nextSlots);
          if (!silent) {
            onNoticeRef.current('Conta sincronizada na nuvem com sucesso.');
          }
          return effectiveAccount;
        }
      } catch {
        // Ignore network errors during background sync
      } finally {
        setSyncing(false);
      }
      return null;
    },
    [buildHeaders, updateSavedSlots]
  );

  const mergeServerAccountWithCache = useCallback(
    (serverAccount: SavedAccountProfile): { merged: SavedAccountProfile; needsReupload: boolean } => {
      const cachedSlot = savedAccountsRef.current.find(
        (s) => s.accountId === serverAccount.accountId || s.userCode === serverAccount.userCode
      );
      const localSnap =
        localSnapshotRef.current.userCode === serverAccount.userCode
          ? localSnapshotRef.current
          : null;
      const cachedAvatar = cachedSlot?.avatar ?? localSnap?.avatar ?? null;
      const cachedBanner = cachedSlot?.banner ?? localSnap?.banner ?? null;
      const cachedBio = cachedSlot?.bio ?? localSnap?.bio ?? null;

      let nextAvatar = serverAccount.avatar;
      let nextBanner = serverAccount.banner ?? null;
      let needsReupload = false;
      if (
        !nextAvatar &&
        cachedAvatar &&
        (serverAccount.updatedAt === 0 ||
          (cachedSlot?.updatedAt ?? 0) >= serverAccount.updatedAt ||
          Boolean(localSnap?.avatar))
      ) {
        nextAvatar = cachedAvatar;
        needsReupload = true;
      }

      if (
        !nextBanner &&
        cachedBanner &&
        (serverAccount.updatedAt === 0 ||
          (cachedSlot?.updatedAt ?? 0) >= serverAccount.updatedAt ||
          Boolean(localSnap?.banner))
      ) {
        nextBanner = cachedBanner;
        needsReupload = true;
      }

      const nextBio =
        serverAccount.bio ?? (serverAccount.updatedAt === 0 ? cachedBio : null);

      const serverUnlocked = normalizeBadgeList(serverAccount.unlockedBadges);
      const cachedUnlocked = normalizeBadgeList(cachedSlot?.unlockedBadges ?? localSnap?.unlockedBadges);
      const mergedUnlocked = Array.from(new Set<BadgeId>([...serverUnlocked, ...cachedUnlocked]));
      if (mergedUnlocked.length > serverUnlocked.length) {
        needsReupload = true;
      }

      const serverEquipped = normalizeEquippedBadges(serverAccount.equippedBadges, mergedUnlocked);
      const cachedEquipped = normalizeEquippedBadges(
        cachedSlot?.equippedBadges ?? localSnap?.equippedBadges,
        mergedUnlocked
      );
      const mergedEquipped =
        serverEquipped.length > 0 || (serverAccount.updatedAt ?? 0) > 0
          ? serverEquipped
          : cachedEquipped;

      const mergedPreferredTheme =
        serverAccount.preferredTheme ??
        cachedSlot?.preferredTheme ??
        localSnap?.preferredTheme ??
        null;
      const mergedCustomThemes =
        serverAccount.customThemes && serverAccount.customThemes.length > 0
          ? serverAccount.customThemes
          : (cachedSlot?.customThemes ?? localSnap?.customThemes ?? []);
      const mergedPreferredLanguage =
        serverAccount.preferredLanguage ??
        cachedSlot?.preferredLanguage ??
        localSnap?.preferredLanguage ??
        null;
      const mergedAppSettings =
        serverAccount.appSettings ??
        cachedSlot?.appSettings ??
        localSnap?.appSettings ??
        null;

      if (
        (!serverAccount.preferredTheme && mergedPreferredTheme) ||
        (!serverAccount.preferredLanguage && mergedPreferredLanguage) ||
        (!serverAccount.appSettings && mergedAppSettings)
      ) {
        needsReupload = true;
      }

      return {
        merged: {
          ...serverAccount,
          avatar: nextAvatar,
          banner: nextBanner,
          bio: nextBio,
          unlockedBadges: mergedUnlocked,
          equippedBadges: mergedEquipped,
          preferredTheme: mergedPreferredTheme,
          customThemes: mergedCustomThemes,
          preferredLanguage: mergedPreferredLanguage,
          appSettings: mergedAppSettings,
          updatedAt:
            needsReupload && cachedSlot?.updatedAt
              ? cachedSlot.updatedAt
              : serverAccount.updatedAt,
        },
        needsReupload,
      };
    },
    []
  );

  const finalizeAuthenticatedAccount = useCallback(
    async (
      loadedAccount: SavedAccountProfile,
      options: {
        tokenOverride?: string | null;
        isNewAccount?: boolean;
        restoreOnLoad?: boolean;
        showNotice?: boolean;
      }
    ) => {
      const existingSlot = savedAccountsRef.current.find(
        (s) =>
          s.accountId === loadedAccount.accountId ||
          s.userCode === loadedAccount.userCode
      );
      if (!existingSlot && savedAccountsRef.current.length >= MAX_SAVED_ACCOUNTS) {
        onNoticeRef.current(
          `Limite máximo de ${MAX_SAVED_ACCOUNTS} contas salvas atingido. Saia ou apague uma conta antes.`
        );
        return null;
      }

      let finalAccount = loadedAccount;
      if (options.isNewAccount) {
        const snap = localSnapshotRef.current;
        const serverNick = loadedAccount.nick?.trim() || '';
        const shouldAdoptDiscordNick =
          !snap.nick.trim() && Boolean(serverNick) && serverNick !== 'Convidado';
        const synced = await syncAccountNow(
          options.tokenOverride,
          true,
          shouldAdoptDiscordNick ? serverNick : undefined,
          loadedAccount.userCode
        );
        finalAccount = synced ?? {
          ...loadedAccount,
          avatar: snap.avatar ?? loadedAccount.avatar,
          banner: snap.banner ?? loadedAccount.banner ?? null,
          bio: snap.bio ?? loadedAccount.bio,
        };
        lastSyncedHashRef.current = buildSnapshotHash(finalAccount);
        const slot = toSlotFromServerAccount(finalAccount);
        updateSavedSlots((prev) => upsertAccountSlot(prev, slot).nextSlots);
        selectActiveSlotId(slot.slotId);
        if (
          shouldAdoptDiscordNick ||
          !synced ||
          finalAccount.userCode !== snap.userCode ||
          finalAccount.avatar !== snap.avatar ||
          (finalAccount.banner ?? null) !== (snap.banner ?? null)
        ) {
          onRestoreRef.current({
            ...finalAccount,
            friendCodes: snap.friendCodes,
            avatar: snap.avatar ?? finalAccount.avatar,
            banner: snap.banner ?? finalAccount.banner ?? null,
            bio: snap.bio ?? finalAccount.bio,
            appearOffline: snap.appearOffline,
            isAppOwner: snap.isAppOwner,
          });
        }
        if (options.showNotice) {
          onNoticeRef.current('Conta criada e salva no seu Discord!');
        }
        return finalAccount;
      }

      const { merged, needsReupload } = mergeServerAccountWithCache(loadedAccount);
      finalAccount = merged;
      lastSyncedHashRef.current = buildSnapshotHash(finalAccount);
      const slot = toSlotFromServerAccount(finalAccount);
      updateSavedSlots((prev) => upsertAccountSlot(prev, slot).nextSlots);
      selectActiveSlotId(slot.slotId);
      if (options.restoreOnLoad) {
        onRestoreRef.current(finalAccount);
        if (options.showNotice) {
          onNoticeRef.current(`Conta ${finalAccount.userCode} restaurada via Discord!`);
        }
      }
      if (needsReupload) {
        void syncAccountNow(options.tokenOverride, true, undefined, finalAccount.userCode);
      }
      return finalAccount;
    },
    [mergeServerAccountWithCache, selectActiveSlotId, syncAccountNow, updateSavedSlots]
  );

  const fetchCurrentAccount = useCallback(
    async (options?: {
      tokenOverride?: string | null;
      restoreOnLoad?: boolean;
      isNewAccount?: boolean;
      provider?: OAuthProvider;
    }) => {
      try {
        const res = await fetch('/api/account/me', {
          credentials: 'include',
          cache: 'no-store',
          signal: AbortSignal.timeout(4500),
          headers: buildHeaders(options?.tokenOverride),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { account?: SavedAccountProfile | null };
        if (!data.account) {
          return null;
        }
        return await finalizeAuthenticatedAccount(data.account, {
          tokenOverride: options?.tokenOverride,
          isNewAccount: options?.isNewAccount,
          restoreOnLoad: options?.restoreOnLoad,
          showNotice: Boolean(options?.provider),
        });
      } catch {
        return null;
      }
    },
    [buildHeaders, finalizeAuthenticatedAccount]
  );

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const url = new URL(window.location.href);
        const normalizedPath = url.pathname.replace(/\/+$/, '');
        const isDiscordCallbackPath = normalizedPath === '/auth/discord/callback';
        const oauthCode = isDiscordCallbackPath ? url.searchParams.get('code') : null;
        const oauthState = isDiscordCallbackPath ? url.searchParams.get('state') : null;
        const oauthError = isDiscordCallbackPath ? url.searchParams.get('error') : null;

        const authError = url.searchParams.get('auth_error');
        const authCode = url.searchParams.get('auth_code');
        if (authError || authCode || isDiscordCallbackPath) {
          if (isDiscordCallbackPath) {
            window.history.replaceState({}, '', `${url.origin}/`);
          } else {
            url.searchParams.delete('auth_error');
            url.searchParams.delete('auth_code');
            window.history.replaceState({}, '', url.toString());
          }
        }

        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          navigator.serviceWorker
            .getRegistrations()
            .then((regs) => {
              regs.forEach((reg) => {
                void reg.update().catch(() => {});
              });
            })
            .catch(() => {});
        }

        if (oauthError && !cancelled) {
          onNoticeRef.current('A autorização no Discord foi cancelada.');
        } else if (authError && !cancelled) {
          onNoticeRef.current(authError);
        }

        const originParam = encodeURIComponent(window.location.origin);
        const provPromise = fetch(`/api/auth/providers?origin=${originParam}`, {
          signal: AbortSignal.timeout(4500),
        });

        if (oauthCode && oauthState) {
          const completeRes = await fetch('/api/auth/complete', {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            signal: AbortSignal.timeout(8000),
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ code: oauthCode, state: oauthState }),
          });
          if (!cancelled && completeRes.ok) {
            const completeData = (await completeRes.json()) as {
              account?: SavedAccountProfile;
              token?: string;
              isNewAccount?: boolean;
            };
            if (completeData.token) {
              lastHandledTokenRef.current = completeData.token;
              setAuthToken(completeData.token);
            }
            if (completeData.account) {
              await finalizeAuthenticatedAccount(completeData.account, {
                tokenOverride: completeData.token || null,
                isNewAccount: Boolean(completeData.isNewAccount),
                restoreOnLoad: !completeData.isNewAccount,
                showNotice: true,
              });
            }
          } else if (!cancelled) {
            const errJson = (await completeRes.json().catch(() => null)) as { error?: string } | null;
            onNoticeRef.current(errJson?.error || 'Não foi possível finalizar o login com Discord.');
          }
          const provRes = await provPromise.catch(() => null);
          if (!cancelled && provRes && provRes.ok) {
            setProviders((await provRes.json()) as AuthProvidersAvailability);
          }
          return;
        }

        if (authCode) {
          const exchangeRes = await fetch('/api/auth/exchange', {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            signal: AbortSignal.timeout(8000),
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ code: authCode }),
          });
          if (!cancelled && exchangeRes.ok) {
            const exData = (await exchangeRes.json()) as {
              account?: SavedAccountProfile;
              token?: string;
              isNewAccount?: boolean;
            };
            if (exData.token) {
              lastHandledTokenRef.current = exData.token;
              setAuthToken(exData.token);
            }
            if (exData.account) {
              await finalizeAuthenticatedAccount(exData.account, {
                tokenOverride: exData.token || null,
                isNewAccount: Boolean(exData.isNewAccount),
                restoreOnLoad: !exData.isNewAccount,
                showNotice: true,
              });
            }
          } else if (!cancelled) {
            const errJson = (await exchangeRes.json().catch(() => null)) as { error?: string } | null;
            onNoticeRef.current(errJson?.error || 'Não foi possível finalizar o login com Discord.');
          }
          const provRes = await provPromise.catch(() => null);
          if (!cancelled && provRes && provRes.ok) {
            setProviders((await provRes.json()) as AuthProvidersAvailability);
          }
          return;
        }

        // Background verification (UI is already unblocked for 0ms startup)
        const [provRes, meRes] = await Promise.all([
          provPromise.catch(() => null),
          fetch('/api/account/me', {
            credentials: 'include',
            cache: 'no-store',
            signal: AbortSignal.timeout(4500),
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          }).catch(() => null),
        ]);
        if (!cancelled && provRes && provRes.ok) {
          setProviders((await provRes.json()) as AuthProvidersAvailability);
        }
        if (!cancelled && meRes && meRes.ok) {
          const meData = (await meRes.json()) as { account?: SavedAccountProfile | null };
          if (meData.account) {
            const currentActive = activeSlotRef.current;
            // Only auto-activate server Discord account if user isn't currently on an explicit local account
            const shouldActivate =
              !currentActive ||
              (currentActive.kind === 'discord' && currentActive.accountId === meData.account.accountId);

            const { merged, needsReupload } = mergeServerAccountWithCache(meData.account);
            const serverSlot = toSlotFromServerAccount(merged);
            updateSavedSlots((prev) => upsertAccountSlot(prev, serverSlot).nextSlots);

            if (
              shouldActivate &&
              (savedAccountsRef.current.length < MAX_SAVED_ACCOUNTS ||
                savedAccountsRef.current.some(
                  (s) => s.accountId === merged.accountId || s.userCode === merged.userCode
                ))
            ) {
              lastSyncedHashRef.current = buildSnapshotHash(merged);
              selectActiveSlotId(serverSlot.slotId);
              onRestoreRef.current(merged);
              if (needsReupload) {
                void syncAccountNow(undefined, true, undefined, merged.userCode);
              }
            }
          }
        }
      } catch {
        // Ignore initialization errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [finalizeAuthenticatedAccount, mergeServerAccountWithCache, selectActiveSlotId, syncAccountNow, updateSavedSlots]);

  const handleOAuthPayload = useCallback(
    (data: OAuthPopupMessage | null) => {
      if (!data || typeof data !== 'object') return;

      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        const incomingToken = typeof data.token === 'string' && data.token ? data.token : null;
        if (incomingToken && lastHandledTokenRef.current === incomingToken) {
          return;
        }
        if (incomingToken) {
          lastHandledTokenRef.current = incomingToken;
          setAuthToken(incomingToken);
        }
        activePollIdRef.current = null;
        popupRef.current = null;
        setConnectingProvider(null);
        void fetchCurrentAccount({
          tokenOverride: incomingToken,
          restoreOnLoad: !data.isNewAccount,
          isNewAccount: Boolean(data.isNewAccount),
          provider: data.provider || 'discord',
        });
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        activePollIdRef.current = null;
        popupRef.current = null;
        setConnectingProvider(null);
        onNoticeRef.current(data.message || 'Não foi possível concluir o login.');
      }
    },
    [fetchCurrentAccount]
  );

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      handleOAuthPayload(event.data as OAuthPopupMessage | null);
    };

    window.addEventListener('message', handleMessage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(OAUTH_CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent) => {
          handleOAuthPayload(event.data as OAuthPopupMessage | null);
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('message', handleMessage);
      channel?.close();
    };
  }, [handleOAuthPayload]);

  // Popup polling fallback when running embedded inside iframe
  useEffect(() => {
    if (!connectingProvider) return;

    let cancelled = false;
    let closedTicks = 0;

    const pollOnce = async () => {
      const pollId = activePollIdRef.current;
      if (pollId) {
        try {
          const res = await fetch(`/api/auth/poll/${encodeURIComponent(pollId)}`, {
            credentials: 'include',
            cache: 'no-store',
          });
          if (!cancelled && res.ok) {
            const data = (await res.json()) as {
              completed?: boolean;
              provider?: OAuthProvider;
              token?: string;
              isNewAccount?: boolean;
            };
            if (data.completed && data.token) {
              handleOAuthPayload({
                type: 'OAUTH_AUTH_SUCCESS',
                provider: data.provider || 'discord',
                token: data.token,
                isNewAccount: Boolean(data.isNewAccount),
              });
              return;
            }
          }
        } catch {
          // ignore transient poll errors
        }
      }

      const popup = popupRef.current;
      if (popup && popup.closed) {
        closedTicks += 1;
        if (closedTicks >= 3 && !cancelled) {
          const activeProvider = connectingProviderRef.current;
          activePollIdRef.current = null;
          popupRef.current = null;
          setConnectingProvider(null);
          if (activeProvider) {
            await fetchCurrentAccount({
              restoreOnLoad: true,
              provider: activeProvider,
            });
          }
        }
      }
    };

    const timer = window.setInterval(() => {
      void pollOnce();
    }, 900);

    const onWindowFocus = () => {
      void pollOnce();
    };

    window.addEventListener('focus', onWindowFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [connectingProvider, fetchCurrentAccount, handleOAuthPayload]);

  // Keep active slot in sync locally AND debounce-sync Discord accounts to server
  useEffect(() => {
    if (!activeSlot) return;
    if (localSnapshot.userCode !== activeSlot.userCode) return;

    const payloadHash = buildSnapshotHash(localSnapshot);
    if (payloadHash === lastSyncedHashRef.current) return;

    const mediaChanged =
      localSnapshot.avatar !== activeSlot.avatar ||
      localSnapshot.banner !== (activeSlot.banner ?? null);
    // Immediately keep the active slot's local record up to date
    const updatedSlot: LocalSavedAccountSlot = {
      ...activeSlot,
      nick: localSnapshot.nick.trim() || activeSlot.nick,
      avatar: localSnapshot.avatar,
      banner: localSnapshot.banner ?? null,
      bio: localSnapshot.bio ? localSnapshot.bio.trim() || null : null,
      appearOffline: localSnapshot.appearOffline,
      isAppOwner: localSnapshot.isAppOwner,
      nameColor: localSnapshot.nameColor ?? null,
      nameEffect: localSnapshot.nameEffect ?? 'none',
      unlockedBadges: normalizeBadgeList(localSnapshot.unlockedBadges),
      equippedBadges: normalizeEquippedBadges(
        localSnapshot.equippedBadges,
        normalizeBadgeList(localSnapshot.unlockedBadges)
      ),
      preferredTheme: localSnapshot.preferredTheme ?? null,
      customThemes: localSnapshot.customThemes ?? [],
      preferredLanguage: localSnapshot.preferredLanguage ?? null,
      appSettings: localSnapshot.appSettings ?? null,
      friendCodes: localSnapshot.friendCodes,
      updatedAt: Date.now(),
    };
    updateSavedSlots((prev) => upsertAccountSlot(prev, updatedSlot).nextSlots);

    if (activeSlot.kind !== 'discord') {
      lastSyncedHashRef.current = payloadHash;
      return;
    }

    const expectedCode = activeSlot.userCode;
    const delay = mediaChanged ? 120 : 850;
    const timer = window.setTimeout(() => {
      void syncAccountNow(undefined, true, undefined, expectedCode);
    }, delay);
    return () => clearTimeout(timer);
  }, [activeSlot, localSnapshot, syncAccountNow, updateSavedSlots]);

  const connectWithProvider = useCallback(
    async (provider: OAuthProvider) => {
      try {
        setConnectingProvider(provider);
        setSetupPrompt(null);
        const inIframe = isRunningInIframe();
        const originParam = encodeURIComponent(window.location.origin);
        const currentSlot = activeSlotRef.current;
        const draftCode =
          currentSlot?.kind === 'local'
            ? currentSlot.userCode
            : savedAccountsRef.current.length > 0
              ? generateFreshUserCode()
              : localSnapshotRef.current.userCode;
        const codeParam = encodeURIComponent(draftCode);
        const modeParam = inIframe ? 'popup' : 'redirect';
        const res = await fetch(
          `/api/auth/${provider}/url?origin=${originParam}&userCode=${codeParam}&mode=${modeParam}`,
          {
            credentials: 'include',
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
            headers: buildHeaders(),
          }
        );
        const data = (await res.json()) as {
          url?: string;
          configured?: boolean;
          redirectUri?: string;
          pollId?: string;
          flowMode?: 'redirect' | 'popup';
          error?: string;
        };

        if (!res.ok || !data.url) {
          setConnectingProvider(null);
          if (data.configured === false && data.redirectUri) {
            setSetupPrompt({ provider, redirectUri: data.redirectUri });
          } else {
            onNoticeRef.current(data.error || 'Login indisponível no momento.');
          }
          return;
        }

        if (!inIframe) {
          window.location.assign(data.url);
          return;
        }

        activePollIdRef.current = data.pollId || null;
        const popup = window.open(
          data.url,
          'gangrec_oauth_popup',
          'width=520,height=680,menubar=no,toolbar=no,status=no'
        );
        if (!popup) {
          activePollIdRef.current = null;
          setConnectingProvider(null);
          onNoticeRef.current(
            'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente de novo.'
          );
          return;
        }
        popupRef.current = popup;
      } catch {
        activePollIdRef.current = null;
        setConnectingProvider(null);
        onNoticeRef.current('Erro ao iniciar login. Tente novamente.');
      }
    },
    [buildHeaders]
  );

  const createLocalAccount = useCallback(
    async (
      nickInput: string,
      avatarInput: string | null = null
    ): Promise<{ ok: boolean; error?: string; slot?: LocalSavedAccountSlot }> => {
      if (savedAccountsRef.current.length >= MAX_SAVED_ACCOUNTS) {
        return {
          ok: false,
          error: `Limite máximo de ${MAX_SAVED_ACCOUNTS} contas atingido. Saia ou apague uma conta antes.`,
        };
      }

      const trimmed = nickInput.trim().replace(/\s+/g, ' ').slice(0, 24);
      if (!trimmed) {
        return { ok: false, error: 'Digite um nick para criar sua conta.' };
      }

      let freshCode = generateFreshUserCode();
      const existingCodes = new Set(savedAccountsRef.current.map((s) => s.userCode));
      while (existingCodes.has(freshCode)) {
        freshCode = generateFreshUserCode();
      }

      const check = await checkNickAvailability(trimmed, freshCode);
      if (!check.available) {
        return {
          ok: false,
          error: check.error || 'Esse nome de usuário já está em uso. Escolha outro.',
        };
      }

      const snapNow = localSnapshotRef.current;
      const newSlot: LocalSavedAccountSlot = {
        slotId: `local:${freshCode}`,
        kind: 'local',
        userCode: freshCode,
        nick: trimmed,
        avatar: avatarInput,
        banner: null,
        bio: null,
        appearOffline: false,
        isAppOwner: false,
        hasRedName: false,
        nameColor: null,
        nameEffect: 'none',
        nameTag: null,
        unlockedBadges: normalizeBadgeList(snapNow.unlockedBadges),
        equippedBadges: normalizeEquippedBadges(
          snapNow.equippedBadges,
          normalizeBadgeList(snapNow.unlockedBadges)
        ),
        preferredTheme: snapNow.preferredTheme ?? null,
        customThemes: snapNow.customThemes ?? [],
        preferredLanguage: snapNow.preferredLanguage ?? null,
        appSettings: snapNow.appSettings ?? null,
        friendCodes: [],
        providers: {},
        updatedAt: Date.now(),
      };

      const profile = toSavedProfileFromSlot(newSlot);
      lastSyncedHashRef.current = buildSnapshotHash(profile);
      updateSavedSlots((prev) => upsertAccountSlot(prev, newSlot).nextSlots);
      selectActiveSlotId(newSlot.slotId);
      onRestoreRef.current(profile);

      // Pause Discord active session on cookie (keeping authorized accounts for quick switch back)
      void fetch('/api/auth/switch', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(),
        body: JSON.stringify({ targetAccountId: null }),
      }).catch(() => {});

      onNoticeRef.current(`Conta local ${freshCode} criada!`);
      return { ok: true, slot: newSlot };
    },
    [buildHeaders, selectActiveSlotId, updateSavedSlots]
  );

  const switchAccount = useCallback(
    async (targetSlotId: string): Promise<boolean> => {
      const target = savedAccountsRef.current.find((s) => s.slotId === targetSlotId);
      if (!target) return false;

      // Save latest snapshot of current active slot before switching
      const current = activeSlotRef.current;
      if (current && localSnapshotRef.current.userCode === current.userCode) {
        const snap = localSnapshotRef.current;
        const flushed: LocalSavedAccountSlot = {
          ...current,
          nick: snap.nick.trim() || current.nick,
          avatar: snap.avatar,
          banner: snap.banner ?? null,
          bio: snap.bio ? snap.bio.trim() || null : null,
          appearOffline: snap.appearOffline,
          isAppOwner: snap.isAppOwner,
          nameColor: snap.nameColor ?? null,
          nameEffect: snap.nameEffect ?? 'none',
          unlockedBadges: normalizeBadgeList(snap.unlockedBadges),
          equippedBadges: normalizeEquippedBadges(
            snap.equippedBadges,
            normalizeBadgeList(snap.unlockedBadges)
          ),
          preferredTheme: snap.preferredTheme ?? null,
          customThemes: snap.customThemes ?? [],
          preferredLanguage: snap.preferredLanguage ?? null,
          appSettings: snap.appSettings ?? null,
          friendCodes: snap.friendCodes,
          updatedAt: Date.now(),
        };
        updateSavedSlots((prev) => upsertAccountSlot(prev, flushed).nextSlots);
      }

      const profile = toSavedProfileFromSlot(target);
      lastSyncedHashRef.current = buildSnapshotHash(profile);
      selectActiveSlotId(target.slotId);
      onRestoreRef.current(profile);

      try {
        const res = await fetch('/api/auth/switch', {
          method: 'POST',
          credentials: 'include',
          signal: AbortSignal.timeout(4500),
          headers: buildHeaders(),
          body: JSON.stringify({
            targetAccountId:
              target.kind === 'discord' ? target.accountId || target.slotId : null,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            account?: SavedAccountProfile | null;
            token?: string | null;
          };
          if (typeof data.token === 'string' && data.token) {
            lastHandledTokenRef.current = data.token;
            setAuthToken(data.token);
          }
          if (data.account) {
            const { merged, needsReupload } = mergeServerAccountWithCache(data.account);
            const refreshedSlot = toSlotFromServerAccount(merged);
            lastSyncedHashRef.current = buildSnapshotHash(merged);
            updateSavedSlots((prev) => upsertAccountSlot(prev, refreshedSlot).nextSlots);
            onRestoreRef.current(merged);
            if (needsReupload) {
              void syncAccountNow(
                typeof data.token === 'string' ? data.token : undefined,
                true,
                undefined,
                merged.userCode
              );
            }
          }
        }
      } catch {
        // Offline or network hiccup: local cached account still switched cleanly!
      }

      onNoticeRef.current(`Trocado para a conta ${target.nick} (${target.userCode}).`);
      return true;
    },
    [buildHeaders, mergeServerAccountWithCache, selectActiveSlotId, syncAccountNow, updateSavedSlots]
  );

  const logoutAccount = useCallback(
    async (targetSlotId?: string) => {
      const slotIdToRemove = targetSlotId ?? activeSlotIdRef.current;
      const targetSlot = slotIdToRemove
        ? savedAccountsRef.current.find((s) => s.slotId === slotIdToRemove)
        : activeSlotRef.current;

      if (targetSlot?.kind === 'discord') {
        try {
          await fetch('/api/account/logout', {
            method: 'POST',
            credentials: 'include',
            signal: AbortSignal.timeout(4500),
            headers: buildHeaders(),
            body: JSON.stringify({ accountId: targetSlot.accountId || targetSlot.slotId }),
          });
        } catch {
          // ignore
        }
      } else if (!targetSlot) {
        try {
          await fetch('/api/account/logout', {
            method: 'POST',
            credentials: 'include',
            signal: AbortSignal.timeout(4500),
            headers: buildHeaders(),
          });
        } catch {
          // ignore
        }
      }

      if (slotIdToRemove) {
        updateSavedSlots((prev) => prev.filter((s) => s.slotId !== slotIdToRemove));
      }

      const removingActive = !targetSlotId || targetSlotId === activeSlotIdRef.current;
      if (removingActive) {
        activePollIdRef.current = null;
        lastHandledTokenRef.current = null;
        setAuthToken(null);
        selectActiveSlotId(null);
        onNoticeRef.current('Você saiu da conta salva.');
      } else if (targetSlot) {
        onNoticeRef.current(`Conta ${targetSlot.nick} removida deste navegador.`);
      }
    },
    [buildHeaders, selectActiveSlotId, updateSavedSlots]
  );

  const deleteSavedAccount = useCallback(
    async (targetSlotId?: string) => {
      const slotIdToDelete = targetSlotId ?? activeSlotIdRef.current;
      const targetSlot = slotIdToDelete
        ? savedAccountsRef.current.find((s) => s.slotId === slotIdToDelete)
        : activeSlotRef.current;

      if (targetSlot?.kind === 'local') {
        onDeleteLocalUserRef.current?.(targetSlot.userCode);
        updateSavedSlots((prev) => prev.filter((s) => s.slotId !== targetSlot.slotId));
        if (!targetSlotId || targetSlotId === activeSlotIdRef.current) {
          selectActiveSlotId(null);
        }
        onNoticeRef.current('Conta local apagada deste dispositivo.');
        return true;
      }

      try {
        const res = await fetch('/api/account', {
          method: 'DELETE',
          credentials: 'include',
          signal: AbortSignal.timeout(5000),
          headers: buildHeaders(),
          body: JSON.stringify({
            accountId: targetSlot?.accountId || targetSlot?.slotId || undefined,
          }),
        });
        if (!res.ok && res.status !== 401 && res.status !== 404) {
          onNoticeRef.current('Não foi possível excluir a conta salva no servidor.');
          return false;
        }
        if (slotIdToDelete) {
          updateSavedSlots((prev) => prev.filter((s) => s.slotId !== slotIdToDelete));
        }
        if (!targetSlotId || targetSlotId === activeSlotIdRef.current) {
          activePollIdRef.current = null;
          lastHandledTokenRef.current = null;
          setAuthToken(null);
          selectActiveSlotId(null);
        }
        onNoticeRef.current('Conta salva removida conforme a LGPD.');
        return true;
      } catch {
        onNoticeRef.current('Erro de conexão ao excluir conta salva.');
        return false;
      }
    },
    [buildHeaders, selectActiveSlotId, updateSavedSlots]
  );

  const enterGuestMode = useCallback(() => {
    selectActiveSlotId(null);
    lastSyncedHashRef.current = '';
    void fetch('/api/auth/switch', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(),
      body: JSON.stringify({ targetAccountId: null }),
    }).catch(() => {});
  }, [buildHeaders, selectActiveSlotId]);

  return {
    account,
    activeSlot,
    savedAccounts,
    maxSavedAccounts: MAX_SAVED_ACCOUNTS,
    authToken,
    providers,
    loading,
    syncing,
    connectingProvider,
    setupPrompt,
    dismissSetupPrompt: () => setSetupPrompt(null),
    connectWithProvider,
    createLocalAccount,
    switchAccount,
    enterGuestMode,
    syncAccountNow: () => syncAccountNow(undefined, false),
    logoutAccount,
    deleteSavedAccount,
  };
}

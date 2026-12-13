import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { gzipSync } from 'zlib';
import { createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ALL_APP_THEMES,
  ALL_NAME_EFFECTS,
  QUICK_ACCOUNT_AVATAR,
  QUICK_ACCOUNT_NICK,
  SCREEN_REACTION_EMOJIS,
  isCustomThemeId,
  normalizeBadgeList,
  normalizeEquippedBadges,
  type AnyAppTheme,
  type AppSettings,
  type BadgeId,
  type BugReportItem,
  type CustomThemeDefinition,
  type InboxUpdateItem,
  type NameEffect,
  type Participant,
  type ChatMessage,
  type FriendProfile,
  type IncomingFriendRequest,
  type IncomingJoinRequest,
  type ClientToServerMessage,
  type ReportCategory,
  type ServerToClientMessage,
  type OAuthProvider,
  type LinkedProviderSummary,
  type SavedAccountProfile,
  type PublicRoomItem,
  type ScreenReaction,
  type SyncedLanguage,
} from './src/types/room.ts';
import {
  findCanonicalKnownGame,
  matchDetectedWindowToKnownGame,
} from './src/data/gamesCatalog.ts';

interface StoredUserRecord {
  userCode: string;
  nick: string;
  avatar: string | null;
  banner?: string | null;
  bio: string | null;
  isAppOwner: boolean;
  canCreateThemes?: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  unlockedBadges?: BadgeId[];
  equippedBadges?: BadgeId[];
  lastSeen: number;
}

interface SavedAccountRecord {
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
  createdAt: number;
  updatedAt: number;
}

interface PendingFriendRequestRecord {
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
  toUserCode: string;
  createdAt: number;
}

interface PendingJoinEntry {
  request: IncomingJoinRequest;
  requesterClient: ConnectedClient;
  appearOffline: boolean;
}

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  userCode: string | null;
  nick: string;
  avatar: string | null;
  banner: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  canCreateThemes: boolean;
  hasRedName: boolean;
  nameColor: string | null;
  nameEffect: NameEffect | null;
  nameTag: string | null;
  hasDiscord: boolean;
  unlockedBadges: BadgeId[];
  equippedBadges: BadgeId[];
  isQuickAccount: boolean;
  currentGame: string | null;
  roomId: string | null;
  pendingRoomId: string | null;
  participant: Participant | null;
  authorizedAccountIds: Set<string>;
  friendCodes: Set<string>;
}

interface RoomState {
  id: string;
  isPublic: boolean;
  title: string | null;
  createdAt: number;
  hostId: string | null;
  maxParticipants: number | null;
  reactionsEnabled: boolean;
  clients: Map<string, ConnectedClient>;
  invitedUserCodes: Set<string>;
  pendingRequests: Map<string, PendingJoinEntry>;
  messages: ChatMessage[];
}

const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
const MAX_CHAT_HISTORY = 80;
const MAX_AVATAR_BYTES = 300_000;
const MAX_BANNER_BYTES = 450_000;
const MAX_REPORTS_STORED = 300;
const PUBLIC_NAME_COLORS = new Set([
  '#f87171',
  '#fb923c',
  '#facc15',
  '#4ade80',
  '#22d3ee',
  '#60a5fa',
  '#c084fc',
  '#f472b6',
  '#ffffff',
  '#fbbf24',
]);
const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const OWNER_AUTH_FILE = path.join(DATA_DIR, 'owner_auth.json');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');
const SESSION_COOKIE_NAME = 'gangrec_session';
const BACKUP_COOKIE_NAME = 'gangrec_backup';
const OWNER_COOKIE_NAME = 'gangrec_owner';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_SIGNING_SECRET =
  (process.env.SESSION_SECRET || '').trim() || randomBytes(32).toString('hex');

const rooms = new Map<string, RoomState>();
const allConnectedClients = new Set<ConnectedClient>();
const onlineByUserCode = new Map<string, Set<ConnectedClient>>();
const userRegistry = new Map<string, StoredUserRecord>();
const accountRegistry = new Map<string, SavedAccountRecord>();
const reportsList: BugReportItem[] = [];
const providerKeyToAccountId = new Map<string, string>();
const pendingOAuthPolls = new Map<
  string,
  { token: string; isNewAccount: boolean; provider: OAuthProvider; exp: number }
>();
const pendingOAuthExchanges = new Map<
  string,
  { accountId: string; isNewAccount: boolean; provider: OAuthProvider; exp: number }
>();
const pendingFriendRequests = new Map<string, PendingFriendRequestRecord>();
const queuedAddedFriends = new Map<string, FriendProfile[]>();
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

interface OwnerAuthRecord {
  salt: string;
  hash: string;
  claimedAt: number;
}

function getRequestClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(bucketKey: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateLimitBuckets.size > 5000) {
    for (const [k, v] of rateLimitBuckets.entries()) {
      if (v.resetAt <= now) rateLimitBuckets.delete(k);
    }
  }
  const existing = rateLimitBuckets.get(bucketKey);
  if (!existing || existing.resetAt <= now) {
    rateLimitBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= limit) {
    return false;
  }
  existing.count += 1;
  return true;
}

const SCREEN_REQUEST_COOLDOWN_MS = 15_000;
const screenRequestCooldowns = new Map<string, number>();

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a, 'utf-8').digest();
  const hashB = createHash('sha256').update(b, 'utf-8').digest();
  return timingSafeEqual(hashA, hashB);
}

function hashOwnerPasscode(passcode: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || randomBytes(16).toString('hex');
  const hash = scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyOwnerPasscodeHash(passcode: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = scryptSync(passcode, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function loadOwnerAuthFromDisk(): OwnerAuthRecord | null {
  try {
    if (!fs.existsSync(OWNER_AUTH_FILE)) return null;
    const raw = fs.readFileSync(OWNER_AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<OwnerAuthRecord>;
    if (
      typeof parsed.salt === 'string' &&
      parsed.salt.length >= 16 &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length >= 64
    ) {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        claimedAt: typeof parsed.claimedAt === 'number' ? parsed.claimedAt : Date.now(),
      };
    }
  } catch {
    // ignore malformed file
  }
  return null;
}

function claimOwnerAuthOnDisk(record: OwnerAuthRecord): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(OWNER_AUTH_FILE, JSON.stringify(record), { encoding: 'utf-8', flag: 'wx' });
    return true;
  } catch {
    return false;
  }
}

function loadUsersFromDisk() {
  try {
    if (!fs.existsSync(USERS_FILE)) return;
    const raw = fs.readFileSync(USERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, StoredUserRecord>;
    for (const [code, rec] of Object.entries(parsed)) {
      if (rec && typeof rec.userCode === 'string') {
        userRegistry.set(code, {
          ...rec,
          banner: typeof rec.banner === 'string' ? rec.banner : null,
          bio: typeof rec.bio === 'string' ? rec.bio : null,
          isAppOwner: Boolean(rec.isAppOwner),
          canCreateThemes: Boolean(rec.canCreateThemes),
          hasRedName: Boolean(rec.hasRedName),
          nameColor: typeof rec.nameColor === 'string' ? rec.nameColor : null,
          nameEffect: sanitizeNameEffect(rec.nameEffect),
          nameTag: typeof rec.nameTag === 'string' ? rec.nameTag : null,
          unlockedBadges: normalizeBadgeList(rec.unlockedBadges),
          equippedBadges: normalizeEquippedBadges(
            rec.equippedBadges,
            normalizeBadgeList(rec.unlockedBadges)
          ),
        });
      }
    }
  } catch (err) {
    console.warn('Could not load users registry:', err);
  }
}

function loadAccountsFromDisk() {
  try {
    if (!fs.existsSync(ACCOUNTS_FILE)) return;
    const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, SavedAccountRecord>;
    for (const [accountId, rec] of Object.entries(parsed)) {
      if (!rec || typeof rec.accountId !== 'string' || typeof rec.userCode !== 'string') continue;
      const unlockedBadges = normalizeBadgeList(rec.unlockedBadges);
      const customThemes = sanitizeCustomThemesList(rec.customThemes);
      accountRegistry.set(accountId, {
        ...rec,
        banner: typeof rec.banner === 'string' ? rec.banner : null,
        canCreateThemes: Boolean(rec.canCreateThemes),
        hasRedName: Boolean(rec.hasRedName),
        nameColor: typeof rec.nameColor === 'string' ? rec.nameColor : null,
        nameEffect: sanitizeNameEffect(rec.nameEffect),
        nameTag: typeof rec.nameTag === 'string' ? rec.nameTag : null,
        unlockedBadges,
        equippedBadges: normalizeEquippedBadges(rec.equippedBadges, unlockedBadges),
        customThemes,
        preferredTheme: sanitizePreferredTheme(rec.preferredTheme, customThemes),
        preferredLanguage: sanitizePreferredLanguage(rec.preferredLanguage),
        appSettings: sanitizeAppSettingsPayload(rec.appSettings),
      });
      if (rec.providers?.discord?.id) {
        providerKeyToAccountId.set(`discord:${rec.providers.discord.id}`, accountId);
      }
    }
  } catch (err) {
    console.warn('Could not load accounts registry:', err);
  }
}

let saveTimer: NodeJS.Timeout | null = null;
function scheduleSaveUsersToDisk() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const obj: Record<string, StoredUserRecord> = {};
      for (const [code, rec] of userRegistry.entries()) {
        obj[code] = rec;
      }
      fs.writeFileSync(USERS_FILE, JSON.stringify(obj), 'utf-8');
    } catch (err) {
      console.warn('Could not persist users registry:', err);
    }
  }, 500);
}

let saveAccountsTimer: NodeJS.Timeout | null = null;
function scheduleSaveAccountsToDisk() {
  if (saveAccountsTimer) return;
  saveAccountsTimer = setTimeout(() => {
    saveAccountsTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const obj: Record<string, SavedAccountRecord> = {};
      for (const [accountId, rec] of accountRegistry.entries()) {
        obj[accountId] = rec;
      }
      fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(obj), 'utf-8');
    } catch (err) {
      console.warn('Could not persist accounts registry:', err);
    }
  }, 250);
}

function writeAccountsImmediately() {
  if (saveAccountsTimer) {
    clearTimeout(saveAccountsTimer);
    saveAccountsTimer = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const obj: Record<string, SavedAccountRecord> = {};
    for (const [accountId, rec] of accountRegistry.entries()) {
      obj[accountId] = rec;
    }
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(obj), 'utf-8');
  } catch (err) {
    console.warn('Could not persist accounts registry immediately:', err);
  }
}

function loadReportsFromDisk() {
  try {
    if (!fs.existsSync(REPORTS_FILE)) return;
    const raw = fs.readFileSync(REPORTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as BugReportItem[];
    if (!Array.isArray(parsed)) return;
    for (const item of parsed.slice(0, MAX_REPORTS_STORED)) {
      if (item && typeof item.id === 'string' && typeof item.title === 'string') {
        reportsList.push(item);
      }
    }
  } catch (err) {
    console.warn('Could not load reports registry:', err);
  }
}

function writeReportsImmediately() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(REPORTS_FILE, JSON.stringify(reportsList.slice(0, MAX_REPORTS_STORED)), 'utf-8');
  } catch (err) {
    console.warn('Could not persist reports:', err);
  }
}

loadUsersFromDisk();
loadAccountsFromDisk();
loadReportsFromDisk();

function sanitizeRoomId(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : `GANG-${randomUUID().slice(0, 4).toUpperCase()}`;
}

function sanitizeUserCode(raw: string): string {
  const alnum = raw
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 14);
  if (/^(GR|GH|HE)[A-Z0-9]+$/.test(alnum) && alnum.length > 2) {
    return `${alnum.slice(0, 2)}-${alnum.slice(2)}`;
  }
  return alnum;
}

function sanitizeNick(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned || 'Convidado';
}

function normalizeNickKey(raw: string): string {
  return sanitizeNick(raw).trim().toLowerCase();
}

function isNickTaken(
  nick: string,
  ownUserCode?: string | null,
  ownAccountId?: string | null,
  ownClientId?: string | null,
  isQuickAccount = false
): boolean {
  const key = normalizeNickKey(nick);
  if (!key || key === 'convidado') return false;
  if (key === 'gang ghost') return !isQuickAccount;

  for (const acc of accountRegistry.values()) {
    if (ownAccountId && acc.accountId === ownAccountId) continue;
    if (ownUserCode && acc.userCode === ownUserCode) continue;
    if (normalizeNickKey(acc.nick) === key) return true;
  }

  for (const rec of userRegistry.values()) {
    if (ownUserCode && rec.userCode === ownUserCode) continue;
    if (normalizeNickKey(rec.nick) === key) return true;
  }

  for (const c of allConnectedClients) {
    if (ownClientId && c.id === ownClientId) continue;
    if (ownUserCode && c.userCode === ownUserCode) continue;
    if (normalizeNickKey(c.nick) === key) return true;
  }

  return false;
}

function ensureUniqueInitialNick(
  preferredNick: string,
  ownUserCode?: string | null,
  ownAccountId?: string | null
): string {
  const base = sanitizeNick(preferredNick);
  if (normalizeNickKey(base) === 'convidado') return 'Convidado';
  if (!isNickTaken(base, ownUserCode, ownAccountId)) return base;

  for (let i = 2; i <= 999; i++) {
    const suffix = String(i);
    const candidate = `${base.slice(0, Math.max(1, 24 - suffix.length))}${suffix}`;
    if (!isNickTaken(candidate, ownUserCode, ownAccountId)) {
      return candidate;
    }
  }
  const codeSuffix = (ownUserCode || randomBytes(2).toString('hex')).slice(-4);
  return `${base.slice(0, 19)}_${codeSuffix}`;
}

function sanitizeBio(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 120);
  return cleaned || null;
}

function sanitizeAvatar(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed === QUICK_ACCOUNT_AVATAR) return trimmed;
  if (trimmed.length > MAX_AVATAR_BYTES) return null;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (
    trimmed.length <= 512 &&
    /^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\/[A-Za-z0-9_./?=&%-]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

function sanitizeBanner(raw: unknown): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^preset:(midnight|vice|crimson|cyber|emerald|gold|sunset|ocean)$/.test(trimmed)) {
    return trimmed;
  }
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (trimmed.length > MAX_BANNER_BYTES) return null;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function sanitizeHexColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

function sanitizePublicNameColor(raw: unknown): string | null {
  const hex = sanitizeHexColor(raw);
  if (!hex) return null;
  return PUBLIC_NAME_COLORS.has(hex) ? hex : null;
}

function sanitizeClientNameColor(raw: unknown, isAppOwner: boolean, isQuick: boolean): string | null {
  if (isQuick) return null;
  return isAppOwner ? sanitizeHexColor(raw) : sanitizePublicNameColor(raw);
}

function sanitizeNameEffect(raw: unknown): NameEffect | null {
  if (typeof raw === 'string' && (ALL_NAME_EFFECTS as readonly string[]).includes(raw)) {
    return raw as NameEffect;
  }
  return null;
}

function sanitizeClientNameEffect(raw: unknown, isQuick: boolean): NameEffect | null {
  if (isQuick) return null;
  return sanitizeNameEffect(raw);
}

function sanitizeNameTag(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[<>{}\x00-\x1F\x7F]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 12);
  return cleaned || null;
}

function sanitizeGame(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!cleaned) return null;
  return findCanonicalKnownGame(cleaned) ?? matchDetectedWindowToKnownGame(cleaned);
}

function sanitizeRoomTitle(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 40);
  return cleaned || null;
}

const VALID_SYNC_LANGUAGES: readonly SyncedLanguage[] = ['pt-BR', 'en', 'es', 'fr'];
const VALID_PERF_MODES = ['lite', 'balanced', 'ultra'] as const;
const VALID_SCREEN_QUALITIES = ['480p24', '720p30', '720p60', '1080p30', '1080p60'] as const;
const VALID_SCREEN_FOCUS = ['balanced', 'detail', 'motion'] as const;
const VALID_CODECS = ['vp8', 'h264', 'vp9'] as const;
const VALID_FPS_CAPS = [0, 15, 24, 30, 60] as const;
const VALID_RES_SCALES = [1, 1.33, 2] as const;

function sanitizePreferredLanguage(raw: unknown): SyncedLanguage | null {
  if (typeof raw === 'string' && (VALID_SYNC_LANGUAGES as readonly string[]).includes(raw)) {
    return raw as SyncedLanguage;
  }
  return null;
}

function sanitizeCustomThemesList(raw: unknown): CustomThemeDefinition[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomThemeDefinition[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (!isCustomThemeId(obj.id)) continue;
    const cleanId = obj.id.slice(0, 48) as CustomThemeDefinition['id'];
    if (seen.has(cleanId)) continue;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 28) : '';
    if (!name) continue;
    const isLight = Boolean(obj.isLight);
    const now = Date.now();
    seen.add(cleanId);
    out.push({
      id: cleanId,
      name,
      tagline:
        typeof obj.tagline === 'string' && obj.tagline.trim()
          ? obj.tagline.trim().slice(0, 40)
          : 'Tema personalizado',
      badge:
        typeof obj.badge === 'string' && obj.badge.trim()
          ? obj.badge.trim().slice(0, 14)
          : 'Beta',
      isLight,
      bg: sanitizeHexColor(obj.bg) || (isLight ? '#f4f6fa' : '#090a0d'),
      surface: sanitizeHexColor(obj.surface) || (isLight ? '#ffffff' : '#12131a'),
      border: sanitizeHexColor(obj.border) || (isLight ? '#cbd5e1' : '#2e3244'),
      text: sanitizeHexColor(obj.text) || (isLight ? '#0f172a' : '#f4f4f5'),
      accent: sanitizeHexColor(obj.accent) || '#38bdf8',
      createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : now,
      updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : now,
    });
    if (out.length >= 12) break;
  }
  return out;
}

function sanitizePreferredTheme(
  raw: unknown,
  customThemes: CustomThemeDefinition[] = []
): AnyAppTheme | null {
  if (typeof raw !== 'string') return null;
  if ((ALL_APP_THEMES as readonly string[]).includes(raw)) {
    return raw as AnyAppTheme;
  }
  if (isCustomThemeId(raw) && customThemes.some((item) => item.id === raw)) {
    return raw;
  }
  return null;
}

function sanitizeAppSettingsPayload(raw: unknown): AppSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
  };
  const rawBitrate = Number(obj.screenBitrateKbps);
  const screenBitrateKbps =
    Number.isFinite(rawBitrate) && rawBitrate >= 400 && rawBitrate <= 8000
      ? Math.round(rawBitrate)
      : 0;
  return {
    performanceMode: (VALID_PERF_MODES as readonly string[]).includes(String(obj.performanceMode))
      ? (obj.performanceMode as AppSettings['performanceMode'])
      : 'balanced',
    defaultScreenQuality: (VALID_SCREEN_QUALITIES as readonly string[]).includes(
      String(obj.defaultScreenQuality)
    )
      ? (obj.defaultScreenQuality as AppSettings['defaultScreenQuality'])
      : '720p30',
    screenFocus: (VALID_SCREEN_FOCUS as readonly string[]).includes(String(obj.screenFocus))
      ? (obj.screenFocus as AppSettings['screenFocus'])
      : 'balanced',
    preferredCodec: (VALID_CODECS as readonly string[]).includes(String(obj.preferredCodec))
      ? (obj.preferredCodec as AppSettings['preferredCodec'])
      : 'vp8',
    screenBitrateKbps,
    screenFramerateCap: VALID_FPS_CAPS.includes(
      obj.screenFramerateCap as AppSettings['screenFramerateCap']
    )
      ? (obj.screenFramerateCap as AppSettings['screenFramerateCap'])
      : 0,
    screenResolutionScale: VALID_RES_SCALES.includes(
      obj.screenResolutionScale as AppSettings['screenResolutionScale']
    )
      ? (obj.screenResolutionScale as AppSettings['screenResolutionScale'])
      : 1,
    adaptiveBitrateEnabled:
      typeof obj.adaptiveBitrateEnabled === 'boolean' ? obj.adaptiveBitrateEnabled : true,
    autoDetectGame: typeof obj.autoDetectGame === 'boolean' ? obj.autoDetectGame : true,
    hideSelfPreview: typeof obj.hideSelfPreview === 'boolean' ? obj.hideSelfPreview : true,
    liteVisualMode: typeof obj.liteVisualMode === 'boolean' ? obj.liteVisualMode : false,
    micGainPercent: clampInt(obj.micGainPercent, 0, 200, 100),
    micDeviceId:
      typeof obj.micDeviceId === 'string' && obj.micDeviceId.trim()
        ? obj.micDeviceId.trim().slice(0, 160)
        : 'default',
    micNoiseSuppression:
      typeof obj.micNoiseSuppression === 'boolean' ? obj.micNoiseSuppression : true,
    micEchoCancellation:
      typeof obj.micEchoCancellation === 'boolean' ? obj.micEchoCancellation : true,
    micAutoGainControl:
      typeof obj.micAutoGainControl === 'boolean' ? obj.micAutoGainControl : true,
    screenAudioEchoGuard:
      typeof obj.screenAudioEchoGuard === 'boolean' ? obj.screenAudioEchoGuard : true,
    defaultScreenVolumePercent: clampInt(obj.defaultScreenVolumePercent, 0, 100, 85),
    sfxVolumePercent: clampInt(obj.sfxVolumePercent, 0, 100, 85),
    soundEffectsEnabled:
      typeof obj.soundEffectsEnabled === 'boolean' ? obj.soundEffectsEnabled : true,
  };
}

function generatePermanentCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `GR-${suffix}`;
}

function signTokenPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyTokenPayload<T>(token: string): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as T;
  } catch {
    return null;
  }
}

const MAX_SAVED_ACCOUNTS = 3;

interface SessionTokenPayload {
  accountId: string;
  authorizedAccountIds?: string[];
  exp: number;
}

interface OAuthStatePayload {
  provider: OAuthProvider;
  nonce: string;
  redirectUri: string;
  pollId: string;
  flowMode: 'redirect' | 'popup';
  draftUserCode: string | null;
  exp: number;
}

interface AccountBackupPayload {
  accountId: string;
  userCode: string;
  nick: string;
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
  preferredLanguage?: SyncedLanguage | null;
  friendCodes: string[];
  discord?: LinkedProviderSummary;
  exp: number;
}

function mergeAuthorizedAccountIds(
  existingIds: string[] | undefined,
  includeId?: string | null
): string[] {
  const out: string[] = [];
  if (includeId && typeof includeId === 'string' && includeId.trim()) {
    out.push(includeId.trim());
  }
  if (Array.isArray(existingIds)) {
    for (const id of existingIds) {
      if (typeof id === 'string' && id.trim() && !out.includes(id.trim())) {
        out.push(id.trim());
      }
    }
  }
  return out.slice(0, MAX_SAVED_ACCOUNTS);
}

function createSessionToken(accountId: string, authorizedAccountIds?: string[]): string {
  const merged = mergeAuthorizedAccountIds(authorizedAccountIds, accountId || null);
  return signTokenPayload({
    accountId,
    authorizedAccountIds: merged,
    exp: Date.now() + SESSION_TTL_MS,
  } satisfies SessionTokenPayload);
}

function verifySessionPayload(token: string): SessionTokenPayload | null {
  const payload = verifyTokenPayload<SessionTokenPayload>(token);
  if (!payload || typeof payload.accountId !== 'string' || typeof payload.exp !== 'number') {
    return null;
  }
  if (Date.now() > payload.exp) return null;
  return payload;
}

function verifySessionToken(token: string): string | null {
  const payload = verifySessionPayload(token);
  if (!payload || !payload.accountId) return null;
  return payload.accountId;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function rehydrateAccountFromBackupCookie(
  expectedAccountId: string,
  cookies: Record<string, string>
): SavedAccountRecord | null {
  const rawBackup = cookies[BACKUP_COOKIE_NAME];
  if (!rawBackup) return null;
  const backup = verifyTokenPayload<AccountBackupPayload>(rawBackup);
  if (
    !backup ||
    backup.accountId !== expectedAccountId ||
    typeof backup.userCode !== 'string' ||
    Date.now() > backup.exp
  ) {
    return null;
  }

  const normalizedUserCode = sanitizeUserCode(backup.userCode) || generatePermanentCode();
  const existingStoredUser = userRegistry.get(normalizedUserCode);
  const preservedAvatar =
    sanitizeAvatar(existingStoredUser?.avatar) ?? sanitizeAvatar(backup.discord?.avatarUrl) ?? null;

  const backupUnlocked = normalizeBadgeList(backup.unlockedBadges);
  const existingUnlocked = normalizeBadgeList(existingStoredUser?.unlockedBadges);
  const mergedUnlocked = Array.from(new Set<BadgeId>([...backupUnlocked, ...existingUnlocked]));
  const rebuilt: SavedAccountRecord = {
    accountId: backup.accountId,
    userCode: normalizedUserCode,
    nick: sanitizeNick(backup.nick || 'Convidado'),
    avatar: preservedAvatar,
    banner: existingStoredUser?.banner ?? null,
    bio: sanitizeBio(backup.bio),
    appearOffline: Boolean(backup.appearOffline),
    isAppOwner: Boolean(backup.isAppOwner),
    canCreateThemes: Boolean(backup.canCreateThemes) || Boolean(existingStoredUser?.canCreateThemes),
    hasRedName: Boolean(backup.hasRedName),
    nameColor: sanitizeHexColor(backup.nameColor),
    nameEffect: sanitizeNameEffect(backup.nameEffect),
    nameTag: sanitizeNameTag(backup.nameTag),
    unlockedBadges: mergedUnlocked,
    equippedBadges: normalizeEquippedBadges(
      backup.equippedBadges ?? existingStoredUser?.equippedBadges,
      mergedUnlocked
    ),
    preferredTheme: sanitizePreferredTheme(backup.preferredTheme),
    preferredLanguage: sanitizePreferredLanguage(backup.preferredLanguage),
    friendCodes: Array.isArray(backup.friendCodes)
      ? backup.friendCodes
          .map((c) => sanitizeUserCode(String(c || '')))
          .filter((c) => c.length >= 4)
          .slice(0, 50)
      : [],
    providers: backup.discord ? { discord: backup.discord } : {},
    createdAt: Date.now(),
    updatedAt: 0,
  };

  accountRegistry.set(rebuilt.accountId, rebuilt);
  if (rebuilt.providers.discord?.id) {
    providerKeyToAccountId.set(`discord:${rebuilt.providers.discord.id}`, rebuilt.accountId);
  }
  userRegistry.set(rebuilt.userCode, {
    userCode: rebuilt.userCode,
    nick: rebuilt.nick,
    avatar: rebuilt.avatar,
    banner: rebuilt.banner ?? null,
    bio: rebuilt.bio,
    isAppOwner: rebuilt.isAppOwner,
    canCreateThemes: Boolean(rebuilt.canCreateThemes),
    hasRedName: Boolean(rebuilt.hasRedName),
    nameColor: rebuilt.nameColor ?? null,
    nameEffect: rebuilt.nameEffect ?? null,
    nameTag: rebuilt.nameTag ?? null,
    unlockedBadges: rebuilt.unlockedBadges,
    equippedBadges: rebuilt.equippedBadges,
    lastSeen: Date.now(),
  });
  scheduleSaveAccountsToDisk();
  scheduleSaveUsersToDisk();
  return rebuilt;
}

function extractAuthorizedIdsFromToken(
  token: string,
  cookieHeader?: string
): { accountId: string | null; authorizedAccountIds: string[] } | null {
  const payload = verifySessionPayload(token);
  if (!payload) return null;
  const cookies = parseCookies(cookieHeader);
  const rawIds = mergeAuthorizedAccountIds(
    payload.authorizedAccountIds,
    payload.accountId || null
  ).filter((id) => accountRegistry.has(id) || Boolean(rehydrateAccountFromBackupCookie(id, cookies)));
  const activeId =
    payload.accountId &&
    (accountRegistry.has(payload.accountId) ||
      Boolean(rehydrateAccountFromBackupCookie(payload.accountId, cookies)))
      ? payload.accountId
      : null;
  return {
    accountId: activeId,
    authorizedAccountIds: rawIds,
  };
}

function getDiscordAccountByUserCode(userCode: string): SavedAccountRecord | null {
  if (!userCode) return null;
  for (const acc of accountRegistry.values()) {
    if (acc.userCode === userCode) {
      return acc;
    }
  }
  return null;
}

function isClientAuthorizedForUserCode(client: ConnectedClient, userCode: string): boolean {
  if (!userCode) return false;
  const ownerAccount = getDiscordAccountByUserCode(userCode);
  if (!ownerAccount) return true;
  return client.authorizedAccountIds.has(ownerAccount.accountId);
}

function resolveServerOwnerFlag(userCode: string, isQuick: boolean): boolean {
  if (isQuick || !userCode) return false;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  if (discordAcc) return Boolean(discordAcc.isAppOwner);
  const stored = userRegistry.get(userCode);
  return Boolean(stored?.isAppOwner);
}

function resolveServerCanCreateThemes(userCode: string, isQuick: boolean): boolean {
  if (isQuick || !userCode) return false;
  if (resolveServerOwnerFlag(userCode, false)) return true;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  if (discordAcc?.canCreateThemes !== undefined) {
    return Boolean(discordAcc.canCreateThemes);
  }
  const stored = userRegistry.get(userCode);
  return Boolean(stored?.canCreateThemes);
}

function resolveExistingSavedAvatar(userCode: string, isQuick: boolean): string | null {
  if (isQuick || !userCode) return null;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  const fromDiscordAcc = sanitizeAvatar(discordAcc?.avatar);
  if (fromDiscordAcc) return fromDiscordAcc;
  const stored = userRegistry.get(userCode);
  const fromStored = sanitizeAvatar(stored?.avatar);
  if (fromStored) return fromStored;
  return sanitizeAvatar(discordAcc?.providers.discord?.avatarUrl);
}

function resolveServerDiscordFlag(userCode: string, isQuick: boolean): boolean {
  if (isQuick || !userCode) return false;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  return Boolean(discordAcc?.providers.discord?.id);
}

function resolveServerRedNameFlag(userCode: string, isQuick: boolean): boolean {
  if (isQuick || !userCode) return false;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  if (discordAcc) return Boolean(discordAcc.hasRedName);
  const stored = userRegistry.get(userCode);
  return Boolean(stored?.hasRedName);
}

function resolveServerBanner(userCode: string, isQuick: boolean, fallback?: unknown): string | null {
  if (isQuick || !userCode) return null;
  const parsedFallback = sanitizeBanner(fallback);
  if (parsedFallback !== null) return parsedFallback;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  if (discordAcc?.banner) return sanitizeBanner(discordAcc.banner);
  const stored = userRegistry.get(userCode);
  return sanitizeBanner(stored?.banner);
}

function resolveServerNameColor(userCode: string, isQuick: boolean): string | null {
  if (isQuick || !userCode) return null;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  if (discordAcc?.nameColor) return sanitizeHexColor(discordAcc.nameColor);
  const stored = userRegistry.get(userCode);
  const color = sanitizeHexColor(stored?.nameColor);
  if (color) return color;
  return resolveServerRedNameFlag(userCode, isQuick) ? '#f87171' : null;
}

function resolveServerNameEffect(userCode: string, isQuick: boolean): NameEffect | null {
  if (isQuick || !userCode) return null;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  if (discordAcc?.nameEffect) return sanitizeNameEffect(discordAcc.nameEffect);
  const stored = userRegistry.get(userCode);
  return sanitizeNameEffect(stored?.nameEffect);
}

function resolveServerNameTag(userCode: string, isQuick: boolean): string | null {
  if (isQuick || !userCode) return null;
  const discordAcc = getDiscordAccountByUserCode(userCode);
  if (discordAcc?.nameTag) return sanitizeNameTag(discordAcc.nameTag);
  const stored = userRegistry.get(userCode);
  return sanitizeNameTag(stored?.nameTag);
}

function resolveServerBadges(
  userCode: string,
  isQuick: boolean,
  incomingUnlocked?: unknown,
  incomingEquipped?: unknown
): { unlockedBadges: BadgeId[]; equippedBadges: BadgeId[] } {
  if (isQuick || !userCode) {
    return { unlockedBadges: [], equippedBadges: [] };
  }
  const discordAcc = getDiscordAccountByUserCode(userCode);
  const stored = userRegistry.get(userCode);
  const existingUnlocked = Array.from(
    new Set<BadgeId>([
      ...normalizeBadgeList(discordAcc?.unlockedBadges),
      ...normalizeBadgeList(stored?.unlockedBadges),
    ])
  );
  const clientUnlocked = normalizeBadgeList(incomingUnlocked);
  // Collectible Easter-egg badges (e.g. christmas_santa) union cleanly across devices
  const unlockedBadges = Array.from(new Set<BadgeId>([...existingUnlocked, ...clientUnlocked]));
  const rawEquipped =
    incomingEquipped !== undefined
      ? incomingEquipped
      : (discordAcc?.equippedBadges ?? stored?.equippedBadges);
  const equippedBadges = normalizeEquippedBadges(rawEquipped, unlockedBadges);
  return { unlockedBadges, equippedBadges };
}

function ingestClientAuthToken(client: ConnectedClient, token: unknown) {
  if (typeof token !== 'string' || !token.trim()) return;
  const resolved = extractAuthorizedIdsFromToken(token.trim());
  if (!resolved) return;
  for (const id of resolved.authorizedAccountIds) {
    client.authorizedAccountIds.add(id);
  }
}

function extractSessionAccountId(req: express.Request): {
  accountId: string | null;
  authorizedAccountIds: string[];
  usedBearer: boolean;
} {
  const cookies = parseCookies(req.headers.cookie);

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const resolved = extractAuthorizedIdsFromToken(token, req.headers.cookie);
    if (resolved) return { ...resolved, usedBearer: true };
  }
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const resolved = extractAuthorizedIdsFromToken(cookieToken, req.headers.cookie);
    if (resolved) return { ...resolved, usedBearer: false };
  }
  return { accountId: null, authorizedAccountIds: [], usedBearer: false };
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  if (req.secure) return true;
  const host = String(req.headers.host || '').toLowerCase();
  if (!host.startsWith('localhost') && !host.startsWith('127.0.0.1') && process.env.NODE_ENV === 'production') {
    return true;
  }
  return false;
}

function needsCrossSiteCookie(req: express.Request): boolean {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  return host.endsWith('.run.app') || secFetchSite === 'cross-site';
}

function buildCookieString(req: express.Request, name: string, value: string, maxAgeSec: number): string {
  const useSecure = isHttpsRequest(req);
  const crossSite = useSecure && needsCrossSiteCookie(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    crossSite ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (useSecure) {
    parts.push('Secure');
  }
  if (crossSite) {
    parts.push('Partitioned');
  }
  return parts.join('; ');
}

function createBackupCookieValue(account: SavedAccountRecord): string | null {
  const token = signTokenPayload({
    accountId: account.accountId,
    userCode: account.userCode,
    nick: account.nick,
    bio: account.bio,
    appearOffline: account.appearOffline,
    isAppOwner: account.isAppOwner,
    canCreateThemes: Boolean(account.canCreateThemes),
    hasRedName: Boolean(account.hasRedName),
    nameColor: account.nameColor ?? null,
    nameEffect: account.nameEffect ?? null,
    nameTag: account.nameTag ?? null,
    unlockedBadges: account.unlockedBadges ?? [],
    equippedBadges: account.equippedBadges ?? [],
    preferredTheme: account.preferredTheme ?? null,
    preferredLanguage: account.preferredLanguage ?? null,
    friendCodes: account.friendCodes.slice(0, 50),
    discord: account.providers.discord,
    exp: Date.now() + SESSION_TTL_MS,
  } satisfies AccountBackupPayload);
  return token.length <= 3600 ? token : null;
}

function setSessionCookie(
  req: express.Request,
  res: express.Response,
  token: string,
  account?: SavedAccountRecord
) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const cookies = [buildCookieString(req, SESSION_COOKIE_NAME, token, maxAgeSec)];
  if (account) {
    const backupVal = createBackupCookieValue(account);
    if (backupVal) {
      cookies.push(buildCookieString(req, BACKUP_COOKIE_NAME, backupVal, maxAgeSec));
    }
  }
  res.setHeader('Set-Cookie', cookies);
}

function clearSessionCookie(req: express.Request, res: express.Response) {
  res.setHeader('Set-Cookie', [
    buildCookieString(req, SESSION_COOKIE_NAME, '', 0),
    buildCookieString(req, BACKUP_COOKIE_NAME, '', 0),
    buildCookieString(req, OWNER_COOKIE_NAME, '', 0),
  ]);
}

function setOwnerCookie(req: express.Request, res: express.Response, userCode: string) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const ownerToken = signTokenPayload({
    userCode,
    isAppOwner: true,
    exp: Date.now() + SESSION_TTL_MS,
  });
  res.append('Set-Cookie', buildCookieString(req, OWNER_COOKIE_NAME, ownerToken, maxAgeSec));
}

function isRequestFromVerifiedOwner(req: express.Request): boolean {
  const { accountId, authorizedAccountIds } = extractSessionAccountId(req);
  if (accountId && accountRegistry.get(accountId)?.isAppOwner) {
    return true;
  }
  if (authorizedAccountIds.some((id) => accountRegistry.get(id)?.isAppOwner)) {
    return true;
  }
  const cookies = parseCookies(req.headers.cookie);
  const rawOwnerToken = cookies[OWNER_COOKIE_NAME];
  if (!rawOwnerToken) return false;
  const payload = verifyTokenPayload<{ userCode?: string; isAppOwner?: boolean; exp?: number }>(
    rawOwnerToken
  );
  if (
    !payload ||
    payload.isAppOwner !== true ||
    typeof payload.exp !== 'number' ||
    Date.now() > payload.exp
  ) {
    return false;
  }
  if (typeof payload.userCode === 'string' && payload.userCode.trim()) {
    return resolveServerOwnerFlag(sanitizeUserCode(payload.userCode), false);
  }
  return false;
}

function isAllowedMutationRequest(req: express.Request, usedBearer: boolean): boolean {
  const origin = req.headers.origin;
  if (origin && typeof origin === 'string') {
    if (!isTrustedOriginUrl(req, origin)) {
      return false;
    }
  }
  if (usedBearer) return true;
  if (req.headers['x-requested-with']) return true;
  return Boolean(origin);
}

function getRequestHostHeader(req: http.IncomingMessage): string {
  return String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
}

function isTrustedOriginUrl(req: http.IncomingMessage, candidate: string): string | null {
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const parsedHost = parsed.host.toLowerCase();
    const parsedHostname = parsed.hostname.toLowerCase();

    const reqHost = getRequestHostHeader(req);
    const reqHostname = reqHost.split(':')[0];
    const allowedHosts = new Set<string>();
    if (reqHost) {
      allowedHosts.add(reqHost);
      if (reqHost.startsWith('ais-dev-')) {
        allowedHosts.add(reqHost.replace(/^ais-dev-/, 'ais-pre-'));
      } else if (reqHost.startsWith('ais-pre-')) {
        allowedHosts.add(reqHost.replace(/^ais-pre-/, 'ais-dev-'));
      }
    }
    if (allowedHosts.has(parsedHost)) {
      return parsed.origin;
    }
    if (
      (parsedHostname === 'localhost' || parsedHostname === '127.0.0.1') &&
      (reqHostname === 'localhost' || reqHostname === '127.0.0.1')
    ) {
      return parsed.origin;
    }

    const configuredOrigins = new Set<string>();
    for (const rawEnv of [process.env.APP_URL, process.env.PUBLIC_APP_URL, process.env.GANGREC_URL]) {
      const trimmed = (rawEnv || '').trim();
      if (!trimmed || trimmed.includes('MY_APP_URL') || !trimmed.startsWith('http')) continue;
      try {
        const originUrl = new URL(trimmed).origin;
        configuredOrigins.add(originUrl);
        if (originUrl.includes('://ais-dev-')) {
          configuredOrigins.add(originUrl.replace('://ais-dev-', '://ais-pre-'));
        } else if (originUrl.includes('://ais-pre-')) {
          configuredOrigins.add(originUrl.replace('://ais-pre-', '://ais-dev-'));
        }
      } catch {
        // ignore invalid env URL
      }
    }
    if (configuredOrigins.has(parsed.origin)) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveOAuthBaseUrl(req: express.Request, requestedOrigin?: string): string {
  if (requestedOrigin) {
    const trusted = isTrustedOriginUrl(req, requestedOrigin);
    if (trusted) return trusted;
  }
  const rawPublicUrl = (process.env.PUBLIC_APP_URL || '').trim();
  if (rawPublicUrl && rawPublicUrl.startsWith('http')) {
    return rawPublicUrl.replace(/\/+$/, '');
  }
  const rawAppUrl = (process.env.APP_URL || '').trim();
  if (rawAppUrl && !rawAppUrl.includes('MY_APP_URL') && rawAppUrl.startsWith('http')) {
    return rawAppUrl.replace(/\/+$/, '');
  }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  return `${proto}://${host}`;
}

function resolveSafeDesktopBaseUrl(req: express.Request): string {
  const raw = resolveOAuthBaseUrl(req).replace(/\/+$/, '');
  return /^https?:\/\/[A-Za-z0-9._:-]+$/.test(raw) ? raw : 'https://gang-rec.onrender.com';
}

function buildTarGzBuffer(entries: Array<{ name: string; content: Buffer; mode?: number }>): Buffer {
  const blocks: Buffer[] = [];
  const writeOctal = (buf: Buffer, offset: number, length: number, value: number) => {
    const oct = value.toString(8).padStart(length - 1, '0').slice(-(length - 1));
    buf.write(oct, offset, length - 1, 'ascii');
    buf[offset + length - 1] = 0;
  };

  for (const entry of entries) {
    const header = Buffer.alloc(512, 0);
    const cleanName = entry.name.replace(/^\/+/, '').slice(0, 99);
    header.write(cleanName, 0, 100, 'utf8');
    writeOctal(header, 100, 8, entry.mode ?? 0o644);
    writeOctal(header, 108, 8, 0);
    writeOctal(header, 116, 8, 0);
    writeOctal(header, 124, 12, entry.content.length);
    writeOctal(header, 136, 12, Math.floor(Date.now() / 1000));
    header.fill(0x20, 148, 156); // checksum field spaces
    header[156] = '0'.charCodeAt(0); // normal file
    header.write('ustar', 257, 5, 'ascii');
    header[262] = 0;
    header.write('00', 263, 2, 'ascii');

    let sum = 0;
    for (let i = 0; i < 512; i++) {
      sum += header[i];
    }
    const chk = sum.toString(8).padStart(6, '0');
    header.write(chk, 148, 6, 'ascii');
    header[154] = 0;
    header[155] = 0x20;

    blocks.push(header);
    if (entry.content.length > 0) {
      blocks.push(entry.content);
      const rem = entry.content.length % 512;
      if (rem !== 0) {
        blocks.push(Buffer.alloc(512 - rem, 0));
      }
    }
  }

  // Two 512-byte zero blocks indicate end of tar archive
  blocks.push(Buffer.alloc(1024, 0));
  return gzipSync(Buffer.concat(blocks), { level: 6 });
}

function getOAuthCredentials(_provider: OAuthProvider): { clientId: string; clientSecret: string } | null {
  const clientId = (process.env.DISCORD_CLIENT_ID || '').trim();
  const clientSecret = (process.env.DISCORD_CLIENT_SECRET || '').trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function toPublicAccountProfile(rec: SavedAccountRecord): SavedAccountProfile {
  const unlockedBadges = normalizeBadgeList(rec.unlockedBadges);
  const equippedBadges = normalizeEquippedBadges(rec.equippedBadges, unlockedBadges);
  return {
    accountId: rec.accountId,
    userCode: rec.userCode,
    nick: rec.nick,
    avatar: rec.avatar,
    banner: rec.banner ?? null,
    bio: rec.bio,
    appearOffline: rec.appearOffline,
    isAppOwner: rec.isAppOwner,
    canCreateThemes: Boolean(rec.isAppOwner) || Boolean(rec.canCreateThemes),
    hasRedName: Boolean(rec.hasRedName),
    nameColor: rec.nameColor ?? (rec.hasRedName ? '#f87171' : null),
    nameEffect: rec.nameEffect ?? null,
    nameTag: rec.nameTag ?? null,
    unlockedBadges,
    equippedBadges,
    preferredTheme: rec.preferredTheme ?? null,
    customThemes: rec.customThemes ?? [],
    preferredLanguage: rec.preferredLanguage ?? null,
    appSettings: rec.appSettings ?? null,
    friendCodes: rec.friendCodes,
    providers: rec.providers,
    updatedAt: rec.updatedAt,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sendJson(ws: WebSocket, message: ServerToClientMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function broadcastToRoom(
  room: RoomState,
  message: ServerToClientMessage,
  excludeClientId?: string
) {
  for (const [id, client] of room.clients.entries()) {
    if (excludeClientId && id === excludeClientId) continue;
    sendJson(client.ws, message);
  }
}

function buildPublicRoomsList(): PublicRoomItem[] {
  const list: PublicRoomItem[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic || room.clients.size === 0) continue;
    const host = room.hostId ? room.clients.get(room.hostId) : undefined;
    const firstClient = host ?? Array.from(room.clients.values())[0];
    let activeSharers = 0;
    for (const c of room.clients.values()) {
      if (c.participant?.isSharingScreen) activeSharers += 1;
    }
    const hostNick = firstClient?.nick || 'Anfitrião';
    list.push({
      roomId: room.id,
      title: room.title || `Sala de ${hostNick}`,
      hostNick,
      hostAvatar: firstClient?.avatar ?? null,
      hostIsAppOwner: Boolean(firstClient?.isAppOwner),
      hostHasRedName: Boolean(firstClient?.hasRedName),
      hostNameColor: firstClient?.nameColor ?? null,
      hostNameEffect: firstClient?.nameEffect ?? null,
      hostNameTag: firstClient?.nameTag ?? null,
      hostHasDiscord: Boolean(firstClient?.hasDiscord),
      hostEquippedBadges: firstClient?.equippedBadges ?? [],
      participantCount: room.clients.size,
      maxParticipants: room.maxParticipants,
      activeSharers,
      createdAt: room.createdAt,
    });
  }
  return list.sort((a, b) => b.participantCount - a.participantCount || b.createdAt - a.createdAt);
}

function broadcastPublicRoomsToLobby() {
  const roomsList = buildPublicRoomsList();
  for (const c of allConnectedClients) {
    if (!c.roomId && c.ws.readyState === WebSocket.OPEN) {
      sendJson(c.ws, {
        type: 'rooms:public-list',
        payload: { rooms: c.isQuickAccount ? [] : roomsList },
      });
    }
  }
}

function registerClientCode(
  client: ConnectedClient,
  userCode: string,
  nick: string,
  avatar: string | null,
  banner: string | null,
  bio: string | null,
  appearOffline: boolean,
  isAppOwner: boolean,
  canCreateThemes: boolean,
  hasRedName: boolean,
  nameColor: string | null,
  nameEffect: NameEffect | null,
  nameTag: string | null,
  hasDiscord: boolean,
  currentGame: string | null,
  unlockedBadges: BadgeId[] = [],
  equippedBadges: BadgeId[] = []
) {
  if (!userCode) return;

  if (client.userCode !== userCode) {
    if (client.userCode) {
      const prevSet = onlineByUserCode.get(client.userCode);
      if (prevSet) {
        prevSet.delete(client);
        if (prevSet.size === 0) {
          onlineByUserCode.delete(client.userCode);
        }
      }
    }
    client.userCode = userCode;
    let set = onlineByUserCode.get(userCode);
    if (!set) {
      set = new Set();
      onlineByUserCode.set(userCode, set);
    }
    set.add(client);
  }

  client.nick = nick;
  client.avatar = avatar;
  client.banner = banner;
  client.bio = bio;
  client.appearOffline = appearOffline;
  client.isAppOwner = isAppOwner;
  client.canCreateThemes = canCreateThemes;
  client.hasRedName = hasRedName;
  client.nameColor = nameColor;
  client.nameEffect = nameEffect;
  client.nameTag = nameTag;
  client.hasDiscord = hasDiscord;
  client.unlockedBadges = unlockedBadges;
  client.equippedBadges = equippedBadges;
  client.currentGame = currentGame;

  if (client.isQuickAccount) {
    return;
  }

  userRegistry.set(client.userCode, {
    userCode: client.userCode,
    nick,
    avatar,
    banner,
    bio,
    isAppOwner,
    canCreateThemes,
    hasRedName,
    nameColor,
    nameEffect,
    nameTag,
    unlockedBadges,
    equippedBadges,
    lastSeen: Date.now(),
  });
  scheduleSaveUsersToDisk();

  // Deliver any pending friend requests waiting for this userCode
  for (const req of pendingFriendRequests.values()) {
    if (req.toUserCode === client.userCode) {
      const payloadReq: IncomingFriendRequest = {
        id: req.id,
        fromUserCode: req.fromUserCode,
        fromNick: req.fromNick,
        fromAvatar: req.fromAvatar,
        fromBanner: req.fromBanner ?? null,
        fromIsAppOwner: req.fromIsAppOwner,
        fromHasRedName: Boolean(req.fromHasRedName),
        fromNameColor: req.fromNameColor ?? null,
        fromNameEffect: req.fromNameEffect ?? null,
        fromNameTag: req.fromNameTag ?? null,
        fromHasDiscord: Boolean(req.fromHasDiscord),
        fromEquippedBadges: normalizeEquippedBadges(req.fromEquippedBadges, req.fromEquippedBadges),
        createdAt: req.createdAt,
      };
      sendJson(client.ws, {
        type: 'friend:request-received',
        payload: { request: payloadReq },
      });
    }
  }

  // Deliver any accepted friend additions that happened while offline
  const queued = queuedAddedFriends.get(client.userCode);
  if (queued && queued.length > 0) {
    for (const friend of queued) {
      sendJson(client.ws, {
        type: 'friend:added',
        payload: { friend },
      });
    }
    queuedAddedFriends.delete(client.userCode);
  }
}

function unregisterClientCode(client: ConnectedClient) {
  if (!client.userCode) return;
  if (client.isQuickAccount) {
    userRegistry.delete(client.userCode);
  }
  const set = onlineByUserCode.get(client.userCode);
  if (set) {
    set.delete(client);
    if (set.size === 0) {
      onlineByUserCode.delete(client.userCode);
    }
  }
}

function buildFriendProfile(code: string): FriendProfile | null {
  const activeSet = onlineByUserCode.get(code);
  const storedAvatar = resolveExistingSavedAvatar(code, false);
  const storedHasDiscord = resolveServerDiscordFlag(code, false);
  const storedHasRedName = resolveServerRedNameFlag(code, false);
  const storedBanner = resolveServerBanner(code, false);
  const storedNameColor = resolveServerNameColor(code, false);
  const storedNameEffect = resolveServerNameEffect(code, false);
  const storedNameTag = resolveServerNameTag(code, false);
  const storedBadges = resolveServerBadges(code, false);

  if (activeSet && activeSet.size > 0) {
    const clients = Array.from(activeSet).filter((c) => !c.isQuickAccount);
    if (clients.length > 0) {
      const visibleClients = clients.filter((c) => !c.appearOffline);

      if (visibleClients.length > 0) {
        const primary =
          visibleClients.find((c) => c.roomId !== null && Boolean(c.avatar)) ??
          visibleClients.find((c) => c.roomId !== null) ??
          visibleClients.find((c) => Boolean(c.avatar)) ??
          visibleClients[visibleClients.length - 1];
        const unlockedBadges =
          primary.unlockedBadges.length > 0 ? primary.unlockedBadges : storedBadges.unlockedBadges;
        const equippedBadges = normalizeEquippedBadges(
          primary.equippedBadges.length > 0 ? primary.equippedBadges : storedBadges.equippedBadges,
          unlockedBadges
        );
        return {
          userCode: code,
          nick: primary.nick,
          avatar: primary.avatar ?? storedAvatar,
          banner: primary.banner ?? storedBanner,
          bio: primary.bio,
          isAppOwner: primary.isAppOwner,
          hasRedName: primary.hasRedName || storedHasRedName,
          nameColor: primary.nameColor ?? storedNameColor,
          nameEffect: primary.nameEffect ?? storedNameEffect,
          nameTag: primary.nameTag ?? storedNameTag,
          hasDiscord: primary.hasDiscord || storedHasDiscord,
          unlockedBadges,
          equippedBadges,
          online: true,
          currentRoomId: primary.roomId,
          currentGame: primary.currentGame,
          isSharingScreen: Boolean(primary.participant?.isSharingScreen),
          profileKnown: true,
        };
      }

      const latest =
        clients.find((c) => Boolean(c.avatar)) ?? clients[clients.length - 1];
      const unlockedBadges =
        latest.unlockedBadges.length > 0 ? latest.unlockedBadges : storedBadges.unlockedBadges;
      const equippedBadges = normalizeEquippedBadges(
        latest.equippedBadges.length > 0 ? latest.equippedBadges : storedBadges.equippedBadges,
        unlockedBadges
      );
      return {
        userCode: code,
        nick: latest.nick,
        avatar: latest.avatar ?? storedAvatar,
        banner: latest.banner ?? storedBanner,
        bio: latest.bio,
        isAppOwner: latest.isAppOwner,
        hasRedName: latest.hasRedName || storedHasRedName,
        nameColor: latest.nameColor ?? storedNameColor,
        nameEffect: latest.nameEffect ?? storedNameEffect,
        nameTag: latest.nameTag ?? storedNameTag,
        hasDiscord: latest.hasDiscord || storedHasDiscord,
        unlockedBadges,
        equippedBadges,
        online: false,
        currentRoomId: null,
        currentGame: null,
        isSharingScreen: false,
        profileKnown: true,
      };
    }
  }

  const stored = userRegistry.get(code);
  if (stored) {
    return {
      userCode: stored.userCode,
      nick: stored.nick,
      avatar: sanitizeAvatar(stored.avatar) ?? storedAvatar,
      banner: stored.banner ?? storedBanner,
      bio: stored.bio ?? null,
      isAppOwner: Boolean(stored.isAppOwner),
      hasRedName: Boolean(stored.hasRedName) || storedHasRedName,
      nameColor: stored.nameColor ?? storedNameColor,
      nameEffect: stored.nameEffect ?? storedNameEffect,
      nameTag: stored.nameTag ?? storedNameTag,
      hasDiscord: storedHasDiscord,
      unlockedBadges: storedBadges.unlockedBadges,
      equippedBadges: storedBadges.equippedBadges,
      online: false,
      currentRoomId: null,
      currentGame: null,
      isSharingScreen: false,
      profileKnown: true,
    };
  }

  const discordAcc = getDiscordAccountByUserCode(code);
  if (!discordAcc) return null;

  return {
    userCode: discordAcc.userCode,
    nick: discordAcc.nick,
    avatar: sanitizeAvatar(discordAcc.avatar) ?? sanitizeAvatar(discordAcc.providers.discord?.avatarUrl),
    banner: discordAcc.banner ?? null,
    bio: discordAcc.bio ?? null,
    isAppOwner: Boolean(discordAcc.isAppOwner),
    hasRedName: Boolean(discordAcc.hasRedName),
    nameColor: discordAcc.nameColor ?? (discordAcc.hasRedName ? '#f87171' : null),
    nameEffect: discordAcc.nameEffect ?? null,
    nameTag: discordAcc.nameTag ?? null,
    hasDiscord: Boolean(discordAcc.providers.discord?.id),
    unlockedBadges: storedBadges.unlockedBadges,
    equippedBadges: storedBadges.equippedBadges,
    online: false,
    currentRoomId: null,
    currentGame: null,
    isSharingScreen: false,
    profileKnown: true,
  };
}

function notifyFriendsOfProfileUpdate(userCode: string | null | undefined) {
  if (!userCode) return;
  const friendProfile = buildFriendProfile(userCode);
  if (!friendProfile) return;
  for (const recipient of allConnectedClients) {
    if (recipient.isQuickAccount || !recipient.friendCodes.has(userCode)) continue;
    sendJson(recipient.ws, {
      type: 'friend:updated',
      payload: { friend: friendProfile },
    });
  }
}

function addSystemMessage(room: RoomState, text: string) {
  const msg: ChatMessage = {
    id: randomUUID(),
    senderId: 'system',
    senderNick: 'gang rec',
    senderAvatar: null,
    text,
    createdAt: Date.now(),
    kind: 'system',
  };
  room.messages.push(msg);
  if (room.messages.length > MAX_CHAT_HISTORY) {
    room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
  }
  broadcastToRoom(room, { type: 'chat:message', payload: { message: msg } });
}

function hasRoomHostAuthority(room: RoomState, client: ConnectedClient): boolean {
  return room.hostId === client.id || (Boolean(client.isAppOwner) && !client.isQuickAccount);
}

function getRoomModerators(room: RoomState): ConnectedClient[] {
  const mods: ConnectedClient[] = [];
  for (const c of room.clients.values()) {
    if (hasRoomHostAuthority(room, c)) {
      mods.push(c);
    }
  }
  return mods;
}

function cancelPendingJoin(client: ConnectedClient) {
  if (!client.pendingRoomId) return;
  const room = rooms.get(client.pendingRoomId);
  const pendingRoomId = client.pendingRoomId;
  client.pendingRoomId = null;

  if (!room) return;
  const mods = getRoomModerators(room);
  for (const [reqId, entry] of Array.from(room.pendingRequests.entries())) {
    if (entry.requesterClient.id === client.id) {
      room.pendingRequests.delete(reqId);
      for (const mod of mods) {
        sendJson(mod.ws, {
          type: 'room:join-request-resolved',
          payload: { requestId: reqId },
        });
      }
    }
  }

  if (room.clients.size === 0 && room.pendingRequests.size === 0) {
    rooms.delete(pendingRoomId);
  }
}

function forwardPendingRequestsToHost(room: RoomState, singleTarget?: ConnectedClient) {
  const targets = singleTarget ? [singleTarget] : getRoomModerators(room);
  if (targets.length === 0 || room.pendingRequests.size === 0) return;
  for (const entry of room.pendingRequests.values()) {
    for (const target of targets) {
      sendJson(target.ws, {
        type: 'room:join-request',
        payload: { request: entry.request },
      });
    }
  }
}

function admitClientToRoom(client: ConnectedClient, room: RoomState) {
  client.pendingRoomId = null;
  const alreadyInRoom = room.clients.has(client.id);
  const isFirst = room.clients.size === 0 || !room.hostId;
  if (isFirst) {
    room.hostId = client.id;
  }

  const participant: Participant = {
    id: client.id,
    userCode: client.userCode || 'GR-0000',
    nick: client.nick,
    avatar: client.avatar,
    banner: client.banner,
    bio: client.bio,
    isAppOwner: client.isAppOwner,
    canCreateThemes: client.canCreateThemes,
    hasRedName: client.hasRedName,
    nameColor: client.nameColor,
    nameEffect: client.nameEffect,
    nameTag: client.nameTag,
    hasDiscord: client.hasDiscord,
    unlockedBadges: client.unlockedBadges,
    equippedBadges: client.equippedBadges,
    isHost: room.hostId === client.id,
    isSharingScreen: false,
    isScreenPaused: false,
    screenPausedAt: null,
    isCameraOn: false,
    isMicOn: false,
    isDeafened: false,
    currentGame: client.currentGame,
    screenStreamId: null,
    cameraStreamId: null,
    micStreamId: null,
    screenQuality: null,
    joinedAt: Date.now(),
  };

  client.roomId = room.id;
  client.participant = participant;
  room.clients.set(client.id, client);

  const participants = Array.from(room.clients.values())
    .map((c) => c.participant)
    .filter((p): p is Participant => p !== null);

  sendJson(client.ws, {
    type: 'room:state',
    payload: {
      roomId: room.id,
      selfId: client.id,
      hostId: room.hostId || client.id,
      maxParticipants: room.maxParticipants,
      isPublic: room.isPublic,
      roomTitle: room.title,
      reactionsEnabled: room.reactionsEnabled,
      participants,
      messages: room.messages,
    },
  });

  if (!alreadyInRoom) {
    broadcastToRoom(
      room,
      { type: 'user:joined', payload: { participant } },
      client.id
    );
    addSystemMessage(room, `${client.nick} entrou na call.`);
  }
  if (hasRoomHostAuthority(room, client) && room.pendingRequests.size > 0) {
    forwardPendingRequestsToHost(room, client);
  }
  if (room.isPublic) {
    broadcastPublicRoomsToLobby();
  }
}

function leaveCurrentRoom(client: ConnectedClient) {
  cancelPendingJoin(client);

  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  if (!room) {
    client.roomId = null;
    client.participant = null;
    return;
  }

  const departedNick = client.participant?.nick;
  const wasHost = room.hostId === client.id;
  const wasPublic = room.isPublic;
  room.clients.delete(client.id);
  client.roomId = null;
  client.participant = null;

  broadcastToRoom(room, {
    type: 'user:left',
    payload: { participantId: client.id },
  });

  if (departedNick && room.clients.size > 0) {
    addSystemMessage(room, `${departedNick} saiu da call.`);
  }

  // Delete ephemeral room & minichat history immediately when call ends
  if (room.clients.size === 0) {
    for (const entry of room.pendingRequests.values()) {
      entry.requesterClient.pendingRoomId = null;
      sendJson(entry.requesterClient.ws, {
        type: 'room:join-declined',
        payload: {
          roomId: room.id,
          reason: 'A call foi encerrada.',
        },
      });
    }
    room.pendingRequests.clear();
    room.messages = [];
    rooms.delete(room.id);
    if (wasPublic) {
      broadcastPublicRoomsToLobby();
    }
    return;
  }

  // Host succession: transfer to the remaining participant who has been in the room the longest
  if (wasHost) {
    const remaining = Array.from(room.clients.values())
      .filter((c) => c.participant !== null)
      .sort((a, b) => (a.participant!.joinedAt - b.participant!.joinedAt));

    const nextHost = remaining[0];
    if (nextHost && nextHost.participant) {
      room.hostId = nextHost.id;
      nextHost.participant = {
        ...nextHost.participant,
        isHost: true,
      };
      broadcastToRoom(room, {
        type: 'room:settings',
        payload: {
          hostId: room.hostId,
          maxParticipants: room.maxParticipants,
          isPublic: room.isPublic,
          roomTitle: room.title,
          reactionsEnabled: room.reactionsEnabled,
        },
      });
      broadcastToRoom(room, {
        type: 'user:updated',
        payload: { participant: nextHost.participant },
      });
      addSystemMessage(room, `${nextHost.participant.nick} agora é o anfitrião da sala.`);
      forwardPendingRequestsToHost(room);
    }
  }

  if (wasPublic) {
    broadcastPublicRoomsToLobby();
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'display-capture=*, camera=*, microphone=*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const computeServerBuildId = (): string => {
    try {
      const hash = createHash('sha256');
      hash.update(process.env.RENDER_GIT_COMMIT || '');
      const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
      if (fs.existsSync(distIndex)) {
        hash.update(fs.readFileSync(distIndex));
        return hash.digest('hex').slice(0, 12);
      }
    } catch {
      // ignore read errors and fall back to boot timestamp
    }
    return `dev-${Date.now().toString(36)}`;
  };
  const SERVER_BUILD_ID = computeServerBuildId();

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.json({
      ok: true,
      buildId: SERVER_BUILD_ID,
      rooms: rooms.size,
      onlineUsers: onlineByUserCode.size,
    });
  });

  app.get('/api/config', (_req, res) => {
    const rawPublicUrl = (process.env.PUBLIC_APP_URL || '').trim();
    const rawAppUrl = (process.env.APP_URL || '').trim();
    const candidate =
      rawPublicUrl && rawPublicUrl.startsWith('http')
        ? rawPublicUrl
        : rawAppUrl && !rawAppUrl.includes('MY_APP_URL') && rawAppUrl.startsWith('http')
          ? rawAppUrl.replace('://ais-dev-', '://ais-pre-')
          : '';

    let extraIceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [];
    const rawIceJson = (process.env.ICE_SERVERS_JSON || '').trim();
    if (rawIceJson) {
      try {
        const parsed = JSON.parse(rawIceJson);
        if (Array.isArray(parsed)) {
          extraIceServers = parsed.filter(
            (item) =>
              item &&
              typeof item === 'object' &&
              (typeof item.urls === 'string' || Array.isArray(item.urls))
          );
        }
      } catch {
        // ignore invalid ICE_SERVERS_JSON
      }
    } else if (process.env.TURN_URL && process.env.TURN_URL.trim()) {
      const turnEntry: { urls: string; username?: string; credential?: string } = {
        urls: process.env.TURN_URL.trim(),
      };
      if (process.env.TURN_USERNAME?.trim()) {
        turnEntry.username = process.env.TURN_USERNAME.trim();
      }
      if (process.env.TURN_CREDENTIAL?.trim()) {
        turnEntry.credential = process.env.TURN_CREDENTIAL.trim();
      }
      extraIceServers = [turnEntry];
    }

    res.json({
      appUrl: candidate ? candidate.replace(/\/+$/, '') : '',
      iceServers: extraIceServers,
    });
  });

  app.get('/api/auth/providers', (req, res) => {
    const requestedOrigin = typeof req.query.origin === 'string' ? req.query.origin : undefined;
    const baseUrl = resolveOAuthBaseUrl(req, requestedOrigin);
    res.json({
      discord: Boolean(getOAuthCredentials('discord')),
      callbackUrls: {
        discord: `${baseUrl}/auth/discord/callback`,
      },
    });
  });

  app.get('/api/auth/:provider/url', (req, res) => {
    if (!checkRateLimit(`auth-url:${getRequestClientIp(req)}`, 30, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um instante.' });
      return;
    }
    const providerParam = String(req.params.provider || '').toLowerCase();
    if (providerParam !== 'discord') {
      res.status(400).json({ error: 'Provedor inválido.' });
      return;
    }
    const provider: OAuthProvider = 'discord';
    const requestedOrigin = typeof req.query.origin === 'string' ? req.query.origin : undefined;
    const baseUrl = resolveOAuthBaseUrl(req, requestedOrigin);
    const redirectUri = `${baseUrl}/auth/discord/callback`;
    const creds = getOAuthCredentials(provider);

    if (!creds) {
      res.status(400).json({
        configured: false,
        provider,
        redirectUri,
        error: 'Login com Discord ainda não foi configurado no servidor.',
      });
      return;
    }

    const rawDraftCode = typeof req.query.userCode === 'string' ? sanitizeUserCode(req.query.userCode) : '';
    const flowMode: 'redirect' | 'popup' =
      String(req.query.mode || '').toLowerCase() === 'redirect' ? 'redirect' : 'popup';
    const pollId = randomBytes(24).toString('hex');
    const state = signTokenPayload({
      provider,
      nonce: randomBytes(16).toString('hex'),
      redirectUri,
      pollId,
      flowMode,
      draftUserCode: rawDraftCode.length >= 4 ? rawDraftCode : null,
      exp: Date.now() + OAUTH_STATE_TTL_MS,
    } satisfies OAuthStatePayload);

    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'identify',
      prompt: 'consent',
      state,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      url: `https://discord.com/oauth2/authorize?${params.toString()}`,
      redirectUri,
      pollId,
      flowMode,
    });
  });

  app.get('/api/auth/poll/:pollId', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const now = Date.now();
    for (const [key, item] of pendingOAuthPolls.entries()) {
      if (item.exp <= now) pendingOAuthPolls.delete(key);
    }

    const pollId = String(req.params.pollId || '').trim();
    if (!pollId || pollId.length < 16) {
      res.json({ completed: false });
      return;
    }

    const entry = pendingOAuthPolls.get(pollId);
    if (!entry || entry.exp <= now) {
      pendingOAuthPolls.delete(pollId);
      res.json({ completed: false });
      return;
    }

    pendingOAuthPolls.delete(pollId);
    const accId = verifySessionToken(entry.token);
    const acc = accId ? accountRegistry.get(accId) : undefined;
    const existingSession = extractSessionAccountId(req);
    const mergedToken = accId
      ? createSessionToken(accId, existingSession.authorizedAccountIds)
      : entry.token;
    setSessionCookie(req, res, mergedToken, acc);
    res.json({
      completed: true,
      provider: entry.provider,
      token: mergedToken,
      isNewAccount: entry.isNewAccount,
    });
  });

  app.post('/api/auth/exchange', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(`auth-ex:${getRequestClientIp(req)}`, 30, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um instante.' });
      return;
    }
    if (!isAllowedMutationRequest(req, false)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }

    const now = Date.now();
    for (const [key, item] of pendingOAuthExchanges.entries()) {
      if (item.exp <= now) pendingOAuthExchanges.delete(key);
    }

    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code || code.length < 16) {
      res.status(400).json({ error: 'Código de autenticação inválido.' });
      return;
    }

    const entry = pendingOAuthExchanges.get(code);
    if (!entry || entry.exp <= now) {
      pendingOAuthExchanges.delete(code);
      res.status(400).json({ error: 'Sessão de autenticação expirada. Tente entrar novamente.' });
      return;
    }

    pendingOAuthExchanges.delete(code);
    const account = accountRegistry.get(entry.accountId);
    if (!account) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }

    const existingSession = extractSessionAccountId(req);
    const sessionToken = createSessionToken(
      account.accountId,
      existingSession.authorizedAccountIds
    );
    setSessionCookie(req, res, sessionToken, account);
    res.json({
      account: toPublicAccountProfile(account),
      token: sessionToken,
      isNewAccount: entry.isNewAccount,
    });
  });

  type CompleteDiscordOAuthResult =
    | {
        ok: true;
        account: SavedAccountRecord;
        isNewAccount: boolean;
        callbackOrigin: string;
        flowMode: 'redirect' | 'popup';
        pollId: string;
      }
    | {
        ok: false;
        message: string;
        callbackOrigin: string;
        isRedirectFlow: boolean;
      };

  const completeDiscordOAuth = async (params: {
    req: express.Request;
    code: string;
    rawState: string;
    expectedProvider: OAuthProvider;
  }): Promise<CompleteDiscordOAuthResult> => {
    const { req, code, rawState, expectedProvider } = params;
    const state = rawState ? verifyTokenPayload<OAuthStatePayload>(rawState) : null;
    const isRedirectFlow = state?.flowMode === 'redirect';
    let callbackOrigin = resolveOAuthBaseUrl(req);
    if (state?.redirectUri) {
      try {
        callbackOrigin = new URL(state.redirectUri).origin;
      } catch {
        callbackOrigin = resolveOAuthBaseUrl(req);
      }
    }

    if (
      !state ||
      state.provider !== expectedProvider ||
      Date.now() > state.exp ||
      !code
    ) {
      return {
        ok: false,
        message: 'Sessão de autenticação expirada ou inválida. Tente novamente.',
        callbackOrigin,
        isRedirectFlow,
      };
    }

    const creds = getOAuthCredentials(expectedProvider);
    if (!creds) {
      return {
        ok: false,
        message: 'Credenciais OAuth do Discord não configuradas no servidor.',
        callbackOrigin,
        isRedirectFlow,
      };
    }

    try {
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: state.redirectUri,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!tokenRes.ok) {
        const errBody = await tokenRes.text().catch(() => '');
        console.error('Discord OAuth token exchange failed:', tokenRes.status, errBody);
        return {
          ok: false,
          message: 'Falha ao validar login com o Discord. Confira o Client Secret e o redirect no painel do Discord.',
          callbackOrigin,
          isRedirectFlow,
        };
      }
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        return {
          ok: false,
          message: 'Token de acesso do Discord não recebido.',
          callbackOrigin,
          isRedirectFlow,
        };
      }
      const profileRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!profileRes.ok) {
        return {
          ok: false,
          message: 'Não foi possível ler seu perfil do Discord.',
          callbackOrigin,
          isRedirectFlow,
        };
      }
      const profileJson = (await profileRes.json()) as {
        id?: string;
        username?: string;
        global_name?: string | null;
        avatar?: string | null;
      };
      if (!profileJson.id) {
        return {
          ok: false,
          message: 'Identificador da conta Discord inválido.',
          callbackOrigin,
          isRedirectFlow,
        };
      }

      const discordAvatar = profileJson.avatar
        ? `https://cdn.discordapp.com/avatars/${profileJson.id}/${profileJson.avatar}.png?size=128`
        : null;
      const linkedInfo: LinkedProviderSummary = {
        provider: 'discord',
        id: String(profileJson.id),
        name: (profileJson.global_name || profileJson.username || 'Conta Discord').slice(0, 48),
        email: null,
        avatarUrl: discordAvatar,
        linkedAt: Date.now(),
      };

      const providerKey = `discord:${linkedInfo.id}`;
      const existingIdByProvider = providerKeyToAccountId.get(providerKey);
      let account: SavedAccountRecord | undefined = existingIdByProvider
        ? accountRegistry.get(existingIdByProvider)
        : undefined;
      let isNewAccount = false;

      if (!account) {
        isNewAccount = true;
        const userCode =
          state.draftUserCode && state.draftUserCode.length >= 4
            ? state.draftUserCode
            : generatePermanentCode();
        const uniqueInitialNick = ensureUniqueInitialNick(
          linkedInfo.name || 'Convidado',
          userCode
        );
        const storedExisting = userRegistry.get(userCode);
        const initialAvatar =
          sanitizeAvatar(storedExisting?.avatar) ?? sanitizeAvatar(linkedInfo.avatarUrl) ?? null;
        const initialUnlockedBadges = normalizeBadgeList(storedExisting?.unlockedBadges);
        const initialEquippedBadges = normalizeEquippedBadges(
          storedExisting?.equippedBadges,
          initialUnlockedBadges
        );
        account = {
          accountId: randomUUID(),
          userCode,
          nick: uniqueInitialNick,
          avatar: initialAvatar,
          banner: storedExisting?.banner ?? null,
          bio: null,
          appearOffline: false,
          isAppOwner: false,
          canCreateThemes: Boolean(storedExisting?.canCreateThemes),
          hasRedName: Boolean(storedExisting?.hasRedName),
          nameColor: storedExisting?.nameColor ?? (storedExisting?.hasRedName ? '#f87171' : null),
          nameEffect: storedExisting?.nameEffect ?? null,
          nameTag: storedExisting?.nameTag ?? null,
          unlockedBadges: initialUnlockedBadges,
          equippedBadges: initialEquippedBadges,
          friendCodes: [],
          providers: {
            discord: linkedInfo,
          },
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        accountRegistry.set(account.accountId, account);
        providerKeyToAccountId.set(providerKey, account.accountId);
        userRegistry.set(account.userCode, {
          userCode: account.userCode,
          nick: account.nick,
          avatar: account.avatar,
          banner: account.banner ?? null,
          bio: account.bio,
          isAppOwner: account.isAppOwner,
          canCreateThemes: Boolean(account.canCreateThemes),
          hasRedName: Boolean(account.hasRedName),
          nameColor: account.nameColor ?? null,
          nameEffect: account.nameEffect ?? null,
          nameTag: account.nameTag ?? null,
          unlockedBadges: initialUnlockedBadges,
          equippedBadges: initialEquippedBadges,
          lastSeen: Date.now(),
        });
        scheduleSaveUsersToDisk();
      } else {
        account.providers.discord = linkedInfo;
        if (!account.avatar && linkedInfo.avatarUrl) {
          account.avatar = sanitizeAvatar(linkedInfo.avatarUrl);
        }
        account.updatedAt = Date.now();
      }

      writeAccountsImmediately();

      return {
        ok: true,
        account,
        isNewAccount,
        callbackOrigin,
        flowMode: state.flowMode,
        pollId: state.pollId,
      };
    } catch (err) {
      console.error('OAuth callback error:', err);
      return {
        ok: false,
        message: 'Erro inesperado ao concluir login. Tente novamente.',
        callbackOrigin,
        isRedirectFlow,
      };
    }
  };

  app.post('/api/auth/complete', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(`auth-complete:${getRequestClientIp(req)}`, 30, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um instante.' });
      return;
    }
    if (!isAllowedMutationRequest(req, false)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }

    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const rawState = typeof req.body?.state === 'string' ? req.body.state.trim() : '';
    if (!code || !rawState) {
      res.status(400).json({ error: 'Dados de autenticação do Discord ausentes.' });
      return;
    }

    const result = await completeDiscordOAuth({
      req,
      code,
      rawState,
      expectedProvider: 'discord',
    });

    if (result.ok === false) {
      res.status(400).json({ error: result.message });
      return;
    }

    const existingSession = extractSessionAccountId(req);
    const sessionToken = createSessionToken(
      result.account.accountId,
      existingSession.authorizedAccountIds
    );
    setSessionCookie(req, res, sessionToken, result.account);
    res.json({
      account: toPublicAccountProfile(result.account),
      token: sessionToken,
      isNewAccount: result.isNewAccount,
    });
  });

  const handleOAuthCallback = async (
    req: express.Request,
    res: express.Response,
    expectedProvider: OAuthProvider
  ) => {
    const renderPopupResult = (
      ok: boolean,
      message: string,
      payload?: Record<string, unknown>,
      targetOrigin = resolveOAuthBaseUrl(req)
    ) => {
      const safeMsg = escapeHtml(message);
      const serialized = JSON.stringify(payload || { type: 'OAUTH_AUTH_ERROR', message });
      const serializedOrigin = JSON.stringify(targetOrigin);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>gang rec · Autenticação</title>
    <style>
      body { margin:0; font-family: system-ui, sans-serif; background:#070709; color:#f4f4f5; display:flex; min-height:100vh; align-items:center; justify-content:center; padding:24px; text-align:center; }
      .card { max-width:380px; background:#101116; border:1px solid #27272a; border-radius:16px; padding:24px; }
      p { color:#a1a1aa; font-size:14px; line-height:1.5; }
      button { margin-top:12px; background:#fff; color:#000; border:none; border-radius:10px; padding:10px 16px; font-weight:600; cursor:pointer; }
    </style>
  </head>
  <body>
    <div class="card">
      <h2 style="margin:0 0 8px;font-size:18px;">${ok ? 'Conta conectada!' : 'Não foi possível conectar'}</h2>
      <p>${safeMsg}</p>
      <button type="button" onclick="window.close()">Fechar janela</button>
    </div>
    <script>
      (function() {
        var msg = ${serialized.replace(/</g, '\\u003c')};
        var targetOrigin = ${serializedOrigin.replace(/</g, '\\u003c')};
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            var bc = new BroadcastChannel('gangrec_oauth_channel');
            bc.postMessage(msg);
            bc.close();
          }
        } catch (e) {}
        try {
          if (window.opener) {
            window.opener.postMessage(msg, targetOrigin);
          }
        } catch (e) {}
        setTimeout(function() {
          try { window.close(); } catch (e) {}
        }, 250);
      })();
    </script>
  </body>
</html>`);
    };

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const rawState = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthErr = typeof req.query.error === 'string' ? req.query.error : '';

    const parsedState = rawState ? verifyTokenPayload<OAuthStatePayload>(rawState) : null;
    let fallbackOrigin = resolveOAuthBaseUrl(req);
    if (parsedState?.redirectUri) {
      try {
        fallbackOrigin = new URL(parsedState.redirectUri).origin;
      } catch {
        fallbackOrigin = resolveOAuthBaseUrl(req);
      }
    }

    const failOAuth = (msg: string, origin = fallbackOrigin, redirectFlow = parsedState?.flowMode === 'redirect') => {
      if (redirectFlow) {
        res.redirect(302, `${origin}/?auth_error=${encodeURIComponent(msg)}`);
        return;
      }
      renderPopupResult(false, msg, undefined, origin);
    };

    if (oauthErr) {
      failOAuth('A autorização no Discord foi cancelada.');
      return;
    }

    const result = await completeDiscordOAuth({
      req,
      code,
      rawState,
      expectedProvider,
    });

    if (result.ok === false) {
      failOAuth(result.message, result.callbackOrigin, result.isRedirectFlow);
      return;
    }

    const existingSession = extractSessionAccountId(req);
    const sessionToken = createSessionToken(
      result.account.accountId,
      existingSession.authorizedAccountIds
    );
    setSessionCookie(req, res, sessionToken, result.account);

    if (result.flowMode === 'redirect') {
      const exchangeCode = randomBytes(24).toString('hex');
      pendingOAuthExchanges.set(exchangeCode, {
        accountId: result.account.accountId,
        isNewAccount: result.isNewAccount,
        provider: 'discord',
        exp: Date.now() + 2 * 60 * 1000,
      });
      res.redirect(302, `${result.callbackOrigin}/?auth_code=${exchangeCode}`);
      return;
    }

    if (result.pollId) {
      pendingOAuthPolls.set(result.pollId, {
        token: sessionToken,
        isNewAccount: result.isNewAccount,
        provider: 'discord',
        exp: Date.now() + 2 * 60 * 1000,
      });
    }

    renderPopupResult(
      true,
      'Tudo certo! Você pode fechar esta janela.',
      {
        type: 'OAUTH_AUTH_SUCCESS',
        provider: 'discord',
        token: sessionToken,
        isNewAccount: result.isNewAccount,
      },
      result.callbackOrigin
    );
  };

  app.get(['/auth/discord/callback', '/auth/discord/callback/'], (req, res) => {
    void handleOAuthCallback(req, res, 'discord');
  });

  app.get('/api/account/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { accountId } = extractSessionAccountId(req);
    if (!accountId) {
      res.json({ account: null });
      return;
    }
    const account = accountRegistry.get(accountId);
    res.json({ account: account ? toPublicAccountProfile(account) : null });
  });

  app.post('/api/auth/switch', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(`auth-switch:${getRequestClientIp(req)}`, 40, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um instante.' });
      return;
    }
    const { authorizedAccountIds, usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }

    const rawTarget = req.body?.targetAccountId;
    if (rawTarget === null || rawTarget === undefined || rawTarget === '') {
      if (authorizedAccountIds.length === 0) {
        res.json({ account: null, token: null });
        return;
      }
      const pausedToken = createSessionToken('', authorizedAccountIds);
      setSessionCookie(req, res, pausedToken);
      res.json({ account: null, token: pausedToken });
      return;
    }

    if (typeof rawTarget !== 'string' || !authorizedAccountIds.includes(rawTarget)) {
      res.status(403).json({ error: 'Sessão não autorizada para essa conta.' });
      return;
    }

    const targetAccount = accountRegistry.get(rawTarget);
    if (!targetAccount) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }

    const nextToken = createSessionToken(targetAccount.accountId, authorizedAccountIds);
    setSessionCookie(req, res, nextToken, targetAccount);
    res.json({
      account: toPublicAccountProfile(targetAccount),
      token: nextToken,
    });
  });

  app.put('/api/account/sync', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(`account-sync:${getRequestClientIp(req)}`, 60, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um instante.' });
      return;
    }
    const { accountId, authorizedAccountIds, usedBearer } = extractSessionAccountId(req);
    if (!accountId) {
      res.status(401).json({ error: 'Sessão não autenticada.' });
      return;
    }
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }
    const account = accountRegistry.get(accountId);
    if (!account) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }

    const body = (req.body || {}) as {
      userCode?: unknown;
      nick?: unknown;
      avatar?: unknown;
      banner?: unknown;
      bio?: unknown;
      nameColor?: unknown;
      nameEffect?: unknown;
      appearOffline?: unknown;
      friendCodes?: unknown;
      unlockedBadges?: unknown;
      equippedBadges?: unknown;
      preferredTheme?: unknown;
      customThemes?: unknown;
      preferredLanguage?: unknown;
      appSettings?: unknown;
    };

    if (
      typeof body.userCode === 'string' &&
      sanitizeUserCode(body.userCode) !== account.userCode
    ) {
      res.status(409).json({ error: 'Conta ativa alterada no dispositivo.' });
      return;
    }

    if (typeof body.nick === 'string') {
      const candidateNick = sanitizeNick(body.nick);
      if (isNickTaken(candidateNick, account.userCode, account.accountId)) {
        res.status(409).json({
          error: 'Esse nome de usuário já está em uso. Escolha outro.',
        });
        return;
      }
      account.nick = candidateNick;
    }
    if (body.avatar === null || typeof body.avatar === 'string') {
      account.avatar = sanitizeAvatar(body.avatar);
    }
    if (body.banner === null || typeof body.banner === 'string') {
      account.banner = sanitizeBanner(body.banner);
    }
    if (body.bio === null || typeof body.bio === 'string') {
      account.bio = sanitizeBio(body.bio);
    }
    if (body.nameColor !== undefined) {
      account.nameColor = sanitizeClientNameColor(body.nameColor, account.isAppOwner, false);
      account.hasRedName = account.nameColor === '#f87171';
    }
    if (body.nameEffect !== undefined) {
      account.nameEffect = sanitizeClientNameEffect(body.nameEffect, false);
    }
    if (typeof body.appearOffline === 'boolean') {
      account.appearOffline = body.appearOffline;
    }
    if (Array.isArray(body.friendCodes)) {
      const seen = new Set<string>();
      const cleanedCodes: string[] = [];
      for (const raw of body.friendCodes.slice(0, 50)) {
        const code = sanitizeUserCode(String(raw || ''));
        if (code.length >= 4 && code !== account.userCode && !seen.has(code)) {
          seen.add(code);
          cleanedCodes.push(code);
        }
      }
      account.friendCodes = cleanedCodes;
    }

    if (body.unlockedBadges !== undefined || body.equippedBadges !== undefined) {
      const mergedBadges = resolveServerBadges(
        account.userCode,
        false,
        body.unlockedBadges,
        body.equippedBadges !== undefined ? body.equippedBadges : account.equippedBadges
      );
      account.unlockedBadges = mergedBadges.unlockedBadges;
      account.equippedBadges = mergedBadges.equippedBadges;
    }
    if (body.customThemes !== undefined) {
      account.customThemes = sanitizeCustomThemesList(body.customThemes);
    }
    if (body.preferredTheme !== undefined) {
      account.preferredTheme = sanitizePreferredTheme(
        body.preferredTheme,
        account.customThemes ?? []
      );
    }
    if (body.preferredLanguage !== undefined) {
      account.preferredLanguage = sanitizePreferredLanguage(body.preferredLanguage);
    }
    if (body.appSettings !== undefined) {
      account.appSettings = sanitizeAppSettingsPayload(body.appSettings);
    }

    account.updatedAt = Date.now();
    userRegistry.set(account.userCode, {
      userCode: account.userCode,
      nick: account.nick,
      avatar: account.avatar,
      banner: account.banner ?? null,
      bio: account.bio,
      isAppOwner: account.isAppOwner,
      canCreateThemes: Boolean(account.canCreateThemes) || Boolean(userRegistry.get(account.userCode)?.canCreateThemes),
      hasRedName: Boolean(account.hasRedName),
      nameColor: account.nameColor ?? null,
      nameEffect: account.nameEffect ?? null,
      nameTag: account.nameTag ?? null,
      unlockedBadges: account.unlockedBadges ?? [],
      equippedBadges: account.equippedBadges ?? [],
      lastSeen: Date.now(),
    });
    const onlinePeers = onlineByUserCode.get(account.userCode);
    if (onlinePeers) {
      for (const peer of onlinePeers) {
        if (peer.isQuickAccount) continue;
        peer.nick = account.nick;
        peer.avatar = account.avatar;
        peer.banner = account.banner ?? null;
        peer.bio = account.bio;
        peer.appearOffline = account.appearOffline;
        peer.canCreateThemes = resolveServerCanCreateThemes(account.userCode, false);
        peer.hasRedName = Boolean(account.hasRedName);
        peer.nameColor = account.nameColor ?? null;
        peer.nameEffect = account.nameEffect ?? null;
        peer.unlockedBadges = account.unlockedBadges ?? [];
        peer.equippedBadges = account.equippedBadges ?? [];
        if (peer.roomId && peer.participant) {
          const peerRoom = rooms.get(peer.roomId);
          if (peerRoom) {
            peer.participant = {
              ...peer.participant,
              nick: account.nick,
              avatar: account.avatar,
              banner: account.banner ?? null,
              bio: account.bio,
              canCreateThemes: peer.canCreateThemes,
              hasRedName: Boolean(account.hasRedName),
              nameColor: account.nameColor ?? null,
              nameEffect: account.nameEffect ?? null,
              unlockedBadges: peer.unlockedBadges,
              equippedBadges: peer.equippedBadges,
            };
            broadcastToRoom(peerRoom, {
              type: 'user:updated',
              payload: { participant: peer.participant },
            });
          }
        }
      }
    }
    notifyFriendsOfProfileUpdate(account.userCode);
    scheduleSaveUsersToDisk();
    if (body.avatar !== undefined || body.banner !== undefined) {
      writeAccountsImmediately();
    } else {
      scheduleSaveAccountsToDisk();
    }
    setSessionCookie(
      req,
      res,
      createSessionToken(account.accountId, authorizedAccountIds),
      account
    );

    res.json({ account: toPublicAccountProfile(account) });
  });

  app.post('/api/owner/claim', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(`owner-claim:${getRequestClientIp(req)}`, 10, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um minuto.' });
      return;
    }
    const { accountId, authorizedAccountIds, usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }

    const rawPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const requestedUserCode =
      typeof req.body?.userCode === 'string' ? sanitizeUserCode(req.body.userCode) : '';

    if (rawPasscode.length < 6 || rawPasscode.length > 128) {
      res.status(400).json({ error: 'Código de verificação inválido.' });
      return;
    }

    const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
    let verified = false;

    if (envPasscode) {
      if (safeEqualStrings(rawPasscode, envPasscode)) {
        verified = true;
      } else if (/^(GR|GH|HE)-?[A-Z0-9]+$/i.test(envPasscode)) {
        verified = safeEqualStrings(
          sanitizeUserCode(rawPasscode),
          sanitizeUserCode(envPasscode)
        );
      }
    } else {
      const normalizedClaim = /^(GR|GH|HE)-?[A-Z0-9]+$/i.test(rawPasscode)
        ? sanitizeUserCode(rawPasscode)
        : rawPasscode;
      const existingAuth = loadOwnerAuthFromDisk();
      if (existingAuth) {
        verified = verifyOwnerPasscodeHash(normalizedClaim, existingAuth.salt, existingAuth.hash);
      } else {
        const fresh = hashOwnerPasscode(normalizedClaim);
        const claimed = claimOwnerAuthOnDisk({
          salt: fresh.salt,
          hash: fresh.hash,
          claimedAt: Date.now(),
        });
        if (claimed) {
          verified = true;
        } else {
          const raceAuth = loadOwnerAuthFromDisk();
          verified = raceAuth
            ? verifyOwnerPasscodeHash(normalizedClaim, raceAuth.salt, raceAuth.hash)
            : false;
        }
      }
    }

    if (!verified) {
      res.status(403).json({ error: 'Código de verificação incorreto.' });
      return;
    }

    const sessionAccount = accountId ? accountRegistry.get(accountId) : undefined;
    const targetCode = sessionAccount?.userCode || requestedUserCode;
    if (!targetCode || targetCode.length < 4) {
      res.status(400).json({ error: 'Código de usuário inválido.' });
      return;
    }

    const linkedDiscordAcc = getDiscordAccountByUserCode(targetCode);
    if (linkedDiscordAcc && !authorizedAccountIds.includes(linkedDiscordAcc.accountId)) {
      res.status(403).json({ error: 'Entre com a conta Discord dona deste código primeiro.' });
      return;
    }

    if (sessionAccount) {
      sessionAccount.isAppOwner = true;
      sessionAccount.updatedAt = Date.now();
      writeAccountsImmediately();
      setSessionCookie(
        req,
        res,
        createSessionToken(sessionAccount.accountId, authorizedAccountIds),
        sessionAccount
      );
    }

    const existingUser = userRegistry.get(targetCode);
    userRegistry.set(targetCode, {
      userCode: targetCode,
      nick: sessionAccount?.nick || existingUser?.nick || 'Convidado',
      avatar: sessionAccount?.avatar ?? existingUser?.avatar ?? null,
      banner: sessionAccount?.banner ?? existingUser?.banner ?? null,
      bio: sessionAccount?.bio ?? existingUser?.bio ?? null,
      isAppOwner: true,
      hasRedName: Boolean(sessionAccount?.hasRedName ?? existingUser?.hasRedName),
      nameColor: sessionAccount?.nameColor ?? existingUser?.nameColor ?? null,
      nameEffect: sessionAccount?.nameEffect ?? existingUser?.nameEffect ?? null,
      nameTag: sessionAccount?.nameTag ?? existingUser?.nameTag ?? null,
      lastSeen: Date.now(),
    });
    scheduleSaveUsersToDisk();

    const onlineSet = onlineByUserCode.get(targetCode);
    if (onlineSet) {
      for (const c of onlineSet) {
        if (c.isQuickAccount) continue;
        c.isAppOwner = true;
        if (c.roomId && c.participant) {
          const room = rooms.get(c.roomId);
          if (room) {
            c.participant = { ...c.participant, isAppOwner: true };
            broadcastToRoom(room, {
              type: 'user:updated',
              payload: { participant: c.participant },
            });
            forwardPendingRequestsToHost(room, c);
          }
        }
      }
    }

    setOwnerCookie(req, res, targetCode);
    res.json({ ok: true, isAppOwner: true });
  });

  app.post('/api/account/logout', (req, res) => {
    const { accountId, authorizedAccountIds, usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }
    const removeId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
    if (removeId && authorizedAccountIds.length > 0) {
      const remaining = authorizedAccountIds.filter((id) => id !== removeId);
      if (remaining.length === 0) {
        clearSessionCookie(req, res);
      } else {
        const nextActive = accountId && accountId !== removeId ? accountId : '';
        const nextToken = createSessionToken(nextActive, remaining);
        const nextAcc = nextActive ? accountRegistry.get(nextActive) : undefined;
        setSessionCookie(req, res, nextToken, nextAcc);
      }
      res.json({ ok: true });
      return;
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.delete('/api/account', (req, res) => {
    const { accountId, authorizedAccountIds, usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }
    const requestedId =
      typeof req.body?.accountId === 'string' && req.body.accountId.trim()
        ? req.body.accountId.trim()
        : accountId;
    if (
      !requestedId ||
      (requestedId !== accountId && !authorizedAccountIds.includes(requestedId))
    ) {
      res.status(401).json({ error: 'Sessão não autenticada.' });
      return;
    }
    const account = accountRegistry.get(requestedId);
    if (account) {
      if (account.providers.discord?.id) {
        providerKeyToAccountId.delete(`discord:${account.providers.discord.id}`);
      }
      userRegistry.delete(account.userCode);
      const activeClients = onlineByUserCode.get(account.userCode);
      if (activeClients) {
        for (const c of activeClients) {
          c.nick = 'Convidado';
          if (c.participant) {
            c.participant = { ...c.participant, nick: 'Convidado' };
          }
        }
      }
      for (const [reqId, reqEntry] of Array.from(pendingFriendRequests.entries())) {
        if (
          reqEntry.fromUserCode === account.userCode ||
          reqEntry.toUserCode === account.userCode
        ) {
          pendingFriendRequests.delete(reqId);
        }
      }
      accountRegistry.delete(requestedId);
      writeAccountsImmediately();
      scheduleSaveUsersToDisk();
    }
    const remaining = authorizedAccountIds.filter((id) => id !== requestedId);
    if (remaining.length === 0) {
      clearSessionCookie(req, res);
    } else {
      const nextActive = accountId && accountId !== requestedId ? accountId : '';
      const nextToken = createSessionToken(nextActive, remaining);
      const nextAcc = nextActive ? accountRegistry.get(nextActive) : undefined;
      setSessionCookie(req, res, nextToken, nextAcc);
    }
    res.json({ ok: true });
  });

  app.get('/api/profile/check-nick', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(`check-nick:${getRequestClientIp(req)}`, 80, 60_000)) {
      res.status(429).json({ available: false, error: 'Muitas verificações. Aguarde um instante.' });
      return;
    }
    const rawNick = typeof req.query.nick === 'string' ? req.query.nick : '';
    const rawUserCode =
      typeof req.query.userCode === 'string' ? sanitizeUserCode(req.query.userCode) : '';
    const { accountId } = extractSessionAccountId(req);
    const account = accountId ? accountRegistry.get(accountId) : undefined;
    const effectiveUserCode = account?.userCode || (rawUserCode.length >= 4 ? rawUserCode : null);
    const candidateNick = sanitizeNick(rawNick);
    const taken = isNickTaken(candidateNick, effectiveUserCode, account?.accountId ?? null);
    res.json({
      available: !taken,
      nick: candidateNick,
      error: taken ? 'Esse nome de usuário já está em uso. Escolha outro.' : undefined,
    });
  });

  app.post('/api/reports', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(`reports-post:${getRequestClientIp(req)}`, 6, 10 * 60_000)) {
      res.status(429).json({ error: 'Muitos relatos enviados seguidos. Tente novamente em alguns minutos.' });
      return;
    }
    const { usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawCat = typeof body.category === 'string' ? body.category.trim().toLowerCase() : '';
    const category: ReportCategory = rawCat === 'melhoria' ? 'melhoria' : 'bug';
    const title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 1000) : '';

    if (title.length < 3 || description.length < 5) {
      res.status(400).json({ error: 'Preencha um resumo curto e a descrição do problema ou sugestão.' });
      return;
    }

    const rawTheme = typeof body.theme === 'string' ? body.theme.trim() : 'dark';
    const theme = (ALL_APP_THEMES as readonly string[]).includes(rawTheme)
      ? (rawTheme as BugReportItem['theme'])
      : 'dark';
    const authorNick =
      typeof body.authorNick === 'string' ? sanitizeNick(body.authorNick) : 'Convidado';
    const authorUserCode =
      typeof body.authorUserCode === 'string' && sanitizeUserCode(body.authorUserCode).length >= 4
        ? sanitizeUserCode(body.authorUserCode)
        : 'GR-0000';
    const roomId =
      typeof body.roomId === 'string' && body.roomId.trim().length >= 2
        ? sanitizeRoomId(body.roomId)
        : null;

    const item: BugReportItem = {
      id: randomUUID(),
      category,
      title,
      description,
      authorNick,
      authorUserCode,
      theme,
      roomId,
      createdAt: Date.now(),
    };

    reportsList.unshift(item);
    if (reportsList.length > MAX_REPORTS_STORED) {
      reportsList.length = MAX_REPORTS_STORED;
    }
    writeReportsImmediately();

    res.status(201).json({ ok: true, reportId: item.id });
  });

  const RECENT_APP_UPDATES: InboxUpdateItem[] = [
    {
      id: 'upd-brb-names-automic',
      title: 'Modo "Já volto", Microfone automático e Nomes Degradê / Arco-íris',
      description:
        'Agora você entra na call com microfone ativo (botão vermelho quando desligado), pode pausar a tela no modo "Já volto" por até 2 min para dados pessoais, limpar a Caixa de entrada e usar novos estilos Arco-íris e Degradê no nome.',
      createdAt: 1765600000000,
      tag: 'Novo',
    },
    {
      id: 'upd-mic-200-inbox-settings',
      title: 'Microfone até 200%, Caixa de entrada e Configurações completas',
      description:
        'Agora você pode aumentar o microfone e a voz dos amigos até 200%, testar seu microfone ao vivo, ajustar bitrate/FPS manuais e receber respostas do dono na Caixa de entrada.',
      createdAt: 1765540000000,
      tag: 'Novo',
    },
    {
      id: 'upd-screen-echo-guard',
      title: 'Proteção anti-eco no áudio da tela compartilhada',
      description:
        'Quem está na call não ouve mais a própria voz voltando quando alguém compartilha a tela ou jogo com som.',
      createdAt: 1765480000000,
      tag: 'Áudio',
    },
    {
      id: 'upd-adm-autoupdate',
      title: 'Selo ADM para o dono e atualização automática no App PC',
      description:
        'O App de PC (.exe) agora atualiza sozinho com todas as novidades do site, e o dono exibe a tag ADM ao lado do nome.',
      createdAt: 1765420000000,
      tag: 'App PC',
    },
  ];

  app.get('/api/reports/inbox', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { accountId } = extractSessionAccountId(req);
    const sessionCode = accountId ? accountRegistry.get(accountId)?.userCode ?? null : null;
    const rawQueryCode = typeof req.query.userCode === 'string' ? req.query.userCode : '';
    const queryCode = rawQueryCode.trim().length >= 4 ? sanitizeUserCode(rawQueryCode) : null;
    const callerCode = sessionCode || queryCode;

    const items = reportsList
      .filter((item) => {
        const isMine = Boolean(callerCode && item.authorUserCode === callerCode);
        const hasReply = Boolean(item.ownerReply && item.ownerReply.trim());
        const isPublic = item.isPublicReply !== false;
        return isMine || (hasReply && isPublic);
      })
      .map((item) => ({
        id: item.id,
        category: item.category,
        title: item.title,
        description: item.description,
        authorNick: item.authorNick,
        isMine: Boolean(callerCode && item.authorUserCode === callerCode),
        createdAt: item.createdAt,
        ownerReply: item.ownerReply ?? null,
        ownerReplyAt: item.ownerReplyAt ?? null,
        ownerReplyNick: item.ownerReplyNick ?? null,
        isPublicReply: item.isPublicReply !== false,
      }))
      .sort(
        (a, b) =>
          Math.max(b.ownerReplyAt ?? 0, b.createdAt) -
          Math.max(a.ownerReplyAt ?? 0, a.createdAt)
      )
      .slice(0, 50);

    let latestActivityAt = RECENT_APP_UPDATES.reduce(
      (max, u) => Math.max(max, u.createdAt),
      0
    );
    for (const item of items) {
      latestActivityAt = Math.max(
        latestActivityAt,
        item.ownerReplyAt ?? 0,
        item.isMine ? item.createdAt : 0
      );
    }

    res.json({
      items,
      updates: RECENT_APP_UPDATES,
      latestActivityAt,
    });
  });

  app.get('/api/reports', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isRequestFromVerifiedOwner(req)) {
      res.status(403).json({ error: 'Acesso restrito: entre com a conta verificada de dono.' });
      return;
    }
    res.json({ reports: reportsList });
  });

  app.post('/api/reports/:id/reply', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { accountId, usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }
    if (!isRequestFromVerifiedOwner(req)) {
      res.status(403).json({ error: 'Acesso restrito: entre com a conta verificada de dono.' });
      return;
    }

    const reportId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const target = reportsList.find((r) => r.id === reportId);
    if (!target) {
      res.status(404).json({ error: 'Relato ou sugestão não encontrado.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawReply = typeof body.reply === 'string' ? body.reply.trim().slice(0, 800) : '';
    if (!rawReply) {
      res.status(400).json({ error: 'Escreva uma resposta antes de enviar.' });
      return;
    }

    const ownerAccount = accountId ? accountRegistry.get(accountId) : undefined;
    const ownerReplyNick =
      ownerAccount?.nick ||
      (typeof body.ownerNick === 'string' && body.ownerNick.trim()
        ? sanitizeNick(body.ownerNick)
        : 'Dono do app');

    target.ownerReply = rawReply;
    target.ownerReplyAt = Date.now();
    target.ownerReplyNick = ownerReplyNick;
    target.isPublicReply = body.isPublicReply !== false;
    writeReportsImmediately();

    res.json({ ok: true, report: target });
  });

  app.delete('/api/reports/:id', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }
    if (!isRequestFromVerifiedOwner(req)) {
      res.status(403).json({ error: 'Acesso restrito: entre com a conta verificada de dono.' });
      return;
    }
    const reportId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const idx = reportsList.findIndex((r) => r.id === reportId);
    if (idx === -1) {
      res.status(404).json({ error: 'Relato não encontrado.' });
      return;
    }
    reportsList.splice(idx, 1);
    writeReportsImmediately();
    res.json({ ok: true });
  });

  app.get('/api/owner/beta-themes', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isRequestFromVerifiedOwner(req)) {
      res.status(403).json({ error: 'Acesso restrito: entre com a conta verificada de desenvolvedor.' });
      return;
    }
    const byCode = new Map<
      string,
      { userCode: string; nick: string; avatar: string | null; isAppOwner: boolean; canCreateThemes: boolean }
    >();
    for (const acc of accountRegistry.values()) {
      if (!acc.canCreateThemes || acc.isAppOwner) continue;
      byCode.set(acc.userCode, {
        userCode: acc.userCode,
        nick: acc.nick,
        avatar: sanitizeAvatar(acc.avatar) ?? sanitizeAvatar(acc.providers.discord?.avatarUrl),
        isAppOwner: Boolean(acc.isAppOwner),
        canCreateThemes: true,
      });
    }
    for (const rec of userRegistry.values()) {
      if (!rec.canCreateThemes || rec.isAppOwner) continue;
      if (!byCode.has(rec.userCode)) {
        byCode.set(rec.userCode, {
          userCode: rec.userCode,
          nick: rec.nick,
          avatar: sanitizeAvatar(rec.avatar),
          isAppOwner: Boolean(rec.isAppOwner),
          canCreateThemes: true,
        });
      }
    }
    res.json({ users: Array.from(byCode.values()) });
  });

  app.post('/api/owner/beta-themes', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(`owner-beta-themes:${getRequestClientIp(req)}`, 40, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um instante.' });
      return;
    }
    const { usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }
    if (!isRequestFromVerifiedOwner(req)) {
      res.status(403).json({ error: 'Acesso restrito: entre com a conta verificada de desenvolvedor.' });
      return;
    }
    const body = (req.body || {}) as { targetUserCode?: unknown; enabled?: unknown };
    const targetCode = sanitizeUserCode(String(body.targetUserCode || ''));
    if (targetCode.length < 4) {
      res.status(400).json({ error: 'Informe um código de usuário válido (ex: GR-1234).' });
      return;
    }
    if (resolveServerOwnerFlag(targetCode, false)) {
      res.json({
        ok: true,
        userCode: targetCode,
        nick: userRegistry.get(targetCode)?.nick || targetCode,
        canCreateThemes: true,
      });
      return;
    }
    const nextEnabled = Boolean(body.enabled);

    let updatedNick = userRegistry.get(targetCode)?.nick || targetCode;
    let updatedAccounts = false;
    for (const acc of accountRegistry.values()) {
      if (acc.userCode === targetCode) {
        acc.canCreateThemes = nextEnabled;
        acc.updatedAt = Date.now();
        updatedNick = acc.nick;
        updatedAccounts = true;
      }
    }
    if (updatedAccounts) {
      writeAccountsImmediately();
    }

    const existingStored = userRegistry.get(targetCode);
    if (existingStored) {
      existingStored.canCreateThemes = nextEnabled;
      existingStored.lastSeen = Date.now();
      updatedNick = existingStored.nick || updatedNick;
    } else if (nextEnabled) {
      userRegistry.set(targetCode, {
        userCode: targetCode,
        nick: updatedNick,
        avatar: null,
        banner: null,
        bio: null,
        isAppOwner: false,
        canCreateThemes: true,
        hasRedName: false,
        nameColor: null,
        nameEffect: null,
        nameTag: null,
        lastSeen: Date.now(),
      });
    }
    scheduleSaveUsersToDisk();

    const onlinePeers = onlineByUserCode.get(targetCode);
    if (onlinePeers) {
      for (const peer of onlinePeers) {
        if (peer.isQuickAccount) continue;
        peer.canCreateThemes = nextEnabled;
        updatedNick = peer.nick || updatedNick;
        sendJson(peer.ws, {
          type: 'user:beta-access',
          payload: { canCreateThemes: nextEnabled },
        });
        if (peer.roomId && peer.participant) {
          const peerRoom = rooms.get(peer.roomId);
          if (peerRoom) {
            peer.participant = {
              ...peer.participant,
              canCreateThemes: nextEnabled,
            };
            broadcastToRoom(peerRoom, {
              type: 'user:updated',
              payload: { participant: peer.participant },
            });
          }
        }
      }
    }

    res.json({
      ok: true,
      userCode: targetCode,
      nick: updatedNick,
      canCreateThemes: nextEnabled,
    });
  });

  app.get('/api/rooms/public', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ rooms: buildPublicRoomsList() });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const roomId = sanitizeRoomId(req.params.roomId || '');
    const room = rooms.get(roomId);
    if (!room) {
      res.json({
        roomId,
        participantCount: 0,
        activeSharers: 0,
        maxParticipants: null,
        isPublic: false,
        title: null,
      });
      return;
    }
    let activeSharers = 0;
    for (const c of room.clients.values()) {
      if (c.participant?.isSharingScreen) activeSharers += 1;
    }
    res.json({
      roomId,
      participantCount: room.clients.size,
      activeSharers,
      maxParticipants: room.maxParticipants,
      isPublic: room.isPublic,
      title: room.title,
    });
  });

  app.get('/api/desktop/package.tar.gz', (req, res) => {
    const desktopDir = path.resolve(process.cwd(), 'desktop');
    if (!fs.existsSync(desktopDir)) {
      res.status(404).json({ error: 'Arquivos do aplicativo desktop não encontrados.' });
      return;
    }
    const targetUrl = resolveSafeDesktopBaseUrl(req);
    const desktopFiles = [
      'package.json',
      'main.cjs',
      'preload.cjs',
      'pickerPreload.cjs',
      'picker.html',
      'offline.html',
      'icon.png',
      'icon.ico',
    ];
    const entries: Array<{ name: string; content: Buffer; mode?: number }> = [];
    for (const fileName of desktopFiles) {
      const fullPath = path.join(desktopDir, fileName);
      if (!fs.existsSync(fullPath)) continue;
      let content = fs.readFileSync(fullPath);
      if (fileName === 'main.cjs' || fileName === 'offline.html') {
        content = Buffer.from(
          content.toString('utf8').replace(/https:\/\/gang-rec\.onrender\.com/g, targetUrl),
          'utf8'
        );
      }
      entries.push({
        name: `gang-rec-desktop/${fileName}`,
        content,
        mode: 0o644,
      });
    }

    const readmeTxt = [
      'gang rec - Aplicativo Desktop Oficial para Windows',
      '====================================================',
      '',
      `Servidor configurado: ${targetUrl}`,
      '',
      'Como gerar os arquivos .exe (Instalador + Portatil):',
      '1. Extraia esta pasta no seu Windows.',
      '2. Tenha o Node.js instalado (https://nodejs.org).',
      '3. Execute no terminal dentro da pasta: npm install && npm run dist',
      '4. Os arquivos gang-rec-Instalador-1.0.0.exe e gang-rec-Portatil-1.0.0.exe serao criados na pasta release\\.',
      '',
    ].join('\r\n');

    entries.push({
      name: 'gang-rec-desktop/LEIA-ME.txt',
      content: Buffer.from(readmeTxt, 'utf8'),
      mode: 0o644,
    });

    const archive = buildTarGzBuffer(entries);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', 'attachment; filename="gang-rec-desktop-windows.tar.gz"');
    res.send(archive);
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({
      error: 'Rota da API não encontrada.',
      statusCode: 404,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    verifyClient: (info, done) => {
      const origin = info.req.headers.origin;
      if (origin && !isTrustedOriginUrl(info.req, origin)) {
        done(false, 403, 'Untrusted origin');
        return;
      }
      done(true);
    },
  });

  wss.on('connection', (ws, req) => {
    const tagged = ws as WebSocket & { _isAliveFlag?: boolean };
    tagged._isAliveFlag = true;
    ws.on('pong', () => {
      tagged._isAliveFlag = true;
    });

    const initialAuthorized = new Set<string>();
    const cookieMap = parseCookies(req.headers.cookie);
    const cookieToken = cookieMap[SESSION_COOKIE_NAME];
    if (cookieToken) {
      const resolved = extractAuthorizedIdsFromToken(cookieToken, req.headers.cookie);
      if (resolved) {
        for (const id of resolved.authorizedAccountIds) {
          initialAuthorized.add(id);
        }
      }
    }

    const client: ConnectedClient = {
      id: randomUUID(),
      ws,
      userCode: null,
      nick: 'Convidado',
      avatar: null,
      banner: null,
      bio: null,
      appearOffline: false,
      isAppOwner: false,
      canCreateThemes: false,
      hasRedName: false,
      nameColor: null,
      nameEffect: null,
      nameTag: null,
      hasDiscord: false,
      unlockedBadges: [],
      equippedBadges: [],
      isQuickAccount: false,
      currentGame: null,
      roomId: null,
      pendingRoomId: null,
      participant: null,
      authorizedAccountIds: initialAuthorized,
      friendCodes: new Set<string>(),
    };
    allConnectedClients.add(client);
    sendJson(ws, {
      type: 'rooms:public-list',
      payload: { rooms: buildPublicRoomsList() },
    });

    ws.on('message', (rawData) => {
      let parsed: ClientToServerMessage;
      try {
        parsed = JSON.parse(rawData.toString()) as ClientToServerMessage;
      } catch {
        sendJson(ws, { type: 'error', payload: { message: 'Mensagem inválida.' } });
        return;
      }

      if (parsed.type === 'user:register') {
        ingestClientAuthToken(client, (parsed.payload as { authToken?: unknown }).authToken);
        const userCode = sanitizeUserCode(parsed.payload.userCode || '');
        const isQuick = Boolean(parsed.payload.isQuickAccount);
        if (userCode.length < 4) return;
        if (!isQuick && !isClientAuthorizedForUserCode(client, userCode)) {
          sendJson(ws, {
            type: 'profile:error',
            payload: {
              message: 'Esta conta é protegida por login Discord. Entre com o Discord dono deste código.',
            },
          });
          return;
        }
        if (client.isQuickAccount && !isQuick && client.userCode) {
          userRegistry.delete(client.userCode);
        }
        client.isQuickAccount = isQuick;
        const nick = isQuick ? QUICK_ACCOUNT_NICK : sanitizeNick(parsed.payload.nick || '');
        const incomingAvatar = isQuick ? QUICK_ACCOUNT_AVATAR : sanitizeAvatar(parsed.payload.avatar);
        const avatar = isQuick
          ? QUICK_ACCOUNT_AVATAR
          : incomingAvatar ?? resolveExistingSavedAvatar(userCode, false);
        const banner = resolveServerBanner(userCode, isQuick, parsed.payload.banner);
        const bio = isQuick ? null : sanitizeBio(parsed.payload.bio);
        const appearOffline = Boolean(parsed.payload.appearOffline);
        const isAppOwner = resolveServerOwnerFlag(userCode, isQuick);
        const canCreateThemes = resolveServerCanCreateThemes(userCode, isQuick);
        const serverNameColor = resolveServerNameColor(userCode, isQuick);
        const rawClientNameColor = (parsed.payload as { nameColor?: unknown }).nameColor;
        const sanitizedClientNameColor =
          rawClientNameColor !== undefined
            ? sanitizeClientNameColor(rawClientNameColor, isAppOwner, isQuick)
            : undefined;
        const preserveOwnerAssignedCustomColor =
          !isQuick &&
          !isAppOwner &&
          serverNameColor !== null &&
          !PUBLIC_NAME_COLORS.has(serverNameColor) &&
          !sanitizedClientNameColor;
        const nameColor = isQuick
          ? null
          : preserveOwnerAssignedCustomColor
            ? serverNameColor
            : sanitizedClientNameColor !== undefined
              ? sanitizedClientNameColor
              : serverNameColor;
        const hasRedName = !isQuick && (nameColor === '#f87171' || resolveServerRedNameFlag(userCode, isQuick));
        const rawClientNameEffect = (parsed.payload as { nameEffect?: unknown }).nameEffect;
        const nameEffect = isQuick
          ? null
          : rawClientNameEffect !== undefined
            ? sanitizeClientNameEffect(rawClientNameEffect, isQuick)
            : resolveServerNameEffect(userCode, isQuick);
        const nameTag = resolveServerNameTag(userCode, isQuick);
        const hasDiscord = resolveServerDiscordFlag(userCode, isQuick);
        const resolvedBadges = resolveServerBadges(
          userCode,
          isQuick,
          (parsed.payload as { unlockedBadges?: unknown }).unlockedBadges,
          (parsed.payload as { equippedBadges?: unknown }).equippedBadges
        );
        const currentGame = sanitizeGame(parsed.payload.currentGame);

        const existingSavedNick = userRegistry.get(userCode)?.nick;
        const fallbackNick =
          existingSavedNick && !isNickTaken(existingSavedNick, userCode, null, client.id, isQuick)
            ? existingSavedNick
            : 'Convidado';
        const nickConflict = isNickTaken(nick, userCode, null, client.id, isQuick);
        const resolvedNick = nickConflict ? fallbackNick : nick;

        registerClientCode(
          client,
          userCode,
          resolvedNick,
          avatar,
          banner,
          bio,
          appearOffline,
          isAppOwner,
          canCreateThemes,
          hasRedName,
          nameColor,
          nameEffect,
          nameTag,
          hasDiscord,
          currentGame,
          resolvedBadges.unlockedBadges,
          resolvedBadges.equippedBadges
        );
        if (!isQuick) {
          notifyFriendsOfProfileUpdate(client.userCode);
        }
        sendJson(ws, {
          type: 'user:registered',
          payload: {
            userCode: client.userCode || userCode,
            nameColor: client.nameColor,
            nameEffect: client.nameEffect,
            canCreateThemes: client.canCreateThemes,
            unlockedBadges: client.unlockedBadges,
            equippedBadges: client.equippedBadges,
          },
        });
        if (isQuick) {
          sendJson(ws, {
            type: 'rooms:public-list',
            payload: { rooms: [] },
          });
        }
        if (nickConflict && normalizeNickKey(nick) !== 'convidado') {
          sendJson(ws, {
            type: 'profile:error',
            payload: {
              message: `O nome "${nick}" já está em uso. Escolha outro nick.`,
              rejectedNick: nick,
            },
          });
        }
        return;
      }

      if (parsed.type === 'user:delete-local') {
        const targetCode = sanitizeUserCode(parsed.payload.userCode || '');
        if (!targetCode || targetCode !== client.userCode) return;
        if (getDiscordAccountByUserCode(targetCode)) return;
        const activePeers = onlineByUserCode.get(targetCode);
        if (activePeers && activePeers.size > 1) return;
        userRegistry.delete(targetCode);
        client.nick = 'Convidado';
        client.banner = null;
        client.isAppOwner = false;
        client.canCreateThemes = false;
        client.hasRedName = false;
        client.nameColor = null;
        client.nameEffect = null;
        client.nameTag = null;
        client.hasDiscord = false;
        client.unlockedBadges = [];
        client.equippedBadges = [];
        if (client.participant) {
          client.participant = {
            ...client.participant,
            nick: 'Convidado',
            banner: null,
            isAppOwner: false,
            canCreateThemes: false,
            hasRedName: false,
            nameColor: null,
            nameEffect: null,
            nameTag: null,
            hasDiscord: false,
            unlockedBadges: [],
            equippedBadges: [],
          };
        }
        scheduleSaveUsersToDisk();
        return;
      }

      if (parsed.type === 'presence:visibility') {
        client.appearOffline = Boolean(parsed.payload.appearOffline);
        return;
      }

      if (parsed.type === 'presence:game') {
        const nextGame = sanitizeGame(parsed.payload.currentGame);
        client.currentGame = nextGame;
        if (client.roomId && client.participant) {
          const room = rooms.get(client.roomId);
          if (room) {
            client.participant = {
              ...client.participant,
              currentGame: nextGame,
            };
            broadcastToRoom(room, {
              type: 'user:updated',
              payload: { participant: client.participant },
            });
          }
        }
        return;
      }

      if (parsed.type === 'friend:request') {
        if (client.isQuickAccount) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Conta rápida (gang ghost) não pode adicionar amigos.' },
          });
          return;
        }
        if (!client.userCode || client.userCode.length < 4) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Conecte ou salve seu perfil antes de adicionar amigos.' },
          });
          return;
        }
        const targetCode = sanitizeUserCode(parsed.payload.friendCode || '');
        if (targetCode.length < 4) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Digite um código de amigo válido.' },
          });
          return;
        }
        if (targetCode === client.userCode) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Você não pode adicionar seu próprio código.' },
          });
          return;
        }

        const profile = buildFriendProfile(targetCode);
        if (!profile) {
          sendJson(ws, {
            type: 'friend:error',
            payload: {
              message: `Código ${targetCode} não encontrado. Peça para seu amigo abrir o gang rec primeiro.`,
            },
          });
          return;
        }

        // If the target already sent us a pending friend request, accept both sides mutually right away
        let reverseReq: PendingFriendRequestRecord | null = null;
        for (const r of pendingFriendRequests.values()) {
          if (r.fromUserCode === targetCode && r.toUserCode === client.userCode) {
            reverseReq = r;
            break;
          }
        }
        if (reverseReq) {
          pendingFriendRequests.delete(reverseReq.id);
          client.friendCodes.add(targetCode);
          sendJson(ws, {
            type: 'friend:added',
            payload: { friend: profile },
          });

          const selfProfile = buildFriendProfile(client.userCode);
          if (selfProfile) {
            const targetSockets = onlineByUserCode.get(targetCode);
            if (targetSockets && targetSockets.size > 0) {
              for (const t of targetSockets) {
                t.friendCodes.add(client.userCode);
                sendJson(t.ws, {
                  type: 'friend:added',
                  payload: { friend: selfProfile },
                });
              }
            } else {
              const q = queuedAddedFriends.get(targetCode) ?? [];
              q.push(selfProfile);
              queuedAddedFriends.set(targetCode, q);
            }
          }
          return;
        }

        // Prevent duplicate pending request from same sender to same target
        let existingReq: PendingFriendRequestRecord | null = null;
        for (const r of pendingFriendRequests.values()) {
          if (r.fromUserCode === client.userCode && r.toUserCode === targetCode) {
            existingReq = r;
            break;
          }
        }

        const reqRecord: PendingFriendRequestRecord = existingReq ?? {
          id: randomUUID(),
          fromUserCode: client.userCode,
          fromNick: client.nick,
          fromAvatar: client.avatar,
          fromBanner: client.banner,
          fromIsAppOwner: client.isAppOwner,
          fromHasRedName: client.hasRedName,
          fromNameColor: client.nameColor,
          fromNameEffect: client.nameEffect,
          fromNameTag: client.nameTag,
          fromHasDiscord: client.hasDiscord,
          fromEquippedBadges: client.equippedBadges,
          toUserCode: targetCode,
          createdAt: Date.now(),
        };
        pendingFriendRequests.set(reqRecord.id, reqRecord);

        const targets = onlineByUserCode.get(targetCode);
        if (targets && targets.size > 0) {
          for (const t of targets) {
            sendJson(t.ws, {
              type: 'friend:request-received',
              payload: {
                request: {
                  id: reqRecord.id,
                  fromUserCode: reqRecord.fromUserCode,
                  fromNick: reqRecord.fromNick,
                  fromAvatar: reqRecord.fromAvatar,
                  fromBanner: reqRecord.fromBanner ?? null,
                  fromIsAppOwner: reqRecord.fromIsAppOwner,
                  fromHasRedName: Boolean(reqRecord.fromHasRedName),
                  fromNameColor: reqRecord.fromNameColor ?? null,
                  fromNameEffect: reqRecord.fromNameEffect ?? null,
                  fromNameTag: reqRecord.fromNameTag ?? null,
                  fromHasDiscord: Boolean(reqRecord.fromHasDiscord),
                  fromEquippedBadges: normalizeEquippedBadges(
                    reqRecord.fromEquippedBadges,
                    reqRecord.fromEquippedBadges
                  ),
                  createdAt: reqRecord.createdAt,
                },
              },
            });
          }
        }

        sendJson(ws, {
          type: 'friend:request-sent',
          payload: {
            friendCode: targetCode,
            friendNick: profile.nick,
          },
        });
        return;
      }

      if (parsed.type === 'friend:respond') {
        if (client.isQuickAccount) return;
        const req = pendingFriendRequests.get(parsed.payload.requestId);
        if (!req || req.toUserCode !== client.userCode) {
          return;
        }
        pendingFriendRequests.delete(req.id);

        if (!parsed.payload.accept) {
          return;
        }

        const senderProfile = buildFriendProfile(req.fromUserCode);
        const receiverProfile = buildFriendProfile(req.toUserCode);

        if (senderProfile) {
          client.friendCodes.add(senderProfile.userCode);
          sendJson(ws, {
            type: 'friend:added',
            payload: { friend: senderProfile },
          });
        }

        if (receiverProfile) {
          const senderSockets = onlineByUserCode.get(req.fromUserCode);
          if (senderSockets && senderSockets.size > 0) {
            for (const s of senderSockets) {
              s.friendCodes.add(receiverProfile.userCode);
              sendJson(s.ws, {
                type: 'friend:added',
                payload: { friend: receiverProfile },
              });
            }
          } else {
            const q = queuedAddedFriends.get(req.fromUserCode) ?? [];
            q.push(receiverProfile);
            queuedAddedFriends.set(req.fromUserCode, q);
          }
        }
        return;
      }

      if (parsed.type === 'friends:sync') {
        if (client.isQuickAccount) {
          client.friendCodes.clear();
          sendJson(ws, {
            type: 'friends:status',
            payload: { friends: [] },
          });
          return;
        }
        const codes = Array.isArray(parsed.payload.friendCodes)
          ? parsed.payload.friendCodes.slice(0, 50)
          : [];
        const friends: FriendProfile[] = [];
        const syncedSet = new Set<string>();
        for (const rawCode of codes) {
          const code = sanitizeUserCode(String(rawCode || ''));
          if (!code) continue;
          syncedSet.add(code);
          const profile = buildFriendProfile(code);
          if (profile) {
            friends.push(profile);
          } else {
            friends.push({
              userCode: code,
              nick: code,
              avatar: null,
              isAppOwner: false,
              online: false,
              currentRoomId: null,
              currentGame: null,
              isSharingScreen: false,
              profileKnown: false,
            });
          }
        }
        client.friendCodes = syncedSet;
        sendJson(ws, {
          type: 'friends:status',
          payload: { friends },
        });
        return;
      }

      if (parsed.type === 'friend:invite') {
        if (client.isQuickAccount) return;
        const targetCode = sanitizeUserCode(parsed.payload.friendCode || '');
        const targetRoomId = sanitizeRoomId(parsed.payload.roomId || '');
        if (!client.roomId || client.roomId !== targetRoomId) {
          return;
        }
        const room = rooms.get(targetRoomId);
        if (!room || !room.clients.has(client.id)) {
          return;
        }
        if (targetCode.length >= 4) {
          room.invitedUserCodes.add(targetCode);
        }

        const targets = onlineByUserCode.get(targetCode);
        if (!targets || targets.size === 0) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Esse amigo está offline no momento.' },
          });
          return;
        }

        let targetNick = targetCode;
        for (const t of targets) {
          targetNick = t.nick;
          sendJson(t.ws, {
            type: 'friend:invite-received',
            payload: {
              invite: {
                id: randomUUID(),
                roomId: targetRoomId,
                fromUserCode: client.userCode || '',
                fromNick: client.nick,
                fromAvatar: client.avatar,
                createdAt: Date.now(),
              },
            },
          });
        }

        sendJson(ws, {
          type: 'friend:invite-sent',
          payload: {
            friendCode: targetCode,
            friendNick: targetNick,
          },
        });
        return;
      }

      if (parsed.type === 'friend:request-screen') {
        const targetCode = sanitizeUserCode(parsed.payload.friendCode || '');
        if (!targetCode) return;

        const senderKey = client.userCode || client.id;
        if (!checkRateLimit(`screen-req:${senderKey}`, 6, 30_000)) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Muitos pedidos de tela seguidos. Aguarde um pouco antes de pedir novamente.' },
          });
          return;
        }

        const now = Date.now();
        if (screenRequestCooldowns.size > 2000) {
          for (const [k, exp] of screenRequestCooldowns.entries()) {
            if (exp <= now) screenRequestCooldowns.delete(k);
          }
        }
        const pairKey = `${senderKey}->${targetCode}`;
        const cooldownUntil = screenRequestCooldowns.get(pairKey) ?? 0;
        if (cooldownUntil > now) {
          const remainingSec = Math.max(1, Math.ceil((cooldownUntil - now) / 1000));
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: `Aguarde ${remainingSec}s para pedir a tela desse usuário novamente.` },
          });
          return;
        }

        let inSameRoom = false;
        const targets = new Set<ConnectedClient>();
        if (client.roomId) {
          const currentRoom = rooms.get(client.roomId);
          if (currentRoom) {
            for (const c of currentRoom.clients.values()) {
              if (c.userCode === targetCode) {
                targets.add(c);
                inSameRoom = true;
              }
            }
          }
        }
        if (!inSameRoom && !client.friendCodes.has(targetCode)) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Adicione esse usuário como amigo ou entre na mesma call para pedir a tela.' },
          });
          return;
        }
        const byCode = onlineByUserCode.get(targetCode);
        if (byCode && (inSameRoom || client.friendCodes.has(targetCode))) {
          for (const t of byCode) targets.add(t);
        }

        if (targets.size === 0) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Esse amigo está offline no momento.' },
          });
          return;
        }

        if (Array.from(targets).some((t) => Boolean(t.participant?.isSharingScreen))) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Esse usuário já está compartilhando a tela no momento.' },
          });
          return;
        }

        screenRequestCooldowns.set(pairKey, now + SCREEN_REQUEST_COOLDOWN_MS);

        let targetNick = targetCode;
        const reqRoomId = parsed.payload.roomId
          ? sanitizeRoomId(parsed.payload.roomId)
          : client.roomId;

        for (const t of targets) {
          targetNick = t.nick;
          sendJson(t.ws, {
            type: 'friend:screen-requested',
            payload: {
              request: {
                id: randomUUID(),
                fromUserCode: client.userCode || '',
                fromNick: client.nick,
                fromAvatar: client.avatar,
                fromIsAppOwner: client.isAppOwner,
                fromHasRedName: client.hasRedName,
                fromNameColor: client.nameColor,
                fromNameEffect: client.nameEffect,
                fromNameTag: client.nameTag,
                fromHasDiscord: client.hasDiscord,
                fromEquippedBadges: client.equippedBadges,
                roomId: reqRoomId,
                createdAt: Date.now(),
              },
            },
          });
        }

        sendJson(ws, {
          type: 'friend:screen-request-sent',
          payload: {
            friendCode: targetCode,
            friendNick: targetNick,
          },
        });
        return;
      }

      if (parsed.type === 'rooms:list-public') {
        sendJson(ws, {
          type: 'rooms:public-list',
          payload: { rooms: client.isQuickAccount ? [] : buildPublicRoomsList() },
        });
        return;
      }

      if (parsed.type === 'room:join') {
        ingestClientAuthToken(client, (parsed.payload as { authToken?: unknown }).authToken);
        const roomId = sanitizeRoomId(parsed.payload.roomId || '');
        const userCode = sanitizeUserCode(parsed.payload.userCode || '');
        const isQuick = Boolean(parsed.payload.isQuickAccount) || client.isQuickAccount;
        const effectiveUserCode = userCode.length >= 4 ? userCode : client.userCode;
        if (!isQuick && effectiveUserCode && !isClientAuthorizedForUserCode(client, effectiveUserCode)) {
          sendJson(ws, {
            type: 'room:join-declined',
            payload: {
              roomId,
              reason: 'Esta conta é protegida por login Discord. Entre com o Discord dono deste código para usá-la.',
            },
          });
          return;
        }
        client.isQuickAccount = isQuick;
        const nick = isQuick ? QUICK_ACCOUNT_NICK : sanitizeNick(parsed.payload.nick || '');
        const incomingJoinAvatar = isQuick
          ? QUICK_ACCOUNT_AVATAR
          : sanitizeAvatar(parsed.payload.avatar);
        const avatar = isQuick
          ? QUICK_ACCOUNT_AVATAR
          : incomingJoinAvatar ?? resolveExistingSavedAvatar(effectiveUserCode || '', false);
        const banner = resolveServerBanner(effectiveUserCode || '', isQuick, parsed.payload.banner);
        const bio = isQuick ? null : sanitizeBio(parsed.payload.bio);
        const appearOffline = Boolean(parsed.payload.appearOffline);
        const isAppOwner = resolveServerOwnerFlag(effectiveUserCode || '', isQuick);
        const canCreateThemes = resolveServerCanCreateThemes(effectiveUserCode || '', isQuick);
        const serverNameColor = resolveServerNameColor(effectiveUserCode || '', isQuick);
        const rawClientNameColor = (parsed.payload as { nameColor?: unknown }).nameColor;
        const sanitizedClientNameColor =
          rawClientNameColor !== undefined
            ? sanitizeClientNameColor(rawClientNameColor, isAppOwner, isQuick)
            : undefined;
        const preserveOwnerAssignedCustomColor =
          !isQuick &&
          !isAppOwner &&
          serverNameColor !== null &&
          !PUBLIC_NAME_COLORS.has(serverNameColor) &&
          !sanitizedClientNameColor;
        const nameColor = isQuick
          ? null
          : preserveOwnerAssignedCustomColor
            ? serverNameColor
            : sanitizedClientNameColor !== undefined
              ? sanitizedClientNameColor
              : serverNameColor;
        const hasRedName =
          !isQuick && (nameColor === '#f87171' || resolveServerRedNameFlag(effectiveUserCode || '', isQuick));
        const rawClientNameEffect = (parsed.payload as { nameEffect?: unknown }).nameEffect;
        const nameEffect = isQuick
          ? null
          : rawClientNameEffect !== undefined
            ? sanitizeClientNameEffect(rawClientNameEffect, isQuick)
            : resolveServerNameEffect(effectiveUserCode || '', isQuick);
        const nameTag = resolveServerNameTag(effectiveUserCode || '', isQuick);
        const hasDiscord = resolveServerDiscordFlag(effectiveUserCode || '', isQuick);
        const resolvedBadges = resolveServerBadges(
          effectiveUserCode || '',
          isQuick,
          (parsed.payload as { unlockedBadges?: unknown }).unlockedBadges,
          (parsed.payload as { equippedBadges?: unknown }).equippedBadges
        );
        const currentGame = sanitizeGame(parsed.payload.currentGame);
        const joinSource =
          parsed.payload.joinSource === 'friends'
            ? 'friends'
            : parsed.payload.joinSource === 'public'
              ? 'public'
              : 'link';
        const requestedPublic = isQuick ? false : Boolean(parsed.payload.isPublic);
        const requestedTitle = isQuick ? null : sanitizeRoomTitle(parsed.payload.roomTitle);

        if (isQuick && (joinSource !== 'link' || Boolean(parsed.payload.isPublic))) {
          sendJson(ws, {
            type: 'room:join-declined',
            payload: {
              roomId,
              reason: 'Conta rápida (gang ghost) não tem acesso a servidores públicos nem lista de amigos.',
            },
          });
          return;
        }

        if (isNickTaken(nick, effectiveUserCode, null, client.id, isQuick)) {
          sendJson(ws, {
            type: 'profile:error',
            payload: {
              message: 'Esse nome de usuário já está em uso. Escolha outro.',
              rejectedNick: nick,
            },
          });
          sendJson(ws, {
            type: 'room:join-declined',
            payload: {
              roomId,
              reason: `O nome "${nick}" já está em uso por outra pessoa. Escolha outro nick para entrar.`,
            },
          });
          return;
        }

        if (userCode.length >= 4) {
          registerClientCode(
            client,
            userCode,
            nick,
            avatar,
            banner,
            bio,
            appearOffline,
            isAppOwner,
            canCreateThemes,
            hasRedName,
            nameColor,
            nameEffect,
            nameTag,
            hasDiscord,
            currentGame,
            resolvedBadges.unlockedBadges,
            resolvedBadges.equippedBadges
          );
        } else {
          client.nick = nick;
          client.avatar = avatar;
          client.banner = banner;
          client.bio = bio;
          client.appearOffline = appearOffline;
          client.isAppOwner = isAppOwner;
          client.canCreateThemes = canCreateThemes;
          client.hasRedName = hasRedName;
          client.nameColor = nameColor;
          client.nameEffect = nameEffect;
          client.nameTag = nameTag;
          client.hasDiscord = hasDiscord;
          client.unlockedBadges = resolvedBadges.unlockedBadges;
          client.equippedBadges = resolvedBadges.equippedBadges;
          client.currentGame = currentGame;
        }

        if (client.roomId && client.roomId !== roomId) {
          leaveCurrentRoom(client);
        }
        if (client.pendingRoomId && client.pendingRoomId !== roomId) {
          cancelPendingJoin(client);
        }

        let room = rooms.get(roomId);
        if (isQuick && room && room.isPublic) {
          sendJson(ws, {
            type: 'room:join-declined',
            payload: {
              roomId,
              reason: 'Conta rápida (gang ghost) não tem acesso a servidores públicos.',
            },
          });
          return;
        }
        if (!room) {
          room = {
            id: roomId,
            isPublic: requestedPublic,
            title: requestedTitle,
            createdAt: Date.now(),
            hostId: null,
            maxParticipants: null,
            reactionsEnabled: true,
            clients: new Map(),
            invitedUserCodes: new Set(),
            pendingRequests: new Map(),
            messages: [],
          };
          rooms.set(roomId, room);
        }

        if (room.clients.has(client.id)) {
          admitClientToRoom(client, room);
          return;
        }

        if (room.maxParticipants !== null && room.clients.size >= room.maxParticipants) {
          sendJson(ws, {
            type: 'room:join-declined',
            payload: {
              roomId,
              reason: `A sala atingiu o limite máximo de ${room.maxParticipants} pessoas.`,
            },
          });
          return;
        }

        // Entering via link, code, or public room enters directly without needing approval.
        // Host approval is only required when requesting to enter a private room from the Friends list!
        const isInvited = Boolean(client.userCode && room.invitedUserCodes.has(client.userCode));
        if (joinSource === 'friends' && !room.isPublic && room.clients.size > 0 && !isInvited) {
          const requestId = randomUUID();
          const joinReq: IncomingJoinRequest = {
            requestId,
            roomId,
            requesterId: client.id,
            userCode: client.userCode || userCode || 'GR-0000',
            nick: client.nick,
            avatar: client.avatar,
            isAppOwner: client.isAppOwner,
            hasRedName: client.hasRedName,
            nameColor: client.nameColor,
            nameEffect: client.nameEffect,
            nameTag: client.nameTag,
            hasDiscord: client.hasDiscord,
            equippedBadges: client.equippedBadges,
            createdAt: Date.now(),
          };
          client.pendingRoomId = roomId;
          room.pendingRequests.set(requestId, {
            request: joinReq,
            requesterClient: client,
            appearOffline,
          });

          sendJson(ws, {
            type: 'room:pending',
            payload: { roomId },
          });

          for (const mod of getRoomModerators(room)) {
            sendJson(mod.ws, {
              type: 'room:join-request',
              payload: { request: joinReq },
            });
          }
          return;
        }

        if (client.userCode) {
          room.invitedUserCodes.delete(client.userCode);
        }
        admitClientToRoom(client, room);
        return;
      }

      if (parsed.type === 'room:cancel-join') {
        cancelPendingJoin(client);
        return;
      }

      if (parsed.type === 'room:respond-join') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || !hasRoomHostAuthority(room, client)) return;

        const entry = room.pendingRequests.get(parsed.payload.requestId);
        if (!entry) return;
        room.pendingRequests.delete(parsed.payload.requestId);

        for (const mod of getRoomModerators(room)) {
          sendJson(mod.ws, {
            type: 'room:join-request-resolved',
            payload: { requestId: parsed.payload.requestId },
          });
        }

        const targetClient = entry.requesterClient;
        if (targetClient.ws.readyState !== WebSocket.OPEN) {
          return;
        }

        if (!parsed.payload.accept) {
          targetClient.pendingRoomId = null;
          sendJson(targetClient.ws, {
            type: 'room:join-declined',
            payload: {
              roomId: room.id,
              reason: 'O anfitrião recusou seu pedido para entrar na call.',
            },
          });
          return;
        }

        if (room.maxParticipants !== null && room.clients.size >= room.maxParticipants) {
          targetClient.pendingRoomId = null;
          sendJson(targetClient.ws, {
            type: 'room:join-declined',
            payload: {
              roomId: room.id,
              reason: `A sala atingiu o limite de ${room.maxParticipants} pessoas.`,
            },
          });
          return;
        }

        admitClientToRoom(targetClient, room);
        return;
      }

      if (parsed.type === 'room:set-limit') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || !hasRoomHostAuthority(room, client)) return;

        const rawLimit = parsed.payload.maxParticipants;
        const normalized =
          rawLimit === null || rawLimit === 0
            ? null
            : Math.max(2, Math.min(50, Math.floor(Number(rawLimit))));

        room.maxParticipants = normalized;
        broadcastToRoom(room, {
          type: 'room:settings',
          payload: {
            hostId: room.hostId || client.id,
            maxParticipants: room.maxParticipants,
            isPublic: room.isPublic,
            roomTitle: room.title,
            reactionsEnabled: room.reactionsEnabled,
          },
        });
        addSystemMessage(
          room,
          normalized === null
            ? 'Anfitrião removeu o limite de pessoas na sala.'
            : `Anfitrião definiu o limite da sala para ${normalized} pessoas.`
        );
        if (room.isPublic) {
          broadcastPublicRoomsToLobby();
        }
        return;
      }

      if (parsed.type === 'room:set-visibility') {
        if (!client.roomId || client.isQuickAccount) return;
        const room = rooms.get(client.roomId);
        if (!room || !hasRoomHostAuthority(room, client)) return;

        const nextPublic = Boolean(parsed.payload.isPublic);
        const nextTitle =
          parsed.payload.roomTitle !== undefined
            ? sanitizeRoomTitle(parsed.payload.roomTitle)
            : room.title;
        room.isPublic = nextPublic;
        room.title = nextTitle;

        broadcastToRoom(room, {
          type: 'room:settings',
          payload: {
            hostId: room.hostId || client.id,
            maxParticipants: room.maxParticipants,
            isPublic: room.isPublic,
            roomTitle: room.title,
            reactionsEnabled: room.reactionsEnabled,
          },
        });
        addSystemMessage(
          room,
          nextPublic
            ? 'Anfitrião abriu a sala como pública (visível no início).'
            : 'Anfitrião tornou a sala privada (somente por link ou código).'
        );
        broadcastPublicRoomsToLobby();
        return;
      }

      if (parsed.type === 'room:transfer-host') {
        if (!client.roomId || !client.participant) return;
        const room = rooms.get(client.roomId);
        if (!room || !hasRoomHostAuthority(room, client)) return;

        const target = room.clients.get(parsed.payload.targetParticipantId);
        if (!target || !target.participant || target.id === room.hostId) return;

        const prevHost = room.hostId ? room.clients.get(room.hostId) : null;
        if (prevHost && prevHost.participant && prevHost.id !== target.id) {
          prevHost.participant = { ...prevHost.participant, isHost: false };
          broadcastToRoom(room, {
            type: 'user:updated',
            payload: { participant: prevHost.participant },
          });
        }
        target.participant = { ...target.participant, isHost: true };
        room.hostId = target.id;

        broadcastToRoom(room, {
          type: 'room:settings',
          payload: {
            hostId: room.hostId,
            maxParticipants: room.maxParticipants,
            isPublic: room.isPublic,
            roomTitle: room.title,
            reactionsEnabled: room.reactionsEnabled,
          },
        });
        broadcastToRoom(room, {
          type: 'user:updated',
          payload: { participant: target.participant },
        });
        addSystemMessage(
          room,
          `${client.participant.nick} passou o anfitrião para ${target.participant.nick}.`
        );
        forwardPendingRequestsToHost(room);
        if (room.isPublic) {
          broadcastPublicRoomsToLobby();
        }
        return;
      }

      if (parsed.type === 'room:mute-participant') {
        if (!client.roomId || !client.participant) return;
        const room = rooms.get(client.roomId);
        if (!room || !hasRoomHostAuthority(room, client)) return;

        const target = room.clients.get(parsed.payload.targetParticipantId);
        if (!target || !target.participant || target.id === client.id) return;

        target.participant = {
          ...target.participant,
          isMicOn: false,
          micStreamId: null,
        };
        sendJson(target.ws, {
          type: 'media:force-mute',
          payload: { byNick: client.participant.nick },
        });
        broadcastToRoom(room, {
          type: 'user:updated',
          payload: { participant: target.participant },
        });
        addSystemMessage(
          room,
          `${client.participant.nick} mutou o microfone de ${target.participant.nick}.`
        );
        return;
      }

      if (parsed.type === 'room:kick-participant') {
        if (!client.roomId || !client.participant) return;
        const room = rooms.get(client.roomId);
        if (!room || !hasRoomHostAuthority(room, client)) return;

        const target = room.clients.get(parsed.payload.targetParticipantId);
        if (!target || !target.participant || target.id === client.id) return;

        const kickedNick = target.participant.nick;
        const kickedRoomId = room.id;
        if (target.userCode) {
          room.invitedUserCodes.delete(target.userCode);
        }
        room.clients.delete(target.id);
        target.roomId = null;
        target.participant = null;

        sendJson(target.ws, {
          type: 'room:kicked',
          payload: {
            roomId: kickedRoomId,
            byNick: client.participant.nick,
          },
        });

        broadcastToRoom(room, {
          type: 'user:left',
          payload: { participantId: target.id },
        });
        addSystemMessage(
          room,
          `${kickedNick} foi expulso da sala por ${client.participant.nick}.`
        );
        if (room.isPublic) {
          broadcastPublicRoomsToLobby();
        }
        return;
      }

      if (parsed.type === 'room:set-red-name' || parsed.type === 'room:set-name-style') {
        if (!client.roomId || !client.participant) return;
        if (client.isQuickAccount) return;
        if (parsed.type === 'room:set-red-name' && !client.isAppOwner) return;
        const room = rooms.get(client.roomId);
        if (!room || !room.clients.has(client.id)) return;

        const target = room.clients.get(parsed.payload.targetParticipantId);
        if (!target || !target.participant) return;

        const isSelfTarget =
          target.id === client.id ||
          Boolean(client.userCode && target.userCode === client.userCode);
        if (!isSelfTarget && !client.isAppOwner) return;
        if (!isSelfTarget && target.isAppOwner) return;
        if (target.isQuickAccount) return;

        const nextColor: string | null =
          parsed.type === 'room:set-red-name'
            ? parsed.payload.enabled
              ? '#f87171'
              : null
            : client.isAppOwner
              ? sanitizeHexColor(parsed.payload.nameColor)
              : sanitizePublicNameColor(parsed.payload.nameColor);
        const nextEffect: NameEffect | null =
          parsed.type === 'room:set-red-name'
            ? target.nameEffect ?? null
            : sanitizeNameEffect(parsed.payload.nameEffect) ?? 'none';
        const nextTag: string | null =
          parsed.type === 'room:set-red-name'
            ? target.nameTag ?? null
            : client.isAppOwner
              ? sanitizeNameTag(parsed.payload.nameTag)
              : target.nameTag ?? null;
        const nextHasRed = nextColor === '#f87171';

        target.hasRedName = nextHasRed;
        target.nameColor = nextColor;
        target.nameEffect = nextEffect;
        target.nameTag = nextTag;
        target.participant = {
          ...target.participant,
          hasRedName: nextHasRed,
          nameColor: nextColor,
          nameEffect: nextEffect,
          nameTag: nextTag,
        };

        if (!target.isQuickAccount && target.userCode) {
          const existingStored = userRegistry.get(target.userCode);
          userRegistry.set(target.userCode, {
            userCode: target.userCode,
            nick: existingStored?.nick || target.nick,
            avatar: existingStored?.avatar ?? target.avatar,
            banner: existingStored?.banner ?? target.banner,
            bio: existingStored?.bio ?? target.bio,
            isAppOwner: Boolean(existingStored?.isAppOwner ?? target.isAppOwner),
            canCreateThemes: Boolean(existingStored?.canCreateThemes ?? target.canCreateThemes),
            hasRedName: nextHasRed,
            nameColor: nextColor,
            nameEffect: nextEffect,
            nameTag: nextTag,
            lastSeen: Date.now(),
          });
          scheduleSaveUsersToDisk();

          const targetAcc = getDiscordAccountByUserCode(target.userCode);
          if (targetAcc) {
            targetAcc.hasRedName = nextHasRed;
            targetAcc.nameColor = nextColor;
            targetAcc.nameEffect = nextEffect;
            targetAcc.nameTag = nextTag;
            targetAcc.updatedAt = Date.now();
            scheduleSaveAccountsToDisk();
          }

          const peers = onlineByUserCode.get(target.userCode);
          if (peers) {
            for (const peer of peers) {
              if (peer.isQuickAccount) continue;
              peer.hasRedName = nextHasRed;
              peer.nameColor = nextColor;
              peer.nameEffect = nextEffect;
              peer.nameTag = nextTag;
              if (peer.id !== target.id && peer.roomId && peer.participant) {
                const otherRoom = rooms.get(peer.roomId);
                if (otherRoom) {
                  peer.participant = {
                    ...peer.participant,
                    hasRedName: nextHasRed,
                    nameColor: nextColor,
                    nameEffect: nextEffect,
                    nameTag: nextTag,
                  };
                  broadcastToRoom(otherRoom, {
                    type: 'user:updated',
                    payload: { participant: peer.participant },
                  });
                }
              }
            }
          }
          notifyFriendsOfProfileUpdate(target.userCode);
        }

        broadcastToRoom(room, {
          type: 'user:updated',
          payload: { participant: target.participant },
        });
        if (parsed.type === 'room:set-red-name') {
          addSystemMessage(
            room,
            nextHasRed
              ? `${client.participant.nick} deu o nome vermelho para ${target.participant.nick}.`
              : `${client.participant.nick} removeu o nome vermelho de ${target.participant.nick}.`
          );
        } else {
          const hasAnyCustom = Boolean(nextColor) || (nextEffect !== null && nextEffect !== 'none') || Boolean(nextTag);
          addSystemMessage(
            room,
            hasAnyCustom
              ? `${client.participant.nick} personalizou o estilo do nome de ${target.participant.nick}.`
              : `${client.participant.nick} restaurou o estilo padrão do nome de ${target.participant.nick}.`
          );
        }
        if (room.isPublic) {
          broadcastPublicRoomsToLobby();
        }
        return;
      }

      if (parsed.type === 'room:set-beta-themes') {
        if (client.isQuickAccount || !client.isAppOwner) return;
        const targetRoom = client.roomId ? rooms.get(client.roomId) : undefined;
        let targetClient = parsed.payload.targetParticipantId && targetRoom
          ? targetRoom.clients.get(parsed.payload.targetParticipantId)
          : undefined;
        const targetCode = sanitizeUserCode(
          parsed.payload.targetUserCode || targetClient?.userCode || ''
        );
        if (targetCode.length < 4) return;
        if (resolveServerOwnerFlag(targetCode, false)) return;
        if (!targetClient) {
          const onlineSet = onlineByUserCode.get(targetCode);
          if (onlineSet) {
            targetClient = Array.from(onlineSet).find((c) => !c.isQuickAccount);
          }
        }
        if (targetClient?.isQuickAccount) return;

        const nextEnabled = Boolean(parsed.payload.enabled);
        let updatedAccounts = false;
        let targetNick = targetClient?.nick || targetCode;
        for (const acc of accountRegistry.values()) {
          if (acc.userCode === targetCode) {
            acc.canCreateThemes = nextEnabled;
            acc.updatedAt = Date.now();
            targetNick = acc.nick || targetNick;
            updatedAccounts = true;
          }
        }
        if (updatedAccounts) {
          writeAccountsImmediately();
        }

        const existingStored = userRegistry.get(targetCode);
        if (existingStored) {
          existingStored.canCreateThemes = nextEnabled;
          existingStored.lastSeen = Date.now();
          targetNick = existingStored.nick || targetNick;
        } else if (nextEnabled) {
          userRegistry.set(targetCode, {
            userCode: targetCode,
            nick: targetNick,
            avatar: targetClient?.avatar ?? null,
            banner: targetClient?.banner ?? null,
            bio: targetClient?.bio ?? null,
            isAppOwner: false,
            canCreateThemes: true,
            hasRedName: false,
            nameColor: null,
            nameEffect: null,
            nameTag: null,
            lastSeen: Date.now(),
          });
        }
        scheduleSaveUsersToDisk();

        const peers = onlineByUserCode.get(targetCode);
        if (peers) {
          for (const peer of peers) {
            if (peer.isQuickAccount) continue;
            peer.canCreateThemes = nextEnabled;
            sendJson(peer.ws, {
              type: 'user:beta-access',
              payload: { canCreateThemes: nextEnabled },
            });
            if (peer.roomId && peer.participant) {
              const peerRoom = rooms.get(peer.roomId);
              if (peerRoom) {
                peer.participant = {
                  ...peer.participant,
                  canCreateThemes: nextEnabled,
                };
                broadcastToRoom(peerRoom, {
                  type: 'user:updated',
                  payload: { participant: peer.participant },
                });
              }
            }
          }
        }

        if (targetRoom && targetClient && targetClient.roomId === targetRoom.id && client.participant) {
          addSystemMessage(
            targetRoom,
            nextEnabled
              ? `${client.participant.nick} liberou o criador de temas (Beta) para ${targetNick}.`
              : `${client.participant.nick} removeu o acesso Beta de criação de temas de ${targetNick}.`
          );
        }
        return;
      }

      if (parsed.type === 'room:set-reactions-enabled') {
        if (!client.roomId || !client.participant) return;
        const room = rooms.get(client.roomId);
        if (!room || !hasRoomHostAuthority(room, client)) return;

        room.reactionsEnabled = Boolean(parsed.payload.enabled);
        broadcastToRoom(room, {
          type: 'room:settings',
          payload: {
            hostId: room.hostId || client.id,
            maxParticipants: room.maxParticipants,
            isPublic: room.isPublic,
            roomTitle: room.title,
            reactionsEnabled: room.reactionsEnabled,
          },
        });
        addSystemMessage(
          room,
          room.reactionsEnabled
            ? `${client.participant.nick} liberou as reações na tela.`
            : `${client.participant.nick} pausou as reações na tela para evitar spam.`
        );
        return;
      }

      if (parsed.type === 'room:screen-reaction') {
        if (!client.roomId || !client.participant) return;
        const room = rooms.get(client.roomId);
        if (!room || !room.clients.has(client.id)) return;
        if (!room.reactionsEnabled) return;

        const rawEmoji = typeof parsed.payload.emoji === 'string' ? parsed.payload.emoji.trim() : '';
        if (!(SCREEN_REACTION_EMOJIS as readonly string[]).includes(rawEmoji)) {
          return;
        }
        const hasActiveShare = Array.from(room.clients.values()).some((c) =>
          Boolean(c.participant?.isSharingScreen)
        );
        if (!hasActiveShare) return;

        if (!checkRateLimit(`screen-reaction:${client.id}`, 1, 1_800)) {
          return;
        }

        const reaction: ScreenReaction = {
          id: randomUUID(),
          emoji: rawEmoji,
          senderId: client.id,
          senderNick: client.participant.nick,
          targetOwnerId:
            typeof parsed.payload.targetOwnerId === 'string' && parsed.payload.targetOwnerId.trim()
              ? parsed.payload.targetOwnerId.trim().slice(0, 64)
              : null,
          createdAt: Date.now(),
        };

        broadcastToRoom(room, {
          type: 'room:screen-reaction',
          payload: { reaction },
        });
        return;
      }

      if (parsed.type === 'room:leave') {
        leaveCurrentRoom(client);
        return;
      }

      if (parsed.type === 'profile:update') {
        if (client.isQuickAccount) {
          return;
        }
        const nextNick = sanitizeNick(parsed.payload.nick || '');
        if (isNickTaken(nextNick, client.userCode, null, client.id)) {
          sendJson(ws, {
            type: 'profile:error',
            payload: {
              message: 'Esse nome de usuário já está em uso. Escolha outro.',
              rejectedNick: nextNick,
            },
          });
          return;
        }

        const nextAvatar = sanitizeAvatar(parsed.payload.avatar);
        const nextBanner =
          parsed.payload.banner !== undefined
            ? sanitizeBanner(parsed.payload.banner)
            : client.banner;
        const nextBio =
          parsed.payload.bio !== undefined
            ? sanitizeBio(parsed.payload.bio)
            : client.bio;
        const nextOwner = resolveServerOwnerFlag(client.userCode || '', client.isQuickAccount);
        const rawNextNameColor = (parsed.payload as { nameColor?: unknown }).nameColor;
        const rawNextNameEffect = (parsed.payload as { nameEffect?: unknown }).nameEffect;
        const nextNameColor =
          rawNextNameColor !== undefined
            ? sanitizeClientNameColor(rawNextNameColor, nextOwner, false)
            : resolveServerNameColor(client.userCode || '', client.isQuickAccount);
        const nextNameEffect =
          rawNextNameEffect !== undefined
            ? sanitizeClientNameEffect(rawNextNameEffect, false)
            : resolveServerNameEffect(client.userCode || '', client.isQuickAccount);
        const nextRedName = nextNameColor === '#f87171';
        const nextNameTag = resolveServerNameTag(client.userCode || '', client.isQuickAccount);
        const nextDiscord = resolveServerDiscordFlag(client.userCode || '', client.isQuickAccount);
        const nextBadges = resolveServerBadges(
          client.userCode || '',
          client.isQuickAccount,
          (parsed.payload as { unlockedBadges?: unknown }).unlockedBadges,
          (parsed.payload as { equippedBadges?: unknown }).equippedBadges
        );

        client.nick = nextNick;
        client.avatar = nextAvatar;
        client.banner = nextBanner;
        client.bio = nextBio;
        client.isAppOwner = nextOwner;
        client.hasRedName = nextRedName;
        client.nameColor = nextNameColor;
        client.nameEffect = nextNameEffect;
        client.nameTag = nextNameTag;
        client.hasDiscord = nextDiscord;
        client.unlockedBadges = nextBadges.unlockedBadges;
        client.equippedBadges = nextBadges.equippedBadges;

        if (client.userCode) {
          const existingStored = userRegistry.get(client.userCode);
          const canCreateThemes = resolveServerCanCreateThemes(client.userCode, false);
          client.canCreateThemes = canCreateThemes;
          userRegistry.set(client.userCode, {
            userCode: client.userCode,
            nick: nextNick,
            avatar: nextAvatar,
            banner: nextBanner,
            bio: nextBio,
            isAppOwner: nextOwner,
            canCreateThemes: Boolean(existingStored?.canCreateThemes) || canCreateThemes,
            hasRedName: nextRedName,
            nameColor: nextNameColor,
            nameEffect: nextNameEffect,
            nameTag: nextNameTag,
            unlockedBadges: nextBadges.unlockedBadges,
            equippedBadges: nextBadges.equippedBadges,
            lastSeen: Date.now(),
          });
          scheduleSaveUsersToDisk();

          const acc = getDiscordAccountByUserCode(client.userCode);
          if (acc) {
            acc.nick = nextNick;
            acc.avatar = nextAvatar;
            acc.banner = nextBanner;
            acc.bio = nextBio;
            acc.hasRedName = nextRedName;
            acc.nameColor = nextNameColor;
            acc.nameEffect = nextNameEffect;
            acc.unlockedBadges = nextBadges.unlockedBadges;
            acc.equippedBadges = nextBadges.equippedBadges;
            acc.updatedAt = Date.now();
            scheduleSaveAccountsToDisk();
          }
          notifyFriendsOfProfileUpdate(client.userCode);
        }
        if (client.roomId && client.participant) {
          const room = rooms.get(client.roomId);
          if (room) {
            client.participant = {
              ...client.participant,
              nick: nextNick,
              avatar: nextAvatar,
              banner: nextBanner,
              bio: nextBio,
              isAppOwner: nextOwner,
              canCreateThemes: client.canCreateThemes,
              hasRedName: nextRedName,
              nameColor: nextNameColor,
              nameEffect: nextNameEffect,
              nameTag: nextNameTag,
              hasDiscord: nextDiscord,
              unlockedBadges: client.unlockedBadges,
              equippedBadges: client.equippedBadges,
            };
            broadcastToRoom(room, {
              type: 'user:updated',
              payload: { participant: client.participant },
            });
            if (room.isPublic) {
              broadcastPublicRoomsToLobby();
            }
          }
        }
        return;
      }

      if (!client.roomId || !client.participant) {
        return;
      }
      const room = rooms.get(client.roomId);
      if (!room) return;

      if (parsed.type === 'media:state') {
        const sharing = Boolean(parsed.payload.isSharingScreen);
        const screenPaused = sharing && Boolean(parsed.payload.isScreenPaused);
        const rawPausedAt = parsed.payload.screenPausedAt;
        const screenPausedAt = screenPaused
          ? typeof rawPausedAt === 'number' && Number.isFinite(rawPausedAt)
            ? rawPausedAt
            : Date.now()
          : null;
        client.participant = {
          ...client.participant,
          isSharingScreen: sharing,
          isScreenPaused: screenPaused,
          screenPausedAt,
          isCameraOn: Boolean(parsed.payload.isCameraOn),
          isMicOn: Boolean(parsed.payload.isMicOn),
          isDeafened: Boolean(parsed.payload.isDeafened),
          screenStreamId: parsed.payload.screenStreamId ?? null,
          cameraStreamId: parsed.payload.cameraStreamId ?? null,
          micStreamId: parsed.payload.micStreamId ?? null,
          screenQuality: parsed.payload.screenQuality ?? null,
        };
        broadcastToRoom(room, {
          type: 'user:updated',
          payload: { participant: client.participant },
        });
        if (room.isPublic) {
          broadcastPublicRoomsToLobby();
        }
        return;
      }

      if (parsed.type === 'chat:send') {
        const text = (parsed.payload.text || '').trim().slice(0, 500);
        if (!text) return;
        const msg: ChatMessage = {
          id: randomUUID(),
          senderId: client.id,
          senderNick: client.participant.nick,
          senderAvatar: client.participant.avatar,
          senderIsAppOwner: client.participant.isAppOwner,
          senderHasRedName: client.participant.hasRedName,
          senderNameColor: client.participant.nameColor ?? null,
          senderNameEffect: client.participant.nameEffect ?? null,
          senderNameTag: client.participant.nameTag ?? null,
          senderHasDiscord: client.participant.hasDiscord,
          senderEquippedBadges: client.participant.equippedBadges ?? [],
          text,
          createdAt: Date.now(),
          kind: 'user',
        };
        room.messages.push(msg);
        if (room.messages.length > MAX_CHAT_HISTORY) {
          room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
        }
        broadcastToRoom(room, {
          type: 'chat:message',
          payload: { message: msg },
        });
        return;
      }

      if (parsed.type === 'rtc:sync-request') {
        const target = room.clients.get(parsed.payload.targetId);
        if (!target) return;
        sendJson(target.ws, {
          type: 'rtc:sync-request',
          payload: {
            fromId: client.id,
          },
        });
        return;
      }

      if (parsed.type === 'rtc:signal') {
        const target = room.clients.get(parsed.payload.targetId);
        if (!target) return;
        sendJson(target.ws, {
          type: 'rtc:signal',
          payload: {
            fromId: client.id,
            description: parsed.payload.description,
            candidate: parsed.payload.candidate,
          },
        });
      }
    });

    ws.on('close', () => {
      allConnectedClients.delete(client);
      leaveCurrentRoom(client);
      unregisterClientCode(client);
    });

    ws.on('error', () => {
      allConnectedClients.delete(client);
      leaveCurrentRoom(client);
      unregisterClientCode(client);
    });
  });

  const pingInterval = setInterval(() => {
    for (const ws of wss.clients) {
      const tagged = ws as WebSocket & { _isAliveFlag?: boolean };
      if (tagged._isAliveFlag === false) {
        ws.terminate();
        continue;
      }
      tagged._isAliveFlag = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(pingInterval);
  });

  const DEFAULT_SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>https://gang-rec.onrender.com/</loc>
    <lastmod>2026-12-10T19:27:41+00:00</lastmod>
    <priority>1.0000</priority>
  </url>
</urlset>
`;

  app.get(['/sitemap.xml', '/sitemap.xml/'], (_req, res) => {
    const publicSitemap = path.resolve(process.cwd(), 'public', 'sitemap.xml');
    const distSitemap = path.resolve(process.cwd(), 'dist', 'sitemap.xml');
    const target = fs.existsSync(publicSitemap) ? publicSitemap : distSitemap;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (fs.existsSync(target)) {
      res.sendFile(target);
      return;
    }
    res.status(200).send(DEFAULT_SITEMAP_XML);
  });

  app.get(['/robots.txt', '/robots.txt/'], (_req, res) => {
    const publicRobots = path.resolve(process.cwd(), 'public', 'robots.txt');
    const distRobots = path.resolve(process.cwd(), 'dist', 'robots.txt');
    const target = fs.existsSync(publicRobots) ? publicRobots : distRobots;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (fs.existsSync(target)) {
      res.sendFile(target);
      return;
    }
    res.status(200).send('User-agent: *\nAllow: /\nSitemap: https://gang-rec.onrender.com/sitemap.xml\n');
  });

  const INDEXNOW_KEY = '8190e2b05759445282b0fca50a268124';
  app.get([`/${INDEXNOW_KEY}.txt`, `/${INDEXNOW_KEY}.txt/`], (_req, res) => {
    const publicKeyFile = path.resolve(process.cwd(), 'public', `${INDEXNOW_KEY}.txt`);
    const distKeyFile = path.resolve(process.cwd(), 'dist', `${INDEXNOW_KEY}.txt`);
    const target = fs.existsSync(publicKeyFile) ? publicKeyFile : distKeyFile;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Robots-Tag', 'all');
    if (fs.existsSync(target)) {
      res.sendFile(target);
      return;
    }
    res.status(200).send(INDEXNOW_KEY);
  });

  const ICON_FILES: Record<string, string> = {
    '/favicon.ico': 'favicon.ico',
    '/favicon.png': 'favicon.png',
    '/favicon-48x48.png': 'favicon-48x48.png',
    '/favicon-96x96.png': 'favicon-96x96.png',
    '/pwa-192x192.png': 'pwa-192x192.png',
    '/pwa-512x512.png': 'pwa-512x512.png',
    '/pwa-maskable-512x512.png': 'pwa-maskable-512x512.png',
    '/apple-touch-icon.png': 'apple-touch-icon.png',
  };

  app.get(Object.keys(ICON_FILES), (req, res, next) => {
    const filename = ICON_FILES[req.path];
    if (!filename) {
      next();
      return;
    }
    const publicIcon = path.resolve(process.cwd(), 'public', filename);
    const distIcon = path.resolve(process.cwd(), 'dist', filename);
    const target = fs.existsSync(publicIcon) ? publicIcon : distIcon;
    if (!fs.existsSync(target)) {
      next();
      return;
    }
    res.setHeader(
      'Content-Type',
      filename.endsWith('.ico') ? 'image/x-icon' : 'image/png'
    );
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Robots-Tag', 'all');
    res.sendFile(target);
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).type('text/plain').send('ok');
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distAssetsDir = path.join(distDir, 'assets');
    const publicDir = path.resolve(process.cwd(), 'public');
    if (fs.existsSync(distAssetsDir)) {
      app.use('/assets', express.static(distAssetsDir, { maxAge: '365d', immutable: true }));
    }
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            const base = path.basename(filePath);
            if (
              base === 'index.html' ||
              base === 'sw.js' ||
              base === 'manifest.webmanifest' ||
              base === 'registerSW.js' ||
              base.startsWith('workbox-')
            ) {
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
              res.setHeader('Pragma', 'no-cache');
              res.setHeader('Expires', '0');
            }
          },
        })
      );
    }
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir, { maxAge: '7d' }));
    }
    app.get('*', (req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexHtml)) {
        res.status(404).send('Build not found');
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      const cleanPath = req.path.replace(/\/+$/, '') || '/';
      const isValidRoute =
        cleanPath === '/' ||
        cleanPath === '/auth/discord/callback' ||
        /^\/(?:sala|room)\/[A-Za-z0-9_-]{2,}$/i.test(cleanPath);
      if (!isValidRoute) {
        res.status(404).sendFile(indexHtml);
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`gang rec server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start gang rec server:', err);
  process.exit(1);
});

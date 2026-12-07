import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  Participant,
  ChatMessage,
  FriendProfile,
  IncomingFriendRequest,
  IncomingJoinRequest,
  ClientToServerMessage,
  ServerToClientMessage,
  OAuthProvider,
  LinkedProviderSummary,
  SavedAccountProfile,
  PublicRoomItem,
} from './src/types/room.ts';

interface StoredUserRecord {
  userCode: string;
  nick: string;
  avatar: string | null;
  bio: string | null;
  isAppOwner: boolean;
  lastSeen: number;
}

interface SavedAccountRecord {
  accountId: string;
  userCode: string;
  nick: string;
  avatar: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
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
  fromIsAppOwner: boolean;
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
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  currentGame: string | null;
  roomId: string | null;
  pendingRoomId: string | null;
  participant: Participant | null;
}

interface RoomState {
  id: string;
  isPublic: boolean;
  title: string | null;
  createdAt: number;
  hostId: string | null;
  maxParticipants: number | null;
  clients: Map<string, ConnectedClient>;
  invitedUserCodes: Set<string>;
  pendingRequests: Map<string, PendingJoinEntry>;
  messages: ChatMessage[];
}

const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
const MAX_CHAT_HISTORY = 80;
const MAX_AVATAR_BYTES = 200_000;
const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const SESSION_COOKIE_NAME = 'gangrec_session';
const BACKUP_COOKIE_NAME = 'gangrec_backup';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_SIGNING_SECRET =
  (process.env.SESSION_SECRET || '').trim() || randomBytes(32).toString('hex');

const rooms = new Map<string, RoomState>();
const allConnectedClients = new Set<ConnectedClient>();
const onlineByUserCode = new Map<string, Set<ConnectedClient>>();
const userRegistry = new Map<string, StoredUserRecord>();
const accountRegistry = new Map<string, SavedAccountRecord>();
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

function loadUsersFromDisk() {
  try {
    if (!fs.existsSync(USERS_FILE)) return;
    const raw = fs.readFileSync(USERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, StoredUserRecord>;
    for (const [code, rec] of Object.entries(parsed)) {
      if (rec && typeof rec.userCode === 'string') {
        userRegistry.set(code, {
          ...rec,
          bio: typeof rec.bio === 'string' ? rec.bio : null,
          isAppOwner: Boolean(rec.isAppOwner),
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
      accountRegistry.set(accountId, rec);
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

loadUsersFromDisk();
loadAccountsFromDisk();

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
  ownClientId?: string | null
): boolean {
  const key = normalizeNickKey(nick);
  if (!key || key === 'convidado') return false;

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
  if (raw.length > MAX_AVATAR_BYTES) return null;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    return raw;
  }
  return null;
}

function sanitizeGame(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 40);
  return cleaned || null;
}

function sanitizeRoomTitle(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 40);
  return cleaned || null;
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

interface SessionTokenPayload {
  accountId: string;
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
  friendCodes: string[];
  discord?: LinkedProviderSummary;
  exp: number;
}

function createSessionToken(accountId: string): string {
  return signTokenPayload({
    accountId,
    exp: Date.now() + SESSION_TTL_MS,
  } satisfies SessionTokenPayload);
}

function verifySessionToken(token: string): string | null {
  const payload = verifyTokenPayload<SessionTokenPayload>(token);
  if (!payload || typeof payload.accountId !== 'string' || typeof payload.exp !== 'number') {
    return null;
  }
  if (Date.now() > payload.exp) return null;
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

  const rebuilt: SavedAccountRecord = {
    accountId: backup.accountId,
    userCode: sanitizeUserCode(backup.userCode) || generatePermanentCode(),
    nick: sanitizeNick(backup.nick || 'Convidado'),
    avatar: null,
    bio: sanitizeBio(backup.bio),
    appearOffline: Boolean(backup.appearOffline),
    isAppOwner: Boolean(backup.isAppOwner),
    friendCodes: Array.isArray(backup.friendCodes)
      ? backup.friendCodes
          .map((c) => sanitizeUserCode(String(c || '')))
          .filter((c) => c.length >= 4)
          .slice(0, 50)
      : [],
    providers: backup.discord ? { discord: backup.discord } : {},
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  accountRegistry.set(rebuilt.accountId, rebuilt);
  if (rebuilt.providers.discord?.id) {
    providerKeyToAccountId.set(`discord:${rebuilt.providers.discord.id}`, rebuilt.accountId);
  }
  userRegistry.set(rebuilt.userCode, {
    userCode: rebuilt.userCode,
    nick: rebuilt.nick,
    avatar: rebuilt.avatar,
    bio: rebuilt.bio,
    isAppOwner: rebuilt.isAppOwner,
    lastSeen: Date.now(),
  });
  scheduleSaveAccountsToDisk();
  scheduleSaveUsersToDisk();
  return rebuilt;
}

function extractSessionAccountId(req: express.Request): { accountId: string | null; usedBearer: boolean } {
  const cookies = parseCookies(req.headers.cookie);
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const accountId = verifySessionToken(token);
    if (accountId) {
      if (accountRegistry.has(accountId) || rehydrateAccountFromBackupCookie(accountId, cookies)) {
        return { accountId, usedBearer: true };
      }
    }
  }
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const accountId = verifySessionToken(cookieToken);
    if (accountId) {
      if (accountRegistry.has(accountId) || rehydrateAccountFromBackupCookie(accountId, cookies)) {
        return { accountId, usedBearer: false };
      }
    }
  }
  return { accountId: null, usedBearer: false };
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
  ]);
}

function isAllowedMutationRequest(req: express.Request, usedBearer: boolean): boolean {
  if (usedBearer) return true;
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') return false;
  try {
    const parsedOrigin = new URL(origin);
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && parsedOrigin.host.toLowerCase() === expectedHost);
  } catch {
    return false;
  }
}

function isTrustedOriginUrl(candidate: string): string | null {
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.onrender.com') ||
      host.endsWith('.ai.studio')
    ) {
      return parsed.origin;
    }
    const configuredOrigins = [process.env.APP_URL, process.env.PUBLIC_APP_URL]
      .filter((v): v is string => Boolean(v && v.startsWith('http')))
      .map((v) => {
        try {
          return new URL(v).origin;
        } catch {
          return '';
        }
      });
    if (configuredOrigins.includes(parsed.origin)) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveOAuthBaseUrl(req: express.Request, requestedOrigin?: string): string {
  if (requestedOrigin) {
    const trusted = isTrustedOriginUrl(requestedOrigin);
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

function getOAuthCredentials(_provider: OAuthProvider): { clientId: string; clientSecret: string } | null {
  const clientId = (process.env.DISCORD_CLIENT_ID || '').trim();
  const clientSecret = (process.env.DISCORD_CLIENT_SECRET || '').trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function toPublicAccountProfile(rec: SavedAccountRecord): SavedAccountProfile {
  return {
    accountId: rec.accountId,
    userCode: rec.userCode,
    nick: rec.nick,
    avatar: rec.avatar,
    bio: rec.bio,
    appearOffline: rec.appearOffline,
    isAppOwner: rec.isAppOwner,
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
        payload: { rooms: roomsList },
      });
    }
  }
}

function registerClientCode(
  client: ConnectedClient,
  userCode: string,
  nick: string,
  avatar: string | null,
  bio: string | null,
  appearOffline: boolean,
  isAppOwner: boolean,
  currentGame: string | null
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
  client.bio = bio;
  client.appearOffline = appearOffline;
  client.isAppOwner = isAppOwner;
  client.currentGame = currentGame;

  userRegistry.set(client.userCode, {
    userCode: client.userCode,
    nick,
    avatar,
    bio,
    isAppOwner,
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
        fromIsAppOwner: req.fromIsAppOwner,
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
  if (activeSet && activeSet.size > 0) {
    const clients = Array.from(activeSet);
    const visibleClients = clients.filter((c) => !c.appearOffline);

    if (visibleClients.length > 0) {
      const primary =
        visibleClients.find((c) => c.roomId !== null) ??
        visibleClients[visibleClients.length - 1];
      return {
        userCode: code,
        nick: primary.nick,
        avatar: primary.avatar,
        bio: primary.bio,
        isAppOwner: primary.isAppOwner,
        online: true,
        currentRoomId: primary.roomId,
        currentGame: primary.currentGame,
        isSharingScreen: Boolean(primary.participant?.isSharingScreen),
      };
    }

    const latest = clients[clients.length - 1];
    return {
      userCode: code,
      nick: latest.nick,
      avatar: latest.avatar,
      bio: latest.bio,
      isAppOwner: latest.isAppOwner,
      online: false,
      currentRoomId: null,
      currentGame: null,
      isSharingScreen: false,
    };
  }

  const stored = userRegistry.get(code);
  if (!stored) return null;

  return {
    userCode: stored.userCode,
    nick: stored.nick,
    avatar: stored.avatar,
    bio: stored.bio ?? null,
    isAppOwner: Boolean(stored.isAppOwner),
    online: false,
    currentRoomId: null,
    currentGame: null,
    isSharingScreen: false,
  };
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

function cancelPendingJoin(client: ConnectedClient) {
  if (!client.pendingRoomId) return;
  const room = rooms.get(client.pendingRoomId);
  const pendingRoomId = client.pendingRoomId;
  client.pendingRoomId = null;

  if (!room) return;
  for (const [reqId, entry] of Array.from(room.pendingRequests.entries())) {
    if (entry.requesterClient.id === client.id) {
      room.pendingRequests.delete(reqId);
      const host = room.hostId ? room.clients.get(room.hostId) : null;
      if (host) {
        sendJson(host.ws, {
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

function forwardPendingRequestsToHost(room: RoomState) {
  if (!room.hostId) return;
  const host = room.clients.get(room.hostId);
  if (!host) return;
  for (const entry of room.pendingRequests.values()) {
    sendJson(host.ws, {
      type: 'room:join-request',
      payload: { request: entry.request },
    });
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
    bio: client.bio,
    isAppOwner: client.isAppOwner,
    isHost: room.hostId === client.id,
    isSharingScreen: false,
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
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, onlineUsers: onlineByUserCode.size });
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
    res.json({ appUrl: candidate ? candidate.replace(/\/+$/, '') : '' });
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
    setSessionCookie(req, res, entry.token, acc);
    res.json({
      completed: true,
      provider: entry.provider,
      token: entry.token,
      isNewAccount: entry.isNewAccount,
    });
  });

  app.post('/api/auth/exchange', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedMutationRequest(req, false) && !req.headers['x-requested-with']) {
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

    const sessionToken = createSessionToken(account.accountId);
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
        account = {
          accountId: randomUUID(),
          userCode,
          nick: uniqueInitialNick,
          avatar: null,
          bio: null,
          appearOffline: false,
          isAppOwner: false,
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
          bio: account.bio,
          isAppOwner: account.isAppOwner,
          lastSeen: Date.now(),
        });
        scheduleSaveUsersToDisk();
      } else {
        account.providers.discord = linkedInfo;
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

    const sessionToken = createSessionToken(result.account.accountId);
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
      targetOrigin = '*'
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
      renderPopupResult(false, msg);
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

    const sessionToken = createSessionToken(result.account.accountId);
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

  app.put('/api/account/sync', (req, res) => {
    const { accountId, usedBearer } = extractSessionAccountId(req);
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
      nick?: unknown;
      avatar?: unknown;
      bio?: unknown;
      appearOffline?: unknown;
      isAppOwner?: unknown;
      friendCodes?: unknown;
    };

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
    if (body.bio === null || typeof body.bio === 'string') {
      account.bio = sanitizeBio(body.bio);
    }
    if (typeof body.appearOffline === 'boolean') {
      account.appearOffline = body.appearOffline;
    }
    if (typeof body.isAppOwner === 'boolean') {
      account.isAppOwner = body.isAppOwner;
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

    account.updatedAt = Date.now();
    userRegistry.set(account.userCode, {
      userCode: account.userCode,
      nick: account.nick,
      avatar: account.avatar,
      bio: account.bio,
      isAppOwner: account.isAppOwner,
      lastSeen: Date.now(),
    });
    scheduleSaveUsersToDisk();
    scheduleSaveAccountsToDisk();
    setSessionCookie(req, res, createSessionToken(account.accountId), account);

    res.json({ account: toPublicAccountProfile(account) });
  });

  app.post('/api/account/logout', (req, res) => {
    const { usedBearer } = extractSessionAccountId(req);
    if (!isAllowedMutationRequest(req, usedBearer) && req.headers.origin) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.delete('/api/account', (req, res) => {
    const { accountId, usedBearer } = extractSessionAccountId(req);
    if (!accountId) {
      res.status(401).json({ error: 'Sessão não autenticada.' });
      return;
    }
    if (!isAllowedMutationRequest(req, usedBearer)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return;
    }
    const account = accountRegistry.get(accountId);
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
      accountRegistry.delete(accountId);
      writeAccountsImmediately();
      scheduleSaveUsersToDisk();
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/profile/check-nick', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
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

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const tagged = ws as WebSocket & { _isAliveFlag?: boolean };
    tagged._isAliveFlag = true;
    ws.on('pong', () => {
      tagged._isAliveFlag = true;
    });

    const client: ConnectedClient = {
      id: randomUUID(),
      ws,
      userCode: null,
      nick: 'Convidado',
      avatar: null,
      bio: null,
      appearOffline: false,
      isAppOwner: false,
      currentGame: null,
      roomId: null,
      pendingRoomId: null,
      participant: null,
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
        const userCode = sanitizeUserCode(parsed.payload.userCode || '');
        const nick = sanitizeNick(parsed.payload.nick || '');
        const avatar = sanitizeAvatar(parsed.payload.avatar);
        const bio = sanitizeBio(parsed.payload.bio);
        const appearOffline = Boolean(parsed.payload.appearOffline);
        const isAppOwner = Boolean(parsed.payload.isAppOwner);
        const currentGame = sanitizeGame(parsed.payload.currentGame);
        if (userCode.length < 4) return;

        const existingSavedNick = userRegistry.get(userCode)?.nick;
        const fallbackNick =
          existingSavedNick && !isNickTaken(existingSavedNick, userCode, null, client.id)
            ? existingSavedNick
            : 'Convidado';
        const nickConflict = isNickTaken(nick, userCode, null, client.id);
        const resolvedNick = nickConflict ? fallbackNick : nick;

        registerClientCode(
          client,
          userCode,
          resolvedNick,
          avatar,
          bio,
          appearOffline,
          isAppOwner,
          currentGame
        );
        sendJson(ws, {
          type: 'user:registered',
          payload: { userCode: client.userCode || userCode },
        });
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
        const targetCode = sanitizeUserCode(parsed.payload.friendCode || '');
        if (targetCode.length < 4) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Digite um código de amigo válido.' },
          });
          return;
        }
        if (client.userCode && targetCode === client.userCode) {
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
          fromUserCode: client.userCode || '',
          fromNick: client.nick,
          fromAvatar: client.avatar,
          fromIsAppOwner: client.isAppOwner,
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
                  fromIsAppOwner: reqRecord.fromIsAppOwner,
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
          sendJson(ws, {
            type: 'friend:added',
            payload: { friend: senderProfile },
          });
        }

        if (receiverProfile) {
          const senderSockets = onlineByUserCode.get(req.fromUserCode);
          if (senderSockets && senderSockets.size > 0) {
            for (const s of senderSockets) {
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
        const codes = Array.isArray(parsed.payload.friendCodes)
          ? parsed.payload.friendCodes.slice(0, 50)
          : [];
        const friends: FriendProfile[] = [];
        for (const rawCode of codes) {
          const code = sanitizeUserCode(String(rawCode || ''));
          if (!code) continue;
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
            });
          }
        }
        sendJson(ws, {
          type: 'friends:status',
          payload: { friends },
        });
        return;
      }

      if (parsed.type === 'friend:invite') {
        const targetCode = sanitizeUserCode(parsed.payload.friendCode || '');
        const targetRoomId = sanitizeRoomId(parsed.payload.roomId || '');
        const room = rooms.get(targetRoomId);
        if (room) {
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

        const targets = new Set<ConnectedClient>();
        const byCode = onlineByUserCode.get(targetCode);
        if (byCode) {
          for (const t of byCode) targets.add(t);
        }
        if (client.roomId) {
          const currentRoom = rooms.get(client.roomId);
          if (currentRoom) {
            for (const c of currentRoom.clients.values()) {
              if (c.userCode === targetCode) targets.add(c);
            }
          }
        }

        if (targets.size === 0) {
          sendJson(ws, {
            type: 'friend:error',
            payload: { message: 'Esse amigo está offline no momento.' },
          });
          return;
        }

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
          payload: { rooms: buildPublicRoomsList() },
        });
        return;
      }

      if (parsed.type === 'room:join') {
        const roomId = sanitizeRoomId(parsed.payload.roomId || '');
        const userCode = sanitizeUserCode(parsed.payload.userCode || '');
        const nick = sanitizeNick(parsed.payload.nick || '');
        const avatar = sanitizeAvatar(parsed.payload.avatar);
        const bio = sanitizeBio(parsed.payload.bio);
        const appearOffline = Boolean(parsed.payload.appearOffline);
        const isAppOwner = Boolean(parsed.payload.isAppOwner);
        const currentGame = sanitizeGame(parsed.payload.currentGame);
        const joinSource =
          parsed.payload.joinSource === 'friends'
            ? 'friends'
            : parsed.payload.joinSource === 'public'
              ? 'public'
              : 'link';
        const requestedPublic = Boolean(parsed.payload.isPublic);
        const requestedTitle = sanitizeRoomTitle(parsed.payload.roomTitle);

        const effectiveUserCode = userCode.length >= 4 ? userCode : client.userCode;
        if (isNickTaken(nick, effectiveUserCode, null, client.id)) {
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
            bio,
            appearOffline,
            isAppOwner,
            currentGame
          );
        } else {
          client.nick = nick;
          client.avatar = avatar;
          client.bio = bio;
          client.appearOffline = appearOffline;
          client.isAppOwner = isAppOwner;
          client.currentGame = currentGame;
        }

        if (client.roomId && client.roomId !== roomId) {
          leaveCurrentRoom(client);
        }
        if (client.pendingRoomId && client.pendingRoomId !== roomId) {
          cancelPendingJoin(client);
        }

        let room = rooms.get(roomId);
        if (!room) {
          room = {
            id: roomId,
            isPublic: requestedPublic,
            title: requestedTitle,
            createdAt: Date.now(),
            hostId: null,
            maxParticipants: null,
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

          const host = room.hostId ? room.clients.get(room.hostId) : null;
          if (host) {
            sendJson(host.ws, {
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
        if (!room || room.hostId !== client.id) return;

        const entry = room.pendingRequests.get(parsed.payload.requestId);
        if (!entry) return;
        room.pendingRequests.delete(parsed.payload.requestId);

        sendJson(ws, {
          type: 'room:join-request-resolved',
          payload: { requestId: parsed.payload.requestId },
        });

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
        if (!room || room.hostId !== client.id) return;

        const rawLimit = parsed.payload.maxParticipants;
        const normalized =
          rawLimit === null || rawLimit === 0
            ? null
            : Math.max(2, Math.min(50, Math.floor(Number(rawLimit))));

        room.maxParticipants = normalized;
        broadcastToRoom(room, {
          type: 'room:settings',
          payload: {
            hostId: room.hostId,
            maxParticipants: room.maxParticipants,
            isPublic: room.isPublic,
            roomTitle: room.title,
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
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.hostId !== client.id) return;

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
            hostId: room.hostId,
            maxParticipants: room.maxParticipants,
            isPublic: room.isPublic,
            roomTitle: room.title,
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
        if (!room || room.hostId !== client.id) return;

        const target = room.clients.get(parsed.payload.targetParticipantId);
        if (!target || !target.participant || target.id === client.id) return;

        client.participant = { ...client.participant, isHost: false };
        target.participant = { ...target.participant, isHost: true };
        room.hostId = target.id;

        broadcastToRoom(room, {
          type: 'room:settings',
          payload: {
            hostId: room.hostId,
            maxParticipants: room.maxParticipants,
            isPublic: room.isPublic,
            roomTitle: room.title,
          },
        });
        broadcastToRoom(room, {
          type: 'user:updated',
          payload: { participant: client.participant },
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
        if (!room || room.hostId !== client.id) return;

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
        if (!room || room.hostId !== client.id) return;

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

      if (parsed.type === 'room:leave') {
        leaveCurrentRoom(client);
        return;
      }

      if (parsed.type === 'profile:update') {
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
        const nextBio =
          parsed.payload.bio !== undefined
            ? sanitizeBio(parsed.payload.bio)
            : client.bio;
        const nextOwner =
          typeof parsed.payload.isAppOwner === 'boolean'
            ? parsed.payload.isAppOwner
            : client.isAppOwner;

        client.nick = nextNick;
        client.avatar = nextAvatar;
        client.bio = nextBio;
        client.isAppOwner = nextOwner;

        if (client.userCode) {
          userRegistry.set(client.userCode, {
            userCode: client.userCode,
            nick: nextNick,
            avatar: nextAvatar,
            bio: nextBio,
            isAppOwner: nextOwner,
            lastSeen: Date.now(),
          });
          scheduleSaveUsersToDisk();
        }
        if (client.roomId && client.participant) {
          const room = rooms.get(client.roomId);
          if (room) {
            client.participant = {
              ...client.participant,
              nick: nextNick,
              avatar: nextAvatar,
              bio: nextBio,
              isAppOwner: nextOwner,
            };
            broadcastToRoom(room, {
              type: 'user:updated',
              payload: { participant: client.participant },
            });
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
        client.participant = {
          ...client.participant,
          isSharingScreen: Boolean(parsed.payload.isSharingScreen),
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
    const publicDir = path.resolve(process.cwd(), 'public');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
    }
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir));
    }
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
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

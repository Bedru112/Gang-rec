import { useState } from 'react';
import {
  Check,
  Copy,
  DoorOpen,
  Gamepad2,
  Lock,
  MonitorUp,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import { SantaHatIcon } from '../data/badgesCatalog';
import type {
  FriendProfile,
  IncomingFriendRequest,
  IncomingJoinRequest,
  IncomingRoomInvite,
  IncomingScreenRequest,
} from '../types/room';
import { normalizeUserCode } from '../utils/avatar';
import { Avatar } from './Avatar';
import { BadgeCollectionSection } from './BadgeCollectionSection';
import { OwnerName } from './OwnerName';

interface TopLeftFriendBarProps {
  userCode: string;
  friends: FriendProfile[];
  friendFeedback: { type: 'error' | 'success'; text: string } | null;
  activeRoomId: string | null;
  isQuickAccount?: boolean;
  onAddFriend: (code: string) => void;
  onRemoveFriend: (code: string) => void;
  onInviteFriend: (friendCode: string, roomId: string) => void;
  onJoinFriendRoom: (roomId: string) => void;
  onRequestFriendScreen?: (friendCode: string) => void;
  screenRequestCooldowns?: Record<string, number>;
  onClearFeedback: () => void;
}

export function TopLeftFriendBar({
  userCode,
  friends,
  friendFeedback,
  activeRoomId,
  isQuickAccount = false,
  onAddFriend,
  onRemoveFriend,
  onInviteFriend,
  onJoinFriendRoom,
  onRequestFriendScreen,
  screenRequestCooldowns,
  onClearFeedback,
}: TopLeftFriendBarProps) {
  const { t } = useI18n();
  const [codeInput, setCodeInput] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedSelf, setCopiedSelf] = useState(false);
  const [selectedFriendCode, setSelectedFriendCode] = useState<string | null>(null);

  if (isQuickAccount) {
    return (
      <div
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0D0E13] border border-zinc-800 text-xs text-zinc-500 whitespace-nowrap"
        title={t('friends.ghostDisabledTitle')}
      >
        <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
        <span className="hidden sm:inline">{t('friends.ghostDisabledLong')}</span>
        <span className="sm:hidden">{t('friends.ghostDisabledShort')}</span>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = codeInput.trim();
    if (!trimmed) return;
    const normalized = normalizeUserCode(trimmed);
    onAddFriend(trimmed);
    setCodeInput('');
    if (!normalized.startsWith('GH-') && normalized !== 'HE-4255I') {
      setDrawerOpen(true);
    }
  };

  const handleCopySelfCode = async () => {
    try {
      await navigator.clipboard.writeText(userCode);
      setCopiedSelf(true);
      setTimeout(() => setCopiedSelf(false), 2000);
    } catch {
      // ignore
    }
  };

  const onlineCount = friends.filter((f) => f.online).length;

  return (
    <div className="relative flex items-center gap-2 min-w-0">
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1 bg-[#0D0E13] border border-zinc-800 rounded-md p-0.5"
      >
        <input
          type="text"
          value={codeInput}
          onChange={(e) => {
            if (friendFeedback) onClearFeedback();
            setCodeInput(e.target.value.toUpperCase());
          }}
          maxLength={16}
          placeholder={t('friends.codePlaceholder')}
          aria-label={t('friends.addAria')}
          className="w-36 sm:w-44 px-2 py-1 bg-transparent text-xs font-mono text-white placeholder:text-zinc-500 placeholder:font-sans focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
          title={t('friends.addTitle')}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('friends.addBtn')}</span>
        </button>
      </form>

      <button
        type="button"
        onClick={() => setDrawerOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          drawerOpen
            ? 'bg-zinc-800 border-zinc-600 text-white'
            : 'bg-[#0D0E13] border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700'
        }`}
        title={t('friends.listTitle')}
      >
        <Users className="w-3.5 h-3.5" />
        <span className="hidden md:inline">{t('friends.friendsBtn')}</span>
        <span className="font-mono text-[11px] text-zinc-400">
          {onlineCount > 0 ? `${onlineCount}/${friends.length}` : friends.length}
        </span>
      </button>

      {drawerOpen && (
        <div className="absolute left-0 top-full mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] rounded-lg bg-[#0D0E13] border border-zinc-800 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-display font-semibold text-white">
                {t('friends.drawerTitle')}
              </h3>
              <p className="text-[11px] text-zinc-500">
                {t('friends.yourFixedCode')}{' '}
                <span className="font-mono text-zinc-300">{userCode}</span>
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopySelfCode}
                className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                title={t('friends.copyCodeTitle')}
                aria-label={t('friends.copyCodeTitle')}
              >
                {copiedSelf ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                aria-label={t('friends.closeAria')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {friendFeedback && (
            <div
              className={`px-4 py-2 text-xs flex items-center justify-between gap-2 border-b ${
                friendFeedback.type === 'error'
                  ? 'bg-red-950/60 border-red-900/60 text-red-200'
                  : 'bg-emerald-950/50 border-emerald-900/50 text-emerald-200'
              }`}
            >
              <span>{friendFeedback.text}</span>
              <button
                type="button"
                onClick={onClearFeedback}
                className="text-zinc-300 hover:text-white shrink-0"
                aria-label={t('auth.discordSetupCloseAria')}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="max-h-72 overflow-y-auto divide-y divide-zinc-800/60">
            {friends.length === 0 ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs text-zinc-400">
                  {t('friends.emptyTitle')}
                </p>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  {t('friends.emptyDesc')}
                </p>
              </div>
            ) : (
              friends.map((friend) => (
                <div
                  key={friend.userCode}
                  className="p-3 flex items-center justify-between gap-3 hover:bg-zinc-900/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedFriendCode((prev) =>
                        prev === friend.userCode ? null : friend.userCode
                      )
                    }
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group/friend"
                  >
                    <Avatar src={friend.avatar} nick={friend.nick} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <OwnerName
                          nick={friend.nick}
                          isAppOwner={friend.isAppOwner}
                          hasRedName={friend.hasRedName}
                          nameColor={friend.nameColor}
                          nameEffect={friend.nameEffect}
                          nameTag={friend.nameTag}
                          hasDiscord={friend.hasDiscord}
                          equippedBadges={friend.equippedBadges}
                          className="text-sm font-medium text-white group-hover/friend:underline"
                        />
                        <span
                          className={`text-[11px] shrink-0 ${
                            friend.online ? 'text-emerald-400' : 'text-zinc-500'
                          }`}
                        >
                          ·{' '}
                          {friend.online
                            ? friend.currentRoomId
                              ? t('friends.roomLabel', { roomId: friend.currentRoomId })
                              : t('friends.online')
                            : t('friends.offline')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
                        <Lock className="w-2.5 h-2.5 shrink-0" />
                        <span>{friend.userCode}</span>
                        {friend.online && friend.currentGame && (
                          <span className="inline-flex items-center gap-1 text-violet-300 font-sans truncate">
                            · <Gamepad2 className="w-3 h-3 shrink-0" /> {friend.currentGame}
                          </span>
                        )}
                      </div>
                      {friend.bio && (
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {friend.bio}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {friend.online && onRequestFriendScreen && !friend.isSharingScreen && (() => {
                      const until = screenRequestCooldowns?.[normalizeUserCode(friend.userCode)] ?? 0;
                      const cooldownSec = until > Date.now() ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : 0;
                      return (
                        <button
                          type="button"
                          disabled={cooldownSec > 0}
                          onClick={() => onRequestFriendScreen(friend.userCode)}
                          className={`inline-flex items-center gap-1 p-1.5 rounded-md transition-colors ${
                            cooldownSec > 0
                              ? 'bg-zinc-900 text-zinc-500 cursor-not-allowed border border-zinc-800'
                              : 'bg-zinc-800 text-zinc-200 hover:text-white hover:bg-zinc-700'
                          }`}
                          title={
                            cooldownSec > 0
                              ? t('friends.waitSecTitle', { sec: cooldownSec })
                              : t('friends.askScreenTitle', { nick: friend.nick })
                          }
                          aria-label={
                            cooldownSec > 0
                              ? t('friends.waitSecTitle', { sec: cooldownSec })
                              : t('friends.askScreenAria')
                          }
                        >
                          <MonitorUp className="w-3.5 h-3.5" />
                          {cooldownSec > 0 && (
                            <span className="text-[10px] font-mono leading-none pr-0.5">
                              {cooldownSec}s
                            </span>
                          )}
                        </button>
                      );
                    })()}

                    {activeRoomId && friend.online && friend.currentRoomId !== activeRoomId && (
                      <button
                        type="button"
                        onClick={() => onInviteFriend(friend.userCode, activeRoomId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                        title={t('friends.inviteTitle')}
                      >
                        <Send className="w-3 h-3" />
                        <span>{t('friends.inviteBtn')}</span>
                      </button>
                    )}

                    {friend.currentRoomId && friend.currentRoomId !== activeRoomId && (
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          onJoinFriendRoom(friend.currentRoomId!);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-zinc-800 text-white text-[11px] font-medium hover:bg-zinc-700 transition-colors whitespace-nowrap"
                        title={t('friends.requestJoinTitle', { roomId: friend.currentRoomId })}
                      >
                        <DoorOpen className="w-3 h-3" />
                        <span>{t('friends.requestJoinBtn')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemoveFriend(friend.userCode)}
                      className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-colors"
                      title={t('friends.removeTitle')}
                      aria-label={t('friends.removeTitle')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {(() => {
            const inspectedFriend = selectedFriendCode
              ? friends.find((f) => f.userCode === selectedFriendCode) ?? null
              : null;
            if (!inspectedFriend) return null;
            return (
              <div className="border-t border-zinc-800 bg-[#090A0E] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="relative shrink-0">
                      <Avatar src={inspectedFriend.avatar} nick={inspectedFriend.nick} size="sm" />
                      {inspectedFriend.equippedBadges?.includes('christmas_santa') && (
                        <span className="pointer-events-none absolute -top-2 -right-1.5">
                          <SantaHatIcon size={16} tilted />
                        </span>
                      )}
                    </div>
                    <OwnerName
                      nick={inspectedFriend.nick}
                      isAppOwner={inspectedFriend.isAppOwner}
                      hasRedName={inspectedFriend.hasRedName}
                      nameColor={inspectedFriend.nameColor}
                      nameEffect={inspectedFriend.nameEffect}
                      nameTag={inspectedFriend.nameTag}
                      hasDiscord={inspectedFriend.hasDiscord}
                      equippedBadges={inspectedFriend.equippedBadges}
                      className="text-xs font-semibold text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedFriendCode(null)}
                    className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800"
                    aria-label={t('common.close')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {inspectedFriend.bio && (
                  <p className="text-[11px] text-zinc-300 leading-snug">{inspectedFriend.bio}</p>
                )}
                <BadgeCollectionSection
                  unlockedBadges={inspectedFriend.unlockedBadges ?? []}
                  equippedBadges={inspectedFriend.equippedBadges ?? []}
                  interactive={false}
                  compact
                />
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

export function IncomingNotificationsStack({
  friendRequests,
  roomInvites,
  joinRequests,
  screenRequests,
  activeRoomId,
  onRespondFriendRequest,
  onAcceptRoomInvite,
  onDismissRoomInvite,
  onRespondJoinRequest,
  onAcceptScreenRequest,
  onDismissScreenRequest,
}: {
  friendRequests: IncomingFriendRequest[];
  roomInvites: IncomingRoomInvite[];
  joinRequests: IncomingJoinRequest[];
  screenRequests: IncomingScreenRequest[];
  activeRoomId: string | null;
  onRespondFriendRequest: (requestId: string, accept: boolean) => void;
  onAcceptRoomInvite: (roomId: string, inviteId: string) => void;
  onDismissRoomInvite: (inviteId: string) => void;
  onRespondJoinRequest: (requestId: string, accept: boolean) => void;
  onAcceptScreenRequest: (req: IncomingScreenRequest) => void;
  onDismissScreenRequest: (requestId: string) => void;
}) {
  const { t } = useI18n();

  if (
    friendRequests.length === 0 &&
    roomInvites.length === 0 &&
    joinRequests.length === 0 &&
    screenRequests.length === 0
  ) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0">
      {/* Screen-share nudge requests from friends */}
      {screenRequests.map((req) => (
        <div
          key={req.id}
          className="rounded-lg bg-[#0D0E13] border border-zinc-700 p-3.5 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar src={req.fromAvatar} nick={req.fromNick} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
                <MonitorUp className="w-3.5 h-3.5 shrink-0" />
                <span>{t('notif.screenRequestTitle')}</span>
              </div>
              <div className="text-xs font-medium text-white truncate mt-0.5">
                <OwnerName
                  nick={req.fromNick}
                  isAppOwner={req.fromIsAppOwner}
                  hasRedName={req.fromHasRedName}
                  nameColor={req.fromNameColor}
                  nameEffect={req.fromNameEffect}
                  nameTag={req.fromNameTag}
                  hasDiscord={req.fromHasDiscord}
                  equippedBadges={req.fromEquippedBadges}
                />{' '}
                {t('notif.requestedYourScreen')}
              </div>
              <div className="text-[11px] font-mono text-zinc-400">
                {req.roomId ? t('friends.roomLabel', { roomId: req.roomId }) : req.fromUserCode}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onAcceptScreenRequest(req)}
              className="px-3 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
            >
              {activeRoomId
                ? t('notif.shareBtn')
                : req.roomId
                  ? t('common.enter')
                  : t('common.ok')}
            </button>
            <button
              type="button"
              onClick={() => onDismissScreenRequest(req.id)}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              aria-label={t('notif.closeScreenRequestAria')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}

      {/* Host: Join requests from friends knocking to enter the call */}
      {joinRequests.map((req) => (
        <div
          key={req.requestId}
          className="rounded-lg bg-[#0D0E13] border border-zinc-700 p-3.5 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar src={req.avatar} nick={req.nick} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{t('notif.joinRequestTitle')}</span>
              </div>
              <div className="text-xs font-medium text-white truncate mt-0.5">
                <OwnerName
                  nick={req.nick}
                  isAppOwner={req.isAppOwner}
                  hasRedName={req.hasRedName}
                  nameColor={req.nameColor}
                  nameEffect={req.nameEffect}
                  nameTag={req.nameTag}
                  hasDiscord={req.hasDiscord}
                  equippedBadges={req.equippedBadges}
                />
              </div>
              <div className="text-[11px] font-mono text-zinc-400">
                {req.userCode}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onRespondJoinRequest(req.requestId, true)}
              className="px-3 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
            >
              {t('notif.accept')}
            </button>
            <button
              type="button"
              onClick={() => onRespondJoinRequest(req.requestId, false)}
              className="px-2.5 py-1.5 rounded-md bg-zinc-800 text-zinc-300 text-xs font-medium hover:bg-zinc-700 hover:text-white transition-colors whitespace-nowrap"
            >
              {t('notif.decline')}
            </button>
          </div>
        </div>
      ))}

      {/* Incoming Friend Requests */}
      {friendRequests.map((req) => (
        <div
          key={req.id}
          className="rounded-lg bg-[#0D0E13] border border-zinc-700 p-3.5 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar src={req.fromAvatar} nick={req.fromNick} size="sm" />
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-400">{t('notif.friendRequestTitle')}</p>
              <div className="text-xs font-semibold text-white truncate">
                <OwnerName
                  nick={req.fromNick}
                  isAppOwner={req.fromIsAppOwner}
                  hasRedName={req.fromHasRedName}
                  nameColor={req.fromNameColor}
                  nameEffect={req.fromNameEffect}
                  nameTag={req.fromNameTag}
                  hasDiscord={req.fromHasDiscord}
                  equippedBadges={req.fromEquippedBadges}
                />
              </div>
              <p className="text-[11px] font-mono text-zinc-500">
                {req.fromUserCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onRespondFriendRequest(req.id, true)}
              className="px-3 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
            >
              {t('notif.accept')}
            </button>
            <button
              type="button"
              onClick={() => onRespondFriendRequest(req.id, false)}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              aria-label={t('notif.declineFriendAria')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}

      {/* Incoming Room Invites */}
      {roomInvites.map((inv) => (
        <div
          key={inv.id}
          className="rounded-lg bg-[#0D0E13] border border-zinc-700 p-3.5 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar src={inv.fromAvatar} nick={inv.fromNick} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {t('notif.invitedYouToRoom', { nick: inv.fromNick })}
              </p>
              <p className="text-[11px] font-mono text-zinc-400">
                {inv.roomId} · {inv.fromUserCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onAcceptRoomInvite(inv.roomId, inv.id)}
              className="px-3 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
            >
              {t('common.enter')}
            </button>
            <button
              type="button"
              onClick={() => onDismissRoomInvite(inv.id)}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              aria-label={t('notif.declineInviteAria')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

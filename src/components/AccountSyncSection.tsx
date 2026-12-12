import { useState } from 'react';
import {
  Check,
  Cloud,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { OAuthSetupPrompt } from '../hooks/useAccountAuth';
import { useI18n } from '../i18n/LanguageContext';
import type {
  LocalSavedAccountSlot,
  OAuthProvider,
  SavedAccountProfile,
} from '../types/room';
import { Avatar } from './Avatar';
import { OwnerName } from './OwnerName';

interface AccountSyncSectionProps {
  account: SavedAccountProfile | null;
  activeSlot?: LocalSavedAccountSlot | null;
  savedAccounts?: LocalSavedAccountSlot[];
  maxSavedAccounts?: number;
  syncing: boolean;
  connectingProvider: OAuthProvider | null;
  setupPrompt: OAuthSetupPrompt | null;
  onConnect: (provider: OAuthProvider) => void;
  onCreateLocalAccount?: (
    nick: string
  ) => Promise<{ ok: boolean; error?: string; slot?: LocalSavedAccountSlot }>;
  onSwitchAccount?: (slotId: string) => void | Promise<boolean>;
  onSyncNow: () => void;
  onLogout: (slotId?: string) => void;
  onDeleteAccount?: (slotId?: string) => Promise<boolean>;
  onDismissSetupPrompt: () => void;
  compact?: boolean;
}

function DiscordIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="#5865F2" aria-hidden="true">
      <path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.02.06.03.09.02 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z" />
    </svg>
  );
}

export function AccountSyncSection({
  account,
  activeSlot,
  savedAccounts = [],
  maxSavedAccounts = 3,
  syncing,
  connectingProvider,
  setupPrompt,
  onConnect,
  onCreateLocalAccount,
  onSwitchAccount,
  onSyncNow,
  onLogout,
  onDeleteAccount,
  onDismissSetupPrompt,
  compact = false,
}: AccountSyncSectionProps) {
  const { t } = useI18n();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [switchingSlotId, setSwitchingSlotId] = useState<string | null>(null);
  const [showCreateLocal, setShowCreateLocal] = useState(false);
  const [localNick, setLocalNick] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [creatingLocal, setCreatingLocal] = useState(false);

  const discord = account?.providers.discord;
  const isDiscordActive = activeSlot ? activeSlot.kind === 'discord' : Boolean(account);
  const isLocalActive = activeSlot?.kind === 'local';
  const atLimit = savedAccounts.length >= maxSavedAccounts;

  const handleConfirmDelete = async () => {
    if (!onDeleteAccount || deleting) return;
    setDeleting(true);
    try {
      const ok = await onDeleteAccount(activeSlot?.slotId);
      if (ok) {
        setConfirmDelete(false);
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleSwitchClick = async (slotId: string) => {
    if (!onSwitchAccount || switchingSlotId) return;
    setSwitchingSlotId(slotId);
    try {
      await onSwitchAccount(slotId);
      setConfirmDelete(false);
    } finally {
      setSwitchingSlotId(null);
    }
  };

  const handleCreateLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateLocalAccount || creatingLocal) return;
    setLocalError(null);
    setCreatingLocal(true);
    try {
      const res = await onCreateLocalAccount(localNick);
      if (!res.ok) {
        setLocalError(res.error || t('auth.createFailed'));
        return;
      }
      setLocalNick('');
      setShowCreateLocal(false);
    } finally {
      setCreatingLocal(false);
    }
  };

  return (
    <div
      className={
        compact
          ? 'space-y-3'
          : 'rounded-lg bg-[#070709] border border-zinc-800 p-3.5 space-y-3'
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            {account ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span>
                  {isLocalActive
                    ? t('account.savedLocalTitle')
                    : t('account.savedDiscordTitle')}
                </span>
              </>
            ) : (
              <>
                <Cloud className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span>{t('account.saveOrSwitchTitle', { max: maxSavedAccounts })}</span>
              </>
            )}
          </div>
          <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
            {isLocalActive
              ? t('account.savedLocalDesc')
              : account
                ? t('account.savedDiscordDesc')
                : t('account.saveOrSwitchDesc')}
          </p>
        </div>

        {account && isDiscordActive && (
          <button
            type="button"
            onClick={onSyncNow}
            disabled={syncing}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors disabled:opacity-50 shrink-0"
            title={t('account.syncNow')}
            aria-label={t('account.syncNow')}
          >
            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t('account.syncShort')}</span>
          </button>
        )}
      </div>

      {account ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#070709] border border-zinc-800">
            <div className="flex items-center gap-2 min-w-0">
              {isLocalActive ? (
                <Avatar src={account.avatar} nick={account.nick} size="xs" />
              ) : discord?.avatarUrl ? (
                <img
                  src={discord.avatarUrl}
                  alt={discord.name}
                  width={20}
                  height={20}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover shrink-0"
                />
              ) : (
                <DiscordIcon />
              )}
              <OwnerName
                nick={isLocalActive ? account.nick : discord?.name || account.nick}
                isAppOwner={account.isAppOwner}
                hasRedName={account.hasRedName}
                nameColor={account.nameColor}
                nameEffect={account.nameEffect}
                nameTag={account.nameTag}
                hasDiscord={Boolean(account.providers.discord)}
                className="text-xs font-medium text-zinc-100"
              />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium shrink-0">
              <Check className="w-3.5 h-3.5" />
              <span>{isLocalActive ? t('auth.localBadge') : t('account.connected')}</span>
            </span>
          </div>

          {isLocalActive && (
            <button
              type="button"
              onClick={() => onConnect('discord')}
              disabled={connectingProvider !== null}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-100 hover:bg-zinc-800 hover:border-zinc-700 transition-colors disabled:opacity-50"
            >
              {connectingProvider === 'discord' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <DiscordIcon />
              )}
              <span>{t('account.linkDiscordOptional')}</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onLogout(activeSlot?.slotId)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('auth.logout')}</span>
            </button>

            {onDeleteAccount && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-red-950/30 border border-red-900/50 text-xs font-medium text-red-300 hover:text-red-200 hover:bg-red-950/60 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('auth.deleteAccount')}</span>
              </button>
            )}
          </div>

          {confirmDelete && onDeleteAccount && (
            <div className="rounded-md bg-red-950/40 border border-red-900/60 p-2.5 space-y-2">
              <p className="text-[11px] text-red-200 leading-snug">
                {t('account.confirmDeleteMsg')}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleConfirmDelete()}
                  disabled={deleting}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-600 text-white text-[11px] font-semibold hover:bg-red-500 transition-colors disabled:opacity-50"
                >
                  {deleting ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Trash2 className="w-3 h-3" />
                  )}
                  <span>{t('account.confirmDeleteBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="px-2.5 py-1.5 rounded-md bg-zinc-800 text-zinc-200 text-[11px] hover:bg-zinc-700 transition-colors"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onConnect('discord')}
            disabled={connectingProvider !== null || atLimit}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-100 hover:bg-zinc-800 hover:border-zinc-700 transition-colors disabled:opacity-50"
          >
            {connectingProvider === 'discord' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <DiscordIcon />
            )}
            <span>{t('auth.loginWithDiscord')}</span>
          </button>

          {onCreateLocalAccount && !atLimit && (
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                setShowCreateLocal((v) => !v);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#070709] border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t('account.createWithoutDiscord')}</span>
            </button>
          )}
        </div>
      )}

      {/* Account Switcher (up to 3 accounts) */}
      {(savedAccounts.length > 0 || (account && !atLimit)) && (
        <div className="pt-2.5 border-t border-zinc-800/80 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-zinc-400">
              {t('account.switchCount', {
                count: savedAccounts.length,
                max: maxSavedAccounts,
              })}
            </span>
            {!atLimit && (
              <div className="flex items-center gap-2">
                {account && onCreateLocalAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setShowCreateLocal((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 hover:text-white transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{t('account.withoutDiscordShort')}</span>
                  </button>
                )}
                {account && (
                  <button
                    type="button"
                    onClick={() => onConnect('discord')}
                    disabled={connectingProvider !== null}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8C98FF] hover:text-white transition-colors disabled:opacity-50"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Discord</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {showCreateLocal && onCreateLocalAccount && !atLimit && (
            <form
              onSubmit={handleCreateLocal}
              className="p-2.5 rounded-md bg-[#070709] border border-zinc-800 space-y-2"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={localNick}
                  onChange={(e) => {
                    setLocalError(null);
                    setLocalNick(e.target.value);
                  }}
                  maxLength={24}
                  placeholder={t('auth.nickPlaceholder')}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[#0D0E13] border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                />
                <button
                  type="submit"
                  disabled={creatingLocal}
                  className="px-3 py-1.5 rounded-md bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 disabled:opacity-50 shrink-0"
                >
                  {creatingLocal ? '...' : t('account.createBtn')}
                </button>
              </div>
              {localError && <p className="text-[11px] text-red-400">{localError}</p>}
            </form>
          )}

          {savedAccounts.length > 0 && (
            <div className="space-y-1.5">
              {savedAccounts.map((slot) => {
                const isCurrent = activeSlot?.slotId === slot.slotId;
                return (
                  <div
                    key={slot.slotId}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border ${
                      isCurrent
                        ? 'bg-zinc-900 border-zinc-600'
                        : 'bg-[#070709] border-zinc-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar
                        src={slot.avatar || slot.providers.discord?.avatarUrl || null}
                        nick={slot.nick}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <OwnerName
                            nick={slot.nick}
                            isAppOwner={slot.isAppOwner}
                            hasRedName={slot.hasRedName}
                            nameColor={slot.nameColor}
                            nameEffect={slot.nameEffect}
                            nameTag={slot.nameTag}
                            hasDiscord={slot.kind === 'discord' || Boolean(slot.providers.discord)}
                            className="text-xs font-medium text-zinc-100"
                          />
                          <span className="text-[10px] text-zinc-500 shrink-0">
                            {slot.kind === 'discord' ? 'Discord' : t('auth.localBadge')}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500">
                          {slot.userCode}
                        </div>
                      </div>
                    </div>

                    {isCurrent ? (
                      <span className="text-[10px] font-medium text-emerald-400 shrink-0">
                        {t('auth.activeBadge')}
                      </span>
                    ) : (
                      onSwitchAccount && (
                        <button
                          type="button"
                          disabled={switchingSlotId !== null}
                          onClick={() => void handleSwitchClick(slot.slotId)}
                          className="px-2.5 py-1 rounded-md bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-50 shrink-0"
                        >
                          {switchingSlotId === slot.slotId ? '...' : t('auth.switchBtn')}
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {atLimit && (
            <p className="text-[11px] text-zinc-500">
              {t('account.limitReachedShort', { max: maxSavedAccounts })}
            </p>
          )}
        </div>
      )}

      {setupPrompt && !account && (
        <div className="rounded-md bg-amber-950/30 border border-amber-500/30 p-2.5 text-[11px] text-amber-100 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold">
              {t('account.discordSetupTitle')}
            </span>
            <button
              type="button"
              onClick={onDismissSetupPrompt}
              className="text-amber-300 hover:text-white shrink-0"
              aria-label={t('auth.discordSetupCloseAria')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-amber-200/80 leading-relaxed">
            {t('account.discordSetupPrefix')}{' '}
            <code className="font-mono bg-black/40 px-1 rounded">
              DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET
            </code>{' '}
            {t('account.discordSetupSuffix')}
          </p>
          <div className="font-mono text-[10px] bg-black/50 px-2 py-1 rounded break-all select-all text-zinc-200">
            {setupPrompt.redirectUri}
          </div>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Ghost,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { OAuthSetupPrompt } from '../hooks/useAccountAuth';
import { useI18n } from '../i18n/LanguageContext';
import {
  QUICK_ACCOUNT_AVATAR,
  QUICK_ACCOUNT_NICK,
  type AnyAppTheme,
  type CustomThemeDefinition,
  type LocalSavedAccountSlot,
  type OAuthProvider,
  type SavedAccountProfile,
} from '../types/room';
import { AppUpdateBanner } from './AppUpdateBanner';
import { Avatar } from './Avatar';
import { LanguageSwitcher } from './LanguageSwitcher';
import type { LegalTab } from './LegalModal';
import { OwnerName } from './OwnerName';
import { PromoBannerCarousel } from './PromoBannerCarousel';
import { ThemeSwitcher } from './ThemeSwitcher';

interface WelcomeAuthScreenProps {
  account: SavedAccountProfile | null;
  activeSlot: LocalSavedAccountSlot | null;
  savedAccounts: LocalSavedAccountSlot[];
  maxSavedAccounts: number;
  loading: boolean;
  connectingProvider: OAuthProvider | null;
  setupPrompt: OAuthSetupPrompt | null;
  invitedRoomCode: string | null;
  onConnectDiscord: () => void;
  onCreateLocalAccount: (
    nick: string
  ) => Promise<{ ok: boolean; error?: string; slot?: LocalSavedAccountSlot }>;
  onSwitchAccount: (slotId: string) => Promise<boolean>;
  onContinueWithAccount: () => void;
  onEnterQuickAccount: () => void;
  onContinueGuest: () => void;
  onLogout: (slotId?: string) => void;
  onDeleteAccount: (slotId?: string) => Promise<boolean>;
  onDismissSetupPrompt: () => void;
  onOpenLegal: (tab: LegalTab) => void;
  onReopenCookieBanner: () => void;
  theme: AnyAppTheme;
  customThemes?: CustomThemeDefinition[];
  pendingUpdateBuildId?: string | null;
  onRestartToUpdate?: () => void;
  onHighlightChristmasEvent?: () => void;
  onChangeTheme: (theme: AnyAppTheme) => void;
  onOpenThemesStore?: () => void;
  onOpenFeedback?: () => void;
  onOpenSettings?: () => void;
}

function DiscordIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.02.06.03.09.02 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z" />
    </svg>
  );
}

export function WelcomeAuthScreen({
  account,
  activeSlot,
  savedAccounts,
  maxSavedAccounts,
  loading,
  connectingProvider,
  setupPrompt,
  invitedRoomCode,
  onConnectDiscord,
  onCreateLocalAccount,
  onSwitchAccount,
  onContinueWithAccount,
  onEnterQuickAccount,
  onContinueGuest,
  onLogout,
  onDeleteAccount,
  onDismissSetupPrompt,
  onOpenLegal,
  onReopenCookieBanner,
  theme,
  customThemes = [],
  pendingUpdateBuildId = null,
  onRestartToUpdate,
  onHighlightChristmasEvent,
  onChangeTheme,
  onOpenThemesStore,
  onOpenFeedback,
  onOpenSettings,
}: WelcomeAuthScreenProps) {
  const { t, currentOption } = useI18n();
  const [mode, setMode] = useState<'create' | 'login'>('create');
  const [showAddAccountForm, setShowAddAccountForm] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [localNick, setLocalNick] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [creatingLocal, setCreatingLocal] = useState(false);
  const [switchingSlotId, setSwitchingSlotId] = useState<string | null>(null);
  const [confirmDeleteSlotId, setConfirmDeleteSlotId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const discord = account?.providers.discord;
  const hasSavedAccounts = savedAccounts.length > 0;
  const atAccountLimit = savedAccounts.length >= maxSavedAccounts;
  const showAuthForm = !hasSavedAccounts || showAddAccountForm;

  const handleConfirmDelete = async (slotId?: string) => {
    if (deleting) return;
    setDeleting(true);
    try {
      const ok = await onDeleteAccount(slotId);
      if (ok) {
        setConfirmDeleteSlotId(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateDiscordClick = () => {
    if (!acceptedTerms) {
      setTermsError(t('auth.termsCheckboxError'));
      return;
    }
    setTermsError(null);
    setLocalError(null);
    onConnectDiscord();
  };

  const handleCreateLocalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedTerms) {
      setTermsError(t('auth.termsCheckboxError'));
      return;
    }
    setTermsError(null);
    setLocalError(null);
    setCreatingLocal(true);
    try {
      const res = await onCreateLocalAccount(localNick);
      if (!res.ok) {
        setLocalError(res.error || t('auth.createFailed'));
        return;
      }
      setLocalNick('');
      setShowAddAccountForm(false);
      onContinueWithAccount();
    } finally {
      setCreatingLocal(false);
    }
  };

  const handleSwitchAndStayOrEnter = async (slotId: string, enterAfter: boolean) => {
    setSwitchingSlotId(slotId);
    try {
      const ok = await onSwitchAccount(slotId);
      if (ok && enterAfter) {
        onContinueWithAccount();
      }
    } finally {
      setSwitchingSlotId(null);
    }
  };

  const renderQuickAccountRow = () => (
    <div className="rounded-md bg-[#070709] border border-zinc-800 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <Avatar src={QUICK_ACCOUNT_AVATAR} nick={QUICK_ACCOUNT_NICK} size="sm" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-white">{t('auth.quickAccountLabel')}</span>
            <span className="text-zinc-600" aria-hidden="true">·</span>
            <span className="font-mono text-zinc-400">{QUICK_ACCOUNT_NICK}</span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
            {t('auth.quickAccountDesc')}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onEnterQuickAccount}
        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap"
      >
        <Ghost className="w-3.5 h-3.5 text-zinc-300" />
        <span>
          {invitedRoomCode
            ? t('auth.joinQuickRoom', { room: invitedRoomCode })
            : t('auth.enterQuick')}
        </span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const renderSavedAccountsSwitcher = () => {
    if (savedAccounts.length === 0) return null;

    return (
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <RefreshCw className="w-3.5 h-3.5 text-zinc-500" />
            <span>
              {t('auth.savedAccountsCount', {
                count: savedAccounts.length,
                max: maxSavedAccounts,
              })}
            </span>
          </span>
          {!atAccountLimit && !showAddAccountForm && (
            <button
              type="button"
              onClick={() => {
                setTermsError(null);
                setLocalError(null);
                setShowAddAccountForm(true);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-white hover:text-zinc-300 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('auth.addAccount')}</span>
            </button>
          )}
        </div>

        <div className="divide-y divide-zinc-800/80 rounded-md border border-zinc-800 bg-[#070709] overflow-hidden">
          {savedAccounts.map((slot) => {
            const isCurrent = activeSlot?.slotId === slot.slotId;
            const slotDiscord = slot.providers.discord;
            const isConfirming = confirmDeleteSlotId === slot.slotId;

            return (
              <div
                key={slot.slotId}
                className={`p-3 transition-colors ${isCurrent ? 'bg-zinc-900/60' : ''}`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      src={slot.avatar || slotDiscord?.avatarUrl || null}
                      nick={slot.nick}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <OwnerName
                          nick={slot.nick}
                          isAppOwner={slot.isAppOwner}
                          hasRedName={slot.hasRedName}
                          nameColor={slot.nameColor}
                          nameEffect={slot.nameEffect}
                          nameTag={slot.nameTag}
                          hasDiscord={slot.kind === 'discord' || Boolean(slot.providers.discord)}
                          equippedBadges={slot.equippedBadges}
                          className="text-xs sm:text-sm font-semibold text-white"
                        />
                        {isCurrent && (
                          <span className="text-[11px] font-medium text-emerald-400">
                            · {t('auth.activeBadge')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500 mt-0.5">
                        <span className="font-mono text-zinc-400">{slot.userCode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          {slot.kind === 'discord' ? (
                            <>
                              <DiscordIcon className="w-3 h-3 text-[#5865F2]" />
                              <span>Discord</span>
                            </>
                          ) : (
                            <span>{t('auth.localBadge')}</span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isCurrent && (
                      <>
                        <button
                          type="button"
                          disabled={switchingSlotId !== null}
                          onClick={() => void handleSwitchAndStayOrEnter(slot.slotId, !activeSlot)}
                          className="px-2.5 py-1 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-50"
                        >
                          {switchingSlotId === slot.slotId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : activeSlot ? (
                            t('auth.switchBtn')
                          ) : (
                            t('auth.useBtn')
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onLogout(slot.slotId)}
                          className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                          title={t('auth.removeFromListTitle', { nick: slot.nick })}
                          aria-label={t('auth.removeFromListTitle', { nick: slot.nick })}
                        >
                          <LogOut className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlotId(slot.slotId)}
                          className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-300 hover:border-red-900/60 transition-colors"
                          title={t('auth.deleteAccountTitle', { nick: slot.nick })}
                          aria-label={t('auth.deleteAccountTitle', { nick: slot.nick })}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isConfirming && !isCurrent && (
                  <div className="mt-2.5 pt-2.5 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-red-300">
                      {t('auth.deleteSlotConfirm')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleConfirmDelete(slot.slotId)}
                        disabled={deleting}
                        className="px-2.5 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold hover:bg-red-500 disabled:opacity-50"
                      >
                        {deleting ? t('auth.deleting') : t('auth.confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlotId(null)}
                        disabled={deleting}
                        className="px-2.5 py-1 rounded-md bg-zinc-800 text-zinc-200 text-[11px] hover:bg-zinc-700"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {atAccountLimit && (
          <p className="text-[11px] text-zinc-500">
            {t('auth.accountLimitReached', { max: maxSavedAccounts })}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 bg-[#070709]">
        <div className="max-w-5xl mx-auto px-4 min-h-14 py-2 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <img
              src="/assets/aistudio/REC_preview_rev_1_6d6be4fe.png"
              alt="gang rec logo"
              width={28}
              height={28}
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded-md object-cover shrink-0"
            />
            <span className="text-sm font-display font-bold tracking-tight text-white">
              gang rec
            </span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {invitedRoomCode && (
              <div className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
                {t('prompt.invitePrefix')}{' '}
                <span className="font-mono font-semibold text-white">{invitedRoomCode}</span>
              </div>
            )}
            <LanguageSwitcher compact />
            <ThemeSwitcher
              theme={theme}
              customThemes={customThemes}
              onChangeTheme={onChangeTheme}
              onOpenThemesStore={onOpenThemesStore}
              compact={false}
            />
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                title={t('common.settings')}
                aria-label={t('common.settings')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t('common.settings')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-6 sm:py-8">
        <div className="w-full max-w-3xl space-y-4">
          {pendingUpdateBuildId && onRestartToUpdate && (
            <AppUpdateBanner
              visible
              onRestartToUpdate={onRestartToUpdate}
            />
          )}

          <PromoBannerCarousel
            compact
            isChristmasActive={theme === 'christmas'}
            onHighlightChristmasEvent={onHighlightChristmasEvent}
          />

          <div className="w-full max-w-md mx-auto space-y-4">
          {currentOption.isPartial && (
            <div className="px-3 py-2 rounded-md bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200">
              {t('lang.partialNotice')}
            </div>
          )}

          {loading ? (
            <div className="rounded-lg bg-[#0D0E13] border border-zinc-800 p-8 text-center space-y-3">
              <Loader2 className="w-5 h-5 text-zinc-300 animate-spin mx-auto" />
              <p className="text-xs text-zinc-400">{t('auth.loadingDiscord')}</p>
            </div>
          ) : !showAuthForm ? (
            <div className="rounded-lg bg-[#0D0E13] border border-zinc-800 p-5 space-y-4">
              {account && activeSlot ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-emerald-400">
                      {activeSlot.kind === 'discord'
                        ? t('auth.accountReadyDiscord')
                        : t('auth.accountReadyLocal')}
                    </span>
                    <span className="font-mono text-zinc-500">{account.userCode}</span>
                  </div>

                  <div className="space-y-1">
                    <h1 className="text-lg sm:text-xl font-display font-semibold tracking-tight text-white">
                      {t('auth.welcomeBack')}
                    </h1>
                    <p className="text-xs text-zinc-400">
                      {activeSlot.kind === 'discord'
                        ? t('auth.welcomeBackDiscord')
                        : t('auth.welcomeBackLocal')}
                    </p>
                  </div>

                  <div className="rounded-md bg-[#070709] border border-zinc-800 p-3.5 flex items-center gap-3">
                    <Avatar
                      src={account.avatar || discord?.avatarUrl || null}
                      nick={account.nick || discord?.name || 'GR'}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <OwnerName
                        nick={account.nick || discord?.name || t('common.guest')}
                        isAppOwner={account.isAppOwner}
                        hasRedName={account.hasRedName}
                        nameColor={account.nameColor}
                        nameEffect={account.nameEffect}
                        nameTag={account.nameTag}
                        hasDiscord={Boolean(account.providers.discord)}
                        equippedBadges={account.equippedBadges}
                        className="text-sm font-semibold text-white"
                      />
                      {account.bio && (
                        <p className="text-xs text-zinc-400 line-clamp-2">{account.bio}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                        {activeSlot.kind === 'discord' && discord ? (
                          <span className="inline-flex items-center gap-1 text-zinc-300">
                            <DiscordIcon className="w-3 h-3 text-[#5865F2]" />
                            <span>{discord.name}</span>
                          </span>
                        ) : (
                          <span>{t('auth.localAccount')}</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>
                            {account.friendCodes.length}{' '}
                            {account.friendCodes.length === 1
                              ? t('auth.friendSingular')
                              : t('auth.friendPlural')}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={onContinueWithAccount}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-white text-black text-xs sm:text-sm font-semibold hover:bg-zinc-200 transition-colors"
                    >
                      <span>
                        {invitedRoomCode
                          ? `${t('auth.useAccountRoom')} ${invitedRoomCode}`
                          : t('auth.useAccount')}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onLogout(activeSlot.slotId)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{t('auth.logout')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlotId(activeSlot.slotId)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-red-300 hover:text-red-200 hover:border-red-900/60 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('auth.deleteAccount')}</span>
                      </button>
                    </div>

                    {confirmDeleteSlotId === activeSlot.slotId && (
                      <div className="rounded-md bg-red-950/35 border border-red-900/60 p-3 space-y-2">
                        <p className="text-xs text-red-200 leading-relaxed">
                          {t('auth.deleteFullConfirm')}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleConfirmDelete(activeSlot.slotId)}
                            disabled={deleting}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-500 transition-colors disabled:opacity-50"
                          >
                            {deleting ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>{t('auth.confirmDeleteFull')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlotId(null)}
                            disabled={deleting}
                            className="px-3 py-1.5 rounded-md bg-zinc-800 text-zinc-200 text-xs hover:bg-zinc-700 transition-colors"
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-1">
                  <h1 className="text-lg sm:text-xl font-display font-semibold tracking-tight text-white">
                    {t('auth.chooseAccount')}
                  </h1>
                  <p className="text-xs text-zinc-400">
                    {t('auth.chooseAccountDesc')}
                  </p>
                </div>
              )}

              {renderSavedAccountsSwitcher()}
              {renderQuickAccountRow()}

              <div className="pt-2 border-t border-zinc-800/80 text-center">
                <button
                  type="button"
                  onClick={onContinueGuest}
                  className="text-xs text-zinc-400 hover:text-white transition-colors"
                >
                  {t('auth.continueGuest')}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-[#0D0E13] border border-zinc-800 p-5 space-y-4">
              {hasSavedAccounts && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAddAccountForm(false);
                    setTermsError(null);
                    setLocalError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>
                    {t('auth.backToAccounts', {
                      count: savedAccounts.length,
                      max: maxSavedAccounts,
                    })}
                  </span>
                </button>
              )}

              <div className="space-y-1">
                <h1 className="text-lg sm:text-xl font-display font-semibold tracking-tight text-white">
                  {hasSavedAccounts ? t('auth.addAnotherAccount') : t('auth.signInOrCreate')}
                </h1>
                <p className="text-xs text-zinc-400">
                  {t('auth.signInOrCreateDesc')}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#070709] border border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('create');
                    setTermsError(null);
                    setLocalError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-[5px] text-xs font-semibold transition-colors ${
                    mode === 'create'
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{t('auth.createAccountTab')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setTermsError(null);
                    setLocalError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-[5px] text-xs font-semibold transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{t('auth.haveAccountTab')}</span>
                </button>
              </div>

              {mode === 'create' ? (
                <div className="space-y-3.5">
                  <label className="flex items-start gap-2.5 p-3 rounded-md bg-[#070709] border border-zinc-800 cursor-pointer select-none hover:border-zinc-700 transition-colors">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={acceptedTerms}
                      onClick={() => {
                        setAcceptedTerms((v) => !v);
                        setTermsError(null);
                      }}
                      className={`mt-0.5 w-4 h-4 rounded-[4px] flex items-center justify-center border shrink-0 transition-colors ${
                        acceptedTerms
                          ? 'bg-white border-white text-black'
                          : 'bg-zinc-900 border-zinc-600 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <span className="text-[11px] sm:text-xs text-zinc-300 leading-relaxed">
                      {t('auth.termsAgreePrefix')}{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onOpenLegal('terms');
                        }}
                        className="underline underline-offset-2 text-white hover:text-zinc-300"
                      >
                        {t('auth.termsFull')}
                      </button>
                      ,{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onOpenLegal('privacy');
                        }}
                        className="underline underline-offset-2 text-white hover:text-zinc-300"
                      >
                        {t('auth.termsPrivacyLgpd')}
                      </button>{' '}
                      {t('auth.termsAgreeAnd')}{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onOpenLegal('cookies');
                        }}
                        className="underline underline-offset-2 text-white hover:text-zinc-300"
                      >
                        {t('auth.cookiesFull')}
                      </button>
                      .
                    </span>
                  </label>

                  {termsError && (
                    <p className="text-xs text-amber-300 leading-snug">{termsError}</p>
                  )}

                  <div className="rounded-md bg-[#070709] border border-zinc-800 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white">{t('auth.accountWithDiscord')}</span>
                      <span className="text-zinc-500">{t('auth.savedInCloud')}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateDiscordClick}
                      disabled={connectingProvider !== null || atAccountLimit}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#5865F2] hover:bg-[#4752C4] text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
                    >
                      {connectingProvider === 'discord' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <DiscordIcon className="w-4 h-4" />
                      )}
                      <span>{t('auth.createWithDiscord')}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                    <div className="h-px flex-1 bg-zinc-800" />
                    <span>{t('auth.orLocalAccount')}</span>
                    <div className="h-px flex-1 bg-zinc-800" />
                  </div>

                  <form
                    onSubmit={handleCreateLocalSubmit}
                    className="rounded-md bg-[#070709] border border-zinc-800 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-200">
                        {t('auth.createLocalHeading')}
                      </span>
                      <span className="text-[11px] text-zinc-500">{t('auth.savedHereOnly')}</span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={localNick}
                        onChange={(e) => {
                          setLocalError(null);
                          setLocalNick(e.target.value);
                        }}
                        maxLength={24}
                        placeholder={t('auth.nickPlaceholder')}
                        aria-label={t('auth.nickPlaceholder')}
                        className="flex-1 min-w-0 px-3 py-2 rounded-md bg-[#0D0E13] border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                      />
                      <button
                        type="submit"
                        disabled={creatingLocal || atAccountLimit}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-zinc-800 border border-zinc-700 text-zinc-100 text-xs font-medium hover:bg-zinc-700 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {creatingLocal ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        <span>{t('auth.createWithoutDiscord')}</span>
                      </button>
                    </div>
                    {localError && (
                      <p className="text-[11px] text-red-400 leading-snug">{localError}</p>
                    )}
                  </form>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-md bg-[#070709] border border-zinc-800 p-3.5 space-y-3">
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {t('auth.loginDiscordDesc')}
                    </p>

                    <button
                      type="button"
                      onClick={onConnectDiscord}
                      disabled={connectingProvider !== null || atAccountLimit}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#5865F2] hover:bg-[#4752C4] text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
                    >
                      {connectingProvider === 'discord' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <DiscordIcon className="w-4 h-4" />
                      )}
                      <span>{t('auth.loginWithDiscord')}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMode('create')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs font-medium hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{t('auth.createLocalHeading')}</span>
                  </button>
                </div>
              )}

              {renderQuickAccountRow()}

              {setupPrompt && (
                <div className="rounded-md bg-amber-950/30 border border-amber-500/30 p-3 text-[11px] text-amber-100 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">
                      {t('auth.discordSetupTitle')}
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

              <div className="pt-2 border-t border-zinc-800/80 text-center">
                <button
                  type="button"
                  onClick={onContinueGuest}
                  className="text-xs text-zinc-400 hover:text-white transition-colors"
                >
                  {t('auth.continueGuest')}
                </button>
              </div>
            </div>
          )}
          </div>
        </div>
      </main>

      <footer className="border-t border-zinc-900 py-4 px-5">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <span>gang rec by bedru</span>
          <nav aria-label={t('common.legalLinksAria')} className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-zinc-200 transition-colors"
            >
              {t('auth.privacyFull')}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-zinc-200 transition-colors"
            >
              {t('auth.termsFull')}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('cookies')}
              className="hover:text-zinc-200 transition-colors"
            >
              {t('auth.cookiesFull')}
            </button>
            <button
              type="button"
              onClick={onReopenCookieBanner}
              className="hover:text-zinc-200 transition-colors"
            >
              {t('auth.cookiePrefs')}
            </button>
            {onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="hover:text-zinc-200 transition-colors"
              >
                {t('auth.reportBug')}
              </button>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}

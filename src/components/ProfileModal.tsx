import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, Eye, EyeOff, ImagePlus, Lock, Palette, RotateCcw, Trash2, X } from 'lucide-react';
import type { OAuthSetupPrompt } from '../hooks/useAccountAuth';
import type {
  LocalSavedAccountSlot,
  NameEffect,
  OAuthProvider,
  SavedAccountProfile,
} from '../types/room';
import { useI18n } from '../i18n/LanguageContext';
import { AccountSyncSection } from './AccountSyncSection';
import { Avatar } from './Avatar';
import {
  BANNER_PRESETS,
  checkNickAvailability,
  getBannerStyle,
  NAME_COLOR_SWATCHES,
  resizeBannerToDataUrl,
  resizeImageToDataUrl,
  sanitizeHexColor,
  sanitizePublicNameColor,
} from '../utils/avatar';

interface ProfileModalAccountAuth {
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
}

interface ProfileModalProps {
  isOpen: boolean;
  userCode: string;
  initialNick: string;
  initialAvatar: string | null;
  initialBanner?: string | null;
  initialBio: string | null;
  initialNameColor?: string | null;
  initialNameEffect?: NameEffect | null;
  appearOffline: boolean;
  isAppOwner?: boolean;
  isQuickAccount?: boolean;
  onClose: () => void;
  onSave: (
    nick: string,
    avatar: string | null,
    bio: string | null,
    banner?: string | null,
    nameColor?: string | null,
    nameEffect?: NameEffect | null
  ) => void;
  onToggleAppearOffline: (next: boolean) => void;
  accountAuth?: ProfileModalAccountAuth;
}

export function ProfileModal({
  isOpen,
  userCode,
  initialNick,
  initialAvatar,
  initialBanner = null,
  initialBio,
  initialNameColor = null,
  initialNameEffect = 'none',
  appearOffline,
  isAppOwner = false,
  isQuickAccount = false,
  onClose,
  onSave,
  onToggleAppearOffline,
  accountAuth,
}: ProfileModalProps) {
  const { t } = useI18n();
  const [nick, setNick] = useState(initialNick);
  const [avatar, setAvatar] = useState<string | null>(initialAvatar);
  const [banner, setBanner] = useState<string | null>(initialBanner);
  const [bio, setBio] = useState(initialBio ?? '');
  const [draftColor, setDraftColor] = useState<string>('#f87171');
  const [colorEnabled, setColorEnabled] = useState<boolean>(false);
  const [draftEffect, setDraftEffect] = useState<NameEffect>('none');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [nickError, setNickError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNick(initialNick);
      setAvatar(initialAvatar);
      setBanner(initialBanner);
      setBio(initialBio ?? '');
      const resolvedHex = isAppOwner
        ? sanitizeHexColor(initialNameColor)
        : sanitizePublicNameColor(initialNameColor);
      setColorEnabled(Boolean(resolvedHex));
      setDraftColor(resolvedHex ?? '#f87171');
      setDraftEffect(
        initialNameEffect === 'rainbow'
          ? 'rainbow'
          : initialNameEffect === 'glow'
            ? 'glow'
            : 'none'
      );
      setUploadError(null);
      setNickError(null);
      setSaving(false);
    }
  }, [isOpen, isAppOwner, initialNick, initialAvatar, initialBanner, initialBio, initialNameColor, initialNameEffect]);

  useEffect(() => {
    if (!isOpen || isQuickAccount) return;
    const trimmed = nick.trim();
    if (!trimmed || trimmed.toLowerCase() === 'convidado' || trimmed.toLowerCase() === 'guest') {
      setNickError(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const check = await checkNickAvailability(trimmed, userCode);
      if (!cancelled) {
        setNickError(
          check.available ? null : check.error || t('lobby.nickInUse')
        );
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, isQuickAccount, nick, t, userCode]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError(t('lobby.invalidImage'));
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await resizeImageToDataUrl(file, 112);
      setAvatar(dataUrl);
    } catch {
      setUploadError(t('lobby.failedImage'));
    }
    e.target.value = '';
  };

  const handleBannerFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError(t('lobby.invalidBanner'));
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await resizeBannerToDataUrl(file, 720, 220);
      setBanner(dataUrl);
    } catch {
      setUploadError(t('lobby.failedBanner'));
    }
    e.target.value = '';
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(userCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isQuickAccount) {
      onClose();
      return;
    }
    const trimmed = nick.trim() || t('common.guest');
    if (trimmed.toLowerCase() !== 'convidado' && trimmed.toLowerCase() !== 'guest') {
      setSaving(true);
      const check = await checkNickAvailability(trimmed, userCode);
      setSaving(false);
      if (!check.available) {
        setNickError(check.error || t('lobby.nickInUseOther'));
        return;
      }
    }
    const cleanedBio = bio.trim() ? bio.trim().slice(0, 120) : null;
    const finalColor = colorEnabled
      ? isAppOwner
        ? sanitizeHexColor(draftColor)
        : sanitizePublicNameColor(draftColor)
      : null;
    onSave(trimmed, avatar, cleanedBio, banner, finalColor, draftEffect);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-lg bg-[#0D0E13] border border-zinc-800 p-5 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between mb-5 pb-3 border-b border-zinc-800/80">
          <h2 id="profile-modal-title" className="text-base sm:text-lg font-display font-semibold text-white">
            {t('profile.modalTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isQuickAccount && (
            <div className="rounded-md bg-[#070709] border border-zinc-800 px-3.5 py-2.5 text-xs text-zinc-300 leading-relaxed">
              {t('profile.quickNotice')}
            </div>
          )}

          {/* Banner preview & customization */}
          {!isQuickAccount && (
            <div className="space-y-2">
              <div
                className="relative h-24 rounded-lg border border-zinc-800 overflow-hidden"
                style={getBannerStyle(banner)}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <input
                  ref={bannerInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleBannerFileChange}
                  className="hidden"
                />
                <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-black/80 border border-white/15 text-[11px] font-medium text-white hover:bg-black transition-colors"
                  >
                    <ImagePlus className="w-3 h-3" />
                    <span>{banner ? t('lobby.changeBanner') : t('profile.bannerPhoto')}</span>
                  </button>
                  {banner && (
                    <button
                      type="button"
                      onClick={() => setBanner(null)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black/80 border border-white/15 text-[11px] font-medium text-zinc-300 hover:text-red-300 transition-colors"
                      title={t('lobby.removeBanner')}
                      aria-label={t('lobby.removeBanner')}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {BANNER_PRESETS.map((preset) => {
                  const selected = banner === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setBanner(preset.id)}
                      className={`h-5 w-8 rounded border transition-transform ${
                        selected ? 'border-white scale-105 ring-1 ring-white/50' : 'border-zinc-700 hover:scale-105'
                      }`}
                      style={{ background: preset.gradient }}
                      title={`${t('lobby.addBanner')} ${preset.label}`}
                      aria-label={`${t('lobby.addBanner')} ${preset.label}`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col items-center gap-3.5">
            <div className="relative group">
              <Avatar src={avatar} nick={nick} size="xl" />
              {!isQuickAccount && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 p-2 rounded-full bg-white text-black hover:bg-zinc-200 transition-colors shadow-lg"
                  title={t('lobby.uploadPhotoTitle')}
                  aria-label={t('lobby.uploadPhotoTitle')}
                >
                  <Camera className="w-4 h-4" />
                </button>
              )}
            </div>

            {!isQuickAccount && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-zinc-800 text-zinc-200 hover:bg-zinc-700 transition-colors whitespace-nowrap"
                  >
                    {t('lobby.choosePhoto')}
                  </button>
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md text-zinc-400 hover:text-red-400 hover:bg-zinc-800/70 transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t('profile.remove')}
                    </button>
                  )}
                </div>
                {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}
              </>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="modal-nick-input" className="block text-xs font-medium text-zinc-400 mb-1.5">
                {t('lobby.yourNick')}
              </label>
              {isQuickAccount ? (
                <div className="w-full px-3.5 py-2.5 rounded-md bg-[#070709] border border-zinc-800 text-sm text-zinc-300 flex items-center justify-between gap-2">
                  <span className="font-medium text-white">{nick}</span>
                  <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                </div>
              ) : (
                <>
                  <input
                    id="modal-nick-input"
                    type="text"
                    value={nick}
                    onChange={(e) => {
                      setNickError(null);
                      setNick(e.target.value);
                    }}
                    maxLength={24}
                    placeholder={t('profile.chooseCallName')}
                    className={`w-full px-3.5 py-2.5 rounded-md bg-[#070709] border text-sm text-white placeholder:text-zinc-600 focus:outline-none transition-colors ${
                      nickError ? 'border-red-500/80 focus:border-red-400' : 'border-zinc-800 focus:border-zinc-500'
                    }`}
                    required
                  />
                  {nickError && <p className="mt-1.5 text-xs text-red-400">{nickError}</p>}
                </>
              )}
            </div>

            {!isQuickAccount && (
              <>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="modal-bio-input" className="block text-xs font-medium text-zinc-400">
                      {t('lobby.bioOptional')}
                    </label>
                    <span className="text-[11px] font-mono text-zinc-600">{bio.length}/120</span>
                  </div>
                  <textarea
                    id="modal-bio-input"
                    value={bio}
                    onChange={(e) => setBio(e.target.value.slice(0, 120))}
                    maxLength={120}
                    rows={2}
                    placeholder={t('profile.bioPlaceholderLong')}
                    className="w-full px-3.5 py-2 rounded-md bg-[#070709] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition-colors resize-none"
                  />
                </div>

                <div className="rounded-lg bg-[#070709] border border-zinc-800 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                      <Palette className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{t('profile.colorAndEffect')}</span>
                    </div>
                    <span
                      className={`text-xs font-semibold truncate max-w-[140px] ${
                        draftEffect === 'rainbow' ? 'gang-rainbow-name' : ''
                      }`}
                      style={
                        draftEffect === 'rainbow'
                          ? undefined
                          : colorEnabled
                            ? {
                                color: draftColor,
                                textShadow:
                                  draftEffect === 'glow' ? `0 0 10px ${draftColor}` : undefined,
                              }
                            : undefined
                      }
                    >
                      {nick.trim() || t('common.guest')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {NAME_COLOR_SWATCHES.map((swatch) => {
                        const active = colorEnabled && draftColor.toLowerCase() === swatch;
                        return (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => {
                              setDraftColor(swatch);
                              setColorEnabled(true);
                              if (draftEffect === 'rainbow') setDraftEffect('none');
                            }}
                            className={`w-5 h-5 rounded border transition-transform ${
                              active
                                ? 'scale-110 border-white ring-2 ring-white/40'
                                : 'border-zinc-700 hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch }}
                            title={t('profile.useColorTitle', { color: swatch })}
                            aria-label={t('profile.useColorTitle', { color: swatch })}
                          />
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isAppOwner && (
                        <input
                          type="color"
                          value={draftColor}
                          onChange={(e) => {
                            setDraftColor(e.target.value);
                            setColorEnabled(true);
                          }}
                          aria-label={t('lobby.chooseAnyColor')}
                          className="w-7 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
                        />
                      )}
                      {(colorEnabled || draftEffect !== 'none') && (
                        <button
                          type="button"
                          onClick={() => {
                            setColorEnabled(false);
                            setDraftEffect('none');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-medium text-zinc-300 hover:text-white transition-colors"
                          title={t('profile.resetColorTitle')}
                          aria-label={t('profile.resetColorTitle')}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{t('lobby.defaultColor')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#0D0E13] border border-zinc-800">
                    {(
                      [
                        { id: 'none', label: t('lobby.effectSolid') },
                        { id: 'glow', label: t('lobby.effectGlow') },
                        { id: 'rainbow', label: t('lobby.effectRainbow') },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDraftEffect(item.id)}
                        className={`py-1 px-2 rounded text-[11px] font-medium transition-colors ${
                          draftEffect === item.id
                            ? 'bg-white text-black font-semibold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md bg-[#070709] border border-zinc-800">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-500">{t('lobby.fixedCode')}</div>
                  <div className="text-xs font-mono font-semibold text-zinc-200">{userCode}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-800 text-zinc-200 text-xs hover:bg-zinc-700 transition-colors shrink-0"
              >
                {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCode ? t('common.copied') : t('common.copy')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleAppearOffline(!appearOffline)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md bg-[#070709] border border-zinc-800 hover:border-zinc-700 transition-colors text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {appearOffline ? (
                  <EyeOff className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Eye className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white">
                    {appearOffline ? t('profile.invisibleFull') : t('profile.visibleFull')}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {appearOffline
                      ? t('profile.invisibleSub')
                      : t('profile.visibleSub')}
                  </div>
                </div>
              </div>
              <span
                className={`text-[11px] font-medium px-2 py-1 rounded shrink-0 ${
                  appearOffline
                    ? 'bg-zinc-800 text-zinc-200'
                    : 'bg-emerald-950/60 text-emerald-300'
                }`}
              >
                {appearOffline ? t('lobby.invisible') : t('profile.visibleShort')}
              </span>
            </button>

            {accountAuth && !isQuickAccount && (
              <div className="rounded-lg bg-[#070709] border border-zinc-800 p-3.5">
                <AccountSyncSection
                  compact
                  account={accountAuth.account}
                  activeSlot={accountAuth.activeSlot}
                  savedAccounts={accountAuth.savedAccounts}
                  maxSavedAccounts={accountAuth.maxSavedAccounts}
                  syncing={accountAuth.syncing}
                  connectingProvider={accountAuth.connectingProvider}
                  setupPrompt={accountAuth.setupPrompt}
                  onConnect={accountAuth.connectWithProvider}
                  onCreateLocalAccount={accountAuth.createLocalAccount}
                  onSwitchAccount={accountAuth.switchAccount}
                  onSyncNow={accountAuth.syncAccountNow}
                  onLogout={accountAuth.logoutAccount}
                  onDeleteAccount={accountAuth.deleteSavedAccount}
                  onDismissSetupPrompt={accountAuth.dismissSetupPrompt}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {isQuickAccount ? (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 text-sm font-semibold rounded-md bg-white text-black hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                {t('common.close')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition-colors whitespace-nowrap"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving || Boolean(nickError)}
                  className="px-5 py-2 text-sm font-semibold rounded-md bg-white text-black hover:bg-zinc-200 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {saving ? t('profile.checkingNick') : t('profile.saveChanges')}
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

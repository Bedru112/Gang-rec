import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, Eye, EyeOff, ImagePlus, Lock, Trash2, X } from 'lucide-react';
import type { OAuthSetupPrompt } from '../hooks/useAccountAuth';
import type {
  LocalSavedAccountSlot,
  OAuthProvider,
  SavedAccountProfile,
} from '../types/room';
import { AccountSyncSection } from './AccountSyncSection';
import { Avatar } from './Avatar';
import {
  BANNER_PRESETS,
  checkNickAvailability,
  getBannerStyle,
  resizeBannerToDataUrl,
  resizeImageToDataUrl,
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
  appearOffline: boolean;
  isQuickAccount?: boolean;
  onClose: () => void;
  onSave: (
    nick: string,
    avatar: string | null,
    bio: string | null,
    banner?: string | null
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
  appearOffline,
  isQuickAccount = false,
  onClose,
  onSave,
  onToggleAppearOffline,
  accountAuth,
}: ProfileModalProps) {
  const [nick, setNick] = useState(initialNick);
  const [avatar, setAvatar] = useState<string | null>(initialAvatar);
  const [banner, setBanner] = useState<string | null>(initialBanner);
  const [bio, setBio] = useState(initialBio ?? '');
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
      setUploadError(null);
      setNickError(null);
      setSaving(false);
    }
  }, [isOpen, initialNick, initialAvatar, initialBanner, initialBio]);

  useEffect(() => {
    if (!isOpen || isQuickAccount) return;
    const trimmed = nick.trim();
    if (!trimmed || trimmed.toLowerCase() === 'convidado') {
      setNickError(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const check = await checkNickAvailability(trimmed, userCode);
      if (!cancelled) {
        setNickError(
          check.available ? null : check.error || 'Esse nome de usuário já está em uso.'
        );
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, isQuickAccount, nick, userCode]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Escolha um arquivo de imagem válido (PNG, JPG ou WebP).');
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await resizeImageToDataUrl(file, 112);
      setAvatar(dataUrl);
    } catch {
      setUploadError('Não foi possível carregar essa imagem.');
    }
    e.target.value = '';
  };

  const handleBannerFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Escolha uma imagem PNG, JPG ou WebP para o banner.');
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await resizeBannerToDataUrl(file, 720, 220);
      setBanner(dataUrl);
    } catch {
      setUploadError('Não foi possível carregar o banner.');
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
    const trimmed = nick.trim() || 'Convidado';
    if (trimmed.toLowerCase() !== 'convidado') {
      setSaving(true);
      const check = await checkNickAvailability(trimmed, userCode);
      setSaving(false);
      if (!check.available) {
        setNickError(check.error || 'Esse nome de usuário já está em uso. Escolha outro.');
        return;
      }
    }
    const cleanedBio = bio.trim() ? bio.trim().slice(0, 120) : null;
    onSave(trimmed, avatar, cleanedBio, banner);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#101116] border border-zinc-800 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <h2 id="profile-modal-title" className="text-lg font-display font-semibold text-white">
            Editar perfil na sala
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/80 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {isQuickAccount && (
            <div className="rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-xs text-zinc-300 leading-relaxed">
              Conta rápida ativa: foto padrão da gang, nome fixo <strong className="text-white">gang ghost</strong> e sem bio. Não é possível alterar o perfil neste modo.
            </div>
          )}

          {/* Banner preview & customization */}
          {!isQuickAccount && (
            <div className="space-y-2.5">
              <div
                className="relative h-24 rounded-xl border border-zinc-800 overflow-hidden"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/75 border border-white/15 text-[11px] font-medium text-white hover:bg-black transition-colors"
                  >
                    <ImagePlus className="w-3 h-3" />
                    <span>{banner ? 'Trocar banner' : 'Banner foto'}</span>
                  </button>
                  {banner && (
                    <button
                      type="button"
                      onClick={() => setBanner(null)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/75 border border-white/15 text-[11px] font-medium text-zinc-300 hover:text-red-300 transition-colors"
                      title="Remover banner"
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
                      className={`h-5 w-8 rounded-md border transition-transform ${
                        selected ? 'border-white scale-105 ring-1 ring-white/50' : 'border-zinc-700 hover:scale-105'
                      }`}
                      style={{ background: preset.gradient }}
                      title={`Banner ${preset.label}`}
                      aria-label={`Banner ${preset.label}`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col items-center gap-4">
            <div className="relative group">
              <Avatar src={avatar} nick={nick} size="xl" />
              {!isQuickAccount && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 p-2 rounded-full bg-white text-black hover:bg-zinc-200 transition-colors shadow-lg"
                  title="Alterar foto de perfil"
                  aria-label="Alterar foto de perfil"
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

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-zinc-800 text-zinc-200 hover:bg-zinc-700 transition-colors whitespace-nowrap"
                  >
                    Escolher foto
                  </button>
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-zinc-400 hover:text-red-400 hover:bg-zinc-800/70 transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remover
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
                Seu nick
              </label>
              {isQuickAccount ? (
                <div className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-300 flex items-center justify-between gap-2">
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
                    placeholder="Como quer ser chamado"
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border text-sm text-white placeholder:text-zinc-600 focus:outline-none transition-colors ${
                      nickError ? 'border-red-500/80 focus:border-red-400' : 'border-zinc-800 focus:border-zinc-500'
                    }`}
                    required
                  />
                  {nickError && <p className="mt-1.5 text-xs text-red-400">{nickError}</p>}
                </>
              )}
            </div>

            {!isQuickAccount && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="modal-bio-input" className="block text-xs font-medium text-zinc-400">
                    Bio (opcional)
                  </label>
                  <span className="text-[11px] font-mono text-zinc-600">{bio.length}/120</span>
                </div>
                <textarea
                  id="modal-bio-input"
                  value={bio}
                  onChange={(e) => setBio(e.target.value.slice(0, 120))}
                  maxLength={120}
                  rows={2}
                  placeholder="Conte algo sobre você ou o que joga..."
                  className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition-colors resize-none"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-500">Seu código fixo</div>
                  <div className="text-xs font-mono font-semibold text-zinc-200">{userCode}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-200 text-xs hover:bg-zinc-700 transition-colors shrink-0"
              >
                {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCode ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleAppearOffline(!appearOffline)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80 hover:border-zinc-700 transition-colors text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {appearOffline ? (
                  <EyeOff className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Eye className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white">
                    {appearOffline ? 'Invisível (escondendo status online)' : 'Online visível para amigos'}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {appearOffline
                      ? 'Seus amigos veem você como Offline'
                      : 'Seus amigos veem quando você está online'}
                  </div>
                </div>
              </div>
              <span
                className={`text-[11px] font-medium px-2 py-1 rounded-md shrink-0 ${
                  appearOffline
                    ? 'bg-zinc-800 text-zinc-200'
                    : 'bg-emerald-950/60 text-emerald-300'
                }`}
              >
                {appearOffline ? 'Invisível' : 'Visível'}
              </span>
            </button>

            {accountAuth && !isQuickAccount && (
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
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {isQuickAccount ? (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 text-sm font-semibold rounded-xl bg-white text-black hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                Fechar
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition-colors whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || Boolean(nickError)}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-white text-black hover:bg-zinc-200 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {saving ? 'Verificando...' : 'Salvar alterações'}
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

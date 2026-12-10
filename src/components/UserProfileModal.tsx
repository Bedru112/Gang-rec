import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Gamepad2,
  MicOff,
  MonitorUp,
  Palette,
  Pencil,
  RotateCcw,
  Sparkles,
  UserPlus,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { NameEffect, Participant } from '../types/room';
import {
  getBannerStyle,
  NAME_COLOR_SWATCHES,
  sanitizeHexColor,
  sanitizePublicNameColor,
} from '../utils/avatar';
import { Avatar } from './Avatar';
import { OwnerName } from './OwnerName';

const QUICK_TAGS = ['VIP', 'MVP', 'Lenda', 'Mod', 'Criador'];

interface UserProfileModalProps {
  isOpen: boolean;
  participant: Participant | null;
  isSelf: boolean;
  isSelfHost: boolean;
  isAppOwner: boolean;
  isQuickAccount?: boolean;
  hostId: string | null;
  isAlreadyFriend: boolean;
  friendRequestSent: boolean;
  peerVolume: number;
  peerMuted: boolean;
  screenRequestCooldownSec: number;
  onClose: () => void;
  onOpenSelfEditor?: () => void;
  onAddFriend?: (userCode: string) => void;
  onRequestScreen?: (userCode: string) => void;
  onTogglePeerMute?: (participantId: string) => void;
  onChangePeerVolume?: (participantId: string, volume: number) => void;
  onTransferHost?: (participantId: string) => void;
  onMuteParticipant?: (participantId: string) => void;
  onKickParticipant?: (participantId: string) => void;
  onSetNameStyle?: (
    targetParticipantId: string,
    style: { nameColor: string | null; nameEffect: NameEffect; nameTag: string | null }
  ) => void;
}

export function UserProfileModal({
  isOpen,
  participant,
  isSelf,
  isSelfHost,
  isAppOwner,
  isQuickAccount = false,
  hostId,
  isAlreadyFriend,
  friendRequestSent,
  peerVolume,
  peerMuted,
  screenRequestCooldownSec,
  onClose,
  onOpenSelfEditor,
  onAddFriend,
  onRequestScreen,
  onTogglePeerMute,
  onChangePeerVolume,
  onTransferHost,
  onMuteParticipant,
  onKickParticipant,
  onSetNameStyle,
}: UserProfileModalProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [draftColor, setDraftColor] = useState<string>('#f87171');
  const [colorEnabled, setColorEnabled] = useState<boolean>(false);
  const [draftEffect, setDraftEffect] = useState<NameEffect>('none');
  const [draftTag, setDraftTag] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !participant) return;
    const allowAnyHex = isAppOwner && !isQuickAccount;
    const rawColor =
      sanitizeHexColor(participant.nameColor) ??
      (participant.hasRedName ? '#f87171' : participant.isAppOwner ? '#c084fc' : null);
    const resolvedHex = allowAnyHex ? rawColor : sanitizePublicNameColor(rawColor);
    setColorEnabled(Boolean(resolvedHex));
    setDraftColor(resolvedHex ?? '#f87171');
    setDraftEffect(
      participant.nameEffect === 'rainbow'
        ? 'rainbow'
        : participant.nameEffect === 'glow'
          ? 'glow'
          : 'none'
    );
    setDraftTag(participant.nameTag ?? '');
    setCopiedCode(false);
  }, [isOpen, isAppOwner, isQuickAccount, participant]);

  if (!isOpen || !participant) return null;

  const isParticipantHost = participant.isHost || participant.id === hostId;
  const canStyleSelf = isSelf && !isQuickAccount;
  const canOwnerStyleOther =
    isAppOwner && !isQuickAccount && !isSelf && !participant.isAppOwner;
  const canStyleName = canStyleSelf || canOwnerStyleOther;
  const canUseFreeColorPicker = isAppOwner && !isQuickAccount;
  const canEditTag = isAppOwner && !isQuickAccount && (isSelf || !participant.isAppOwner);
  const effectivePercent = peerMuted ? 0 : Math.round(peerVolume * 100);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(participant.userCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const statusLabel = participant.isSharingScreen
    ? 'Compartilhando tela'
    : participant.isCameraOn
      ? 'Com câmera ligada'
      : participant.isMicOn
        ? 'Microfone aberto'
        : 'Na call';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="participant-profile-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-[#101116] border border-zinc-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Banner Header */}
        <div
          className="relative h-28 w-full border-b border-zinc-800/80"
          style={getBannerStyle(participant.banner)}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-[#101116] via-[#101116]/25 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/60 border border-white/10 text-zinc-200 hover:text-white hover:bg-black/80 transition-colors"
            aria-label="Fechar perfil"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pb-5 space-y-4">
          {/* Avatar + Top Right Action */}
          <div className="flex items-end justify-between gap-3 -mt-10 relative z-10">
            <div className="rounded-full p-1 bg-[#101116] ring-2 ring-zinc-800 shadow-xl">
              <Avatar src={participant.avatar} nick={participant.nick} size="xl" />
            </div>

            <div className="flex items-center gap-2 pb-1">
              {isSelf && !isQuickAccount && onOpenSelfEditor && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSelfEditor();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar perfil</span>
                </button>
              )}
              {isParticipantHost && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-950/60 border border-amber-600/40 text-amber-300 text-[11px] font-semibold">
                  <Crown className="w-3 h-3" />
                  <span>Anfitrião</span>
                </span>
              )}
            </div>
          </div>

          {/* Identity & Status */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 id="participant-profile-title" className="text-lg font-display font-bold text-white min-w-0">
                <OwnerName
                  nick={participant.nick}
                  isAppOwner={participant.isAppOwner}
                  hasRedName={participant.hasRedName}
                  nameColor={participant.nameColor}
                  nameEffect={participant.nameEffect}
                  nameTag={participant.nameTag}
                  hasDiscord={participant.hasDiscord}
                />
              </h2>

              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                title="Copiar código fixo"
              >
                <span>{participant.userCode}</span>
                {copiedCode ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-zinc-500" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    participant.isSharingScreen || participant.isCameraOn || participant.isMicOn
                      ? 'bg-emerald-400'
                      : 'bg-zinc-500'
                  }`}
                />
                <span>{statusLabel}</span>
              </span>

              {participant.currentGame && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-violet-950/40 border border-violet-700/40 text-violet-200">
                  <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Jogando {participant.currentGame}</span>
                </span>
              )}
            </div>

            <div className="rounded-xl bg-[#070709] border border-zinc-800/80 px-3.5 py-2.5 text-xs leading-relaxed">
              {participant.bio ? (
                <p className="text-zinc-200 whitespace-pre-wrap break-words">{participant.bio}</p>
              ) : (
                <p className="text-zinc-500 italic">Sem bio no momento.</p>
              )}
            </div>
          </div>

          {/* Actions for Other Users */}
          {!isSelf && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {!isQuickAccount && participant.userCode && onAddFriend && (
                  isAlreadyFriend ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-xs font-medium">
                      <Check className="w-3.5 h-3.5" />
                      <span>Já é seu amigo</span>
                    </span>
                  ) : friendRequestSent ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-xs font-semibold cursor-default"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Pedido enviado</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAddFriend(participant.userCode)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Pedir amizade</span>
                    </button>
                  )
                )}

                {!participant.isSharingScreen && participant.userCode && onRequestScreen && (
                  <button
                    type="button"
                    disabled={screenRequestCooldownSec > 0}
                    onClick={() => onRequestScreen(participant.userCode)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                      screenRequestCooldownSec > 0
                        ? 'bg-zinc-900 border-zinc-800 text-zinc-500 cursor-not-allowed'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-100 hover:bg-zinc-800'
                    }`}
                  >
                    <MonitorUp className="w-3.5 h-3.5" />
                    <span>
                      {screenRequestCooldownSec > 0
                        ? `Aguarde ${screenRequestCooldownSec}s`
                        : 'Pedir para ver tela'}
                    </span>
                  </button>
                )}
              </div>

              {/* Local Audio Control */}
              {onTogglePeerMute && onChangePeerVolume && (
                <div className="rounded-xl bg-[#070709] border border-zinc-800/80 px-3.5 py-2.5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onTogglePeerMute(participant.id)}
                    className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                    title={peerMuted || peerVolume === 0 ? 'Desmutar só para você' : 'Silenciar só para você'}
                  >
                    {peerMuted || peerVolume === 0 ? (
                      <VolumeX className="w-4 h-4 text-red-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-emerald-400" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Volume para você</span>
                      <span className="font-mono text-zinc-200">{effectivePercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={effectivePercent}
                      onChange={(e) => onChangePeerVolume(participant.id, Number(e.target.value) / 100)}
                      aria-label={`Volume de ${participant.nick}`}
                      className="w-full accent-white h-1.5 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {/* Host Moderation Controls */}
              {isSelfHost && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-zinc-800/70">
                  {participant.id !== hostId && onTransferHost && (
                    <button
                      type="button"
                      onClick={() => onTransferHost(participant.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-amber-300 hover:bg-zinc-800 transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>Passar anfitrião</span>
                    </button>
                  )}
                  {participant.isMicOn && onMuteParticipant && (
                    <button
                      type="button"
                      onClick={() => onMuteParticipant(participant.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-red-300 hover:bg-red-950/60 transition-colors"
                    >
                      <MicOff className="w-3.5 h-3.5" />
                      <span>Mutar na sala</span>
                    </button>
                  )}
                  {onKickParticipant && (
                    <button
                      type="button"
                      onClick={() => {
                        onKickParticipant(participant.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/40 border border-red-900/50 text-xs font-medium text-red-300 hover:bg-red-600 hover:text-white transition-colors"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Expulsar</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Name Color & Effect Studio (all non-quick users for themselves; App Owner can also style & tag others) */}
          {canStyleName && onSetNameStyle && (
            <div className="rounded-xl bg-[#070709] border border-purple-500/35 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-300">
                  <Palette className="w-3.5 h-3.5" />
                  <span>
                    {isSelf
                      ? isAppOwner
                        ? 'Personalizar meu nome (Dono)'
                        : 'Personalizar cor do meu nome'
                      : 'Personalizar nome (Dono do app)'}
                  </span>
                </div>
                <OwnerName
                  nick={participant.nick}
                  isAppOwner={participant.isAppOwner}
                  nameColor={colorEnabled ? draftColor : null}
                  nameEffect={draftEffect}
                  nameTag={canEditTag ? draftTag.trim() || null : participant.nameTag ?? null}
                  className="text-xs max-w-[140px]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={canUseFreeColorPicker ? 'owner-color-picker' : undefined}
                    className="text-[11px] font-medium text-zinc-400"
                  >
                    {canUseFreeColorPicker ? 'Escolher qualquer cor' : 'Cor do nome (opções disponíveis)'}
                  </label>
                  <div className="flex items-center gap-2">
                    {canUseFreeColorPicker && (
                      <input
                        id="owner-color-picker"
                        type="color"
                        value={draftColor}
                        onChange={(e) => {
                          setDraftColor(e.target.value);
                          setColorEnabled(true);
                        }}
                        className="w-8 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
                      />
                    )}
                    <span className="text-[11px] font-mono text-zinc-300 text-right">
                      {draftEffect === 'rainbow'
                        ? 'Arco-íris'
                        : colorEnabled
                          ? draftColor
                          : 'Padrão'}
                    </span>
                  </div>
                </div>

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
                        className={`w-6 h-6 rounded-md border transition-transform ${
                          active ? 'scale-110 border-white ring-2 ring-white/40' : 'border-zinc-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch }}
                        title={`Usar cor ${swatch}`}
                        aria-label={`Usar cor ${swatch}`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-zinc-400">Efeito no nome</div>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0D0E13] border border-zinc-800">
                  {(
                    [
                      { id: 'none', label: 'Sólido' },
                      { id: 'glow', label: 'Neon Glow' },
                      { id: 'rainbow', label: 'Arco-íris' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDraftEffect(item.id)}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors ${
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

              {canEditTag && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="owner-name-tag"
                      className="text-[11px] font-medium text-zinc-400"
                    >
                      Tag ao lado do nome (opcional)
                    </label>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {draftTag.length}/12
                    </span>
                  </div>
                  <input
                    id="owner-name-tag"
                    type="text"
                    value={draftTag}
                    onChange={(e) => setDraftTag(e.target.value.slice(0, 12))}
                    maxLength={12}
                    placeholder="Ex: VIP, MVP, Lenda..."
                    className="w-full px-3 py-1.5 rounded-lg bg-[#0D0E13] border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                  />
                  <div className="flex flex-wrap gap-1">
                    {QUICK_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setDraftTag(tag)}
                        className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white hover:border-zinc-600 transition-colors"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setColorEnabled(false);
                    setDraftEffect('none');
                    if (canEditTag) {
                      setDraftTag('');
                    }
                    onSetNameStyle(participant.id, {
                      nameColor: null,
                      nameEffect: 'none',
                      nameTag: canEditTag ? null : participant.nameTag ?? null,
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Resetar padrão</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onSetNameStyle(participant.id, {
                      nameColor: colorEnabled ? draftColor : null,
                      nameEffect: draftEffect,
                      nameTag: canEditTag
                        ? draftTag.trim()
                          ? draftTag.trim().slice(0, 12)
                          : null
                        : participant.nameTag ?? null,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Aplicar estilo</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

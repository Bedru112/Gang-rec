import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CircleDot,
  Copy,
  ExternalLink,
  Maximize2,
  Minimize2,
  Monitor,
  MonitorUp,
  PictureInPicture2,
  Square,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SCREEN_REACTION_EMOJIS,
  type Participant,
  type ScreenQualityPreset,
  type ScreenReaction,
} from '../types/room';
import { Avatar } from './Avatar';
import { OwnerName } from './OwnerName';

export interface ActiveScreenStream {
  owner: Participant;
  stream: MediaStream;
  isLocal: boolean;
}

export interface ActiveCameraStream {
  owner: Participant;
  stream: MediaStream;
  isLocal: boolean;
}

interface MediaStageProps {
  streams: ActiveScreenStream[];
  cameraStreams: ActiveCameraStream[];
  qualityPreset: ScreenQualityPreset;
  onStartShare: () => void;
  onToggleCamera: () => void;
  inviteUrl: string;
  openTabUrl?: string;
  roomId: string;
  participantCount: number;
  screenBlockedByIframe?: boolean;
  isDeafened?: boolean;
  reactions?: ScreenReaction[];
  onSendReaction?: (emoji: string, targetOwnerId?: string | null) => void;
}

const StreamVideo = memo(function StreamVideo({
  stream,
  muted,
  volume,
  mirror = false,
  fit = 'contain',
  videoRefExternal,
  onAutoplayBlocked,
}: {
  stream: MediaStream;
  muted: boolean;
  volume: number;
  mirror?: boolean;
  fit?: 'contain' | 'cover';
  videoRefExternal?: React.RefObject<HTMLVideoElement | null>;
  onAutoplayBlocked?: () => void;
}) {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const ref = videoRefExternal ?? internalRef;
  const onAutoplayBlockedRef = useRef(onAutoplayBlocked);
  onAutoplayBlockedRef.current = onAutoplayBlocked;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    el.playsInline = true;
    el.disableRemotePlayback = true;
    el.setAttribute('webkit-playsinline', 'true');

    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }

    const tryPlay = () => {
      if (!el.paused && el.readyState >= 2) return;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Mobile browsers block unmuted autoplay before user interaction:
          // mute first so the video renders immediately, then let user tap to unmute.
          if (!el.muted) {
            el.muted = true;
            onAutoplayBlockedRef.current?.();
            el.play().catch(() => {});
          }
        });
      }
    };

    tryPlay();

    const handleResume = () => {
      if (el.paused) {
        tryPlay();
      }
    };

    const handleAddTrack = (ev: MediaStreamTrackEvent) => {
      ev.track.addEventListener('unmute', handleResume);
      handleResume();
    };

    stream.addEventListener('addtrack', handleAddTrack);
    for (const track of stream.getTracks()) {
      track.addEventListener('unmute', handleResume);
    }
    el.addEventListener('loadedmetadata', handleResume);
    el.addEventListener('canplay', handleResume);
    el.addEventListener('stalled', handleResume);

    return () => {
      stream.removeEventListener('addtrack', handleAddTrack);
      for (const track of stream.getTracks()) {
        track.removeEventListener('unmute', handleResume);
      }
      el.removeEventListener('loadedmetadata', handleResume);
      el.removeEventListener('canplay', handleResume);
      el.removeEventListener('stalled', handleResume);
    };
  }, [stream, ref]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = muted;
    el.volume = Math.max(0, Math.min(1, volume));
    if (!muted && el.paused) {
      el.play().catch(() => {});
    }
  }, [muted, volume, ref]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={`w-full h-full bg-black ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${
        mirror ? '-scale-x-100' : ''
      }`}
    />
  );
});

export const RemoteAudioPlayer = memo(function RemoteAudioPlayer({
  stream,
  muted,
  volume = 1,
}: {
  stream: MediaStream;
  muted: boolean;
  volume?: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = muted || volume <= 0;
    el.volume = Math.max(0, Math.min(1, volume));
    el.play().catch(() => {});
  }, [stream, muted, volume]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted || volume <= 0;
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
    }
  }, [muted, volume]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
});

export const MediaStage = memo(function MediaStage({
  streams,
  cameraStreams,
  qualityPreset,
  onStartShare,
  onToggleCamera,
  inviteUrl,
  openTabUrl,
  roomId,
  participantCount,
  screenBlockedByIframe = false,
  isDeafened = false,
  reactions = [],
  onSendReaction,
}: MediaStageProps) {
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [spotlightHasAudio, setSpotlightHasAudio] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const mainVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const spotlight =
    streams.find((s) => s.owner.id === selectedOwnerId) ??
    streams.find((s) => !s.isLocal) ??
    streams[0] ??
    null;

  const handleAutoplayBlocked = useCallback(() => {
    setAutoplayMuted(true);
  }, []);

  useEffect(() => {
    setAutoplayMuted(false);
  }, [spotlight?.stream.id]);

  useEffect(() => {
    const stream = spotlight?.stream;
    if (!stream) {
      setSpotlightHasAudio(false);
      return;
    }
    const updateAudioPresence = () => {
      setSpotlightHasAudio(
        stream.getAudioTracks().some((t) => t.readyState === 'live')
      );
    };
    updateAudioPresence();
    stream.addEventListener('addtrack', updateAudioPresence);
    stream.addEventListener('removetrack', updateAudioPresence);
    return () => {
      stream.removeEventListener('addtrack', updateAudioPresence);
      stream.removeEventListener('removetrack', updateAudioPresence);
    };
  }, [spotlight?.stream]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!isRecordingClip) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecordingClip]);

  useEffect(() => {
    if (!spotlight && mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, [spotlight]);

  const handleToggleFullscreen = async () => {
    const el = stageRef.current;
    const video = mainVideoRef.current as (HTMLVideoElement & {
      webkitEnterFullscreen?: () => void;
    }) | null;
    try {
      if (!document.fullscreenElement) {
        if (el && typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
        } else if (video && typeof video.webkitEnterFullscreen === 'function') {
          video.webkitEnterFullscreen();
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      if (video && typeof video.webkitEnterFullscreen === 'function') {
        try {
          video.webkitEnterFullscreen();
        } catch {
          // Ignore
        }
      }
    }
  };

  const handleUnlockMobileAudio = () => {
    setAutoplayMuted(false);
    setIsMuted(false);
    const el = mainVideoRef.current;
    if (el) {
      el.muted = isDeafened;
      el.play().catch(() => {});
    }
  };

  const handleTogglePiP = async () => {
    const video = mainVideoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore
    }
  };

  const handleToggleClipRecord = () => {
    if (!spotlight) return;
    if (isRecordingClip && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }

    try {
      recordedChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const recorder = new MediaRecorder(spotlight.stream, { mimeType });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        setIsRecordingClip(false);
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const safeNick = spotlight.owner.nick.replace(/[^a-zA-Z0-9_-]/g, '_');
          a.download = `gang-rec-${safeNick}-${Date.now()}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setIsRecordingClip(true);
    } catch {
      setIsRecordingClip(false);
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      // Fallback
    }
  };

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // No screen share, but one or more cameras are active: display responsive Camera Grid
  if (!spotlight && cameraStreams.length > 0) {
    const gridCols =
      cameraStreams.length === 1
        ? 'grid-cols-1 max-w-3xl mx-auto w-full'
        : cameraStreams.length <= 4
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-2 lg:grid-cols-3';

    return (
      <div className="flex-1 min-h-0 rounded-2xl border border-zinc-800/80 bg-[#0B0C10] p-4 flex flex-col gap-3 overflow-y-auto">
        <div className={`flex-1 grid ${gridCols} gap-3 auto-rows-fr min-h-0`}>
          {cameraStreams.map((cam) => (
            <div
              key={cam.owner.id}
              className="gang-video-stage relative rounded-xl overflow-hidden bg-black border border-zinc-800 min-h-[200px]"
            >
              <StreamVideo
                stream={cam.stream}
                muted={true}
                volume={0}
                mirror={cam.isLocal}
                fit="cover"
              />
              <div className="gang-video-overlay absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center gap-2">
                <Avatar src={cam.owner.avatar} nick={cam.owner.nick} size="xs" />
                <OwnerName
                  nick={cam.isLocal ? `${cam.owner.nick} (você)` : cam.owner.nick}
                  isAppOwner={cam.owner.isAppOwner}
                  hasRedName={cam.owner.hasRedName}
                  hasDiscord={cam.owner.hasDiscord}
                  className="text-xs font-medium text-white"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Empty state: no screen share and no camera active
  if (!spotlight) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center rounded-2xl border border-zinc-800/80 bg-[#0B0C10] p-6 text-center">
        <div className="max-w-lg w-full space-y-6">
          <div className="mx-auto w-20 h-20 rounded-full flex items-center justify-center overflow-hidden">
            <img
              src="/assets/aistudio/cropped_circle_image__1__0b913316.png"
              alt="Logotipo do gang rec"
              width={80}
              height={80}
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-full object-cover"
            />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-display font-semibold text-white">
              Nenhuma tela ou câmera ativa
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              {participantCount <= 1
                ? `Sala ${roomId} aberta. Convide seus amigos pelo código ou link, ou comece a transmitir sua tela ou câmera.`
                : `${participantCount} pessoas na call ${roomId}. Compartilhe a tela do seu PC ou ligue sua câmera abaixo.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {screenBlockedByIframe ? (
              <a
                href={openTabUrl ?? inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4" />
                Abrir em nova aba para compartilhar tela
              </a>
            ) : (
              <button
                type="button"
                onClick={onStartShare}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                <MonitorUp className="w-4 h-4" />
                Compartilhar tela ({qualityPreset === '1080p60' ? '1080p 60fps' : qualityPreset === '1080p30' ? '1080p 30fps' : '720p 30fps'})
              </button>
            )}

            <button
              type="button"
              onClick={onToggleCamera}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 font-medium text-sm hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              <Video className="w-4 h-4" />
              Ligar câmera
            </button>

            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 font-medium text-sm hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              {copiedInvite ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copiedInvite ? 'Link copiado' : 'Copiar link'}
            </button>
          </div>

          <a
            href="https://discord.gg/R7zMxnQjb"
            target="_blank"
            rel="noopener noreferrer"
            className="group max-w-md mx-auto w-full rounded-xl bg-black border border-zinc-800/90 hover:border-zinc-600 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/gang_server_banner.png"
                alt="Banner oficial do servidor GANG no Discord"
                loading="lazy"
                decoding="async"
                className="h-10 w-18 object-contain rounded-lg bg-black gang-keep-black shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  Entre no servidor GANG
                </div>
                <div className="text-[11px] font-mono text-zinc-400 truncate">
                  discord.gg/R7zMxnQjb
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#5865F2] group-hover:bg-[#4752C4] text-white text-[11px] font-semibold transition-colors shrink-0">
              <span>Entrar</span>
              <ExternalLink className="w-3 h-3" />
            </span>
          </a>
        </div>
      </div>
    );
  }

  const spotlightReactions = reactions.filter(
    (r) => !r.targetOwnerId || r.targetOwnerId === spotlight.owner.id
  );

  // Active Screen Share Spotlight + optional Camera Strip + Multi-screen Switcher
  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      <div
        ref={stageRef}
        className="gang-video-stage relative flex-1 min-h-[240px] sm:min-h-[300px] rounded-2xl overflow-hidden bg-black border border-zinc-800/90 flex flex-col"
      >
        <div className="flex-1 min-h-0 relative flex items-center justify-center">
          <StreamVideo
            stream={spotlight.stream}
            muted={spotlight.isLocal || isMuted || isDeafened || autoplayMuted}
            volume={volume}
            videoRefExternal={mainVideoRef}
            onAutoplayBlocked={handleAutoplayBlocked}
          />

          {/* Floating live emoji reactions over shared screen */}
          {spotlightReactions.length > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden z-20"
            >
              {spotlightReactions.map((r) => {
                let hash = 0;
                for (let i = 0; i < r.id.length; i++) {
                  hash = (hash * 31 + r.id.charCodeAt(i)) >>> 0;
                }
                const leftPct = 10 + (hash % 74);
                const driftPx = ((hash >> 3) % 48) - 24;
                return (
                  <div
                    key={r.id}
                    style={
                      {
                        left: `${leftPct}%`,
                        bottom: '16px',
                        '--gang-drift-x': `${driftPx}px`,
                      } as React.CSSProperties
                    }
                    className="gang-reaction-particle absolute flex flex-col items-center gap-0.5 select-none"
                  >
                    <span className="text-3xl sm:text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
                      {r.emoji}
                    </span>
                    <span className="gang-keep-white gang-keep-black px-1.5 py-0.5 rounded-full bg-black/75 border border-white/15 text-[10px] font-medium text-white whitespace-nowrap shadow">
                      {r.senderNick}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {!spotlight.isLocal && autoplayMuted && !isDeafened && (
            <button
              type="button"
              onClick={handleUnlockMobileAudio}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black text-xs font-semibold shadow-xl hover:bg-zinc-200 transition-colors"
            >
              <Volume2 className="w-4 h-4" />
              <span>Toque para ativar o som da tela</span>
            </button>
          )}
        </div>

        <div className="gang-stage-controls px-4 py-2.5 bg-[#0B0C10]/95 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar src={spotlight.owner.avatar} nick={spotlight.owner.nick} size="xs" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                {spotlight.isLocal ? (
                  <span className="text-sm font-medium text-white truncate">
                    Sua tela (prévia)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-white min-w-0">
                    <span className="shrink-0">Tela de</span>
                    <OwnerName
                      nick={spotlight.owner.nick}
                      isAppOwner={spotlight.owner.isAppOwner}
                      hasRedName={spotlight.owner.hasRedName}
                      hasDiscord={spotlight.owner.hasDiscord}
                    />
                  </span>
                )}
                {spotlight.owner.screenQuality && (
                  <>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <span className="text-xs font-mono text-zinc-400">
                      {spotlight.owner.screenQuality}
                    </span>
                  </>
                )}
                {!spotlightHasAudio && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-400"
                    title={
                      spotlight.isLocal
                        ? 'Sua transmissão está sem áudio do sistema/janela'
                        : `${spotlight.owner.nick} compartilhou a tela sem áudio`
                    }
                  >
                    <VolumeX className="w-3 h-3 text-zinc-500" />
                    <span>Sem áudio</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {onSendReaction && (
            <div
              className="flex items-center gap-1 px-2 py-1 rounded-xl bg-zinc-900/90 border border-zinc-800/90 overflow-x-auto max-w-full"
              role="group"
              aria-label="Reações na tela compartilhada"
            >
              {SCREEN_REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onSendReaction(emoji, spotlight.owner.id)}
                  title={`Reagir com ${emoji}`}
                  aria-label={`Reagir com ${emoji}`}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-base hover:bg-zinc-800 hover:scale-125 active:scale-95 transition-transform cursor-pointer select-none"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            {!spotlight.isLocal && spotlightHasAudio && (
              <div className="flex items-center gap-2 mr-1">
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                  title={
                    isDeafened
                      ? 'Seu fone está mutado'
                      : isMuted
                        ? 'Ativar áudio da tela'
                        : 'Silenciar áudio da tela'
                  }
                  aria-label={isMuted || isDeafened ? 'Ativar áudio da tela' : 'Silenciar áudio da tela'}
                >
                  {isMuted || isDeafened || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted || isDeafened ? 0 : volume}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setVolume(val);
                    if (val > 0 && isMuted) setIsMuted(false);
                  }}
                  aria-label="Volume do áudio da tela"
                  className="w-20 accent-white cursor-pointer"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleClipRecord}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                isRecordingClip
                  ? 'bg-red-600/20 text-red-400 border border-red-500/40 hover:bg-red-600/30'
                  : 'text-zinc-300 hover:text-white hover:bg-zinc-800'
              }`}
              title={isRecordingClip ? 'Parar gravação e baixar clipe' : 'Gravar clipe local (.webm)'}
            >
              {isRecordingClip ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="font-mono">{formatTimer(recordingSeconds)}</span>
                </>
              ) : (
                <>
                  <CircleDot className="w-3.5 h-3.5 text-red-500" />
                  <span>Gravar clipe</span>
                </>
              )}
            </button>

            {'pictureInPictureEnabled' in document && (
              <button
                type="button"
                onClick={handleTogglePiP}
                className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                title="Picture-in-Picture"
                aria-label="Picture-in-Picture"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Strip for active cameras and/or secondary screens */}
      {(streams.length > 1 || cameraStreams.length > 0) && (
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1 shrink-0">
          {streams.length > 1 &&
            streams.map((item) => {
              const active = spotlight.owner.id === item.owner.id;
              return (
                <button
                  key={`screen-${item.owner.id}`}
                  type="button"
                  onClick={() => setSelectedOwnerId(item.owner.id)}
                  className={`gang-video-stage relative w-44 h-24 rounded-xl overflow-hidden border transition-colors shrink-0 bg-black text-left ${
                    active
                      ? 'border-white ring-1 ring-white'
                      : 'border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  {active ? (
                    <div className="gang-keep-black w-full h-full bg-[#0E1016] flex flex-col items-center justify-center gap-1 pb-4">
                      <Monitor className="w-4 h-4 text-zinc-300" />
                      <span className="text-[10px] font-medium text-zinc-400">
                        Em destaque
                      </span>
                    </div>
                  ) : (
                    <StreamVideo stream={item.stream} muted={true} volume={0} />
                  )}
                  <div className="gang-video-overlay absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center gap-1.5">
                    <Avatar src={item.owner.avatar} nick={item.owner.nick} size="xs" />
                    <OwnerName
                      nick={item.isLocal ? 'Sua tela' : item.owner.nick}
                      isAppOwner={item.owner.isAppOwner}
                      hasRedName={item.owner.hasRedName}
                      hasDiscord={item.owner.hasDiscord}
                      className="text-[11px] font-medium text-white"
                    />
                  </div>
                </button>
              );
            })}

          {cameraStreams.map((cam) => (
            <div
              key={`cam-${cam.owner.id}`}
              className="gang-video-stage relative w-40 h-24 rounded-xl overflow-hidden border border-zinc-800 shrink-0 bg-black"
            >
              <StreamVideo
                stream={cam.stream}
                muted={true}
                volume={0}
                mirror={cam.isLocal}
                fit="cover"
              />
              <div className="gang-video-overlay absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center gap-1.5">
                <Avatar src={cam.owner.avatar} nick={cam.owner.nick} size="xs" />
                <OwnerName
                  nick={cam.isLocal ? 'Sua câmera' : cam.owner.nick}
                  isAppOwner={cam.owner.isAppOwner}
                  hasRedName={cam.owner.hasRedName}
                  hasDiscord={cam.owner.hasDiscord}
                  className="text-[11px] font-medium text-white"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

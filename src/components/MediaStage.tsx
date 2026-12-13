import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CircleDot,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  MonitorUp,
  Pause,
  PictureInPicture2,
  RefreshCw,
  Settings,
  Square,
  Unlock,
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
import { useI18n } from '../i18n/LanguageContext';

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
  reactionsEnabled?: boolean;
  reactionCooldownUntil?: number;
  isRoomHost?: boolean;
  onSendReaction?: (emoji: string, targetOwnerId?: string | null) => void;
  onToggleReactionsEnabled?: (enabled: boolean) => void;
  onRetryVideo?: (ownerId: string) => void;
  hideSelfPreview?: boolean;
  liteVisualMode?: boolean;
  defaultScreenVolume?: number;
  onOpenSettings?: () => void;
}

const StreamVideo = memo(function StreamVideo({
  stream,
  muted,
  volume,
  mirror = false,
  fit = 'contain',
  showRecoveryOverlay = false,
  videoRefExternal,
  onAutoplayBlocked,
  onRetrySync,
}: {
  stream: MediaStream;
  muted: boolean;
  volume: number;
  mirror?: boolean;
  fit?: 'contain' | 'cover';
  showRecoveryOverlay?: boolean;
  videoRefExternal?: React.RefObject<HTMLVideoElement | null>;
  onAutoplayBlocked?: () => void;
  onRetrySync?: () => void;
}) {
  const { t } = useI18n();
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const ref = videoRefExternal ?? internalRef;
  const onAutoplayBlockedRef = useRef(onAutoplayBlocked);
  onAutoplayBlockedRef.current = onAutoplayBlocked;
  const onRetrySyncRef = useRef(onRetrySync);
  onRetrySyncRef.current = onRetrySync;
  const autoSyncedStreamIdRef = useRef<string | null>(null);
  const [waitingFrames, setWaitingFrames] = useState(false);

  const rebindVideoStream = useCallback(() => {
    onRetrySyncRef.current?.();
    const el = ref.current;
    if (!el) return;
    el.srcObject = null;
    el.srcObject = stream;
    el.play().catch(() => {
      if (!el.muted) {
        el.muted = true;
        onAutoplayBlockedRef.current?.();
        el.play().catch(() => {});
      }
    });
  }, [ref, stream]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    el.playsInline = true;
    el.disableRemotePlayback = true;
    el.setAttribute('webkit-playsinline', 'true');

    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }

    const updateFramePresence = () => {
      if (el.videoWidth > 0 && el.videoHeight > 0 && el.readyState >= 2) {
        setWaitingFrames(false);
      }
    };

    const tryPlay = () => {
      updateFramePresence();
      if (!el.paused && el.readyState >= 2) return;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (!el.muted) {
            el.muted = true;
            onAutoplayBlockedRef.current?.();
            el.play().catch(() => {});
          }
        });
      }
    };

    tryPlay();

    const stallDelayTimer = window.setTimeout(() => {
      if (el.videoWidth === 0 || el.readyState < 2) {
        setWaitingFrames(true);
        if (autoSyncedStreamIdRef.current !== stream.id) {
          autoSyncedStreamIdRef.current = stream.id;
          onRetrySyncRef.current?.();
        }
      }
    }, 1500);

    const keepAliveTimer = window.setInterval(() => {
      if (el.videoWidth === 0 || el.paused) {
        const hasLiveVideo = stream
          .getVideoTracks()
          .some((t) => t.readyState === 'live' && !t.muted);
        if (hasLiveVideo) {
          tryPlay();
        }
      } else {
        setWaitingFrames(false);
      }
    }, 2500);

    const handleResume = () => {
      updateFramePresence();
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
    el.addEventListener('loadeddata', updateFramePresence);
    el.addEventListener('playing', updateFramePresence);
    el.addEventListener('canplay', handleResume);
    el.addEventListener('stalled', handleResume);

    return () => {
      clearTimeout(stallDelayTimer);
      clearInterval(keepAliveTimer);
      stream.removeEventListener('addtrack', handleAddTrack);
      for (const track of stream.getTracks()) {
        track.removeEventListener('unmute', handleResume);
      }
      el.removeEventListener('loadedmetadata', handleResume);
      el.removeEventListener('loadeddata', updateFramePresence);
      el.removeEventListener('playing', updateFramePresence);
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
    <div className="relative w-full h-full bg-black">
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        className={`w-full h-full bg-black transform-gpu ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${
          mirror ? '-scale-x-100' : ''
        }`}
      />
      {showRecoveryOverlay && waitingFrames && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-black/75 text-zinc-200 z-10 pointer-events-auto">
          <Loader2 className="w-6 h-6 animate-spin text-zinc-300" />
          <span className="text-xs font-medium">{t('stage.receivingFrames')}</span>
          <button
            type="button"
            onClick={rebindVideoStream}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-700 text-xs font-medium text-white hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('stage.refreshVideo')}</span>
          </button>
        </div>
      )}
    </div>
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
  const boostRef = useRef<{
    ctx: AudioContext;
    source: MediaStreamAudioSourceNode;
    gainNode: GainNode;
    stream: MediaStream;
  } | null>(null);

  const teardownBoost = useCallback(() => {
    const current = boostRef.current;
    if (!current) return;
    boostRef.current = null;
    try {
      current.source.disconnect();
      current.gainNode.disconnect();
      if (current.ctx.state !== 'closed') {
        void current.ctx.close().catch(() => {});
      }
    } catch {
      // ignore audio context teardown errors
    }
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }

    const clamped = Math.max(0, Math.min(2, volume));
    const useBoost = !muted && clamped > 1;

    if (useBoost) {
      el.muted = true;
      el.volume = 1;
      el.play().catch(() => {});

      const existing = boostRef.current;
      if (existing && existing.stream === stream && existing.ctx.state !== 'closed') {
        try {
          existing.gainNode.gain.setTargetAtTime(clamped, existing.ctx.currentTime, 0.02);
          if (existing.ctx.state === 'suspended') {
            void existing.ctx.resume().catch(() => {});
          }
        } catch {
          // ignore
        }
        return;
      }

      teardownBoost();
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const gainNode = ctx.createGain();
          gainNode.gain.value = clamped;
          source.connect(gainNode);
          gainNode.connect(ctx.destination);
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => {});
          }
          boostRef.current = { ctx, source, gainNode, stream };
          return;
        }
      } catch {
        teardownBoost();
      }
      // Fallback if Web Audio creation fails
      el.muted = false;
      el.volume = 1;
      return;
    }

    teardownBoost();
    el.muted = muted || clamped <= 0;
    el.volume = Math.max(0, Math.min(1, clamped));
    el.play().catch(() => {});
  }, [stream, muted, volume, teardownBoost]);

  useEffect(() => {
    return () => {
      teardownBoost();
    };
  }, [teardownBoost]);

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
  reactionsEnabled = true,
  reactionCooldownUntil = 0,
  isRoomHost = false,
  onSendReaction,
  onToggleReactionsEnabled,
  onRetryVideo,
  hideSelfPreview = false,
  liteVisualMode = false,
  defaultScreenVolume = 0.85,
  onOpenSettings,
}: MediaStageProps) {
  const { t } = useI18n();
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);
  const [volume, setVolume] = useState(() => Math.max(0, Math.min(1, defaultScreenVolume)));
  const [isMuted, setIsMuted] = useState(false);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setVolume(Math.max(0, Math.min(1, defaultScreenVolume)));
  }, [defaultScreenVolume]);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [spotlightHasAudio, setSpotlightHasAudio] = useState(false);
  const [showReactions, setShowReactions] = useState(true);
  const [forceShowSelfPreview, setForceShowSelfPreview] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const stageRef = useRef<HTMLDivElement | null>(null);
  const mainVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    setForceShowSelfPreview(false);
  }, [hideSelfPreview]);

  // Synchronize spotlight owner when sharers join/leave, and exit fullscreen cleanly when sharing stops
  useEffect(() => {
    if (streams.length === 0) {
      setSelectedOwnerId(null);
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (doc.fullscreenElement) {
        void doc.exitFullscreen().catch(() => {});
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
        try {
          void doc.webkitExitFullscreen();
        } catch {
          // ignore
        }
      }
      setIsFullscreen(false);
      return;
    }

    if (selectedOwnerId && !streams.some((s) => s.owner.id === selectedOwnerId)) {
      const next = streams.find((s) => !s.isLocal) ?? streams[0];
      setSelectedOwnerId(next?.owner.id ?? null);
    }
  }, [streams, selectedOwnerId]);

  const spotlight =
    streams.find((s) => s.owner.id === selectedOwnerId) ??
    streams.find((s) => !s.isLocal) ??
    streams[0] ??
    null;

  const isSpotlightPaused = Boolean(spotlight?.owner.isScreenPaused);

  useEffect(() => {
    const cooldownActive = reactionCooldownUntil > Date.now();
    if (!cooldownActive && !isSpotlightPaused) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      const curr = Date.now();
      setNowMs(curr);
      if (!isSpotlightPaused && curr >= reactionCooldownUntil) {
        clearInterval(timer);
      }
    }, isSpotlightPaused ? 500 : 250);
    return () => clearInterval(timer);
  }, [isSpotlightPaused, reactionCooldownUntil]);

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
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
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
    const el = stageRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    const video = mainVideoRef.current as (HTMLVideoElement & {
      webkitEnterFullscreen?: () => void;
    }) | null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el && typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
        } else if (el && typeof el.webkitRequestFullscreen === 'function') {
          await el.webkitRequestFullscreen();
        } else if (video && typeof video.webkitEnterFullscreen === 'function') {
          video.webkitEnterFullscreen();
        }
      } else if (doc.fullscreenElement) {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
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
      <div className="flex-1 min-h-0 rounded-lg border border-zinc-800/80 bg-[#0A0B0F] p-4 flex flex-col gap-3 overflow-y-auto">
        <div className={`flex-1 grid ${gridCols} gap-3 auto-rows-fr min-h-0`}>
          {cameraStreams.map((cam) => (
            <div
              key={cam.owner.id}
              className="gang-video-stage relative rounded-lg overflow-hidden bg-black border border-zinc-800 min-h-[200px]"
            >
              <StreamVideo
                key={cam.stream.id}
                stream={cam.stream}
                muted={true}
                volume={0}
                mirror={cam.isLocal}
                fit="cover"
              />
              <div className="gang-video-overlay absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center gap-2">
                <Avatar src={cam.owner.avatar} nick={cam.owner.nick} size="xs" />
                <OwnerName
                  nick={cam.isLocal ? `${cam.owner.nick} ${t('room.you')}` : cam.owner.nick}
                  isAppOwner={cam.owner.isAppOwner}
                  hasRedName={cam.owner.hasRedName}
                  nameColor={cam.owner.nameColor}
                  nameEffect={cam.owner.nameEffect}
                  nameTag={cam.owner.nameTag}
                  hasDiscord={cam.owner.hasDiscord}
                  equippedBadges={cam.owner.equippedBadges}
                  showCallSantaHat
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
      <div className="flex-1 flex flex-col items-center justify-center rounded-lg border border-zinc-800/80 bg-[#0A0B0F] p-6 text-center">
        <div className="max-w-lg w-full space-y-6">
          <div className="mx-auto w-20 h-20 rounded-lg flex items-center justify-center overflow-hidden">
            <img
              src="/assets/aistudio/REC_preview_rev_1_6d6be4fe.png"
              alt="gang rec"
              width={80}
              height={80}
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-lg object-cover"
            />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-display font-semibold text-white">
              {t('stage.emptyTitle')}
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              {participantCount <= 1
                ? t('stage.emptyDescAlone', { roomId })
                : t('stage.emptyDescGroup', { count: participantCount, roomId })}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {screenBlockedByIframe ? (
              <a
                href={openTabUrl ?? inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4" />
                {t('stage.openNewTabShare')}
              </a>
            ) : (
              <button
                type="button"
                onClick={onStartShare}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                <MonitorUp className="w-4 h-4" />
                {t('room.shareScreen')} (
                {qualityPreset === '1080p60'
                  ? '1080p 60fps'
                  : qualityPreset === '1080p30'
                    ? '1080p 30fps'
                    : qualityPreset === '720p60'
                      ? '720p 60fps'
                      : qualityPreset === '480p24'
                        ? '480p 24fps'
                        : '720p 30fps'}
                )
              </button>
            )}

            <button
              type="button"
              onClick={onToggleCamera}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-200 font-medium text-sm hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              <Video className="w-4 h-4" />
              {t('stage.turnOnCamera')}
            </button>

            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-200 font-medium text-sm hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              {copiedInvite ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copiedInvite ? t('room.linkCopied') : t('room.copyLink')}
            </button>
          </div>

          <a
            href="https://discord.gg/sQ5qteARy"
            target="_blank"
            rel="noopener noreferrer"
            className="group max-w-md mx-auto w-full rounded-lg bg-black border border-zinc-800/90 hover:border-zinc-600 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/GANG__2__ca9fa24e.png"
                alt="GANG Discord"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-10 w-18 object-contain rounded-md bg-black gang-keep-black shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {t('stage.joinGangDiscord')}
                </div>
                <div className="text-[11px] font-mono text-zinc-400 truncate">
                  discord.gg/sQ5qteARy
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#5865F2] group-hover:bg-[#4752C4] text-white text-[11px] font-semibold transition-colors shrink-0">
              <span>{t('common.enter')}</span>
              <ExternalLink className="w-3 h-3" />
            </span>
          </a>
        </div>
      </div>
    );
  }

  const spotlightReactions = showReactions && reactionsEnabled
    ? reactions
        .filter((r) => !r.targetOwnerId || r.targetOwnerId === spotlight.owner.id)
        .slice(-6)
    : [];
  const isReactionCoolingDown = reactionCooldownUntil > nowMs;

  // Active Screen Share Spotlight + optional Camera Strip + Multi-screen Switcher
  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      <div
        ref={stageRef}
        className="gang-video-stage relative flex-1 min-h-[240px] sm:min-h-[300px] rounded-lg overflow-hidden bg-black border border-zinc-800/90 flex flex-col"
      >
        <div className="flex-1 min-h-0 relative flex items-center justify-center">
          {spotlight.isLocal && hideSelfPreview && !forceShowSelfPreview ? (
            <div className="gang-keep-black w-full h-full bg-[#090A0F] flex flex-col items-center justify-center p-6 text-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                <MonitorUp className="w-6 h-6 text-zinc-200" />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="text-sm sm:text-base font-display font-semibold text-white">
                  {t('stage.selfPreviewHiddenTitle')}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {t('stage.selfPreviewHiddenDesc', {
                    quality: spotlight.owner.screenQuality || qualityPreset,
                  })}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setForceShowSelfPreview(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-zinc-900 border border-zinc-700 text-xs font-medium text-white hover:bg-zinc-800 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{t('stage.showPreview')}</span>
                </button>
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#070709] border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900 transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>{t('common.settings')}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <StreamVideo
              key={spotlight.stream.id}
              stream={spotlight.stream}
              muted={spotlight.isLocal || isMuted || isDeafened || autoplayMuted}
              volume={volume}
              showRecoveryOverlay={!spotlight.isLocal}
              videoRefExternal={mainVideoRef}
              onAutoplayBlocked={handleAutoplayBlocked}
              onRetrySync={
                !spotlight.isLocal && onRetryVideo
                  ? () => onRetryVideo(spotlight.owner.id)
                  : undefined
              }
            />
          )}

          {/* Compact floating live emoji reactions over shared screen */}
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
                const leftPct = 8 + (hash % 80);
                const driftPx = ((hash >> 3) % 36) - 18;
                return (
                  <div
                    key={r.id}
                    style={
                      {
                        left: `${leftPct}%`,
                        bottom: '12px',
                        '--gang-drift-x': `${driftPx}px`,
                      } as React.CSSProperties
                    }
                    className="gang-reaction-particle absolute flex flex-col items-center gap-0.5 select-none"
                  >
                    <span className="text-2xl sm:text-3xl drop-shadow-[0_3px_10px_rgba(0,0,0,0.85)]">
                      {r.emoji}
                    </span>
                    <span className="gang-keep-white gang-keep-black px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-medium text-white whitespace-nowrap max-w-[90px] truncate shadow">
                      {r.senderNick}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {isSpotlightPaused && (
            <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-amber-950/90 border border-amber-400/50 text-amber-200 text-xs font-semibold shadow-lg tabular-nums">
              <Pause className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>
                {t('stage.brbBadge', {
                  time: formatTimer(
                    Math.max(
                      0,
                      Math.ceil(
                        (120_000 -
                          (spotlight.owner.screenPausedAt
                            ? Math.max(0, nowMs - spotlight.owner.screenPausedAt)
                            : 0)) /
                          1000
                      )
                    )
                  ),
                })}
              </span>
            </div>
          )}

          {!spotlight.isLocal && autoplayMuted && !isDeafened && (
            <button
              type="button"
              onClick={handleUnlockMobileAudio}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-2 px-4 py-2 rounded-md bg-white text-black text-xs font-semibold shadow-xl hover:bg-zinc-200 transition-colors"
            >
              <Volume2 className="w-4 h-4" />
              <span>{t('stage.tapForSound')}</span>
            </button>
          )}
        </div>

        <div className="gang-stage-controls px-4 py-2.5 bg-[#0A0B0F] border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar src={spotlight.owner.avatar} nick={spotlight.owner.nick} size="xs" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                {spotlight.isLocal ? (
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-white truncate">
                    <span>{t('stage.yourScreenPreview')}</span>
                    {hideSelfPreview && forceShowSelfPreview && (
                      <button
                        type="button"
                        onClick={() => setForceShowSelfPreview(false)}
                        className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[11px] font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                      >
                        {t('stage.hidePreview')}
                      </button>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-white min-w-0">
                    <span className="shrink-0">{t('stage.screenOf')}</span>
                    <OwnerName
                      nick={spotlight.owner.nick}
                      isAppOwner={spotlight.owner.isAppOwner}
                      hasRedName={spotlight.owner.hasRedName}
                      nameColor={spotlight.owner.nameColor}
                      nameEffect={spotlight.owner.nameEffect}
                      nameTag={spotlight.owner.nameTag}
                      hasDiscord={spotlight.owner.hasDiscord}
                      equippedBadges={spotlight.owner.equippedBadges}
                      showCallSantaHat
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
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-400"
                    title={
                      spotlight.isLocal
                        ? t('stage.noAudioLocalTitle')
                        : t('stage.noAudioRemoteTitle', { nick: spotlight.owner.nick })
                    }
                  >
                    <VolumeX className="w-3 h-3 text-zinc-500" />
                    <span>{t('stage.noAudio')}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {onSendReaction && (
            <div className="flex items-center gap-1.5 max-w-full">
              {reactionsEnabled ? (
                <div
                  className={`flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900/90 border border-zinc-800/90 overflow-x-auto max-w-full transition-opacity ${
                    isReactionCoolingDown ? 'opacity-55' : 'opacity-100'
                  }`}
                  role="group"
                  aria-label={t('stage.reactionsAria')}
                >
                  {SCREEN_REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      disabled={isReactionCoolingDown}
                      onClick={() => onSendReaction(emoji, spotlight.owner.id)}
                      title={
                        isReactionCoolingDown
                          ? t('stage.waitReact')
                          : t('stage.reactWith', { emoji })
                      }
                      aria-label={t('stage.reactWith', { emoji })}
                      className="w-7 h-7 rounded flex items-center justify-center text-base hover:bg-zinc-800 hover:scale-125 active:scale-95 disabled:hover:scale-100 disabled:cursor-not-allowed transition-transform cursor-pointer select-none"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-400">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>{t('stage.reactionsLocked')}</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setShowReactions((v) => !v)}
                className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                title={showReactions ? t('stage.hideReactions') : t('stage.showReactions')}
                aria-label={showReactions ? t('stage.hideReactions') : t('stage.showReactions')}
              >
                {showReactions ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-400" />}
              </button>

              {isRoomHost && onToggleReactionsEnabled && (
                <button
                  type="button"
                  onClick={() => onToggleReactionsEnabled(!reactionsEnabled)}
                  className={`p-1.5 rounded-md transition-colors ${
                    reactionsEnabled
                      ? 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  }`}
                  title={
                    reactionsEnabled
                      ? t('stage.hostLockReactions')
                      : t('stage.hostUnlockReactions')
                  }
                  aria-label={
                    reactionsEnabled
                      ? t('stage.hostLockReactions')
                      : t('stage.hostUnlockReactions')
                  }
                >
                  {reactionsEnabled ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            {!spotlight.isLocal && spotlightHasAudio && (
              <div className="flex items-center gap-2 mr-1">
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                  title={
                    isDeafened
                      ? t('stage.headphoneMutedTooltip')
                      : isMuted
                        ? t('stage.unmuteScreenAudio')
                        : t('stage.muteScreenAudio')
                  }
                  aria-label={isMuted || isDeafened ? t('stage.unmuteScreenAudio') : t('stage.muteScreenAudio')}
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
                  aria-label={t('stage.screenVolumeAria')}
                  className="w-20 accent-white cursor-pointer"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleClipRecord}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                isRecordingClip
                  ? 'bg-red-600/20 text-red-400 border border-red-500/40 hover:bg-red-600/30'
                  : 'text-zinc-300 hover:text-white hover:bg-zinc-800'
              }`}
              title={isRecordingClip ? t('stage.stopAndDownloadClip') : t('stage.recordClip')}
            >
              {isRecordingClip ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="font-mono">{formatTimer(recordingSeconds)}</span>
                </>
              ) : (
                <>
                  <CircleDot className="w-3.5 h-3.5 text-red-500" />
                  <span>{t('stage.recordClip')}</span>
                </>
              )}
            </button>

            {'pictureInPictureEnabled' in document && (
              <button
                type="button"
                onClick={handleTogglePiP}
                className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                title="Picture-in-Picture"
                aria-label="Picture-in-Picture"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
              title={isFullscreen ? t('stage.exitFullscreen') : t('stage.fullscreen')}
              aria-label={isFullscreen ? t('stage.exitFullscreen') : t('stage.fullscreen')}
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
                  className={`gang-video-stage relative w-44 h-24 rounded-lg overflow-hidden border transition-colors shrink-0 bg-black text-left ${
                    active
                      ? 'border-white ring-1 ring-white'
                      : 'border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  {active ? (
                    <div className="gang-keep-black w-full h-full bg-[#0E1016] flex flex-col items-center justify-center gap-1 pb-4">
                      <Monitor className="w-4 h-4 text-zinc-300" />
                      <span className="text-[10px] font-medium text-zinc-400">
                        {t('stage.spotlight')}
                      </span>
                    </div>
                  ) : liteVisualMode || (item.isLocal && hideSelfPreview && !forceShowSelfPreview) ? (
                    <div className="gang-keep-black w-full h-full bg-[#0A0B0F] flex flex-col items-center justify-center gap-1 pb-4">
                      <MonitorUp className="w-4 h-4 text-zinc-400" />
                      <span className="text-[10px] font-medium text-zinc-400">
                        {t('stage.clickToWatch')}
                      </span>
                    </div>
                  ) : (
                    <StreamVideo key={item.stream.id} stream={item.stream} muted={true} volume={0} />
                  )}
                  <div className="gang-video-overlay absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center gap-1.5">
                    <Avatar src={item.owner.avatar} nick={item.owner.nick} size="xs" />
                    <OwnerName
                      nick={item.isLocal ? t('stage.yourScreen') : item.owner.nick}
                      isAppOwner={item.owner.isAppOwner}
                      hasRedName={item.owner.hasRedName}
                      nameColor={item.owner.nameColor}
                      nameEffect={item.owner.nameEffect}
                      nameTag={item.owner.nameTag}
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
              className="gang-video-stage relative w-40 h-24 rounded-lg overflow-hidden border border-zinc-800 shrink-0 bg-black"
            >
              <StreamVideo
                key={cam.stream.id}
                stream={cam.stream}
                muted={true}
                volume={0}
                mirror={cam.isLocal}
                fit="cover"
              />
              <div className="gang-video-overlay absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center gap-1.5">
                <Avatar src={cam.owner.avatar} nick={cam.owner.nick} size="xs" />
                <OwnerName
                  nick={cam.isLocal ? t('stage.yourCamera') : cam.owner.nick}
                  isAppOwner={cam.owner.isAppOwner}
                  hasRedName={cam.owner.hasRedName}
                  nameColor={cam.owner.nameColor}
                  nameEffect={cam.owner.nameEffect}
                  nameTag={cam.owner.nameTag}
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

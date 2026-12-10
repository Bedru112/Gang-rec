import { useEffect, useRef, useState } from 'react';
import {
  Disc3,
  Link2,
  Music2,
  Pause,
  Play,
  Radio,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MusicSourceType, RoomMusicState } from '../types/room';
import {
  extractYouTubeVideoId,
  MUSIC_PRESET_TRACKS,
  RoomBeatSynthEngine,
} from '../utils/musicPlayer';

interface RoomMusicPlayerModalProps {
  isOpen: boolean;
  musicState: RoomMusicState | null;
  localVolume: number;
  localMuted: boolean;
  isDeafened: boolean;
  onChangeLocalVolume: (vol: number) => void;
  onToggleLocalMute: () => void;
  onUpdateRoomMusic: (payload: {
    action: 'set' | 'play' | 'pause' | 'seek' | 'stop';
    trackId?: string;
    title?: string;
    artist?: string;
    sourceType?: MusicSourceType;
    sourceValue?: string;
    positionSec?: number;
  }) => void;
  onClose: () => void;
}

export function useSyncedRoomMusicPlayback(
  musicState: RoomMusicState | null,
  localVolume: number,
  localMuted: boolean,
  isDeafened: boolean
) {
  const synthRef = useRef<RoomBeatSynthEngine | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const effectiveMuted = localMuted || isDeafened || localVolume <= 0;

  useEffect(() => {
    if (!synthRef.current) {
      synthRef.current = new RoomBeatSynthEngine();
    }
    return () => {
      synthRef.current?.dispose();
      synthRef.current = null;
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.src = '';
        audioElRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    synthRef.current?.setVolume(localVolume, effectiveMuted);
    if (audioElRef.current) {
      audioElRef.current.muted = effectiveMuted;
      audioElRef.current.volume = Math.max(0, Math.min(1, localVolume));
    }
  }, [localVolume, effectiveMuted]);

  useEffect(() => {
    const synth = synthRef.current;
    if (!musicState || !musicState.isPlaying) {
      synth?.stop();
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      return;
    }

    const elapsedSec = Math.max(
      0,
      musicState.positionSec + (Date.now() - musicState.updatedAt) / 1000
    );

    if (musicState.sourceType === 'preset') {
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      const track =
        MUSIC_PRESET_TRACKS.find((t) => t.id === musicState.sourceValue) ??
        MUSIC_PRESET_TRACKS[0];
      const stepsPerSec = (track.bpm / 60) * 2;
      synth?.setVolume(localVolume, effectiveMuted);
      synth?.start(track.id, Math.floor(elapsedSec * stepsPerSec));
      return;
    }

    synth?.stop();

    if (musicState.sourceType === 'url') {
      if (!audioElRef.current) {
        audioElRef.current = new Audio();
        audioElRef.current.crossOrigin = 'anonymous';
      }
      const audio = audioElRef.current;
      if (audio.src !== musicState.sourceValue) {
        audio.src = musicState.sourceValue;
      }
      audio.muted = effectiveMuted;
      audio.volume = Math.max(0, Math.min(1, localVolume));
      if (Number.isFinite(elapsedSec) && Math.abs((audio.currentTime || 0) - elapsedSec) > 3) {
        try {
          audio.currentTime = elapsedSec;
        } catch {
          // Ignore seek before metadata loaded
        }
      }
      audio.play().catch(() => {});
      return;
    }

    if (audioElRef.current) {
      audioElRef.current.pause();
    }
  }, [musicState, effectiveMuted, localVolume]);
}

export function RoomMusicModal({
  isOpen,
  musicState,
  localVolume,
  localMuted,
  isDeafened,
  onChangeLocalVolume,
  onToggleLocalMute,
  onUpdateRoomMusic,
  onClose,
}: RoomMusicPlayerModalProps) {
  const [customLink, setCustomLink] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handlePlayPreset = (presetId: string) => {
    const track = MUSIC_PRESET_TRACKS.find((t) => t.id === presetId);
    if (!track) return;
    setLinkError(null);
    onUpdateRoomMusic({
      action: 'set',
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      sourceType: 'preset',
      sourceValue: track.id,
      positionSec: 0,
    });
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = customLink.trim();
    if (!raw) {
      setLinkError('Cole um link do YouTube ou de um áudio MP3/OGG.');
      return;
    }
    const ytId = extractYouTubeVideoId(raw);
    if (ytId) {
      setLinkError(null);
      onUpdateRoomMusic({
        action: 'set',
        trackId: `yt-${ytId}`,
        title: customTitle.trim() || `YouTube (${ytId})`,
        artist: 'YouTube na Call',
        sourceType: 'youtube',
        sourceValue: ytId,
        positionSec: 0,
      });
      setCustomLink('');
      setCustomTitle('');
      return;
    }

    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:') {
        setLinkError('Por segurança, use um link https:// válido ou link do YouTube.');
        return;
      }
      setLinkError(null);
      onUpdateRoomMusic({
        action: 'set',
        trackId: `url-${Date.now()}`,
        title: customTitle.trim() || 'Áudio personalizado',
        artist: parsed.hostname,
        sourceType: 'url',
        sourceValue: parsed.toString(),
        positionSec: 0,
      });
      setCustomLink('');
      setCustomTitle('');
    } catch {
      setLinkError('Link inválido. Cole uma URL do YouTube ou um link direto https://.');
    }
  };

  const activeYouTubeId =
    musicState?.sourceType === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(musicState.sourceValue)
      ? musicState.sourceValue
      : null;

  const youtubeStartSec =
    musicState && musicState.isPlaying
      ? Math.max(
          0,
          Math.floor(musicState.positionSec + (Date.now() - musicState.updatedAt) / 1000)
        )
      : Math.max(0, Math.floor(musicState?.positionSec ?? 0));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-music-title"
    >
      <div className="w-full max-w-xl max-h-[88dvh] rounded-2xl bg-[#0D0E13] border border-zinc-800 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              <Music2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="room-music-title"
                className="text-base font-display font-bold text-white truncate"
              >
                Ouvir música juntos
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                Todos na sala ouvem em sincronia. Ajuste seu próprio volume abaixo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
            aria-label="Fechar player de música"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Now Playing Banner */}
          <div className="rounded-xl bg-[#070709] border border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                  <Disc3
                    className={`w-5 h-5 text-emerald-400 ${
                      musicState?.isPlaying ? 'animate-spin' : ''
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {musicState ? musicState.title : 'Nenhuma música tocando'}
                  </div>
                  <div className="text-xs text-zinc-400 truncate">
                    {musicState
                      ? `${musicState.artist} · por ${musicState.updatedByNick}`
                      : 'Escolha uma batida pronta ou cole um link do YouTube'}
                  </div>
                </div>
              </div>

              {musicState && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRoomMusic({
                        action: musicState.isPlaying ? 'pause' : 'play',
                      })
                    }
                    className="p-2 rounded-xl bg-white text-black hover:bg-zinc-200 transition-colors"
                    title={musicState.isPlaying ? 'Pausar para todos' : 'Tocar para todos'}
                    aria-label={musicState.isPlaying ? 'Pausar música' : 'Tocar música'}
                  >
                    {musicState.isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateRoomMusic({ action: 'stop' })}
                    className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-red-400 hover:bg-zinc-800 transition-colors"
                    title="Encerrar música na sala"
                    aria-label="Parar música"
                  >
                    <Square className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {activeYouTubeId && (
              <div className="rounded-xl overflow-hidden border border-zinc-800 bg-black gang-keep-black aspect-video">
                <iframe
                  key={`${activeYouTubeId}-${musicState?.isPlaying ? '1' : '0'}`}
                  title={musicState?.title || 'Música no YouTube'}
                  src={`https://www.youtube-nocookie.com/embed/${activeYouTubeId}?autoplay=${
                    musicState?.isPlaying ? '1' : '0'
                  }&mute=${localMuted || isDeafened ? '1' : '0'}&start=${youtubeStartSec}&rel=0`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="w-full h-full border-0"
                />
              </div>
            )}

            {/* Local listener volume control */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-800/80">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <button
                  type="button"
                  onClick={onToggleLocalMute}
                  className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                  title={
                    isDeafened
                      ? 'Seu fone está mutado'
                      : localMuted
                        ? 'Ativar som da música para mim'
                        : 'Silenciar música só para mim'
                  }
                  aria-label="Mutar música para mim"
                >
                  {localMuted || isDeafened || localVolume === 0 ? (
                    <VolumeX className="w-4 h-4 text-red-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                  )}
                </button>
                <span>Seu volume</span>
              </div>
              <div className="flex items-center gap-2 flex-1 max-w-[220px]">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={localMuted || isDeafened ? 0 : localVolume}
                  onChange={(e) => onChangeLocalVolume(Number(e.target.value))}
                  aria-label="Volume local da música da sala"
                  className="w-full accent-white cursor-pointer"
                />
                <span className="text-[11px] font-mono text-zinc-400 w-9 text-right">
                  {localMuted || isDeafened ? '0%' : `${Math.round(localVolume * 100)}%`}
                </span>
              </div>
            </div>
          </div>

          {/* Built-in Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
              <Radio className="w-3.5 h-3.5 text-purple-400" />
              <span>Rádios &amp; batidas da GANG (sincronizadas na hora)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MUSIC_PRESET_TRACKS.map((track) => {
                const isSelected =
                  musicState?.sourceType === 'preset' && musicState.sourceValue === track.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handlePlayPreset(track.id)}
                    className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-zinc-900 border-emerald-500/60 text-white'
                        : 'bg-[#070709] border-zinc-800 hover:border-zinc-700 text-zinc-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{track.title}</div>
                      <div className="text-[11px] text-zinc-500 truncate">{track.mood}</div>
                    </div>
                    <Play
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected && musicState?.isPlaying ? 'text-emerald-400' : 'text-zinc-400'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom YouTube or Direct HTTPS Audio URL */}
          <form
            onSubmit={handleCustomSubmit}
            className="rounded-xl bg-[#070709] border border-zinc-800 p-4 space-y-2.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
              <Link2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Tocar link do YouTube ou MP3 direto</span>
            </div>
            <input
              type="text"
              value={customLink}
              onChange={(e) => {
                setLinkError(null);
                setCustomLink(e.target.value);
              }}
              placeholder="Cole a URL do YouTube (youtube.com / youtu.be) ou áudio https://"
              className="w-full px-3 py-2 rounded-xl bg-[#0D0E13] border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value.slice(0, 60))}
                maxLength={60}
                placeholder="Nome da música (opcional)"
                className="flex-1 px-3 py-2 rounded-xl bg-[#0D0E13] border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
              >
                Tocar para todos
              </button>
            </div>
            {linkError && <p className="text-xs text-red-400">{linkError}</p>}
          </form>
        </div>
      </div>
    </div>
  );
}

export interface MusicPresetTrack {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  chords: number[][];
  bass: number[];
  lead: number[];
  mood: string;
  durationSec: number;
}

export const MUSIC_PRESET_TRACKS: MusicPresetTrack[] = [
  {
    id: 'gang-lofi',
    title: 'GANG Late Night Lo-Fi',
    artist: 'gang rec Beats',
    bpm: 78,
    mood: 'Relaxante · Call',
    durationSec: 180,
    chords: [
      [261.63, 311.13, 392.0, 466.16],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    lead: [523.25, 466.16, 392.0, 440.0, 349.23, 392.0, 440.0, 466.16],
  },
  {
    id: 'cyber-synth',
    title: 'Cyber Nightrunner 2077',
    artist: 'gang rec Synth',
    bpm: 108,
    mood: 'Cyber · Neon',
    durationSec: 210,
    chords: [
      [220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66],
      [174.61, 220.0, 261.63],
      [164.81, 196.0, 246.94],
    ],
    bass: [110.0, 98.0, 87.31, 82.41],
    lead: [440.0, 523.25, 659.25, 587.33, 493.88, 523.25, 440.0, 392.0],
  },
  {
    id: 'cs2-clutch',
    title: 'Clutch Time · Tactical Beat',
    artist: 'gang rec Arena',
    bpm: 122,
    mood: 'Foco · FPS',
    durationSec: 195,
    chords: [
      [146.83, 220.0, 293.66],
      [146.83, 220.0, 311.13],
      [130.81, 196.0, 261.63],
      [164.81, 246.94, 329.63],
    ],
    bass: [73.42, 73.42, 65.41, 82.41],
    lead: [587.33, 523.25, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0],
  },
  {
    id: 'phonk-drift',
    title: 'Phonk Drift Dark',
    artist: 'gang rec Club',
    bpm: 132,
    mood: 'Pesado · Phonk',
    durationSec: 165,
    chords: [
      [130.81, 155.56, 196.0],
      [130.81, 155.56, 207.65],
      [116.54, 138.59, 174.61],
      [123.47, 146.83, 196.0],
    ],
    bass: [65.41, 65.41, 58.27, 61.74],
    lead: [392.0, 415.3, 392.0, 311.13, 349.23, 311.13, 293.66, 261.63],
  },
  {
    id: 'natal-chill',
    title: 'Natal Cozy Lo-Fi',
    artist: 'gang rec Festivo',
    bpm: 86,
    mood: 'Natal · Aconchegante',
    durationSec: 180,
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23],
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    lead: [659.25, 659.25, 659.25, 523.25, 587.33, 659.25, 783.99, 659.25],
  },
];

export function extractYouTubeVideoId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = parsed.searchParams.get('v') ?? '';
      if (/^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'shorts' || p === 'live' || p === 'embed');
      if (idx !== -1 && parts[idx + 1] && /^[A-Za-z0-9_-]{11}$/.test(parts[idx + 1])) {
        return parts[idx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export class RoomBeatSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private currentTrack: MusicPresetTrack | null = null;
  private volume = 0.5;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.35;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(vol: number, muted: boolean) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.35,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public start(trackId: string, startStepOffset = 0) {
    const track = MUSIC_PRESET_TRACKS.find((t) => t.id === trackId) ?? MUSIC_PRESET_TRACKS[0];
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.currentTrack = track;
    this.step = Math.max(0, Math.floor(startStepOffset));
    const eighthMs = Math.round((60_000 / track.bpm) / 2);

    const tick = () => {
      if (!this.ctx || !this.masterGain || !this.currentTrack) return;
      const now = this.ctx.currentTime;
      const barIdx = Math.floor(this.step / 8) % this.currentTrack.chords.length;
      const beatInBar = this.step % 8;

      // Kick drum on beats 0 and 4 (and syncopated 5 for phonk/cs2)
      if (beatInBar === 0 || beatInBar === 4 || (track.bpm >= 120 && beatInBar === 6)) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(118, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
        g.gain.setValueAtTime(0.6, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      // Snare / rimshot on beats 2 and 6 (half-time on beat 4 for lo-fi)
      if ((track.bpm < 100 && beatInBar === 4) || (track.bpm >= 100 && (beatInBar === 2 || beatInBar === 6))) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.11);
      }

      // Warm chord pad at start of each bar
      if (beatInBar === 0) {
        const chord = this.currentTrack.chords[barIdx];
        const barDuration = (eighthMs * 8) / 1000;
        for (const freq of chord) {
          const osc = this.ctx.createOscillator();
          const filter = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = track.id === 'cyber-synth' ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(track.id === 'cyber-synth' ? 1400 : 880, now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.095, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.002, now + Math.max(0.4, barDuration - 0.05));
          osc.connect(filter);
          filter.connect(g);
          g.connect(this.masterGain);
          osc.start(now);
          osc.stop(now + barDuration);
        }

        // Bass note
        const bassOsc = this.ctx.createOscillator();
        const bassGain = this.ctx.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(this.currentTrack.bass[barIdx], now);
        bassGain.gain.setValueAtTime(0.32, now);
        bassGain.gain.exponentialRampToValueAtTime(0.002, now + Math.max(0.3, barDuration * 0.85));
        bassOsc.connect(bassGain);
        bassGain.connect(this.masterGain);
        bassOsc.start(now);
        bassOsc.stop(now + barDuration);
      }

      // Subtle melodic pluck every 2 steps
      if (beatInBar % 2 === 1) {
        const leadNote =
          this.currentTrack.lead[(this.step >> 1) % this.currentTrack.lead.length];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = track.id === 'natal-chill' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(leadNote, now);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.3);
      }

      this.step += 1;
    };

    tick();
    this.timer = window.setInterval(tick, eighthMs);
  }

  public stop() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.currentTrack = null;
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

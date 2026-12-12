let sharedAudioCtx: AudioContext | null = null;
let soundsEnabled = true;
let soundsVolume = 0.85;

export function setSoundsEnabled(enabled: boolean) {
  soundsEnabled = Boolean(enabled);
}

export function areSoundsEnabled(): boolean {
  return soundsEnabled;
}

export function setSoundsVolume(volume: number) {
  const num = Number(volume);
  if (Number.isFinite(num)) {
    soundsVolume = Math.max(0, Math.min(1, num));
  }
}

export function getSoundsVolume(): number {
  return soundsVolume;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playToneSequence(
  notes: Array<{
    freq: number;
    delay: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
  }>
) {
  if (!soundsEnabled || soundsVolume <= 0.005) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const scaledGain = Math.max(0.0005, note.gain * soundsVolume);

    osc.type = note.type ?? 'sine';
    osc.frequency.setValueAtTime(note.freq, now + note.delay);

    amp.gain.setValueAtTime(0.0001, now + note.delay);
    amp.gain.exponentialRampToValueAtTime(scaledGain, now + note.delay + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now + note.delay);
    osc.stop(now + note.delay + note.duration + 0.02);
  }
}

export function playCallJoinSound() {
  playToneSequence([
    { freq: 523.25, delay: 0, duration: 0.11, gain: 0.09 },
    { freq: 659.25, delay: 0.085, duration: 0.16, gain: 0.1 },
  ]);
}

export function playCallLeaveSound() {
  playToneSequence([
    { freq: 523.25, delay: 0, duration: 0.11, gain: 0.08 },
    { freq: 392.0, delay: 0.085, duration: 0.16, gain: 0.09 },
  ]);
}

export function playScreenShareSound(enabled: boolean) {
  if (enabled) {
    playToneSequence([
      { freq: 440, delay: 0, duration: 0.08, gain: 0.07, type: 'triangle' },
      { freq: 659.25, delay: 0.06, duration: 0.11, gain: 0.08, type: 'triangle' },
      { freq: 880, delay: 0.12, duration: 0.14, gain: 0.08, type: 'triangle' },
    ]);
  } else {
    playToneSequence([
      { freq: 659.25, delay: 0, duration: 0.08, gain: 0.07, type: 'triangle' },
      { freq: 440, delay: 0.07, duration: 0.13, gain: 0.07, type: 'triangle' },
    ]);
  }
}

export function playCameraSound(enabled: boolean) {
  if (enabled) {
    playToneSequence([
      { freq: 554.37, delay: 0, duration: 0.07, gain: 0.07 },
      { freq: 739.99, delay: 0.06, duration: 0.12, gain: 0.08 },
    ]);
  } else {
    playToneSequence([
      { freq: 554.37, delay: 0, duration: 0.07, gain: 0.07 },
      { freq: 415.3, delay: 0.06, duration: 0.11, gain: 0.07 },
    ]);
  }
}

export function playMicSound(enabled: boolean) {
  if (enabled) {
    playToneSequence([
      { freq: 587.33, delay: 0, duration: 0.06, gain: 0.07 },
      { freq: 783.99, delay: 0.05, duration: 0.09, gain: 0.08 },
    ]);
  } else {
    playToneSequence([
      { freq: 493.88, delay: 0, duration: 0.06, gain: 0.07 },
      { freq: 349.23, delay: 0.05, duration: 0.09, gain: 0.07 },
    ]);
  }
}

export function playDeafenSound(deafened: boolean) {
  if (deafened) {
    // Headphone muted (descending soft thud)
    playToneSequence([
      { freq: 392.0, delay: 0, duration: 0.07, gain: 0.08, type: 'triangle' },
      { freq: 261.63, delay: 0.06, duration: 0.12, gain: 0.08, type: 'triangle' },
    ]);
  } else {
    // Headphone unmuted (ascending clear tone)
    playToneSequence([
      { freq: 329.63, delay: 0, duration: 0.07, gain: 0.08, type: 'triangle' },
      { freq: 523.25, delay: 0.06, duration: 0.12, gain: 0.09, type: 'triangle' },
    ]);
  }
}

export function playScreenNudgeSound() {
  playToneSequence([
    { freq: 783.99, delay: 0, duration: 0.08, gain: 0.08, type: 'triangle' },
    { freq: 987.77, delay: 0.08, duration: 0.14, gain: 0.09, type: 'triangle' },
  ]);
}

export function playFriendRequestSound() {
  playToneSequence([
    { freq: 587.33, delay: 0, duration: 0.1, gain: 0.09, type: 'triangle' },
    { freq: 880.0, delay: 0.09, duration: 0.18, gain: 0.1, type: 'triangle' },
  ]);
}

export function playRoomInviteSound() {
  playToneSequence([
    { freq: 659.25, delay: 0, duration: 0.09, gain: 0.09 },
    { freq: 783.99, delay: 0.09, duration: 0.09, gain: 0.1 },
    { freq: 1046.5, delay: 0.18, duration: 0.22, gain: 0.11 },
  ]);
}

export function playJoinRequestSound() {
  playToneSequence([
    { freq: 440, delay: 0, duration: 0.08, gain: 0.1, type: 'triangle' },
    { freq: 440, delay: 0.12, duration: 0.08, gain: 0.1, type: 'triangle' },
    { freq: 659.25, delay: 0.25, duration: 0.18, gain: 0.1, type: 'triangle' },
  ]);
}

export function playJumpscareSound() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const duration = 3.6;

  // Heavy low sub-bass rumble + dissonant screeching oscillators
  const freqs = [65.41, 138.59, 146.83, 415.3, 622.25, 1174.66, 1479.98];
  for (const f of freqs) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = f < 100 ? 'square' : 'sawtooth';
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 1.42, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(f * 0.95, now + 1.4);
    osc.frequency.exponentialRampToValueAtTime(f * 1.25, now + 2.2);
    osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.02);
    gain.gain.setValueAtTime(0.16, now + 1.8);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = Math.random() * 2 - 1;
  }

  const whiteNoise = ctx.createBufferSource();
  whiteNoise.buffer = noiseBuffer;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.42, now);
  noiseGain.gain.setValueAtTime(0.28, now + 1.5);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  whiteNoise.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  whiteNoise.start(now);
  whiteNoise.stop(now + duration);
}

import { GameMode, GlobalSettings } from '@/types/billiards';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private settings: GlobalSettings = {
    playerName: 'Игрок',
    playerAvatar: '🎱',
    soundEnabled: true,
    soundVolume: 0.8,
    vibrationEnabled: true,
    aimSensitivity: 1.0,
    highQualityGraphics: true,
    showExtendedGuideline: true,
    showAimMagnifier: true,
    forceLandscapeRotate: false,
  };
  private lastBallClackMs = 0;
  private lastCushionMs = 0;
  private lastVibrateMs = 0;
  private lastTickMs = 0;

  public updateSettings(settings: GlobalSettings) {
    this.settings = settings;
  }

  private ensureContext(): AudioContext | null {
    if (!this.settings.soundEnabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public vibrate(pattern: number | number[]) {
    if (!this.settings.vibrationEnabled) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (typeof pattern === 'number' && nowMs - this.lastVibrateMs < 95) return;
    this.lastVibrateMs = nowMs;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }

  /** Cue tip striking cue ball */
  public playCueStrike(powerRatio: number, mode: GameMode) {
    const power = Math.max(0.08, Math.min(1, powerRatio));
    this.vibrate(Math.round(12 + power * 28));

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = power * this.settings.soundVolume;

    // Leather tip impact body
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = mode === 'russian' ? 190 : 230;
    osc.frequency.setValueAtTime(baseFreq + power * 140, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.065);

    gain.gain.setValueAtTime(0.55 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);

    // Chalk / tip transient noise burst
    const bufferSize = Math.floor(ctx.sampleRate * 0.025);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400 + power * 1000;
    filter.Q.value = 1.8;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.45 * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  /** Ball-to-ball phenolic resin clack */
  public playBallHit(relativeSpeed: number, maxSpeed: number, mode: GameMode) {
    if (relativeSpeed < 0.25) return;
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastBallClackMs < 22) return;
    this.lastBallClackMs = perfNow;

    const intensity = Math.max(0.04, Math.min(1, relativeSpeed / (maxSpeed * 0.75)));
    if (intensity > 0.5) {
      this.vibrate(8);
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.pow(intensity, 0.75) * 0.75 * this.settings.soundVolume;
    if (vol < 0.01) return;

    // Phenolic balls have two distinct resonant modes
    const f1 = mode === 'russian' ? 1850 : 2250; // Russian 68mm heavier balls sound slightly deeper
    const f2 = mode === 'russian' ? 3350 : 4100;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(f1 + intensity * 260, now);
    osc1.frequency.exponentialRampToValueAtTime(f1 * 0.72, now + 0.038);

    osc2.frequency.setValueAtTime(f2 + (Math.random() - 0.5) * 140, now);
    osc2.frequency.exponentialRampToValueAtTime(f2 * 0.65, now + 0.022);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.045);
    osc2.stop(now + 0.045);
  }

  /** Cushion rubber rail bounce */
  public playCushionHit(speed: number, maxSpeed: number) {
    if (speed < 0.35) return;
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastCushionMs < 30) return;
    this.lastCushionMs = perfNow;

    const intensity = Math.max(0.05, Math.min(1, speed / (maxSpeed * 0.7)));
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = intensity * 0.42 * this.settings.soundVolume;
    if (vol < 0.01) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135 + intensity * 45, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Ball dropping into pocket */
  public playPocketDrop(isFoulCue: boolean = false) {
    this.vibrate(isFoulCue ? [25, 35, 35] : [18, 20]);
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = 0.6 * this.settings.soundVolume;

    // Hollow pocket drop thud + secondary rattle
    const freqs = isFoulCue ? [180, 130] : [240, 320];
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.exponentialRampToValueAtTime(f * 0.55, start + 0.11);

      gain.gain.setValueAtTime(vol * (idx === 0 ? 0.9 : 0.65), start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.125);
    });
  }

  /** Subtle click when dragging fine-tune wheel */
  public playFineWheelTick() {
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastTickMs < 45) return;
    this.lastTickMs = perfNow;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(950, now);
    gain.gain.setValueAtTime(0.07 * this.settings.soundVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  /** Golden achievement unlocked chime */
  public playAchievementUnlock() {
    this.vibrate([30, 40, 60]);
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.32 * this.settings.soundVolume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Match end sound */
  public playMatchEnd(won: boolean) {
    this.vibrate(won ? [40, 50, 40, 50, 90] : [70, 50, 70]);
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = won
      ? [440, 554.37, 659.25, 880]
      : [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.35 * this.settings.soundVolume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }
}

export const soundEngine = new SoundEngine();

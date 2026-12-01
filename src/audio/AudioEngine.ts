import type { EventBus } from '../core/events';
import type { AudioSettings } from '../core/types';

/**
 * Procedural Web Audio Billiards Sound Engine.
 * Follows audio-design skill: dedicated bus routing (Master -> SFX / Music / Ambience / UI),
 * master limiter to prevent clipping during 15-ball breaks, squared slider gain curve,
 * pitch/timbre variation, and micro-collision rate throttling.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings;
  private lastBallSoundMs = 0;
  private lastRailSoundMs = 0;
  private ambienceRunning = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private chordIndex = 0;
  private unsubscribers: Array<() => void> = [];

  constructor(initialSettings: AudioSettings, events?: EventBus) {
    this.settings = { ...initialSettings };
    if (events) {
      this.bindEvents(events);
    }
  }

  private bindEvents(events: EventBus): void {
    this.unsubscribers.push(
      events.on('physics:cueStrike', ({ power }) => this.playCueStrike(power)),
      events.on('physics:ballHit', ({ speed }) => this.playBallCollision(speed)),
      events.on('physics:railHit', ({ speed }) => this.playRailCollision(speed)),
      events.on('physics:pocketed', ({ speed }) => this.playPocketDrop(speed)),
      events.on('ui:click', ({ intensity }) => this.playUiClick(intensity === 'confirm')),
      events.on('match:stateChanged', ({ state }) => {
        if (state.phase === 'VICTORY') this.playMatchStinger(true);
        else if (state.phase === 'DEFEAT') this.playMatchStinger(false);
      })
    );
  }

  /** Unlock / initialize AudioContext inside a user touch/click gesture (Android requirement) */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Build mixing bus graph with master limiter
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.08;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.uiGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.uiGain.connect(this.masterGain);
      this.masterGain.connect(limiter);
      limiter.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.5);
      this.applyVolumes();
      this.startRoomAmbience();
      this.startLoungeMusic();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyVolumes();
  }

  private toPerceptualGain(slider01: number): number {
    const v = Math.max(0, Math.min(1, slider01));
    return v <= 0.001 ? 0 : v * v;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain || !this.ambienceGain || !this.uiGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.toPerceptualGain(this.settings.master), now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.toPerceptualGain(this.settings.sfx), now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.toPerceptualGain(this.settings.music) * 0.24, now, 0.04);
    this.ambienceGain.gain.setTargetAtTime(this.toPerceptualGain(this.settings.ambience) * 0.14, now, 0.05);
    this.uiGain.gain.setTargetAtTime(this.toPerceptualGain(this.settings.sfx) * 0.5, now, 0.02);
  }

  /** Crisp chalked leather tip striking phenolic cue ball */
  playCueStrike(power01: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const intensity = Math.max(0.15, Math.min(1.0, power01));

    // Leather thud body
    const osc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 195 + intensity * 85 + (Math.random() - 0.5) * 18;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.045);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.42 * intensity, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);

    osc.connect(bodyGain);
    bodyGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);

    // Chalk tip snap transient
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1650 + intensity * 900;
    filter.Q.value = 2.6;

    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.32 * intensity, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    noise.connect(filter);
    filter.connect(snapGain);
    snapGain.connect(this.sfxGain);
    noise.start(now, Math.random() * 0.4, 0.04);
  }

  /** Authentic high-Q phenolic resin ball-to-ball click */
  playBallCollision(speed: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    if (speed < 0.06) return;

    const nowMs = performance.now();
    // Rate-limit dense cluster micro-contacts without muting loud break cracks
    if (nowMs - this.lastBallSoundMs < 14 && speed < 1.8) return;
    this.lastBallSoundMs = nowMs;

    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.pow(speed / 5.2, 0.72));
    const pitchJitter = 0.96 + Math.random() * 0.08;

    // Primary phenolic ring (~3.2kHz) + harmonic (~6.5kHz)
    const freqs = [3150 * pitchJitter, 6480 * pitchJitter];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.88, now + 0.022);

      const amp = (i === 0 ? 0.36 : 0.16) * norm;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0005, now + (i === 0 ? 0.026 : 0.015));

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.032);
    }

    // Crisp transient click burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3800 * pitchJitter;
    bp.Q.value = 1.8;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.45 * norm, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.012);

    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now, Math.random() * 0.5, 0.02);
  }

  /** Muffled rubber K-66 cushion thump */
  playRailCollision(speed: number): void {
    if (!this.ctx || !this.sfxGain) return;
    if (speed < 0.09) return;
    const nowMs = performance.now();
    if (nowMs - this.lastRailSoundMs < 24 && speed < 1.2) return;
    this.lastRailSoundMs = nowMs;

    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.pow(speed / 4.8, 0.78));

    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + norm * 55 + (Math.random() - 0.5) * 14, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.065);

    lp.type = 'lowpass';
    lp.frequency.value = 420 + norm * 320;

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.38 * norm, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Hollow leather pocket cup drop + secondary ball-return rattle */
  playPocketDrop(speed: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const norm = Math.max(0.35, Math.min(1, 0.4 + speed * 0.15));

    const taps = [0, 0.075, 0.14];
    taps.forEach((offset, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240 - i * 38, t);
      osc.frequency.exponentialRampToValueAtTime(86 - i * 12, t + 0.06);

      const amp = norm * (i === 0 ? 0.34 : i === 1 ? 0.2 : 0.12);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.075);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.085);
    });
  }

  playUiClick(confirm = false): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(confirm ? 780 : 540, now);
    osc.frequency.exponentialRampToValueAtTime(confirm ? 520 : 340, now + 0.025);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);

    osc.connect(g);
    g.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  playMatchStinger(victory: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = victory ? [261.63, 329.63, 392.0, 523.25] : [293.66, 261.63, 220.0];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.85);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  private startRoomAmbience(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer || this.ambienceRunning) return;
    this.ambienceRunning = true;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 55;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(this.ambienceGain);
    src.start();
  }

  private startLoungeMusic(): void {
    if (this.musicTimer) return;
    // Understated warm jazz-club electric piano chord progression (Dm9 -> G13 -> Cmaj9 -> A7alt)
    const chords = [
      [146.83, 174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23, 440.0],
      [130.81, 164.81, 196.0, 246.94, 293.66],
      [110.0, 164.81, 207.65, 246.94, 311.13],
    ];

    const triggerChord = () => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.settings.music <= 0.01 || this.settings.master <= 0.01) return;

      const chord = chords[this.chordIndex % chords.length];
      this.chordIndex++;
      const now = this.ctx.currentTime;

      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.musicGain) return;
        const t = now + idx * 0.045;
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        lp.type = 'lowpass';
        lp.frequency.value = 900;

        g.gain.setValueAtTime(0.0005, t);
        g.gain.linearRampToValueAtTime(0.08, t + 0.18);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 3.8);

        osc.connect(lp);
        lp.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 3.9);
      });
    };

    triggerChord();
    this.musicTimer = setInterval(triggerChord, 4200);
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  dispose(): void {
    for (const u of this.unsubscribers) u();
    this.unsubscribers = [];
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

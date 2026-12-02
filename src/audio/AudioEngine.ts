import type { EventBus } from '../core/events';
import type { AudioSettings } from '../core/types';

/**
 * Tactile & Adaptive Procedural Web Audio Billiards Sound Engine.
 *
 * Follows audio-design skill strictly:
 * - Clean bus hierarchy: Master -> Limiter -> Destination
 *   fed by SFX (Dry + Procedural Lounge Convolver Reverb Send), Music -> MusicDuck, Ambience, UI
 * - Squared perceptual slider mapping (true silence at 0, smooth travel over 0..1)
 * - Dedicated MusicDuck bus so big breaks, 8-ball pots, and stingers never overwrite Music slider
 * - Stereo panning from table world X coordinates
 * - Anti-machine-gun pitch/timbre jitter & micro-contact throttling
 * - Bespoke elemental strike & charge sound design for all 12 cues (Pro through Secret)
 * - Non-boring 8-bar adaptive Rhodes + upright-bass + brushed-swing jazz lounge groove
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  /** Pre-synthesized bank of 5 authentic dry woody-ceramic Belgian phenolic ball-clack impulses */
  private phenolicClickBuffers: AudioBuffer[] = [];

  // Continuous tactile power-pullback charge synth (muted at rest, rises smoothly with pullback)
  private chargeOsc: OscillatorNode | null = null;
  private chargeSubOsc: OscillatorNode | null = null;
  private chargeFilter: BiquadFilterNode | null = null;
  private chargeGain: GainNode | null = null;

  private settings: AudioSettings;
  private lastBallSoundMs = 0;
  private lastRailSoundMs = 0;
  private lastChalkSoundMs = 0;
  private ambienceRunning = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
  private comboStreak = 0;
  private activeGameplayIntensity = 0.45;
  private unsubscribers: Array<() => void> = [];

  constructor(initialSettings: AudioSettings, events?: EventBus) {
    this.settings = { ...initialSettings };
    if (events) {
      this.bindEvents(events);
    }
  }

  private bindEvents(events: EventBus): void {
    this.unsubscribers.push(
      events.on('physics:cueStrike', ({ power, position, cueEffect }) => {
        this.updatePullCharge(0, cueEffect);
        this.playCueStrike(power, cueEffect, position.x);
      }),
      events.on('physics:ballHit', ({ speed, position }) =>
        this.playBallCollision(speed, position.x)
      ),
      events.on('physics:railHit', ({ speed, position }) =>
        this.playRailCollision(speed, position.x)
      ),
      events.on('physics:pocketed', ({ speed, ballId, position }) =>
        this.playPocketDrop(speed, ballId, position.x)
      ),
      events.on('ui:click', ({ intensity }) => this.playUiClick(intensity === 'confirm')),
      events.on('audio:chalk', ({ intensity }) => this.playChalkUp(intensity ?? 0.7)),
      events.on('audio:cueEquip', ({ cueEffect, rarity }) => this.playCueEquip(cueEffect, rarity)),
      events.on('audio:cuePreview', ({ cueEffect, power }) =>
        this.playCueStrike(power ?? 0.9, cueEffect, 0)
      ),
      events.on('audio:foul', () => this.playFoul()),
      events.on('match:shotEvaluated', ({ outcome }) => {
        if (outcome.foul) {
          this.comboStreak = 0;
          this.playFoul();
        } else if (!outcome.keepTurn) {
          this.comboStreak = 0;
        }
      }),
      events.on('match:stateChanged', ({ state }) => {
        this.activeGameplayIntensity =
          state.phase === 'MENU' ? 0.35 : state.phase === 'AIMING' || state.phase === 'SIMULATING' ? 0.85 : 0.6;
        if (state.phase === 'MATCH_INIT' || state.phase === 'MENU') {
          this.comboStreak = 0;
        }
        if (state.phase === 'VICTORY') this.playMatchStinger(true);
        else if (state.phase === 'DEFEAT') this.playMatchStinger(false);
      })
    );
  }

  /** Unlock / initialize AudioContext inside a user touch/click gesture (Android requirement) */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Protective master true-peak limiter
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -2.0;
      limiter.knee.value = 4;
      limiter.ratio.value = 16;
      limiter.attack.value = 0.0015;
      limiter.release.value = 0.09;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.reverbSendGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.musicDuckGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.uiGain = this.ctx.createGain();

      // Warm wood-paneled billiards hall impulse response reverb (gives rich room space!)
      const convolver = this.ctx.createConvolver();
      convolver.buffer = this.createLoungeImpulseResponse(this.ctx, 0.72);
      const reverbFilter = this.ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 3400;

      // Bus routing: SFX -> Dry + Reverb Send, Music -> MusicDuck -> Master
      this.sfxGain.connect(this.masterGain);
      this.sfxGain.connect(this.reverbSendGain);
      this.reverbSendGain.gain.value = 0.22;
      this.reverbSendGain.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(this.masterGain);

      this.musicDuckGain.gain.value = 1.0;
      this.musicGain.connect(this.musicDuckGain);
      this.musicDuckGain.connect(this.masterGain);

      this.ambienceGain.connect(this.masterGain);
      this.uiGain.connect(this.masterGain);

      this.masterGain.connect(limiter);
      limiter.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
      this.phenolicClickBuffers = this.createPhenolicClickBank(this.ctx, 5);
      this.setupChargeSynth(this.ctx);
      this.applyVolumes();
      this.startRoomAmbience();
      this.startLoungeMusic();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupChargeSynth(ctx: AudioContext): void {
    if (!this.sfxGain) return;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 110;
    sub.type = 'sine';
    sub.frequency.value = 55;

    filter.type = 'bandpass';
    filter.frequency.value = 260;
    filter.Q.value = 2.4;

    gain.gain.value = 0.0001;

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start();
    sub.start();

    this.chargeOsc = osc;
    this.chargeSubOsc = sub;
    this.chargeFilter = filter;
    this.chargeGain = gain;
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
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.sfxGain ||
      !this.musicGain ||
      !this.ambienceGain ||
      !this.uiGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.toPerceptualGain(this.settings.master), now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.toPerceptualGain(this.settings.sfx), now, 0.02);
    this.musicGain.gain.setTargetAtTime(
      this.toPerceptualGain(this.settings.music) * 0.28,
      now,
      0.04
    );
    this.ambienceGain.gain.setTargetAtTime(
      this.toPerceptualGain(this.settings.ambience) * 0.14,
      now,
      0.05
    );
    this.uiGain.gain.setTargetAtTime(this.toPerceptualGain(this.settings.sfx) * 0.52, now, 0.02);
  }

  /** Smoothly ducks music under big breaks, 8-ball pots, or stingers without touching Music slider */
  private duckMusic(dipGain = 0.42, holdSec = 0.4): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setTargetAtTime(dipGain, now, 0.02);
    this.musicDuckGain.gain.setTargetAtTime(1.0, now + holdSec, 0.22);
  }

  /** Connects a source cleanly into `sfxGain` with stereo table panning from world X (-1.35..+1.35) */
  private connectSfxPanned(node: AudioNode, worldX = 0): void {
    if (!this.ctx || !this.sfxGain) return;
    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(worldX) > 0.05) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.68, Math.min(0.68, worldX / 1.45));
      node.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      node.connect(this.sfxGain);
    }
  }

  /**
   * Subtle rising elemental tension hum when dragging the power cue back.
   * Gives Extraordinary / Legend / Mythic / Secret cues unmistakable tactile weight!
   */
  updatePullCharge(power01: number, cueEffect: string): void {
    if (!this.ctx || !this.chargeGain || !this.chargeOsc || !this.chargeSubOsc || !this.chargeFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const p = Math.max(0, Math.min(1, power01));
    if (p < 0.06 || this.ctx.state !== 'running') {
      this.chargeGain.gain.setTargetAtTime(0.0001, now, 0.045);
      return;
    }

    const highTier =
      cueEffect === 'solar' ||
      cueEffect === 'storm' ||
      cueEffect === 'celestial' ||
      cueEffect === 'eclipse' ||
      cueEffect === 'void' ||
      cueEffect === 'diamond' ||
      cueEffect === 'venom' ||
      cueEffect === 'sakura' ||
      cueEffect === 'abyss' ||
      cueEffect === 'nova';

    const basePitch =
      cueEffect === 'eclipse'
        ? 58
        : cueEffect === 'abyss'
          ? 68
          : cueEffect === 'venom'
            ? 92
            : cueEffect === 'storm'
              ? 124
              : cueEffect === 'celestial'
                ? 146.8
                : cueEffect === 'sakura'
                  ? 164.8
                  : cueEffect === 'nova'
                    ? 174.6
                    : cueEffect === 'solar'
                      ? 130.8
                      : cueEffect === 'frost'
                        ? 196
                        : 98;

    const targetGain = (highTier ? 0.065 : 0.024) * Math.pow(p, 1.35);
    this.chargeOsc.frequency.setTargetAtTime(basePitch * (1 + p * 0.72), now, 0.05);
    this.chargeSubOsc.frequency.setTargetAtTime(basePitch * 0.5 * (1 + p * 0.35), now, 0.05);
    this.chargeFilter.frequency.setTargetAtTime(220 + p * (highTier ? 1600 : 650), now, 0.05);
    this.chargeGain.gain.setTargetAtTime(targetGain, now, 0.04);
  }

  /**
   * Punchy physical cue-tip impact layered with bespoke elemental cue acoustics.
   * Always feels like a real phenolic strike FIRST, then blooms with cue rarity character!
   */
  playCueStrike(power01: number, cueEffect = 'gold', worldX = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const intensity = Math.max(0.16, Math.min(1.0, power01));
    const jitter = 0.96 + Math.random() * 0.08;

    if (intensity > 0.72) {
      this.duckMusic(0.5, 0.38);
    }

    // 1. Core laminated-maple / carbon cue-tip physical thud + chalk leather contact pop
    const bodyOsc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime((205 + intensity * 105) * jitter, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(58, now + 0.052);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.46 * intensity, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.072);
    bodyOsc.connect(bodyGain);
    this.connectSfxPanned(bodyGain, worldX);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.08);

    // Chalked leather tip snap transient
    const snapNoise = this.ctx.createBufferSource();
    snapNoise.buffer = this.noiseBuffer;
    const snapBp = this.ctx.createBiquadFilter();
    snapBp.type = 'bandpass';
    snapBp.frequency.value = (1650 + intensity * 950) * jitter;
    snapBp.Q.value = 2.2;
    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.36 * intensity, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    snapNoise.connect(snapBp);
    snapBp.connect(snapGain);
    this.connectSfxPanned(snapGain, worldX);
    snapNoise.start(now, Math.random() * 0.6, 0.042);

    // 2. Bespoke elemental & rarity signature audio layer
    this.playCueElementalLayer(now, intensity, cueEffect, worldX);
  }

  private playCueElementalLayer(
    now: number,
    intensity: number,
    cueEffect: string,
    worldX: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const level = Math.max(0.25, intensity);

    if (cueEffect === 'gold') {
      this.tone(now, 880, 865, 'sine', 0.075 * level, 0.22, worldX);
      this.tone(now, 1318.5, 1300, 'triangle', 0.04 * level, 0.16, worldX);
    } else if (cueEffect === 'cyber') {
      this.tone(now, 1480, 920, 'sine', 0.09 * level, 0.09, worldX);
      this.tone(now + 0.015, 2240, 2680, 'triangle', 0.055 * level, 0.08, worldX);
    } else if (cueEffect === 'frost') {
      [1760, 2349, 3136, 4186].forEach((f, idx) => {
        this.tone(
          now + idx * 0.014,
          f * (0.98 + Math.random() * 0.04),
          f * 0.99,
          'sine',
          0.07 * level,
          0.26 + idx * 0.05,
          worldX
        );
      });
      this.filteredWhoosh(now, 2400, 6200, 0.16 * level, 0.24, 3.2, worldX);
    } else if (cueEffect === 'phoenix' || cueEffect === 'flame') {
      const isDragon = cueEffect === 'flame';
      this.tone(now, isDragon ? 115 : 145, 38, 'sine', (isDragon ? 0.34 : 0.24) * level, 0.22, worldX);
      this.filteredWhoosh(now, 320, isDragon ? 2600 : 2100, 0.24 * level, 0.32, 1.4, worldX);
      for (let k = 0; k < 3; k++) {
        this.filteredWhoosh(now + 0.04 + k * 0.045, 3400, 1800, 0.09 * level, 0.04, 4.5, worldX);
      }
    } else if (cueEffect === 'spectral') {
      this.tone(now, 587.3, 578, 'sine', 0.11 * level, 0.44, worldX);
      this.tone(now + 0.02, 880, 892, 'sine', 0.085 * level, 0.38, worldX);
      this.filteredWhoosh(now, 1400, 520, 0.14 * level, 0.34, 2.8, worldX);
    } else if (cueEffect === 'diamond') {
      [1567.98, 2093.0, 2637.02, 3135.96].forEach((f, idx) => {
        this.tone(now + idx * 0.022, f, f * 1.005, 'sine', 0.085 * level, 0.36, worldX);
      });
    } else if (cueEffect === 'void') {
      this.tone(now, 210, 54, 'sawtooth', 0.14 * level, 0.3, worldX, 520);
      this.tone(now + 0.02, 440, 392, 'sine', 0.09 * level, 0.45, worldX);
      this.filteredWhoosh(now, 900, 220, 0.18 * level, 0.36, 2.2, worldX);
    } else if (cueEffect === 'solar') {
      this.tone(now, 146.8, 73.4, 'triangle', 0.28 * level, 0.28, worldX, 650);
      this.tone(now + 0.01, 587.33, 587.33, 'triangle', 0.1 * level, 0.48, worldX, 2200);
      this.tone(now + 0.028, 880.0, 885.0, 'sine', 0.09 * level, 0.52, worldX);
      this.tone(now + 0.055, 1174.66, 1179, 'sine', 0.075 * level, 0.46, worldX);
      this.filteredWhoosh(now, 450, 3400, 0.24 * level, 0.36, 1.5, worldX);
    } else if (cueEffect === 'storm') {
      for (let s = 0; s < 3; s++) {
        const t = now + s * 0.028;
        this.filteredWhoosh(t, 4600 - s * 700, 1400, 0.26 * level, 0.042, 2.2, worldX);
        this.tone(t, 1900 - s * 320, 420, 'sawtooth', 0.11 * level, 0.048, worldX, 3200);
      }
      this.tone(now + 0.015, 92, 36, 'sine', 0.36 * level, 0.42, worldX);
      this.filteredWhoosh(now + 0.03, 280, 95, 0.22 * level, 0.48, 1.0, worldX);
    } else if (cueEffect === 'celestial') {
      [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((freq, idx) => {
        this.tone(now + idx * 0.026, freq, freq * 1.003, 'sine', 0.085 * level, 0.58, worldX);
      });
      this.tone(now, 130.81, 65.4, 'sine', 0.22 * level, 0.38, worldX);
      this.filteredWhoosh(now, 1800, 4200, 0.14 * level, 0.35, 3.0, worldX);
    } else if (cueEffect === 'eclipse') {
      this.filteredWhoosh(now, 240, 2600, 0.22 * level, 0.085, 2.6, worldX);
      this.tone(now + 0.02, 118, 30, 'sine', 0.44 * level, 0.55, worldX);
      this.tone(now + 0.02, 176, 52, 'sawtooth', 0.14 * level, 0.42, worldX, 460);
      [329.63, 493.88, 622.25, 987.77].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + 0.035);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + 0.68);
        g.gain.setValueAtTime(0.0008, now + 0.035);
        g.gain.linearRampToValueAtTime(0.068 * level, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0006, now + 0.72);
        osc.connect(g);
        this.connectSfxPanned(g, worldX);
        osc.start(now + 0.035);
        osc.stop(now + 0.75);
      });
    } else if (cueEffect === 'venom') {
      // EXTRAORDINARY (Emerald Serpent): Jade resonant snap + coiled serpent hiss sweep + sub-bite!
      this.filteredWhoosh(now, 5200, 2100, 0.22 * level, 0.28, 4.2, worldX);
      this.tone(now, 155, 58, 'triangle', 0.26 * level, 0.18, worldX, 500);
      this.tone(now + 0.015, 740, 698, 'sine', 0.095 * level, 0.34, worldX);
      this.tone(now + 0.035, 1108.7, 1085, 'sine', 0.06 * level, 0.28, worldX);
    } else if (cueEffect === 'sakura') {
      // LEGEND (Sakura Katana): Crisp steel blade unsheathe shimmer + taiko sub-punch + koto Hirajoshi pluck!
      this.filteredWhoosh(now, 2200, 6800, 0.2 * level, 0.16, 4.8, worldX);
      this.tone(now, 128, 46, 'sine', 0.32 * level, 0.22, worldX);
      // Japanese Hirajoshi pentatonic koto cascade (D5 - Eb5 - G5 - A5 - D6)
      [587.33, 622.25, 783.99, 880.0, 1174.66].forEach((freq, idx) => {
        this.tone(now + 0.018 + idx * 0.022, freq, freq * 0.996, 'triangle', 0.085 * level, 0.42, worldX, 3400);
      });
    } else if (cueEffect === 'abyss') {
      // MYTHIC (Abyssal Leviathan): Deep trench sonar pulse + rolling tidal surge + crystalline ocean fifth!
      this.tone(now, 88, 38, 'sine', 0.38 * level, 0.45, worldX);
      this.filteredWhoosh(now, 240, 1850, 0.24 * level, 0.42, 1.8, worldX);
      this.tone(now + 0.02, 440, 434, 'sine', 0.1 * level, 0.62, worldX);
      this.tone(now + 0.04, 659.25, 654, 'sine', 0.08 * level, 0.56, worldX);
      this.tone(now + 0.08, 1318.5, 1310, 'sine', 0.055 * level, 0.45, worldX);
    } else if (cueEffect === 'nova') {
      // SECRET (Astral Hypernova): High-energy star ignition + deep gravity kick + multi-octave aurora bloom!
      this.filteredWhoosh(now, 680, 5800, 0.25 * level, 0.36, 2.2, worldX);
      this.tone(now, 138, 36, 'sine', 0.42 * level, 0.5, worldX);
      [523.25, 783.99, 987.77, 1318.51, 1567.98, 2093.0].forEach((freq, idx) => {
        this.tone(now + 0.015 + idx * 0.02, freq, freq * 1.006, 'sine', 0.078 * level, 0.65, worldX);
      });
    }
  }

  /**
   * Authentic Belgian phenolic resin ball-to-ball collision ("CLACK!"):
   * Uses a pre-synthesized 5-variation woody-ceramic transient impulse bank + ultra-fast
   * damped phenolic body knock + warm heated-slate break thump (zero artificial sine beeps!).
   */
  playBallCollision(speed: number, worldX = 0): void {
    if (!this.ctx || !this.sfxGain || this.phenolicClickBuffers.length === 0) return;
    if (speed < 0.05) return;

    const nowMs = performance.now();
    // Rate-limit dense cluster micro-contacts without dropping crisp break cracks
    if (nowMs - this.lastBallSoundMs < 11 && speed < 1.8) return;
    this.lastBallSoundMs = nowMs;

    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.pow(speed / 4.8, 0.74));

    // Pick random acoustic take from the 5-sample phenolic bank + subtle playback rate shift
    const buf =
      this.phenolicClickBuffers[Math.floor(Math.random() * this.phenolicClickBuffers.length)];
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    // Slight pitch brightening on harder hits + natural +/- 6% variation
    src.playbackRate.value = (0.94 + Math.random() * 0.12) * (0.95 + norm * 0.12);

    // Dynamic tone shaping: soft kisses sound dry & delicate, hard cracks open full brightness!
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200 + norm * 6200;

    // Subtle crisp phenolic presence shelf around 2.6 kHz
    const peak = this.ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = 2550;
    peak.Q.value = 1.6;
    peak.gain.value = 3.5 * norm;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.78 * norm, now + 0.0007);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);

    src.connect(lp);
    lp.connect(peak);
    peak.connect(gain);
    this.connectSfxPanned(gain, worldX);
    src.start(now);

    // Warm woody-ceramic mid knock on medium/hard shots (gives physical mass & realism!)
    if (speed > 0.75) {
      const med = Math.min(1, (speed - 0.7) / 3.8);
      const pitchJitter = 0.93 + Math.random() * 0.14;
      this.tone(now, 640 * pitchJitter, 240, 'triangle', 0.17 * med, 0.024, worldX, 1400);
    }

    // Hard break / power collision heated-slate table chest thump!
    if (speed > 2.2) {
      const heavy = Math.min(1, (speed - 2.0) / 4.2);
      this.tone(now, 126, 44, 'sine', 0.25 * heavy, 0.07, worldX, 320);
    }
  }

  /** Elastic K-66 rubber cushion + hardwood mahogany cabinet thump */
  playRailCollision(speed: number, worldX = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    if (speed < 0.08) return;
    const nowMs = performance.now();
    if (nowMs - this.lastRailSoundMs < 24 && speed < 1.3) return;
    this.lastRailSoundMs = nowMs;

    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.pow(speed / 4.6, 0.78));
    const jitter = 0.94 + Math.random() * 0.12;

    // Rubber cushion compression low thump
    this.tone(now, (128 + norm * 52) * jitter, 44, 'triangle', 0.36 * norm, 0.088, worldX, 380 + norm * 320);

    // Hardwood rail knock transient
    const wood = this.ctx.createBufferSource();
    wood.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 480 * jitter;
    bp.Q.value = 3.2;
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.18 * norm, now);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    wood.connect(bp);
    bp.connect(wg);
    this.connectSfxPanned(wg, worldX);
    wood.start(now, Math.random() * 0.7, 0.04);
  }

  /**
   * Authentic leather-collar slap + hollow pocket drop rattle + rising pentatonic combo chime
   * (with special 8-ball chord and muted scratch cue).
   */
  playPocketDrop(speed: number, ballId = 1, worldX = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const norm = Math.max(0.4, Math.min(1, 0.45 + speed * 0.14));

    // 1. Leather pocket rim slap
    this.filteredWhoosh(now, 920, 320, 0.24 * norm, 0.045, 2.0, worldX);

    // 2. Organic hollow pocket well + ball-return wooden track clacks
    const clacks = [
      { t: 0.0, f0: 255, f1: 92, amp: 0.32 },
      { t: 0.072 + Math.random() * 0.015, f0: 198, f1: 78, amp: 0.22 },
      { t: 0.148 + Math.random() * 0.02, f0: 162, f1: 68, amp: 0.14 },
    ];
    for (const c of clacks) {
      this.tone(now + c.t, c.f0, c.f1, 'sine', c.amp * norm, 0.072, worldX);
      // Subtle phenolic resin clack inside return chute
      this.tone(now + c.t + 0.012, 1650 + Math.random() * 350, 1280, 'sine', 0.06 * norm, 0.02, worldX);
    }

    // 3. Musical feedback: Scratch vs 8-Ball vs Rising Combo Streak!
    if (ballId === 0) {
      // Cue ball scratch
      this.tone(now + 0.06, 220, 146.8, 'triangle', 0.16, 0.26, worldX, 600);
      this.comboStreak = 0;
    } else if (ballId === 8) {
      // Dramatic 8-Ball pot!
      this.duckMusic(0.35, 0.65);
      this.tone(now + 0.04, 110, 55, 'sine', 0.34, 0.48, worldX);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(now + 0.06 + i * 0.045, f, f, 'triangle', 0.12, 0.62, worldX, 2400);
      });
    } else {
      // Rising pentatonic combo reward shimmer (D major pentatonic)
      const pentatonic = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51];
      const idx = Math.min(pentatonic.length - 1, this.comboStreak);
      this.comboStreak++;
      const freq = pentatonic[idx];
      this.tone(now + 0.05, freq, freq * 1.004, 'sine', 0.085, 0.36, worldX);
      this.tone(now + 0.075, freq * 1.5, freq * 1.5, 'sine', 0.045, 0.28, worldX);
    }
  }

  /** Gritty two-stroke billiard chalk-on-leather scrape */
  playChalkUp(intensity = 0.7): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const nowMs = performance.now();
    if (nowMs - this.lastChalkSoundMs < 220) return;
    this.lastChalkSoundMs = nowMs;

    const now = this.ctx.currentTime;
    for (let stroke = 0; stroke < 2; stroke++) {
      const t = now + stroke * 0.075;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2650 + stroke * 420, t);
      bp.Q.value = 3.6;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11 * intensity, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(t, Math.random() * 0.9, 0.065);
    }
  }

  /** Tactile joint-lock click + cue signature aura whisper on equip / unlock */
  playCueEquip(cueEffect: string, rarity: string): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Crisp machined brass joint lock click
    this.tone(now, 920, 520, 'triangle', 0.16, 0.045, 0);
    this.tone(now + 0.042, 1340, 860, 'sine', 0.14, 0.065, 0);

    const isPrestige =
      rarity === 'Extraordinary' ||
      rarity === 'Legend' ||
      rarity === 'Mythic' ||
      rarity === 'Secret';
    if (isPrestige) {
      this.duckMusic(0.55, 0.55);
      this.playCueElementalLayer(now + 0.05, 0.72, cueEffect, 0);
    }
  }

  /** Distinct understated wooden foul double-knock */
  playFoul(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.tone(now, 195, 130, 'triangle', 0.22, 0.12, 0, 550);
    this.tone(now + 0.11, 155, 98, 'triangle', 0.24, 0.18, 0, 480);
  }

  playUiClick(confirm = false): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(confirm ? 820 : 560, now);
    osc.frequency.exponentialRampToValueAtTime(confirm ? 540 : 350, now + 0.026);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(confirm ? 0.2 : 0.15, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.034);

    osc.connect(g);
    g.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.04);

    if (confirm) {
      const shimmer = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(1240, now + 0.025);
      sg.gain.setValueAtTime(0.001, now + 0.025);
      sg.gain.linearRampToValueAtTime(0.11, now + 0.032);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
      shimmer.connect(sg);
      sg.connect(this.uiGain);
      shimmer.start(now + 0.025);
      shimmer.stop(now + 0.12);
    }
  }

  playMatchStinger(victory: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    this.duckMusic(0.28, 1.35);
    const now = this.ctx.currentTime;
    const notes = victory
      ? [293.66, 369.99, 440.0, 587.33, 739.99]
      : [293.66, 261.63, 220.0, 174.61];
    notes.forEach((freq, i) => {
      const t = now + i * 0.105;
      this.tone(t, freq, freq, 'triangle', 0.16, 0.95, 0, 2200);
      if (victory) {
        this.tone(t + 0.01, freq * 2, freq * 2, 'sine', 0.055, 0.65, 0);
      }
    });
  }

  private tone(
    startTime: number,
    fStart: number,
    fEnd: number,
    type: OscillatorType,
    amp: number,
    duration: number,
    worldX = 0,
    lowpassHz?: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fStart), startTime);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), startTime + duration * 0.85);
    }
    g.gain.setValueAtTime(0.0008, startTime);
    g.gain.linearRampToValueAtTime(amp, startTime + Math.min(0.008, duration * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    if (lowpassHz) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lowpassHz;
      osc.connect(lp);
      lp.connect(g);
    } else {
      osc.connect(g);
    }
    this.connectSfxPanned(g, worldX);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  private filteredWhoosh(
    startTime: number,
    fStart: number,
    fEnd: number,
    amp: number,
    duration: number,
    q: number,
    worldX = 0
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(Math.max(40, fStart), startTime);
    bp.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), startTime + duration);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(amp, startTime + duration * 0.18);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(bp);
    bp.connect(g);
    this.connectSfxPanned(g, worldX);
    src.start(startTime, Math.random() * 0.9, duration + 0.02);
  }

  private startRoomAmbience(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer || this.ambienceRunning) return;
    this.ambienceRunning = true;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 280;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 52;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(this.ambienceGain);
    src.start();
  }

  /**
   * 8-bar adaptive late-night championship lounge groove (88 BPM):
   * Warm Rhodes electric piano voicings + mellow upright walking bass + soft brushed hi-hat swing!
   */
  private startLoungeMusic(): void {
    if (this.musicTimer) return;

    // 8-bar sophisticated jazz progression: Dm9 -> G13 -> Cmaj9 -> A7#9 -> Fmaj9 -> Bm7b5 -> E7alt -> Am9
    const bars: Array<{ bass: [number, number]; chord: number[] }> = [
      { bass: [73.42, 87.31], chord: [220.0, 261.63, 329.63, 392.0] },
      { bass: [98.0, 110.0], chord: [246.94, 293.66, 349.23, 440.0] },
      { bass: [65.41, 82.41], chord: [196.0, 246.94, 293.66, 329.63] },
      { bass: [110.0, 92.5], chord: [207.65, 261.63, 311.13, 392.0] },
      { bass: [87.31, 103.83], chord: [220.0, 261.63, 329.63, 392.0] },
      { bass: [123.47, 110.0], chord: [220.0, 293.66, 349.23, 440.0] },
      { bass: [82.41, 98.0], chord: [207.65, 293.66, 329.63, 392.0] },
      { bass: [110.0, 82.41], chord: [196.0, 246.94, 261.63, 329.63] },
    ];

    const beatMs = 682; // ~88 BPM quarter note

    const tickBeat = () => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.settings.music <= 0.01 || this.settings.master <= 0.01) return;

      const beatInBar = this.musicStep % 4;
      const barIdx = Math.floor(this.musicStep / 4) % bars.length;
      const bar = bars[barIdx];
      this.musicStep++;

      const now = this.ctx.currentTime;
      const intensity = this.activeGameplayIntensity;

      // 1. Warm Rhodes chord on beat 0 (and gentle syncopated comp on beat 2.5!)
      if (beatInBar === 0) {
        this.playRhodesChord(bar.chord, now, 0.072, 2.55);
      } else if (beatInBar === 2 && intensity > 0.5) {
        this.playRhodesChord(bar.chord.slice(1), now + 0.34, 0.036 * intensity, 1.15);
      }

      // 2. Soft upright acoustic bass on beats 0 & 2 (adaptive warmth during matches!)
      if (beatInBar === 0 || beatInBar === 2) {
        const bassFreq = beatInBar === 0 ? bar.bass[0] : bar.bass[1];
        const bassOsc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();

        bassOsc.type = 'triangle';
        bassOsc.frequency.setValueAtTime(bassFreq, now);
        lp.type = 'lowpass';
        lp.frequency.value = 240 + intensity * 90;

        const amp = (beatInBar === 0 ? 0.14 : 0.1) * (0.55 + intensity * 0.45);
        g.gain.setValueAtTime(0.0008, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.022);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 1.1);

        bassOsc.connect(lp);
        lp.connect(g);
        g.connect(this.musicGain);
        bassOsc.start(now);
        bassOsc.stop(now + 1.15);
      }

      // 3. Whisper-soft brushed hi-hat swing on beats 1 & 3 (active gameplay groove)
      if (this.noiseBuffer && (beatInBar === 1 || beatInBar === 3) && intensity > 0.45) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 5400;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0005, now);
        g.gain.linearRampToValueAtTime(0.022 * intensity, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 0.085);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.musicGain);
        src.start(now, Math.random() * 0.8, 0.095);
      }
    };

    tickBeat();
    this.musicTimer = setInterval(tickBeat, beatMs);
  }

  private playRhodesChord(freqs: number[], start: number, amp: number, duration: number): void {
    if (!this.ctx || !this.musicGain) return;
    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.musicGain) return;
      const t = start + idx * 0.032;
      const osc = this.ctx.createOscillator();
      const tine = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const tg = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      // Subtle warm bell-tine attack overtone (gives authentic Rhodes character!)
      tine.type = 'triangle';
      tine.frequency.setValueAtTime(freq * 2, t);
      tg.gain.setValueAtTime(amp * 0.28, t);
      tg.gain.exponentialRampToValueAtTime(0.0005, t + 0.22);

      lp.type = 'lowpass';
      lp.frequency.value = 1150;

      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0008, t + duration);

      osc.connect(lp);
      tine.connect(tg);
      tg.connect(lp);
      lp.connect(g);
      g.connect(this.musicGain);

      osc.start(t);
      tine.start(t);
      osc.stop(t + duration + 0.05);
      tine.stop(t + 0.26);
    });
  }

  /** Synthesizes a natural warm wood-paneled billiards hall room impulse response */
  private createLoungeImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const ir = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / ctx.sampleRate;
        const decay = Math.exp(-t * 5.6);
        const white = Math.random() * 2 - 1;
        // One-pole warm wood absorption damping
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * decay * 0.55;
      }
      // Subtle stereo room early reflections (14ms, 27ms, 41ms)
      const taps = ch === 0 ? [0.014, 0.027, 0.043] : [0.016, 0.031, 0.047];
      for (let k = 0; k < taps.length; k++) {
        const idx = Math.min(length - 1, Math.floor(taps[k] * ctx.sampleRate));
        data[idx] += (0.34 - k * 0.08) * (k % 2 === 0 ? 1 : -1);
      }
    }
    return ir;
  }

  /**
   * Synthesizes a 5-variation bank of authentic Belgian phenolic resin ball-to-ball
   * click impulses (45ms each):
   * - <1.3ms crisp ceramic-hard Hertzian contact impulse (zero soft ramp)
   * - Rapidly damped woody-ceramic eigenmodes (~1.75–2.25 kHz, ~3.4–4.1 kHz, ~5.6–6.4 kHz)
   *   with short 5–11ms decay so they sound dry & physical instead of electronic sine pings!
   * - Micro broadband ceramic snap in the first 3.5ms.
   */
  private createPhenolicClickBank(ctx: AudioContext, variations: number): AudioBuffer[] {
    const bank: AudioBuffer[] = [];
    const sr = ctx.sampleRate;
    const dur = 0.046;
    const len = Math.floor(sr * dur);

    for (let v = 0; v < variations; v++) {
      const buf = ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);

      // Slight organic variation in ball-pair resonant modes per take (anti-machine-gun)
      const shift = 0.94 + (v / Math.max(1, variations - 1)) * 0.12;
      const f1 = (1820 + (v % 3) * 140) * shift; // Primary woody-phenolic body mode
      const f2 = (3520 + ((v + 1) % 3) * 210) * shift; // Ceramic shell bite
      const f3 = (5680 + (v % 2) * 380) * shift; // Crisp top-end gloss click
      const fBody = (780 + (v % 2) * 75) * shift; // Solid resin mass punch
      const p1 = v * 0.7;
      const p2 = v * 1.3;

      let prevNoise = 0;
      let prevNoise2 = 0;

      for (let i = 0; i < len; i++) {
        const t = i / sr;

        // 1. Ultra-sharp Hertzian contact impulse (peak at ~0.25ms, gone by 2.2ms)
        const attack = Math.min(1, t / 0.00022);
        const contactEnv = attack * Math.exp(-t / 0.00125);
        const white = Math.random() * 2 - 1;
        // Differentiated high-frequency crack + slight bandpass smoothing
        const hpNoise = white - prevNoise * 0.65;
        const bpNoise = hpNoise * 0.55 + prevNoise2 * 0.45;
        prevNoise = white;
        prevNoise2 = bpNoise;

        // 2. Damped phenolic resin shell modes (ultra-short 5–10ms decay = dry real clack!)
        const mBody = Math.sin(2 * Math.PI * fBody * t) * Math.exp(-t / 0.0062) * 0.34;
        const m1 = Math.sin(2 * Math.PI * f1 * t + p1) * Math.exp(-t / 0.0078) * 0.52;
        const m2 = Math.sin(2 * Math.PI * f2 * t + p2) * Math.exp(-t / 0.0046) * 0.38;
        const m3 = Math.sin(2 * Math.PI * f3 * t) * Math.exp(-t / 0.0026) * 0.24;

        // 3. Dry ceramic snap burst
        const snap = bpNoise * Math.exp(-t / 0.0024) * 0.85;
        const hertzImpulse = (t < 0.0005 ? 0.65 : 0) * Math.sin(Math.PI * (t / 0.0005));

        const sample = (hertzImpulse + snap + mBody + m1 + m2 + m3) * attack * Math.min(1, contactEnv + 0.72);
        // Gentle soft-clipping to keep transient dense & punchy without harsh aliasing
        data[i] = Math.tanh(sample * 1.35) * 0.92;
      }

      // Fade last 3ms cleanly to zero
      const fadeSamples = Math.min(len, Math.floor(sr * 0.003));
      for (let k = 0; k < fadeSamples; k++) {
        const idx = len - 1 - k;
        data[idx] *= k / fadeSamples;
      }

      bank.push(buf);
    }

    return bank;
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

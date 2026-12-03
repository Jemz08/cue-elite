import * as THREE from 'three';
import { BALL_RADIUS, TABLE_HALF_LENGTH, TABLE_HALF_WIDTH, TABLE_SURFACE_Y } from '../core/constants';
import type { EventBus } from '../core/events';
import type { QualityPreset, TableDefinition, Vec3 } from '../core/types';
import {
  BranchingBoltPool,
  createRuneRingMaterial,
  EnergyRibbonTrail,
  FLIPBOOK_SPECS,
  FlipbookSpriteSystem,
  requestFlipbookTexture,
  type FlipbookName,
  type SpriteMode,
} from './FlipbookVfx';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: THREE.Color;
}

interface RippleSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface EffectPalette {
  hex: number;
  hdrPrimary: [number, number, number];
  hdrHot: [number, number, number];
  trailHead: [number, number, number];
  trailTail: [number, number, number];
  burstBook: FlipbookName;
  groundBook?: FlipbookName;
  ringStyle: 0 | 1 | 2;
  hasTrail: boolean;
  hasBolts?: boolean;
  hasSmoke?: boolean;
  hasChargeCircle?: boolean;
}

const EFFECT_PALETTES: Record<string, EffectPalette> = {
  gold: {
    hex: 0xd8b572,
    hdrPrimary: [2.1, 1.65, 0.8],
    hdrHot: [2.7, 2.25, 1.35],
    trailHead: [2.2, 1.75, 0.9],
    trailTail: [1.1, 0.72, 0.2],
    burstBook: 'fire-burst',
    ringStyle: 0,
    hasTrail: false,
  },
  cyber: {
    hex: 0x38bdf8,
    hdrPrimary: [0.45, 1.65, 2.5],
    hdrHot: [1.4, 2.35, 2.9],
    trailHead: [0.7, 1.9, 2.7],
    trailTail: [0.15, 0.65, 1.5],
    burstBook: 'lightning-burst',
    ringStyle: 0,
    hasTrail: false,
  },
  frost: {
    hex: 0x7dd3fc,
    hdrPrimary: [0.65, 1.75, 2.4],
    hdrHot: [1.7, 2.35, 2.8],
    trailHead: [1.1, 2.0, 2.6],
    trailTail: [0.35, 0.95, 1.7],
    burstBook: 'frost-burst',
    groundBook: 'frost-burst',
    ringStyle: 0,
    hasTrail: true,
    hasSmoke: true,
  },
  phoenix: {
    hex: 0xf97316,
    hdrPrimary: [2.35, 1.25, 0.45],
    hdrHot: [2.8, 1.95, 0.95],
    trailHead: [2.4, 1.35, 0.45],
    trailTail: [1.5, 0.28, 0.08],
    burstBook: 'fire-burst',
    ringStyle: 0,
    hasTrail: true,
  },
  flame: {
    hex: 0xef4444,
    hdrPrimary: [2.4, 0.78, 0.28],
    hdrHot: [2.85, 1.65, 0.75],
    trailHead: [2.5, 1.1, 0.35],
    trailTail: [1.45, 0.16, 0.05],
    burstBook: 'fire-burst',
    ringStyle: 0,
    hasTrail: true,
    hasSmoke: true,
  },
  spectral: {
    hex: 0x34d399,
    hdrPrimary: [0.3, 2.05, 1.35],
    hdrHot: [1.25, 2.6, 2.0],
    trailHead: [0.55, 2.15, 1.55],
    trailTail: [0.08, 0.85, 0.6],
    burstBook: 'arcane-burst',
    ringStyle: 0,
    hasTrail: true,
    hasSmoke: true,
  },
  diamond: {
    hex: 0xe2e8f0,
    hdrPrimary: [1.55, 2.05, 2.55],
    hdrHot: [2.45, 2.55, 2.85],
    trailHead: [1.9, 2.2, 2.75],
    trailTail: [0.75, 1.25, 2.0],
    burstBook: 'plasma-orb',
    ringStyle: 0,
    hasTrail: true,
  },
  void: {
    hex: 0xa78bfa,
    hdrPrimary: [1.45, 0.65, 2.55],
    hdrHot: [2.15, 1.45, 2.95],
    trailHead: [1.7, 0.9, 2.7],
    trailTail: [0.55, 0.15, 1.4],
    burstBook: 'arcane-burst',
    groundBook: 'arcane-vortex',
    ringStyle: 1,
    hasTrail: true,
    hasSmoke: true,
    hasChargeCircle: true,
  },
  solar: {
    hex: 0xfbbf24,
    hdrPrimary: [2.45, 1.55, 0.55],
    hdrHot: [2.95, 2.35, 1.25],
    trailHead: [2.65, 1.85, 0.72],
    trailTail: [1.75, 0.62, 0.12],
    burstBook: 'fire-burst',
    groundBook: 'fireball-core',
    ringStyle: 1,
    hasTrail: true,
    hasChargeCircle: true,
  },
  storm: {
    hex: 0x60a5fa,
    hdrPrimary: [0.55, 1.65, 2.75],
    hdrHot: [2.1, 2.55, 3.2],
    trailHead: [1.1, 2.1, 3.0],
    trailTail: [0.22, 0.75, 2.1],
    burstBook: 'lightning-burst',
    groundBook: 'plasma-orb',
    ringStyle: 0,
    hasTrail: true,
    hasBolts: true,
    hasChargeCircle: true,
  },
  celestial: {
    hex: 0xf5d08a,
    hdrPrimary: [1.35, 1.15, 2.55],
    hdrHot: [2.75, 2.25, 1.35],
    trailHead: [2.55, 2.05, 1.15],
    trailTail: [0.65, 0.55, 1.95],
    burstBook: 'arcane-burst',
    groundBook: 'arcane-vortex',
    ringStyle: 1,
    hasTrail: true,
    hasChargeCircle: true,
  },
  eclipse: {
    hex: 0xf43f5e,
    hdrPrimary: [2.35, 0.32, 0.75],
    hdrHot: [2.95, 1.25, 1.85],
    trailHead: [2.45, 0.35, 0.85],
    trailTail: [0.65, 0.08, 1.45],
    burstBook: 'arcane-burst',
    groundBook: 'arcane-vortex',
    ringStyle: 2,
    hasTrail: true,
    hasBolts: true,
    hasSmoke: true,
    hasChargeCircle: true,
  },
  venom: {
    hex: 0x10b981,
    hdrPrimary: [0.42, 2.25, 0.92],
    hdrHot: [1.85, 2.75, 1.1],
    trailHead: [0.65, 2.35, 1.05],
    trailTail: [0.1, 0.85, 0.25],
    burstBook: 'arcane-burst',
    groundBook: 'arcane-vortex',
    ringStyle: 0,
    hasTrail: true,
    hasSmoke: true,
    hasChargeCircle: true,
  },
  sakura: {
    hex: 0xf472b6,
    hdrPrimary: [2.55, 0.88, 1.65],
    hdrHot: [2.95, 1.95, 2.3],
    trailHead: [2.65, 1.15, 1.85],
    trailTail: [1.55, 0.22, 0.68],
    burstBook: 'arcane-burst',
    groundBook: 'arcane-vortex',
    ringStyle: 1,
    hasTrail: true,
    hasChargeCircle: true,
  },
  abyss: {
    hex: 0x22d3ee,
    hdrPrimary: [0.22, 1.95, 2.45],
    hdrHot: [1.45, 2.55, 2.85],
    trailHead: [0.45, 2.15, 2.65],
    trailTail: [0.05, 0.65, 1.35],
    burstBook: 'frost-burst',
    groundBook: 'plasma-orb',
    ringStyle: 1,
    hasTrail: true,
    hasSmoke: true,
    hasChargeCircle: true,
  },
  nova: {
    hex: 0xfde047,
    hdrPrimary: [2.55, 2.05, 0.95],
    hdrHot: [2.95, 2.65, 2.15],
    trailHead: [2.8, 2.25, 1.35],
    trailTail: [0.75, 1.55, 2.75],
    burstBook: 'fireball-core',
    groundBook: 'plasma-orb',
    ringStyle: 1,
    hasTrail: true,
    hasBolts: true,
    hasChargeCircle: true,
  },
  glitch: {
    hex: 0x00e5ff,
    hdrPrimary: [0.15, 1.95, 2.55],
    hdrHot: [2.45, 0.92, 2.85],
    trailHead: [0.25, 2.25, 2.85],
    trailTail: [1.95, 0.28, 2.25],
    burstBook: 'lightning-burst',
    groundBook: 'plasma-orb',
    ringStyle: 1,
    hasTrail: true,
    hasBolts: true,
    hasChargeCircle: true,
  },
  emperor: {
    hex: 0xf5c451,
    hdrPrimary: [2.35, 1.62, 0.42],
    hdrHot: [2.9, 2.35, 1.15],
    trailHead: [2.55, 1.85, 0.58],
    trailTail: [1.45, 0.72, 0.12],
    burstBook: 'fire-burst',
    groundBook: 'plasma-orb',
    ringStyle: 1,
    hasTrail: true,
    hasChargeCircle: true,
  },
  hallow: {
    hex: 0xff8a1e,
    hdrPrimary: [2.45, 0.92, 0.16],
    hdrHot: [1.95, 0.72, 2.75],
    trailHead: [2.55, 1.25, 0.24],
    trailTail: [1.18, 0.28, 2.25],
    burstBook: 'fire-burst',
    groundBook: 'arcane-vortex',
    ringStyle: 2,
    hasTrail: true,
    hasBolts: true,
    hasSmoke: true,
    hasChargeCircle: true,
  },
};

const MAX_BURST_PARTICLES = 112;
const MAX_AMBIENT_PARTICLES = 48;
const MAX_RIPPLES = 10;

/**
 * Pooled, mobile-optimized VFX orchestrator integrating real 64-frame WebP flipbooks
 * (from game-vfx), energy ribbon trails, branching 3D lightning bolts, procedural rune
 * shockwaves, cue charge-up ground halos, and Showroom live previews.
 */
export class EffectsManager {
  readonly group = new THREE.Group();

  private burstSlots: ParticleSlot[] = [];
  private burstPositions: Float32Array;
  private burstColors: Float32Array;
  private burstGeo: THREE.BufferGeometry;
  private burstPoints: THREE.Points;
  private burstMat: THREE.PointsMaterial;

  private ambientPositions: Float32Array;
  private ambientVelocities: Float32Array;
  private ambientGeo: THREE.BufferGeometry;
  private ambientPoints: THREE.Points;
  private ambientMat: THREE.PointsMaterial;

  private ripples: RippleSlot[] = [];
  private rippleGeo: THREE.PlaneGeometry;

  // Game-VFX flipbook instanced sprite systems (lazy-created per book + mode)
  private spriteSystems = new Map<string, FlipbookSpriteSystem>();
  private sparkStreaks: FlipbookSpriteSystem;
  private cueBallTrail: EnergyRibbonTrail;
  private boltPool: BranchingBoltPool;

  // Ground power-charge rune halo under cue ball for Extraordinary / Legend / Mythic / Secret cues
  private chargeHaloMesh: THREE.Mesh;
  private chargeHaloMat: THREE.ShaderMaterial;
  private chargeEmitTimer = 0;

  private activeCueEffect = 'gold';
  private trailRemainingTime = 0;
  private elapsedTime = 0;

  private quality: QualityPreset;
  private tableAccentColor = new THREE.Color(0xd4af6a);
  private unsubscribers: Array<() => void> = [];

  constructor(quality: QualityPreset, events?: EventBus) {
    this.group.name = 'EffectsManager';
    this.quality = quality;

    // 1. Pooled classic crisp point particles (fallback + fine micro-dust)
    this.burstPositions = new Float32Array(MAX_BURST_PARTICLES * 3);
    this.burstColors = new Float32Array(MAX_BURST_PARTICLES * 3);
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.burstSlots.push({
        active: false,
        life: 0,
        maxLife: 0.5,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        color: new THREE.Color(0xffffff),
      });
      this.burstPositions[i * 3 + 1] = -10;
    }

    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPositions, 3));
    this.burstGeo.setAttribute('color', new THREE.BufferAttribute(this.burstColors, 3));
    this.burstMat = new THREE.PointsMaterial({
      size: 0.02,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);

    // 2. Subtle ambient table perimeter motes (outside playing felt)
    this.ambientPositions = new Float32Array(MAX_AMBIENT_PARTICLES * 3);
    this.ambientVelocities = new Float32Array(MAX_AMBIENT_PARTICLES * 3);
    this.seedAmbientParticles();

    this.ambientGeo = new THREE.BufferGeometry();
    this.ambientGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientPositions, 3));
    this.ambientMat = new THREE.PointsMaterial({
      color: 0xd4af6a,
      size: 0.018,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientPoints = new THREE.Points(this.ambientGeo, this.ambientMat);
    this.ambientPoints.visible = false;
    this.group.add(this.ambientPoints);

    // 3. Pooled shader shockwave & rune rings
    this.rippleGeo = new THREE.PlaneGeometry(1, 1);
    this.rippleGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const mat = createRuneRingMaterial({
        color: [2.0, 1.55, 0.85],
        hot: [2.6, 2.2, 1.5],
        style: 0,
      });
      const mesh = new THREE.Mesh(this.rippleGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.ripples.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.55,
        startScale: 0.08,
        endScale: 0.3,
      });
    }

    // 4. Velocity-stretched spark streak system (soft procedural dot, zero texture needed)
    this.sparkStreaks = new FlipbookSpriteSystem({
      map: null,
      mode: 'stretch',
      max: 120,
      renderOrder: 7,
    });
    this.group.add(this.sparkStreaks.mesh);

    // 5. Cue-ball energy ribbon trail & branching 3D lightning bolt pool
    this.cueBallTrail = new EnergyRibbonTrail();
    this.group.add(this.cueBallTrail.mesh);

    this.boltPool = new BranchingBoltPool();
    this.group.add(this.boltPool.mesh);

    // 6. Subtle ground charge-up rune circle under the cue ball when drawing power
    this.chargeHaloMat = createRuneRingMaterial({
      color: [1.5, 1.1, 2.4],
      hot: [2.6, 2.1, 1.3],
      style: 1,
    });
    this.chargeHaloMesh = new THREE.Mesh(this.rippleGeo, this.chargeHaloMat);
    this.chargeHaloMesh.visible = false;
    this.chargeHaloMesh.renderOrder = 3;
    this.group.add(this.chargeHaloMesh);

    if (events) {
      this.bindEvents(events);
    }
  }

  /** Lazily creates and caches a pooled instanced FlipbookSpriteSystem for a book + orientation */
  private getFlipbookSystem(book: FlipbookName, mode: SpriteMode): FlipbookSpriteSystem {
    const key = `${book}:${mode}`;
    let sys = this.spriteSystems.get(key);
    if (sys) return sys;

    const spec = FLIPBOOK_SPECS[book];
    sys = new FlipbookSpriteSystem({
      map: null,
      spec,
      mode,
      smoke: spec.smoke,
      max: 24,
      renderOrder: spec.smoke ? 5 : 6,
    });
    this.spriteSystems.set(key, sys);
    this.group.add(sys.mesh);

    requestFlipbookTexture(book, (tex) => {
      sys!.setMap(tex);
    });
    return sys;
  }

  /** Pre-warm flipbook textures for the currently equipped or inspected cue */
  prewarmForCueEffect(cueEffect: string): void {
    this.activeCueEffect = cueEffect;
    if (this.quality === 'performance') return;
    const pal = EFFECT_PALETTES[cueEffect] ?? EFFECT_PALETTES.gold;
    this.getFlipbookSystem(pal.burstBook, 'billboard');
    if (pal.groundBook) {
      this.getFlipbookSystem(pal.groundBook, 'ground');
    }
    if (pal.hasSmoke) {
      this.getFlipbookSystem('smoke-burst', 'billboard');
    }
  }

  private bindEvents(events: EventBus): void {
    this.unsubscribers.push(
      events.on('physics:cueStrike', ({ power, position, cueEffect }) => {
        this.activeCueEffect = cueEffect;
        this.spawnCueStrikeVfx(position, power, cueEffect, false);
      }),
      events.on('physics:ballHit', ({ speed, position }) => {
        if (speed < 1.65) return;
        this.spawnBallImpactVfx(position, speed);
      }),
      events.on('physics:pocketed', ({ position, ballId }) => {
        const isEight = ballId === 8;
        const isScratch = ballId === 0;
        const color = isScratch ? 0xe5484d : isEight ? 0xf5d07a : this.tableAccentColor.getHex();
        this.spawnRipple(
          position,
          isScratch ? [2.1, 0.35, 0.35] : isEight ? [2.6, 2.05, 0.9] : [1.8, 1.45, 0.85],
          isEight ? [2.9, 2.5, 1.6] : [2.4, 2.0, 1.4],
          isEight ? 1 : 0,
          0.09,
          isEight ? 0.36 : 0.24,
          isEight ? 0.72 : 0.52
        );
        const count = this.quality === 'performance' ? 5 : isEight ? 24 : 12;
        this.spawnBurst(position, count, color, isEight ? 0.95 : 0.62, isEight ? 0.65 : 0.48);
        if (isEight && this.quality !== 'performance') {
          this.getFlipbookSystem('fire-burst', 'billboard').emit({
            pos: [position.x, position.y + 0.06, position.z],
            size: 0.28,
            grow: 1.35,
            life: 0.55,
            color: [2.4, 1.8, 0.85],
            colorEnd: [1.6, 0.85, 0.25],
            alpha: 0.95,
            from: 3,
            ease: 0.6,
          });
        }
      }),
      events.on('match:stateChanged', ({ state }) => {
        if (state.phase === 'VICTORY') {
          this.spawnVictoryCelebration();
        }
      })
    );
  }

  /**
   * Fires a full layered game-vfx cue strike burst (flipbook + rune/shockwave + streaks +
   * bolts + optional dark void smoke + cue-ball ribbon trail).
   */
  spawnCueStrikeVfx(
    pos: Vec3,
    power: number,
    cueEffect: string,
    isShowroom: boolean
  ): void {
    const pal = EFFECT_PALETTES[cueEffect] ?? EFFECT_PALETTES.gold;
    const scale = isShowroom ? 1.35 : 0.72 + power * 0.62;
    const isLow = this.quality === 'performance';

    // 1. Crisp micro-sparks
    const pointCount = isLow ? 6 : Math.round(10 + power * 14);
    this.spawnBurst(pos, pointCount, pal.hex, 0.4 + power * 0.55, 0.42);

    // 2. Velocity-stretched glowing spark streaks
    const streakCount = isLow ? 4 : Math.round(8 + power * 12);
    for (let i = 0; i < streakCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.55 + Math.random() * 1.15) * scale;
      const vy = (isShowroom ? (Math.random() - 0.35) * 0.85 : 0.28 + Math.random() * 0.65) * scale;
      this.sparkStreaks.emit({
        pos: [pos.x, pos.y + 0.015, pos.z],
        vel: [Math.cos(a) * spd, vy, Math.sin(a) * spd],
        acc: [0, isShowroom ? -0.4 : -2.2, 0],
        drag: 2.2,
        life: 0.22 + Math.random() * 0.24,
        size: [0.0085 * scale, 0.022 * scale],
        stretch: 0.9,
        color: pal.hdrHot,
        colorEnd: pal.hdrPrimary,
        alpha: 0.95,
        fadeIn: 0.04,
        fadeOut: 0.55,
        floor: isShowroom ? pos.y - 0.5 : TABLE_SURFACE_Y + 0.006,
      });
    }

    // 3. Expanding shockwave / procedural rune / eclipse accretion ring
    if (!isShowroom) {
      this.spawnRipple(
        pos,
        pal.hdrPrimary,
        pal.hdrHot,
        pal.ringStyle,
        0.075,
        (0.24 + power * 0.22) * (pal.ringStyle > 0 ? 1.25 : 1),
        pal.ringStyle > 0 ? 0.62 : 0.38
      );
    }

    if (!isLow) {
      // 4. Primary 64-frame Seedance flipbook burst (CRAFT.md: from:3, ease:0.6 so it opens fast!)
      const burstSize = (isShowroom ? 0.44 : 0.19 + power * 0.16) * (pal.ringStyle > 0 ? 1.12 : 1);
      this.getFlipbookSystem(pal.burstBook, 'billboard').emit({
        pos: [pos.x, pos.y + (isShowroom ? 0 : 0.04), pos.z],
        size: burstSize,
        grow: 1.38,
        life: 0.44 + power * 0.18,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.4,
        color: pal.hdrPrimary,
        colorEnd: pal.trailTail,
        alpha: 0.92,
        fadeIn: 0.05,
        fadeOut: 0.38,
        from: 3,
        ease: 0.6,
      });

      // 5. Ground vortex / solar flare / frost nova disc on felt for top-tier cues
      if (pal.groundBook && !isShowroom) {
        this.getFlipbookSystem(pal.groundBook, 'ground').emit({
          pos: [pos.x, TABLE_SURFACE_Y + 0.008, pos.z],
          size: 0.2 + power * 0.22,
          grow: 1.48,
          life: 0.68,
          rot: Math.random() * Math.PI * 2,
          spin: cueEffect === 'eclipse' ? -3.2 : 2.1,
          color: pal.hdrPrimary,
          colorEnd: pal.trailTail,
          alpha: 0.85,
          fadeIn: 0.08,
          fadeOut: 0.45,
          from: 2,
          ease: 0.7,
        });
      }

      // 6. Contrasting dark smoke / void wisps / frost mist (CRAFT.md: contrast beats brightness!)
      if (pal.hasSmoke) {
        const smokeColor: [number, number, number] =
          cueEffect === 'frost'
            ? [0.68, 0.84, 0.98]
            : cueEffect === 'eclipse'
              ? [0.05, 0.01, 0.08]
              : [0.14, 0.11, 0.16];
        for (let s = 0; s < 3; s++) {
          const a = (s / 3) * Math.PI * 2 + Math.random();
          this.getFlipbookSystem('smoke-burst', 'billboard').emit({
            pos: [pos.x + Math.cos(a) * 0.03, pos.y + 0.03, pos.z + Math.sin(a) * 0.03],
            vel: [Math.cos(a) * 0.18, 0.12 + Math.random() * 0.12, Math.sin(a) * 0.18],
            drag: 2.0,
            size: isShowroom ? 0.36 : 0.16 + power * 0.1,
            grow: 1.65,
            life: 0.68,
            rot: Math.random() * Math.PI * 2,
            color: smokeColor,
            alpha: cueEffect === 'eclipse' ? 0.82 : 0.48,
            cover: cueEffect === 'eclipse' ? 0.88 : 0.55,
            fadeIn: 0.12,
            fadeOut: 0.55,
            from: 4,
            ease: 0.8,
          });
        }
      }

      // 7. Live branching 3D lightning bolts (Stormbringer EX, Eclipse Singularity, Nova & Glitch Monarch!)
      if (pal.hasBolts) {
        const boltCount = isShowroom ? 4 : Math.round(2 + power * 3);
        const core: [number, number, number] =
          cueEffect === 'eclipse'
            ? [2.8, 1.4, 2.2]
            : cueEffect === 'glitch'
              ? [1.55, 2.85, 3.3]
              : [2.8, 3.2, 4.2];
        const glow: [number, number, number] =
          cueEffect === 'eclipse'
            ? [2.2, 0.25, 0.75]
            : cueEffect === 'glitch'
              ? [2.35, 0.38, 2.55]
              : [0.45, 1.45, 3.2];
        for (let b = 0; b < boltCount; b++) {
          const a = (b / boltCount) * Math.PI * 2 + Math.random() * 0.7;
          const dist = (isShowroom ? 0.34 : 0.14 + power * 0.2) * (0.75 + Math.random() * 0.45);
          this.boltPool.spawn({
            from: new THREE.Vector3(pos.x, pos.y + 0.02, pos.z),
            to: new THREE.Vector3(
              pos.x + Math.cos(a) * dist,
              pos.y + (isShowroom ? (Math.random() - 0.5) * 0.25 : 0.015 + Math.random() * 0.08),
              pos.z + Math.sin(a) * dist
            ),
            life: 0.26 + Math.random() * 0.14,
            regen: 0.05,
            width: isShowroom ? 0.022 : 0.014,
            jag: 0.22,
            core,
            glow,
          });
        }
      }

      // 8. Cue-ball energy ribbon trail (only in gameplay on eligible cues & crisp shots)
      if (!isShowroom && pal.hasTrail && power > 0.22) {
        this.cueBallTrail.start({
          head: pal.trailHead,
          tail: pal.trailTail,
          width: 0.036 + power * 0.022,
          life: 0.16 + power * 0.12,
          alpha: 0.72 + power * 0.24,
          cover: cueEffect === 'eclipse' ? 0.45 : 0,
          breakup: cueEffect === 'flame' || cueEffect === 'solar' || cueEffect === 'phoenix' ? 0.75 : 0.28,
        });
        this.trailRemainingTime = 0.55 + power * 0.75;
      }
    }
  }

  /** Trigger a dramatic live VFX showcase burst right inside the 3D Cue Showroom! */
  triggerShowroomPreview(origin: THREE.Vector3, cueEffect: string): void {
    this.prewarmForCueEffect(cueEffect);
    this.spawnCueStrikeVfx({ x: origin.x, y: origin.y, z: origin.z }, 0.92, cueEffect, true);
  }

  private spawnBallImpactVfx(pos: Vec3, speed: number): void {
    const pal = EFFECT_PALETTES[this.activeCueEffect] ?? EFFECT_PALETTES.gold;
    const norm = Math.min(1, (speed - 1.5) / 5.5);
    const isLow = this.quality === 'performance';

    const count = isLow ? 3 : Math.min(12, Math.round(4 + norm * 8));
    this.spawnBurst(pos, count, norm > 0.45 ? pal.hex : 0xf7f1dc, 0.48 + norm * 0.4, 0.26);

    if (!isLow && norm > 0.35) {
      // Stretched kinetic hit sparks
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 0.5 + Math.random() * 0.85 * norm;
        this.sparkStreaks.emit({
          pos: [pos.x, pos.y + 0.012, pos.z],
          vel: [Math.cos(a) * spd, 0.22 + Math.random() * 0.45, Math.sin(a) * spd],
          acc: [0, -2.0, 0],
          drag: 2.5,
          life: 0.18 + Math.random() * 0.14,
          size: [0.007, 0.018],
          stretch: 0.8,
          color: pal.hdrHot,
          colorEnd: pal.hdrPrimary,
          alpha: 0.85,
          fadeIn: 0.05,
          fadeOut: 0.5,
        });
      }

      // Hard hits with high-tier cues flash a compact themed flipbook pop or lightning arc!
      if (pal.hasBolts && norm > 0.42) {
        const a = Math.random() * Math.PI * 2;
        this.boltPool.spawn({
          from: new THREE.Vector3(pos.x, pos.y + 0.015, pos.z),
          to: new THREE.Vector3(
            pos.x + Math.cos(a) * (0.12 + norm * 0.14),
            pos.y + 0.04,
            pos.z + Math.sin(a) * (0.12 + norm * 0.14)
          ),
          life: 0.18,
          regen: 0.045,
          width: 0.012,
          jag: 0.24,
        });
      } else if (pal.hasTrail && norm > 0.58) {
        this.getFlipbookSystem(pal.burstBook, 'billboard').emit({
          pos: [pos.x, pos.y + 0.03, pos.z],
          size: 0.14 + norm * 0.08,
          grow: 1.28,
          life: 0.3,
          rot: Math.random() * Math.PI * 2,
          color: pal.hdrPrimary,
          alpha: 0.72,
          from: 4,
          ease: 0.65,
        });
      }
    }
  }

  /**
   * Updates the subtle glowing ground aura under the cue ball when drawing back power
   * on Extraordinary / Legend / Mythic / Secret cues.
   */
  updateCueChargeAura(
    dt: number,
    visible: boolean,
    cueBallPos: Vec3 | null,
    power01: number,
    cueEffect: string
  ): void {
    const pal = EFFECT_PALETTES[cueEffect] ?? EFFECT_PALETTES.gold;
    const show =
      visible &&
      cueBallPos !== null &&
      power01 > 0.08 &&
      Boolean(pal.hasChargeCircle) &&
      this.quality !== 'performance';

    this.chargeHaloMesh.visible = show;
    if (!show || !cueBallPos) return;

    this.chargeHaloMat.uniforms.uColor.value.set(...pal.hdrPrimary);
    this.chargeHaloMat.uniforms.uHot.value.set(...pal.hdrHot);
    this.chargeHaloMat.uniforms.uStyle.value = pal.ringStyle;
    this.chargeHaloMat.uniforms.uTime.value = this.elapsedTime;
    this.chargeHaloMat.uniforms.uAlpha.value = Math.min(0.88, power01 * 0.92);

    const diameter = 0.13 + power01 * 0.11;
    this.chargeHaloMesh.position.set(cueBallPos.x, TABLE_SURFACE_Y + 0.004, cueBallPos.z);
    this.chargeHaloMesh.scale.setScalar(diameter);
    this.chargeHaloMesh.rotation.y += dt * (1.2 + power01 * 3.0);

    // Emit rising aura sparks while charging a high-power shot
    this.chargeEmitTimer -= dt * (1 + power01 * 2.5);
    if (this.chargeEmitTimer <= 0 && power01 > 0.25) {
      this.chargeEmitTimer = 0.09;
      const a = Math.random() * Math.PI * 2;
      const r = 0.045 + Math.random() * 0.04;
      this.sparkStreaks.emit({
        pos: [
          cueBallPos.x + Math.cos(a) * r,
          TABLE_SURFACE_Y + 0.008,
          cueBallPos.z + Math.sin(a) * r,
        ],
        vel: [
          cueEffect === 'eclipse' ? -Math.cos(a) * 0.14 : Math.cos(a) * 0.06,
          0.18 + power01 * 0.24,
          cueEffect === 'eclipse' ? -Math.sin(a) * 0.14 : Math.sin(a) * 0.06,
        ],
        drag: 1.5,
        life: 0.28,
        size: [0.006, 0.015],
        stretch: 0.65,
        color: pal.hdrHot,
        colorEnd: pal.hdrPrimary,
        alpha: 0.72 * power01,
        fadeIn: 0.15,
        fadeOut: 0.55,
      });
    }
  }

  /** Feeds the moving cue ball's world position into the energy ribbon trail */
  updateCueBallTrail(cueBall: { x: number; y: number; z: number; vx: number; vz: number; pocketed: boolean } | undefined, dt: number): void {
    if (this.trailRemainingTime > 0) {
      this.trailRemainingTime -= dt;
      if (cueBall && !cueBall.pocketed && Math.hypot(cueBall.vx, cueBall.vz) > 0.35) {
        this.cueBallTrail.pushPoint(cueBall.x, Math.max(BALL_RADIUS, cueBall.y), cueBall.z);
      } else {
        this.cueBallTrail.stop();
        this.trailRemainingTime = 0;
      }
      if (this.trailRemainingTime <= 0) {
        this.cueBallTrail.stop();
      }
    }
  }

  applyTableTheme(tableDef: TableDefinition): void {
    this.tableAccentColor.set(tableDef.accentHex);
    this.ambientMat.color.set(tableDef.emissiveAccentHex);
    const shouldShowAmbient = this.quality !== 'performance' && tableDef.particleType !== 'none';
    this.ambientPoints.visible = shouldShowAmbient;
    this.ambientMat.opacity = tableDef.particleType === 'stars' ? 0.42 : 0.32;
  }

  setQuality(quality: QualityPreset): void {
    this.quality = quality;
    if (quality === 'performance') {
      this.ambientPoints.visible = false;
      this.chargeHaloMesh.visible = false;
      this.cueBallTrail.stop();
    }
  }

  spawnBurst(
    pos: Vec3,
    count: number,
    colorHex: number,
    spreadSpeed: number,
    maxLife: number
  ): void {
    let spawned = 0;
    for (let i = 0; i < MAX_BURST_PARTICLES && spawned < count; i++) {
      const slot = this.burstSlots[i];
      if (slot.active) continue;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = maxLife * (0.7 + Math.random() * 0.6);
      slot.x = pos.x;
      slot.y = pos.y + 0.01;
      slot.z = pos.z;

      const theta = Math.random() * Math.PI * 2;
      const spd = spreadSpeed * (0.35 + Math.random() * 0.65);
      slot.vx = Math.cos(theta) * spd;
      slot.vy = 0.25 + Math.random() * 0.55;
      slot.vz = Math.sin(theta) * spd;
      slot.color.setHex(colorHex);
      spawned++;
    }
  }

  spawnVictoryCelebration(): void {
    const count = this.quality === 'performance' ? 18 : 48;
    this.spawnBurst({ x: 0, y: 0.25, z: 0 }, count, 0xd4af6a, 1.35, 1.4);
    this.spawnBurst({ x: -0.5, y: 0.2, z: 0 }, Math.round(count * 0.5), 0xf4f0e6, 1.1, 1.2);
    this.spawnBurst({ x: 0.5, y: 0.2, z: 0 }, Math.round(count * 0.5), 0xf4f0e6, 1.1, 1.2);
  }

  private spawnRipple(
    pos: Vec3,
    color: [number, number, number],
    hot: [number, number, number],
    style: 0 | 1 | 2,
    startScale: number,
    endScale: number,
    maxLife: number
  ): void {
    const slot = this.ripples.find((r) => !r.active) ?? this.ripples[0];
    slot.active = true;
    slot.life = 0;
    slot.maxLife = maxLife;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.mat.uniforms.uColor.value.set(...color);
    slot.mat.uniforms.uHot.value.set(...hot);
    slot.mat.uniforms.uStyle.value = style;
    slot.mat.uniforms.uAlpha.value = 0.92;
    slot.mesh.position.set(pos.x, TABLE_SURFACE_Y + 0.005, pos.z);
    slot.mesh.scale.setScalar(startScale);
    slot.mesh.visible = true;
  }

  private seedAmbientParticles(): void {
    for (let i = 0; i < MAX_AMBIENT_PARTICLES; i++) {
      const edge = i % 4;
      let x = 0;
      let z = 0;
      if (edge === 0) {
        x = (Math.random() * 2 - 1) * (TABLE_HALF_LENGTH + 0.22);
        z = TABLE_HALF_WIDTH + 0.16 + Math.random() * 0.25;
      } else if (edge === 1) {
        x = (Math.random() * 2 - 1) * (TABLE_HALF_LENGTH + 0.22);
        z = -(TABLE_HALF_WIDTH + 0.16 + Math.random() * 0.25);
      } else if (edge === 2) {
        x = TABLE_HALF_LENGTH + 0.16 + Math.random() * 0.25;
        z = (Math.random() * 2 - 1) * (TABLE_HALF_WIDTH + 0.18);
      } else {
        x = -(TABLE_HALF_LENGTH + 0.16 + Math.random() * 0.25);
        z = (Math.random() * 2 - 1) * (TABLE_HALF_WIDTH + 0.18);
      }
      this.ambientPositions[i * 3] = x;
      this.ambientPositions[i * 3 + 1] = -0.25 + Math.random() * 0.55;
      this.ambientPositions[i * 3 + 2] = z;

      this.ambientVelocities[i * 3] = (Math.random() - 0.5) * 0.04;
      this.ambientVelocities[i * 3 + 1] = 0.04 + Math.random() * 0.05;
      this.ambientVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.04;
    }
  }

  update(dt: number, cameraPos?: THREE.Vector3): void {
    this.elapsedTime += dt;

    // 1. Classic micro-particles
    let burstDirty = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const s = this.burstSlots[i];
      if (!s.active) continue;
      burstDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.burstPositions[i * 3 + 1] = -10;
        continue;
      }

      s.vy -= 1.8 * dt;
      s.x += s.vx * dt;
      s.y = s.y > 2.5 ? s.y + s.vy * dt : Math.max(TABLE_SURFACE_Y + 0.005, s.y + s.vy * dt);
      s.z += s.vz * dt;
      s.vx *= 1 - Math.min(0.9, 2.6 * dt);
      s.vz *= 1 - Math.min(0.9, 2.6 * dt);

      const fade = 1 - s.life / s.maxLife;
      this.burstPositions[i * 3] = s.x;
      this.burstPositions[i * 3 + 1] = s.y;
      this.burstPositions[i * 3 + 2] = s.z;
      this.burstColors[i * 3] = s.color.r * fade;
      this.burstColors[i * 3 + 1] = s.color.g * fade;
      this.burstColors[i * 3 + 2] = s.color.b * fade;
    }

    if (burstDirty) {
      this.burstGeo.attributes.position.needsUpdate = true;
      this.burstGeo.attributes.color.needsUpdate = true;
    }

    // 2. Shader shockwave & rune rings
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(r.startScale + (r.endScale - r.startScale) * ease);
      r.mat.uniforms.uTime.value = this.elapsedTime;
      r.mat.uniforms.uAlpha.value = Math.pow(1 - t, 1.35) * 0.92;
    }

    // 3. Instanced flipbook systems & spark streaks
    this.sparkStreaks.update(dt);
    for (const sys of this.spriteSystems.values()) {
      sys.update(dt);
    }

    // 4. Camera-facing ribbon trail & branching 3D lightning bolts
    if (cameraPos) {
      this.cueBallTrail.update(dt, cameraPos);
      this.boltPool.update(dt, cameraPos);
    }

    // 5. Ambient perimeter motes
    if (this.ambientPoints.visible) {
      for (let i = 0; i < MAX_AMBIENT_PARTICLES; i++) {
        this.ambientPositions[i * 3] += this.ambientVelocities[i * 3] * dt;
        this.ambientPositions[i * 3 + 1] += this.ambientVelocities[i * 3 + 1] * dt;
        this.ambientPositions[i * 3 + 2] += this.ambientVelocities[i * 3 + 2] * dt;
        if (this.ambientPositions[i * 3 + 1] > 0.35) {
          this.ambientPositions[i * 3 + 1] = -0.32;
        }
      }
      this.ambientGeo.attributes.position.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const u of this.unsubscribers) u();
    this.unsubscribers = [];
    this.burstGeo.dispose();
    this.burstMat.dispose();
    this.ambientGeo.dispose();
    this.ambientMat.dispose();
    this.rippleGeo.dispose();
    for (const r of this.ripples) r.mat.dispose();
    for (const sys of this.spriteSystems.values()) sys.dispose();
    this.spriteSystems.clear();
    this.sparkStreaks.dispose();
    this.cueBallTrail.dispose();
    this.boltPool.dispose();
    this.chargeHaloMat.dispose();
    this.group.removeFromParent();
  }
}

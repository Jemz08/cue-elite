import * as THREE from 'three';
import { TABLE_HALF_LENGTH, TABLE_HALF_WIDTH, TABLE_SURFACE_Y } from '../core/constants';
import type { EventBus } from '../core/events';
import type { QualityPreset, TableDefinition, Vec3 } from '../core/types';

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
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
}

const MAX_BURST_PARTICLES = 96;
const MAX_AMBIENT_PARTICLES = 48;
const MAX_RIPPLES = 8;

const CUE_EFFECT_COLORS: Record<string, number> = {
  flame: 0xea580c,
  frost: 0x7dd3fc,
  void: 0xa78bfa,
  gold: 0xd4af6a,
  cyber: 0x38bdf8,
  phoenix: 0xf97316,
  spectral: 0x34d399,
  diamond: 0xe2e8f0,
};

/**
 * Pooled, zero-allocation particle & pocket-ripple VFX system.
 * Controlled and understated: enhances tactile impact without ever obscuring felt visibility.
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
  private rippleGeo: THREE.RingGeometry;
  private quality: QualityPreset;
  private tableAccentColor = new THREE.Color(0xd4af6a);
  private unsubscribers: Array<() => void> = [];

  constructor(quality: QualityPreset, events?: EventBus) {
    this.group.name = 'EffectsManager';
    this.quality = quality;

    // 1. Pooled impact & celebration burst particles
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
      size: 0.022,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);

    // 2. Subtle ambient table perimeter motes (outside playing felt!)
    this.ambientPositions = new Float32Array(MAX_AMBIENT_PARTICLES * 3);
    this.ambientVelocities = new Float32Array(MAX_AMBIENT_PARTICLES * 3);
    this.seedAmbientParticles();

    this.ambientGeo = new THREE.BufferGeometry();
    this.ambientGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientPositions, 3));
    this.ambientMat = new THREE.PointsMaterial({
      color: 0xd4af6a,
      size: 0.018,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientPoints = new THREE.Points(this.ambientGeo, this.ambientMat);
    this.ambientPoints.visible = false;
    this.group.add(this.ambientPoints);

    // 3. Pooled pocket-entry shimmer rings
    this.rippleGeo = new THREE.RingGeometry(0.045, 0.068, 28);
    this.rippleGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd4af6a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.rippleGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.ripples.push({ mesh, mat, active: false, life: 0, maxLife: 0.55 });
    }

    if (events) {
      this.bindEvents(events);
    }
  }

  private bindEvents(events: EventBus): void {
    this.unsubscribers.push(
      events.on('physics:cueStrike', ({ power, position, cueEffect }) => {
        const count = this.quality === 'performance' ? 4 : Math.round(6 + power * 10);
        const col = CUE_EFFECT_COLORS[cueEffect] ?? 0xd4af6a;
        this.spawnBurst(position, count, col, 0.35 + power * 0.45, 0.36);
      }),
      events.on('physics:ballHit', ({ speed, position }) => {
        if (speed < 2.1) return;
        const count = this.quality === 'performance' ? 3 : Math.min(10, Math.round(speed * 1.4));
        this.spawnBurst(position, count, 0xf7f1dc, 0.45, 0.24);
      }),
      events.on('physics:pocketed', ({ position, ballId }) => {
        const color =
          ballId === 0 ? 0xe5484d : ballId === 8 ? 0xf5d07a : this.tableAccentColor.getHex();
        this.spawnRipple(position, color);
        const count = this.quality === 'performance' ? 5 : ballId === 8 ? 18 : 10;
        this.spawnBurst(position, count, color, 0.65, 0.52);
      }),
      events.on('match:stateChanged', ({ state }) => {
        if (state.phase === 'VICTORY') {
          this.spawnVictoryCelebration();
        }
      })
    );
  }

  applyTableTheme(tableDef: TableDefinition): void {
    this.tableAccentColor.set(tableDef.accentHex);
    this.ambientMat.color.set(tableDef.emissiveAccentHex);
    const shouldShowAmbient =
      this.quality !== 'performance' && tableDef.particleType !== 'none';
    this.ambientPoints.visible = shouldShowAmbient;
    this.ambientMat.opacity = tableDef.particleType === 'stars' ? 0.42 : 0.32;
  }

  setQuality(quality: QualityPreset): void {
    this.quality = quality;
    if (quality === 'performance') {
      this.ambientPoints.visible = false;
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
    const count = this.quality === 'performance' ? 18 : 42;
    this.spawnBurst({ x: 0, y: 0.25, z: 0 }, count, 0xd4af6a, 1.35, 1.4);
    this.spawnBurst({ x: -0.5, y: 0.2, z: 0 }, Math.round(count * 0.5), 0xf4f0e6, 1.1, 1.2);
    this.spawnBurst({ x: 0.5, y: 0.2, z: 0 }, Math.round(count * 0.5), 0xf4f0e6, 1.1, 1.2);
  }

  private spawnRipple(pos: Vec3, colorHex: number): void {
    const slot = this.ripples.find((r) => !r.active) ?? this.ripples[0];
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.55;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.85;
    slot.mesh.position.set(pos.x, TABLE_SURFACE_Y + 0.004, pos.z);
    slot.mesh.scale.setScalar(0.8);
    slot.mesh.visible = true;
  }

  private seedAmbientParticles(): void {
    for (let i = 0; i < MAX_AMBIENT_PARTICLES; i++) {
      // Place particles around perimeter apron so the felt stays 100% uncluttered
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

  update(dt: number): void {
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
      s.y = Math.max(TABLE_SURFACE_Y + 0.005, s.y + s.vy * dt);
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

    // Update pocket ripples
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
      r.mesh.scale.setScalar(0.8 + ease * 1.45);
      r.mat.opacity = (1 - t) * 0.78;
    }

    // Update subtle perimeter ambient particles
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
    this.group.removeFromParent();
  }
}

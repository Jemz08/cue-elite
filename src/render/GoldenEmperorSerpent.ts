import * as THREE from 'three';
import type { QualityPreset } from '../core/types';
import { createGoldenEmperorAuraMaterial } from './GoldenEmperorShaders';

const SPINE_SEGS = 88;
const SPINE_PTS = SPINE_SEGS + 1;
const RADIAL_SEGS = 10;
const RING_VERTS = RADIAL_SEGS + 1;

const HEAD_DIST = 0.178; // 17.8cm behind tip — clear of aiming & cue ball sightline
const TAIL_DIST = 1.315; // Ends cleanly above the imperial Crown butt housing
const SPIRAL_TURNS = 4.45;

const IVORY_SCALE_COUNT = 192;
const GOLD_CREST_COUNT = 74;
const PARTICLE_COUNT = 32;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * Exact outer radius of the Golden Emperor polished obsidian cue shaft at distance `d` from tip.
 * Used to guarantee zero intersection between the living coiled serpent and the cue shaft.
 */
export function getGoldenEmperorShaftRadiusAt(distFromTip: number): number {
  if (distFromTip <= 0.044) {
    return 0.0063 + (distFromTip / 0.044) * 0.00045;
  }
  const t = clamp01((distFromTip - 0.044) / (1.425 - 0.044));
  return 0.00675 + t * (0.0156 - 0.00675);
}

/** Organic tapered cross-section radius of the serpent body from neck (u=0) to tail tip (u=1). */
function getSerpentBodyRadiusAt(u: number): number {
  if (u < 0.08) {
    // Sleek sculpted neck taper behind the dragon-viper skull
    const k = u / 0.08;
    return 0.0038 + k * 0.0011;
  }
  if (u < 0.68) {
    // Muscular imperial mid-body coils
    const k = (u - 0.08) / 0.6;
    return 0.0049 - k * 0.0006;
  }
  // Graceful whip-tail taper to golden tail tip
  const k = (u - 0.68) / 0.32;
  return 0.0043 * Math.pow(1 - k, 0.85) + 0.00085;
}

interface ScaleSeed {
  stationIdx: number;
  u: number;
  ringAngle: number;
  scaleLen: number;
  scaleWid: number;
  scaleThick: number;
}

/**
 * Living 3D Golden Emperor Serpent rig attached as a separate articulated mesh hierarchy
 * around the cue shaft. Zero per-frame heap allocations; delta-time frame-rate independent.
 *
 * Implements:
 * - CatmullRomCurve3 initial helical wrapping path
 * - Continuous live-deforming tubular serpentine body with zero shaft penetration
 * - InstancedMesh ivory-white scales & metallic gold dorsal/ventral plates locked to the moving spine
 * - Separate multi-part sculpted 3D Head (cranium, horns, glowing eyes, hinged jaw, fangs, forked tongue)
 * - 5-state organic procedural animation: Idle, Autonomous Curiosity + Tongue Flick, Continuous Body Wave,
 *   Equip Wake-Up (head rear, mouth roar, traveling tail->head golden energy wave), and Shot Reaction.
 */
export class GoldenEmperorSerpentRig {
  readonly group = new THREE.Group();
  readonly bodyMesh: THREE.Mesh;
  readonly headGroup = new THREE.Group();
  readonly jawPivot = new THREE.Group();
  readonly tongueGroup = new THREE.Group();
  readonly ivoryScalesInst: THREE.InstancedMesh;
  readonly goldCrestInst: THREE.InstancedMesh;
  readonly auraMesh: THREE.Mesh;
  readonly energyParticles: THREE.Points;

  /** Initial CatmullRomCurve3 wrapping path (preserved for inspection & tests) */
  readonly initialCurve: THREE.CatmullRomCurve3;

  private readonly bodyGeo: THREE.BufferGeometry;
  private readonly bodyPosArray: Float32Array;
  private readonly bodyNormArray: Float32Array;

  // Baseline sampled spine data along initial CatmullRomCurve3
  private readonly baseDist = new Float32Array(SPINE_PTS);
  private readonly baseAngle = new Float32Array(SPINE_PTS);
  private readonly baseCenterR = new Float32Array(SPINE_PTS);
  private readonly baseTubeR = new Float32Array(SPINE_PTS);

  // Live animated spine frame buffers (pre-allocated — zero GC!)
  private readonly spinePos = new Float32Array(SPINE_PTS * 3);
  private readonly spineTan = new Float32Array(SPINE_PTS * 3);
  private readonly spineOut = new Float32Array(SPINE_PTS * 3);
  private readonly spineBi = new Float32Array(SPINE_PTS * 3);

  private readonly ivorySeeds: ScaleSeed[] = [];
  private readonly goldSeeds: ScaleSeed[] = [];

  // Particle buffers
  private readonly particlePositions = new Float32Array(PARTICLE_COUNT * 3);
  private readonly particleSeeds = new Float32Array(PARTICLE_COUNT * 4);
  private readonly particleMat: THREE.PointsMaterial;

  // Key animated materials
  private readonly bodyMat: THREE.MeshPhysicalMaterial;
  private readonly ivoryScaleMat: THREE.MeshPhysicalMaterial;
  private readonly goldMetalMat: THREE.MeshPhysicalMaterial;
  private readonly eyeMat: THREE.MeshPhysicalMaterial;
  private readonly tongueMat: THREE.MeshStandardMaterial;
  private readonly auraMat: THREE.ShaderMaterial;

  // Reusable scratch math objects (ZERO per-frame allocations)
  private readonly dummyObj = new THREE.Object3D();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpCol = new THREE.Color();
  private readonly ivoryBaseCol = new THREE.Color(0xf8f3e8);
  private readonly ivoryEnergyCol = new THREE.Color(0xffd260);
  private readonly goldBaseCol = new THREE.Color(0xf0c250);
  private readonly goldEnergyCol = new THREE.Color(0xfff1a8);

  // Procedural animation state (all delta-time driven)
  private animTime = 0;
  private slitherPhase = 0;

  // Autonomous curiosity (head raise, smooth look-around, slight jaw part, tongue flick)
  private curiosityCooldown = 2.6;
  private curiosityTimer = 0;
  private curiosityDuration = 2.4;
  private curiosityTargetYaw = 0.35;
  private curiosityTargetPitch = 0.24;
  private curiosityWantsTongue = true;

  // Tongue flick timer (can also fire subtly during calm idle)
  private tongueTimer = 0;
  private tongueDuration = 0.46;
  private idleTongueCooldown = 3.8;

  // Equip wake-up animation state (D)
  private wakeTimer = 0;
  private readonly wakeDuration = 1.95;

  // Shot reaction animation state (E)
  private shotTimer = 0;
  private readonly shotDuration = 0.95;
  private shotStrength = 0;

  // Smoothed organic head/jaw state for buttery spring-like transitions
  private smoothHeadYaw = 0;
  private smoothHeadPitch = 0;
  private smoothHeadRoll = 0;
  private smoothHeadRaise = 0;
  private smoothJawOpen = 0.06;
  private smoothCharge = 0;
  private lastEnergyColorActive = true;

  constructor() {
    this.group.name = 'GoldenEmperorSerpentRig';

    // =========================================================================
    // 1. PREMIUM PBR MATERIALS (MeshPhysicalMaterial — Polished Ivory & 24K Gold)
    // =========================================================================
    this.ivoryScaleMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xfaf6ed),
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      sheen: 0.28,
      sheenColor: new THREE.Color(0xffe7aa),
      emissive: new THREE.Color(0xffb830),
      emissiveIntensity: 0.05,
    });

    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xdfd3bc),
      roughness: 0.26,
      metalness: 0.28,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
      emissive: new THREE.Color(0xd99418),
      emissiveIntensity: 0.1,
    });

    this.goldMetalMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf3c24d),
      roughness: 0.16,
      metalness: 0.94,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      emissive: new THREE.Color(0xc98212),
      emissiveIntensity: 0.22,
    });

    this.eyeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xffea8a),
      emissive: new THREE.Color(0xffa800),
      emissiveIntensity: 1.75,
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
    });

    this.tongueMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xff6b2b),
      emissive: new THREE.Color(0xff9a1f),
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.1,
    });

    // =========================================================================
    // 2. INITIAL WRAPPING PATH VIA CatmullRomCurve3 (Zero Shaft Intersection)
    // =========================================================================
    const ctrlPts: THREE.Vector3[] = [];
    const ctrlCount = 46;
    for (let i = 0; i <= ctrlCount; i++) {
      const u = i / ctrlCount;
      const dist = HEAD_DIST + u * (TAIL_DIST - HEAD_DIST);
      // Starts gracefully near top-front (+Y slightly toward +Z) at neck, spirals 4.45 turns to tail
      const angle = Math.PI * 0.42 + u * SPIRAL_TURNS * Math.PI * 2;
      const rShaft = getGoldenEmperorShaftRadiusAt(dist);
      const rTube = getSerpentBodyRadiusAt(u);
      // Anterior neck arches proudly slightly higher off the shaft into an imperial S-poise
      const neckArch = Math.pow(Math.max(0, 1 - u / 0.16), 1.9) * 0.0052;
      const centerR = rShaft + rTube + 0.0014 + neckArch;
      ctrlPts.push(new THREE.Vector3(-dist, Math.sin(angle) * centerR, Math.cos(angle) * centerR));
    }
    this.initialCurve = new THREE.CatmullRomCurve3(ctrlPts, false, 'catmullrom', 0.5);

    // Sample baseline helical stations from the CatmullRomCurve3 (guarantees exact spiral geometry)
    const sampledPts = this.initialCurve.getPoints(SPINE_SEGS);
    let prevAngle = Math.PI * 0.42;
    for (let i = 0; i < SPINE_PTS; i++) {
      const u = i / SPINE_SEGS;
      const p = sampledPts[i];
      const dist = Math.max(HEAD_DIST, Math.min(TAIL_DIST, -p.x));
      let ang = Math.atan2(p.y, p.z);
      // Unwrap angle continuously across 2*PI boundaries
      while (ang - prevAngle < -Math.PI) ang += Math.PI * 2;
      while (ang - prevAngle > Math.PI) ang -= Math.PI * 2;
      prevAngle = ang;

      const rTube = getSerpentBodyRadiusAt(u);
      const minSafeR = getGoldenEmperorShaftRadiusAt(dist) + rTube + 0.0013;
      const curveR = Math.hypot(p.y, p.z);

      this.baseDist[i] = dist;
      this.baseAngle[i] = ang;
      this.baseTubeR[i] = rTube;
      this.baseCenterR[i] = Math.max(minSafeR, curveR);
    }

    // =========================================================================
    // 3. CONTINUOUS LIVE-DEFORMING TUBULAR SERPENT BODY GEOMETRY
    // =========================================================================
    const vertCount = SPINE_PTS * RING_VERTS;
    this.bodyPosArray = new Float32Array(vertCount * 3);
    this.bodyNormArray = new Float32Array(vertCount * 3);
    const uvArray = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i < SPINE_PTS; i++) {
      const v = i / SPINE_SEGS;
      for (let j = 0; j < RING_VERTS; j++) {
        const idx = i * RING_VERTS + j;
        uvArray[idx * 2] = j / RADIAL_SEGS;
        uvArray[idx * 2 + 1] = v * 12.0;
      }
    }
    for (let i = 0; i < SPINE_SEGS; i++) {
      for (let j = 0; j < RADIAL_SEGS; j++) {
        const a = i * RING_VERTS + j;
        const b = (i + 1) * RING_VERTS + j;
        const c = (i + 1) * RING_VERTS + (j + 1);
        const d = i * RING_VERTS + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    this.bodyGeo = new THREE.BufferGeometry();
    this.bodyGeo.setAttribute('position', new THREE.BufferAttribute(this.bodyPosArray, 3));
    this.bodyGeo.setAttribute('normal', new THREE.BufferAttribute(this.bodyNormArray, 3));
    this.bodyGeo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
    this.bodyGeo.setIndex(indices);

    this.bodyMesh = new THREE.Mesh(this.bodyGeo, this.bodyMat);
    this.bodyMesh.name = 'SerpentLivingBody';
    this.bodyMesh.castShadow = true;
    this.bodyMesh.frustumCulled = false;
    this.group.add(this.bodyMesh);

    // =========================================================================
    // 4. INSTANCED 3D IVORY SCALES & METALLIC GOLD DORSAL/VENTRAL PLATES
    // =========================================================================
    // Sculpted diamond-shield 3D scale geometry (overlapping shingle profile)
    const scaleGeo = new THREE.OctahedronGeometry(1, 0);
    scaleGeo.scale(0.58, 0.24, 1.0);
    this.ivoryScalesInst = new THREE.InstancedMesh(scaleGeo, this.ivoryScaleMat, IVORY_SCALE_COUNT);
    this.ivoryScalesInst.name = 'SerpentIvoryScalesInstanced';
    this.ivoryScalesInst.frustumCulled = false;
    this.ivoryScalesInst.castShadow = false;

    const ringRows = 3; // Left flank, dorsal-left/right staggered ivory shingle armor
    const ringAngleOffsets = [-1.15, 0.0, 1.15];
    const stationsPerRow = Math.floor(IVORY_SCALE_COUNT / ringRows);
    for (let i = 0; i < IVORY_SCALE_COUNT; i++) {
      const row = i % ringRows;
      const step = Math.floor(i / ringRows);
      const u = 0.02 + ((step + (row === 1 ? 0.5 : 0)) / Math.max(1, stationsPerRow)) * 0.92;
      const stationIdx = Math.min(SPINE_PTS - 2, Math.max(1, Math.round(u * SPINE_SEGS)));
      const rBody = getSerpentBodyRadiusAt(u);
      this.ivorySeeds.push({
        stationIdx,
        u,
        ringAngle: ringAngleOffsets[row],
        scaleLen: rBody * 1.38,
        scaleWid: rBody * 0.95,
        scaleThick: rBody * 0.62,
      });
      this.ivoryScalesInst.setColorAt(i, this.ivoryBaseCol);
    }
    if (this.ivoryScalesInst.instanceColor) {
      this.ivoryScalesInst.instanceColor.needsUpdate = true;
    }
    this.group.add(this.ivoryScalesInst);

    // Metallic gold dorsal ridge spines + golden belly armor ribs (matching MID SECTION!)
    const crestGeo = new THREE.ConeGeometry(0.45, 1.45, 4);
    crestGeo.rotateX(-Math.PI * 0.42); // Swept backward along spine like dragon dorsal fins
    this.goldCrestInst = new THREE.InstancedMesh(crestGeo, this.goldMetalMat, GOLD_CREST_COUNT);
    this.goldCrestInst.name = 'SerpentGoldCrestsInstanced';
    this.goldCrestInst.frustumCulled = false;

    for (let i = 0; i < GOLD_CREST_COUNT; i++) {
      const isVentralTrim = i % 3 === 2;
      const u = 0.015 + (i / (GOLD_CREST_COUNT - 1)) * 0.95;
      const stationIdx = Math.min(SPINE_PTS - 2, Math.max(1, Math.round(u * SPINE_SEGS)));
      const rBody = getSerpentBodyRadiusAt(u);
      this.goldSeeds.push({
        stationIdx,
        u,
        ringAngle: isVentralTrim ? (i % 2 === 0 ? 2.15 : -2.15) : 0.0,
        scaleLen: isVentralTrim ? rBody * 1.1 : rBody * 1.25,
        scaleWid: isVentralTrim ? rBody * 0.72 : rBody * 0.56,
        scaleThick: isVentralTrim ? rBody * 0.48 : rBody * 0.92,
      });
      this.goldCrestInst.setColorAt(i, this.goldBaseCol);
    }
    if (this.goldCrestInst.instanceColor) {
      this.goldCrestInst.instanceColor.needsUpdate = true;
    }
    this.group.add(this.goldCrestInst);

    // =========================================================================
    // 5. SCULPTED MULTI-PART 3D MYTHICAL DRAGON-SERPENT HEAD
    // =========================================================================
    this.buildSculptedHead();
    this.group.add(this.headGroup);

    // =========================================================================
    // 6. SUBTLE GOLDEN ENERGY AURA & FLOATING GOLDEN ENERGY PARTICLES
    // =========================================================================
    this.auraMat = createGoldenEmperorAuraMaterial(0.52);
    const auraLen = TAIL_DIST - HEAD_DIST + 0.1;
    const auraGeo = new THREE.CylinderGeometry(0.0128, 0.0222, auraLen, 20, 1, true);
    auraGeo.rotateZ(-Math.PI / 2);
    this.auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
    this.auraMesh.position.x = -(HEAD_DIST - 0.04 + auraLen * 0.5);
    this.auraMesh.renderOrder = 5;
    this.auraMesh.name = 'SerpentGoldenAura';
    this.auraMesh.userData.isAuraVfx = true;
    this.group.add(this.auraMesh);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const t = (i + 0.5) / PARTICLE_COUNT;
      const dist = HEAD_DIST - 0.02 + t * (TAIL_DIST - HEAD_DIST + 0.06);
      const ang = i * 2.399963;
      const rad = getGoldenEmperorShaftRadiusAt(dist) + 0.008 + (i % 4) * 0.0028;
      const speed = 0.65 + (i % 5) * 0.22;
      this.particleSeeds[i * 4] = -dist;
      this.particleSeeds[i * 4 + 1] = ang;
      this.particleSeeds[i * 4 + 2] = rad;
      this.particleSeeds[i * 4 + 3] = speed;

      this.particlePositions[i * 3] = -dist;
      this.particlePositions[i * 3 + 1] = Math.sin(ang) * rad;
      this.particlePositions[i * 3 + 2] = Math.cos(ang) * rad;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.particleMat = new THREE.PointsMaterial({
      color: 0xffd35c,
      size: 0.0115,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.energyParticles = new THREE.Points(pGeo, this.particleMat);
    this.energyParticles.name = 'SerpentGoldenParticles';
    this.energyParticles.frustumCulled = false;
    this.energyParticles.renderOrder = 6;
    this.energyParticles.userData.isAuraVfx = true;
    this.group.add(this.energyParticles);

    // Populate initial resting pose immediately so geometry is valid from frame 0
    this.update(0.016, 0, 0, 'high');
  }

  /**
   * Builds the separate multi-part 3D Dragon-Serpent Head (cranium, snout, brow shields,
   * swept imperial gold horns, glowing amber eyes with slit pupils, hinged lower jaw,
   * upper & lower curved fangs, and animated forked tongue).
   *
   * Local head convention: +Z = forward toward snout tip, +Y = dorsal top, +X = right cheek.
   */
  private buildSculptedHead(): void {
    this.headGroup.name = 'SerpentHeadGroup';

    const darkMouthMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x280d0b),
      emissive: new THREE.Color(0x7c2d12),
      emissiveIntensity: 0.32,
      roughness: 0.6,
      metalness: 0.05,
    });

    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x1a0900 });

    const fangMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xfffcf2),
      emissive: new THREE.Color(0xffd27d),
      emissiveIntensity: 0.18,
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 1.0,
    });

    // 1. Sculpted angular ivory cranium & tapered upper snout
    const skull = new THREE.Mesh(new THREE.OctahedronGeometry(0.0074, 1), this.ivoryScaleMat);
    skull.scale.set(0.88, 0.62, 1.38);
    skull.position.set(0, 0.0018, 0.0055);
    skull.castShadow = true;
    skull.name = 'SerpentCranium';
    this.headGroup.add(skull);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.0058, 0.0155, 6), this.ivoryScaleMat);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(0.95, 1.0, 0.56);
    snout.position.set(0, 0.0014, 0.0152);
    snout.castShadow = true;
    snout.name = 'SerpentSnout';
    this.headGroup.add(snout);

    // Nose crest ridge + gold imperial nasal bridge filigree
    const noseCrest = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0024, 0.0125), this.goldMetalMat);
    noseCrest.position.set(0, 0.0048, 0.0115);
    noseCrest.rotation.x = 0.16;
    this.headGroup.add(noseCrest);

    // Inner dark palate cavity
    const palate = new THREE.Mesh(new THREE.BoxGeometry(0.0072, 0.002, 0.012), darkMouthMat);
    palate.position.set(0, -0.0004, 0.011);
    this.headGroup.add(palate);

    // 2. Angular supraorbital brow shields, cheek plates & glowing amber eyes (left & right)
    for (const side of [-1, 1] as const) {
      // Sculpted overhanging ivory brow shield
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.0028, 0.002, 0.0105), this.ivoryScaleMat);
      brow.position.set(side * 0.0046, 0.0044, 0.0085);
      brow.rotation.set(0.12, side * 0.24, -side * 0.34);
      this.headGroup.add(brow);

      // Metallic gold brow blade accent
      const browGold = new THREE.Mesh(new THREE.ConeGeometry(0.0014, 0.0095, 4), this.goldMetalMat);
      browGold.position.set(side * 0.0054, 0.0052, 0.0042);
      browGold.rotation.set(-Math.PI * 0.56, side * 0.22, -side * 0.18);
      this.headGroup.add(browGold);

      // Sculpted cheek armor scale plate
      const cheek = new THREE.Mesh(new THREE.OctahedronGeometry(0.0042, 0), this.ivoryScaleMat);
      cheek.scale.set(0.55, 0.65, 1.35);
      cheek.position.set(side * 0.0054, 0.0005, 0.004);
      this.headGroup.add(cheek);

      // Glowing amber-golden eye nestled fiercely under the brow
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.00205, 12, 10), this.eyeMat);
      eye.scale.set(0.75, 0.82, 1.25);
      eye.position.set(side * 0.0046, 0.0024, 0.0096);
      eye.name = side > 0 ? 'SerpentEyeRight' : 'SerpentEyeLeft';
      this.headGroup.add(eye);

      // Fierce vertical slit pupil
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.0006, 0.0021, 0.0009), pupilMat);
      pupil.position.set(side * 0.0058, 0.0024, 0.0108);
      this.headGroup.add(pupil);

      // Primary long swept imperial golden crown horn (matching SNAKE HEAD DETAIL!)
      const mainHorn = new THREE.Mesh(new THREE.ConeGeometry(0.0021, 0.0215, 6), this.goldMetalMat);
      mainHorn.position.set(side * 0.0055, 0.0085, -0.0072);
      mainHorn.rotation.set(-Math.PI * 0.66, side * 0.24, -side * 0.26);
      mainHorn.name = side > 0 ? 'SerpentHornRight' : 'SerpentHornLeft';
      this.headGroup.add(mainHorn);

      // Secondary upper royal crown antler tine
      const upperHorn = new THREE.Mesh(new THREE.ConeGeometry(0.0014, 0.0145, 5), this.goldMetalMat);
      upperHorn.position.set(side * 0.0032, 0.0096, -0.0025);
      upperHorn.rotation.set(-Math.PI * 0.72, side * 0.14, -side * 0.16);
      this.headGroup.add(upperHorn);

      // Swept golden cheek spine
      const cheekSpine = new THREE.Mesh(new THREE.ConeGeometry(0.0012, 0.0125, 4), this.goldMetalMat);
      cheekSpine.position.set(side * 0.0068, 0.0004, -0.0038);
      cheekSpine.rotation.set(-Math.PI * 0.54, side * 0.36, -side * 0.08);
      this.headGroup.add(cheekSpine);

      // Curved sharp upper venom fang inside maxilla
      const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.00072, 0.0044, 6), fangMat);
      upperFang.position.set(side * 0.0029, -0.0026, 0.0168);
      upperFang.rotation.set(Math.PI + 0.18, 0, side * 0.08);
      upperFang.name = side > 0 ? 'SerpentUpperFangRight' : 'SerpentUpperFangLeft';
      this.headGroup.add(upperFang);
    }

    // Central golden imperial brow spire
    const centerCrownSpire = new THREE.Mesh(new THREE.ConeGeometry(0.0014, 0.0105, 4), this.goldMetalMat);
    centerCrownSpire.position.set(0, 0.0076, 0.0028);
    centerCrownSpire.rotation.x = -Math.PI * 0.74;
    this.headGroup.add(centerCrownSpire);

    // 3. Articulated Hinged Lower Jaw Pivot (separate mesh hierarchy for roar / idle breath)
    this.jawPivot.name = 'SerpentJawPivot';
    this.jawPivot.position.set(0, -0.0014, 0.0032);
    this.headGroup.add(this.jawPivot);

    const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.0046, 0.0145, 6), this.ivoryScaleMat);
    lowerJaw.rotation.x = Math.PI / 2;
    lowerJaw.scale.set(0.88, 1.0, 0.44);
    lowerJaw.position.set(0, -0.001, 0.0095);
    lowerJaw.name = 'SerpentLowerJaw';
    this.jawPivot.add(lowerJaw);

    const goldChinTrim = new THREE.Mesh(new THREE.ConeGeometry(0.0018, 0.0082, 4), this.goldMetalMat);
    goldChinTrim.rotation.x = Math.PI / 2 + 0.18;
    goldChinTrim.position.set(0, -0.0028, 0.0075);
    this.jawPivot.add(goldChinTrim);

    const lowerThroat = new THREE.Mesh(new THREE.BoxGeometry(0.0056, 0.0014, 0.01), darkMouthMat);
    lowerThroat.position.set(0, 0.0002, 0.0072);
    this.jawPivot.add(lowerThroat);

    // Lower fangs on articulated jaw
    for (const side of [-1, 1] as const) {
      const lowerFang = new THREE.Mesh(new THREE.ConeGeometry(0.00055, 0.003, 5), fangMat);
      lowerFang.position.set(side * 0.0022, 0.0014, 0.0124);
      lowerFang.rotation.x = -0.18;
      this.jawPivot.add(lowerFang);
    }

    // 4. Animated Forked Golden-Amber Tongue inside the mouth
    this.tongueGroup.name = 'SerpentForkedTongue';
    this.tongueGroup.position.set(0, 0.0004, 0.0072);
    this.jawPivot.add(this.tongueGroup);

    const tongueStem = new THREE.Mesh(new THREE.CylinderGeometry(0.00042, 0.00062, 0.0105, 6), this.tongueMat);
    tongueStem.rotation.x = Math.PI / 2;
    tongueStem.position.set(0, 0, 0.0052);
    this.tongueGroup.add(tongueStem);

    for (const side of [-1, 1] as const) {
      const forkTip = new THREE.Mesh(new THREE.ConeGeometry(0.00038, 0.0044, 5), this.tongueMat);
      forkTip.rotation.set(Math.PI / 2, 0, -side * 0.42);
      forkTip.position.set(side * 0.0012, 0, 0.0118);
      this.tongueGroup.add(forkTip);
    }
    this.tongueGroup.scale.set(0.01, 0.01, 0.01);
    this.tongueGroup.visible = false;
  }

  /**
   * D. Equip Wake-Up Animation:
   * Serpent awakens proudly, raises head, opens jaws to reveal fangs, sends a traveling golden
   * energy wave from tail to head along its scales & aura, then settles back into living idle.
   */
  triggerEquipWake(): void {
    this.wakeTimer = this.wakeDuration;
    // Gently defer autonomous curiosity so wake-up completes cleanly without overlap
    this.curiosityTimer = 0;
    this.curiosityCooldown = 3.6;
  }

  /**
   * E. Shot Reaction Animation:
   * Serpent recoils its head slightly, flares amber eyes & flashes golden energy along its scales,
   * then smoothly returns to calm idle.
   */
  triggerShotReaction(power01 = 0.8): void {
    this.shotStrength = Math.max(0.35, Math.min(1.0, power01));
    this.shotTimer = this.shotDuration;
  }

  /** Diagnostic readouts for verification tests & showroom telemetry */
  getAnimDiagnostics(): {
    jawOpenRad: number;
    headRaiseOffset: number;
    wakeActive: boolean;
    shotActive: boolean;
    tongueExtended: boolean;
    eyeEmissiveIntensity: number;
    minShaftClearance: number;
  } {
    let minClear = Infinity;
    for (let i = 0; i < SPINE_PTS; i++) {
      const x = this.spinePos[i * 3];
      const y = this.spinePos[i * 3 + 1];
      const z = this.spinePos[i * 3 + 2];
      const radial = Math.hypot(y, z);
      const shaftR = getGoldenEmperorShaftRadiusAt(-x);
      const tubeR = this.baseTubeR[i];
      const clear = radial - (shaftR + tubeR);
      if (clear < minClear) minClear = clear;
    }
    return {
      jawOpenRad: this.jawPivot.rotation.x,
      headRaiseOffset: this.smoothHeadRaise,
      wakeActive: this.wakeTimer > 0,
      shotActive: this.shotTimer > 0,
      tongueExtended: this.tongueGroup.visible && this.tongueGroup.scale.z > 0.2,
      eyeEmissiveIntensity: this.eyeMat.emissiveIntensity,
      minShaftClearance: minClear,
    };
  }

  /**
   * Advances all 5 procedural serpent animation layers using frame-rate-independent `dt`.
   * Zero heap allocations per frame.
   */
  update(dt: number, _elapsedTime: number, charge01: number, quality: QualityPreset): void {
    const safeDt = Math.max(0, Math.min(0.05, dt));
    const isLow = quality === 'performance';

    this.animTime += safeDt;
    const dampFast = 1 - Math.exp(-safeDt * 11.5);
    const dampMed = 1 - Math.exp(-safeDt * 5.2);
    const dampSlow = 1 - Math.exp(-safeDt * 3.0);

    this.smoothCharge += (clamp01(charge01) - this.smoothCharge) * dampFast;

    // -------------------------------------------------------------------------
    // 1. ADVANCE PROCEDURAL STATE TIMERS (Wake-Up, Shot, Curiosity, Tongue)
    // -------------------------------------------------------------------------
    let wakeLift = 0;
    let wakeJaw = 0;
    let wakeWavePos = -0.5;
    let wakeWaveStrength = 0;

    if (this.wakeTimer > 0) {
      this.wakeTimer = Math.max(0, this.wakeTimer - safeDt);
      const p = 1 - this.wakeTimer / this.wakeDuration; // 0 -> 1
      // Smooth proud rear-up arch peaking around p=0.35 and settling gracefully by p=1.0
      const rise = smoothstep(0.0, 0.24, p);
      const settle = 1 - smoothstep(0.56, 1.0, p);
      wakeLift = rise * settle;
      // Dramatic mouth opening roar peaking while head is raised
      wakeJaw = smoothstep(0.12, 0.3, p) * (1 - smoothstep(0.5, 0.74, p));
      // Golden energy wave travels smoothly from tail (1.0) -> head (0.0) along scales & aura!
      wakeWavePos = 1.08 - p * 1.24;
      wakeWaveStrength = smoothstep(0.0, 0.14, p) * (1 - smoothstep(0.76, 1.0, p));
    }

    let shotRecoil = 0;
    let shotFlash = 0;
    let shotJaw = 0;

    if (this.shotTimer > 0) {
      this.shotTimer = Math.max(0, this.shotTimer - safeDt);
      const p = 1 - this.shotTimer / this.shotDuration; // 0 -> 1
      // Crisp pull-back recoil on shot impact, decaying organically back into idle
      shotRecoil = smoothstep(0.0, 0.12, p) * (1 - smoothstep(0.22, 0.95, p)) * this.shotStrength;
      shotFlash = (1 - smoothstep(0.06, 0.72, p)) * this.shotStrength;
      shotJaw = smoothstep(0.0, 0.14, p) * (1 - smoothstep(0.24, 0.65, p)) * 0.55 * this.shotStrength;
    }

    // Autonomous Head Curiosity (raise head, look around smoothly, part mouth slightly, tongue flick)
    let curiosityEnv = 0;
    if (this.wakeTimer <= 0 && this.shotTimer <= 0 && this.smoothCharge < 0.15) {
      if (this.curiosityTimer > 0) {
        this.curiosityTimer = Math.max(0, this.curiosityTimer - safeDt);
        const p = 1 - this.curiosityTimer / this.curiosityDuration;
        curiosityEnv = smoothstep(0.0, 0.28, p) * (1 - smoothstep(0.68, 1.0, p));
        if (this.curiosityWantsTongue && p > 0.34 && this.tongueTimer <= 0) {
          this.curiosityWantsTongue = false;
          this.tongueTimer = this.tongueDuration;
        }
      } else {
        this.curiosityCooldown -= safeDt;
        if (this.curiosityCooldown <= 0) {
          this.curiosityDuration = 2.2 + (Math.sin(this.animTime * 3.17) * 0.5 + 0.5) * 1.2;
          this.curiosityTimer = this.curiosityDuration;
          this.curiosityCooldown = 4.6 + (Math.cos(this.animTime * 2.11) * 0.5 + 0.5) * 2.8;
          const dir = Math.sin(this.animTime * 5.31) >= 0 ? 1 : -1;
          this.curiosityTargetYaw = dir * (0.32 + (Math.abs(Math.cos(this.animTime * 1.7)) * 0.22));
          this.curiosityTargetPitch = 0.22 + Math.abs(Math.sin(this.animTime * 2.3)) * 0.16;
          this.curiosityWantsTongue = true;
        }
      }
    } else {
      this.curiosityTimer = Math.max(0, this.curiosityTimer - safeDt * 2.5);
    }

    // Subtle independent idle tongue flick
    if (this.tongueTimer > 0) {
      this.tongueTimer = Math.max(0, this.tongueTimer - safeDt);
    } else if (this.wakeTimer <= 0 && this.shotTimer <= 0 && this.smoothCharge < 0.2) {
      this.idleTongueCooldown -= safeDt;
      if (this.idleTongueCooldown <= 0) {
        this.tongueTimer = this.tongueDuration;
        this.idleTongueCooldown = 5.4 + (Math.sin(this.animTime * 1.93) * 0.5 + 0.5) * 3.4;
      }
    }

    // Advance slither wave speed smoothly with charge, wake, and shot energy
    const slitherSpeed = 1.65 + this.smoothCharge * 1.35 + wakeLift * 1.45 + shotFlash * 1.8;
    this.slitherPhase += safeDt * slitherSpeed;

    // -------------------------------------------------------------------------
    // 2. COMPUTE LIVE CONTINUOUS SERPENTINE SPINE & PARALLEL FRAMES
    // -------------------------------------------------------------------------
    const t = this.animTime;
    const idleHeadSway = Math.sin(t * 0.83) * 0.2 + Math.sin(t * 1.37 + 0.9) * 0.08;
    const idleBreath = Math.sin(t * 1.15) * 0.5 + 0.5;
    const neckPullX = -(this.smoothCharge * 0.008 + shotRecoil * 0.011);

    const targetHeadRaise =
      idleBreath * 0.0014 +
      curiosityEnv * 0.0056 +
      wakeLift * 0.0092 +
      this.smoothCharge * 0.0024 +
      shotRecoil * 0.0032;
    this.smoothHeadRaise += (targetHeadRaise - this.smoothHeadRaise) * dampMed;

    for (let i = 0; i < SPINE_PTS; i++) {
      const u = i / SPINE_SEGS;
      const bDist = this.baseDist[i];
      const bAng = this.baseAngle[i];
      const bCenterR = this.baseCenterR[i];
      const rTube = this.baseTubeR[i];

      // Smooth traveling serpentine waves along coiled body (damped gently near head & tail anchors)
      const bodyEnv = smoothstep(0.02, 0.16, u) * (1 - smoothstep(0.86, 1.0, u) * 0.35);
      const tailEnv = smoothstep(0.76, 1.0, u);
      const neckEnv = Math.pow(Math.max(0, 1 - u / 0.2), 1.85);

      const slitherAng =
        (Math.sin(u * 15.2 - this.slitherPhase) * 0.12 +
          Math.sin(u * 7.4 - this.slitherPhase * 0.62) * 0.05) *
        bodyEnv;
      const tailAng = Math.sin(t * 1.9 + u * 6.0) * 0.22 * tailEnv;
      const neckSwayAng = (idleHeadSway * 0.24 + curiosityEnv * this.curiosityTargetYaw * 0.28) * neckEnv;

      const ang = bAng + slitherAng + tailAng + neckSwayAng;

      // Radial displacement is STRICTLY >= 0 so serpent NEVER intersects the cue shaft!
      const radWave =
        (0.5 + 0.5 * Math.sin(u * 13.0 - this.slitherPhase * 1.18)) * 0.00125 * bodyEnv;
      const tailLift = (0.5 + 0.5 * Math.sin(t * 2.4 + 1.2)) * 0.0018 * tailEnv;
      const neckRaise = this.smoothHeadRaise * neckEnv;

      // Subtle longitudinal contraction wave along the neck & coils
      const xShift =
        neckPullX * neckEnv +
        Math.sin(u * 11.5 - this.slitherPhase) * 0.0028 * bodyEnv;
      const liveDist = Math.max(0.145, Math.min(TAIL_DIST + 0.012, bDist - xShift));

      // Enforce hard non-intersection clearance above cue shaft at every animated station
      const minSafeR = getGoldenEmperorShaftRadiusAt(liveDist) + rTube + 0.0011;
      const liveR = Math.max(minSafeR, bCenterR + radWave + tailLift + neckRaise);

      const o3 = i * 3;
      this.spinePos[o3] = -liveDist;
      this.spinePos[o3 + 1] = Math.sin(ang) * liveR;
      this.spinePos[o3 + 2] = Math.cos(ang) * liveR;
    }

    // Compute smooth orthonormal tangent, outward radial, and binormal vectors at every station
    for (let i = 0; i < SPINE_PTS; i++) {
      const iPrev = Math.max(0, i - 1);
      const iNext = Math.min(SPINE_PTS - 1, i + 1);
      const o3 = i * 3;

      // Tangent pointing tail -> head (+forward along serpent spine!)
      let tx = this.spinePos[iPrev * 3] - this.spinePos[iNext * 3];
      let ty = this.spinePos[iPrev * 3 + 1] - this.spinePos[iNext * 3 + 1];
      let tz = this.spinePos[iPrev * 3 + 2] - this.spinePos[iNext * 3 + 2];
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;
      this.spineTan[o3] = tx;
      this.spineTan[o3 + 1] = ty;
      this.spineTan[o3 + 2] = tz;

      // Outward radial direction from cue centerline (0, y, z) orthogonalized against tangent
      const py = this.spinePos[o3 + 1];
      const pz = this.spinePos[o3 + 2];
      const rLen = Math.hypot(py, pz) || 1;
      let ox = 0;
      let oy = py / rLen;
      let oz = pz / rLen;

      const dotOT = ox * tx + oy * ty + oz * tz;
      ox -= tx * dotOT;
      oy -= ty * dotOT;
      oz -= tz * dotOT;
      const oLen = Math.hypot(ox, oy, oz) || 1;
      ox /= oLen;
      oy /= oLen;
      oz /= oLen;
      this.spineOut[o3] = ox;
      this.spineOut[o3 + 1] = oy;
      this.spineOut[o3 + 2] = oz;

      // Binormal = out x tan (forms crisp right-handed frame: right=bi, up=out, forward=tan)
      const bx = oy * tz - oz * ty;
      const by = oz * tx - ox * tz;
      const bz = ox * ty - oy * tx;
      this.spineBi[o3] = bx;
      this.spineBi[o3 + 1] = by;
      this.spineBi[o3 + 2] = bz;
    }

    // -------------------------------------------------------------------------
    // 3. UPDATE CONTINUOUS TUBULAR BODY VERTICES & NORMALS IN PLACE
    // -------------------------------------------------------------------------
    for (let i = 0; i < SPINE_PTS; i++) {
      const o3 = i * 3;
      const px = this.spinePos[o3];
      const py = this.spinePos[o3 + 1];
      const pz = this.spinePos[o3 + 2];
      const ox = this.spineOut[o3];
      const oy = this.spineOut[o3 + 1];
      const oz = this.spineOut[o3 + 2];
      const bx = this.spineBi[o3];
      const by = this.spineBi[o3 + 1];
      const bz = this.spineBi[o3 + 2];
      const rad = this.baseTubeR[i];

      for (let j = 0; j < RING_VERTS; j++) {
        const theta = (j / RADIAL_SEGS) * Math.PI * 2;
        const cs = Math.cos(theta);
        const sn = Math.sin(theta);

        // Slightly flattened oval viper cross-section (sleeker vertically, broader laterally)
        const nx = ox * cs + bx * sn;
        const ny = oy * cs + by * sn;
        const nz = oz * cs + bz * sn;

        const vIdx = (i * RING_VERTS + j) * 3;
        this.bodyPosArray[vIdx] = px + nx * rad;
        this.bodyPosArray[vIdx + 1] = py + ny * rad;
        this.bodyPosArray[vIdx + 2] = pz + nz * rad;

        this.bodyNormArray[vIdx] = nx;
        this.bodyNormArray[vIdx + 1] = ny;
        this.bodyNormArray[vIdx + 2] = nz;
      }
    }
    this.bodyGeo.attributes.position.needsUpdate = true;
    this.bodyGeo.attributes.normal.needsUpdate = true;

    // -------------------------------------------------------------------------
    // 4. UPDATE INSTANCED 3D IVORY SCALES & GOLD DORSAL PLATES ON MOVING SPINE
    // -------------------------------------------------------------------------
    const energyActive = wakeWaveStrength > 0.01 || shotFlash > 0.01 || this.smoothCharge > 0.04;
    const updateScaleBatch = (
      inst: THREE.InstancedMesh,
      seeds: ScaleSeed[],
      baseCol: THREE.Color,
      hotCol: THREE.Color,
      strideStep: number
    ) => {
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        if (strideStep > 1 && i % strideStep !== 0) {
          this.dummyObj.scale.set(0, 0, 0);
          this.dummyObj.updateMatrix();
          inst.setMatrixAt(i, this.dummyObj.matrix);
          continue;
        }
        const o3 = s.stationIdx * 3;
        const px = this.spinePos[o3];
        const py = this.spinePos[o3 + 1];
        const pz = this.spinePos[o3 + 2];
        const tx = this.spineTan[o3];
        const ty = this.spineTan[o3 + 1];
        const tz = this.spineTan[o3 + 2];
        const ox = this.spineOut[o3];
        const oy = this.spineOut[o3 + 1];
        const oz = this.spineOut[o3 + 2];
        const bx = this.spineBi[o3];
        const by = this.spineBi[o3 + 1];
        const bz = this.spineBi[o3 + 2];

        const cs = Math.cos(s.ringAngle);
        const sn = Math.sin(s.ringAngle);
        const rSurface = this.baseTubeR[s.stationIdx] * 0.96;

        // Surface normal around tube cross-section
        const sx = ox * cs + bx * sn;
        const sy = oy * cs + by * sn;
        const sz = oz * cs + bz * sn;

        // Right tangent around cross-section orthogonal to surface normal & spine tangent
        const rx = -ox * sn + bx * cs;
        const ry = -oy * sn + by * cs;
        const rz = -oz * sn + bz * cs;

        this.tmpVecA.set(rx, ry, rz).normalize();
        this.tmpVecB.set(sx, sy, sz).normalize();
        this.tmpVecC.set(tx, ty, tz).normalize();

        this.tmpMat4.makeBasis(this.tmpVecA, this.tmpVecB, this.tmpVecC);
        this.dummyObj.position.set(px + sx * rSurface, py + sy * rSurface, pz + sz * rSurface);
        this.dummyObj.quaternion.setFromRotationMatrix(this.tmpMat4);
        this.dummyObj.scale.set(s.scaleWid, s.scaleThick, s.scaleLen);
        this.dummyObj.updateMatrix();
        inst.setMatrixAt(i, this.dummyObj.matrix);

        if (energyActive || this.lastEnergyColorActive) {
          // Traveling tail (1.0) -> head (0.0) golden energy pulse on Equip Wake-Up + Shot Flash
          const distWave = Math.abs(s.u - wakeWavePos);
          const wavePulse = (1 - smoothstep(0.0, 0.18, distWave)) * wakeWaveStrength;
          const flashPulse = shotFlash * (0.65 + 0.35 * Math.sin(s.u * 12.0 - t * 22.0));
          const mixAmt = clamp01(wavePulse * 0.95 + flashPulse * 0.85 + this.smoothCharge * 0.38);
          this.tmpCol.copy(baseCol).lerp(hotCol, mixAmt);
          inst.setColorAt(i, this.tmpCol);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if ((energyActive || this.lastEnergyColorActive) && inst.instanceColor) {
        inst.instanceColor.needsUpdate = true;
      }
    };

    // Keep full lush scales on balanced/high/ultra; halve density gracefully on performance mode
    const scaleStep = isLow ? 2 : 1;
    updateScaleBatch(this.ivoryScalesInst, this.ivorySeeds, this.ivoryBaseCol, this.ivoryEnergyCol, scaleStep);
    updateScaleBatch(this.goldCrestInst, this.goldSeeds, this.goldBaseCol, this.goldEnergyCol, scaleStep);
    this.lastEnergyColorActive = energyActive;

    // -------------------------------------------------------------------------
    // 5. ARTICULATED HEAD, JAW, EYES & FORKED TONGUE ANIMATION (A, B, D, E)
    // -------------------------------------------------------------------------
    // Anchor head smoothly at spine station 0 with organic look-around & rear-up angles
    const targetYaw =
      idleHeadSway +
      curiosityEnv * this.curiosityTargetYaw +
      wakeLift * Math.sin(t * 2.2) * 0.16;
    const targetPitch =
      -0.08 +
      idleBreath * 0.09 +
      curiosityEnv * this.curiosityTargetPitch +
      wakeLift * 0.36 -
      this.smoothCharge * 0.16 -
      shotRecoil * 0.22;
    const targetRoll = idleHeadSway * 0.38 + curiosityEnv * this.curiosityTargetYaw * 0.42;

    this.smoothHeadYaw += (targetYaw - this.smoothHeadYaw) * dampSlow;
    this.smoothHeadPitch += (targetPitch - this.smoothHeadPitch) * dampMed;
    this.smoothHeadRoll += (targetRoll - this.smoothHeadRoll) * dampSlow;

    // Build orthonormal head basis from spine station 0: right=bi, up=out, forward=tan
    this.tmpVecA.set(this.spineBi[0], this.spineBi[1], this.spineBi[2]).normalize();
    this.tmpVecB.set(this.spineOut[0], this.spineOut[1], this.spineOut[2]).normalize();
    this.tmpVecC.set(this.spineTan[0], this.spineTan[1], this.spineTan[2]).normalize();
    this.tmpMat4.makeBasis(this.tmpVecA, this.tmpVecB, this.tmpVecC);

    this.headGroup.position.set(this.spinePos[0], this.spinePos[1], this.spinePos[2]);
    this.headGroup.quaternion.setFromRotationMatrix(this.tmpMat4);
    this.headGroup.rotateY(this.smoothHeadYaw);
    this.headGroup.rotateX(-this.smoothHeadPitch);
    this.headGroup.rotateZ(this.smoothHeadRoll);

    // Jaw opening: subtle idle breath -> curiosity slight part -> Equip Wake-Up roar -> Shot snap
    let tongueExt = 0;
    let tongueFlutter = 0;
    if (this.tongueTimer > 0) {
      const tp = 1 - this.tongueTimer / this.tongueDuration; // 0 -> 1
      tongueExt = smoothstep(0.0, 0.22, tp) * (1 - smoothstep(0.68, 1.0, tp));
      // Crisp realistic double-flick vertical oscillation
      tongueFlutter = Math.sin(tp * Math.PI * 5.0) * 0.32 * tongueExt;
    }

    const targetJaw =
      0.055 +
      idleBreath * 0.03 +
      curiosityEnv * 0.2 +
      tongueExt * 0.16 +
      wakeJaw * 0.56 +
      shotJaw * 0.42 +
      this.smoothCharge * 0.14;
    this.smoothJawOpen += (targetJaw - this.smoothJawOpen) * dampFast;
    this.jawPivot.rotation.x = Math.min(0.68, Math.max(0.03, this.smoothJawOpen));

    // Forked tongue visibility & flick extension
    if (tongueExt > 0.02) {
      this.tongueGroup.visible = true;
      this.tongueGroup.scale.set(0.75 + tongueExt * 0.25, 0.8 + tongueExt * 0.2, tongueExt);
      this.tongueGroup.rotation.x = tongueFlutter;
      this.tongueGroup.position.z = 0.0068 + tongueExt * 0.0042;
    } else {
      this.tongueGroup.visible = false;
      this.tongueGroup.scale.set(0.01, 0.01, 0.01);
    }

    // -------------------------------------------------------------------------
    // 6. GOLDEN EYE PULSE, SCALE EMISSIVE SURGE, AURA SHADER & PARTICLES
    // -------------------------------------------------------------------------
    const eyePulse = 1.48 + 0.42 * (0.5 + 0.5 * Math.sin(t * 2.45));
    this.eyeMat.emissiveIntensity =
      eyePulse + curiosityEnv * 0.45 + wakeLift * 1.45 + shotFlash * 1.75 + this.smoothCharge * 0.95;

    const scaleGlow =
      0.04 + wakeWaveStrength * 0.42 + shotFlash * 0.55 + this.smoothCharge * 0.24;
    this.ivoryScaleMat.emissiveIntensity = scaleGlow;
    this.bodyMat.emissiveIntensity = 0.09 + scaleGlow * 0.9;
    this.goldMetalMat.emissiveIntensity = 0.2 + scaleGlow * 1.1;

    // Update GLSL golden silk energy aura shader uniforms
    this.auraMesh.visible = !isLow || wakeWaveStrength > 0.05 || shotFlash > 0.05;
    this.auraMat.uniforms.uTime.value = this.animTime;
    this.auraMat.uniforms.uCharge.value = this.smoothCharge;
    // Cylinder UV vUv.y runs 0 (butt/tail) -> 1 (tip/head), so map wakeWavePos (1 tail -> 0 head) to 1 - wakeWavePos
    this.auraMat.uniforms.uWavePos.value = 1 - wakeWavePos;
    this.auraMat.uniforms.uWaveStrength.value = wakeWaveStrength;
    this.auraMat.uniforms.uShotFlash.value = shotFlash;

    // Update subtle floating golden energy particles around coils
    const activeParticles = isLow ? 10 : PARTICLE_COUNT;
    const pSpd = 0.65 + this.smoothCharge * 1.2 + wakeLift * 1.1 + shotFlash * 1.6;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      if (i >= activeParticles) {
        this.particlePositions[i * 3 + 1] = -99;
        continue;
      }
      const bx = this.particleSeeds[i * 4];
      const ba = this.particleSeeds[i * 4 + 1];
      const br = this.particleSeeds[i * 4 + 2];
      const rate = this.particleSeeds[i * 4 + 3];

      const drift = (this.animTime * 0.18 * rate + i * 0.19) % 1.0;
      const ang = ba + this.animTime * pSpd * rate * (i % 2 === 0 ? 1 : -0.8);
      const rad = br + Math.sin(this.animTime * 2.1 * rate + i) * 0.0028 + (wakeLift + shotFlash) * 0.004;
      const x = bx + (drift - 0.5) * 0.09;

      this.particlePositions[i * 3] = x;
      this.particlePositions[i * 3 + 1] = Math.sin(ang) * rad;
      this.particlePositions[i * 3 + 2] = Math.cos(ang) * rad;
    }
    this.energyParticles.geometry.attributes.position.needsUpdate = true;
    this.particleMat.opacity = Math.min(
      0.96,
      (isLow ? 0.45 : 0.68) + this.smoothCharge * 0.2 + wakeLift * 0.22 + shotFlash * 0.26
    );
  }
}

import * as THREE from 'three';
import { getCueDef } from '../catalog/CuesCatalog';
import type { CueDefinition, QualityPreset } from '../core/types';
import { createRuneRingMaterial } from './FlipbookVfx';
import {
  createGlitchChromaticSheathMaterial,
  createGlitchRibbonMaterial,
} from './GlitchCueShaders';
import {
  getGoldenEmperorShaftRadiusAt,
  GoldenEmperorSerpentRig,
} from './GoldenEmperorSerpent';
import {
  createCrownEmblemTexture,
  createCueInlayTexture,
  createCueShaftTexture,
  createCueWrapTexture,
  createGlitchCoreTexture,
  createGoldenEmperorCrownTexture,
  createGoldenEmperorShaftTexture,
  getSharedVfxNoiseTexture,
} from './ProceduralTextures';

/* ============================================================================
 * GPU-ANIMATED FRESNEL + FBM FLOWING AURA SHEATH SHADER (CRAFT.md HDR-TUNED)
 * ============================================================================ */
const AURA_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const AURA_FRAG = /* glsl */ `
uniform sampler2D tNoise;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uTime;
uniform float uSpeed;
uniform float uIntensity;
uniform float uCharge;
uniform float uDarkCore;
uniform float uRainbow;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;

void main() {
  // Soft fade at tip & butt ends so the aura never cuts off sharply
  float endFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
  // Crisp Fresnel edge rim so handcrafted cue inlays stay 100% readable through center
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 1.95);

  float flow = uTime * uSpeed * (1.0 + uCharge * 1.45);
  float n1 = texture2D(tNoise, vec2(vUv.x * 2.0 + flow * 0.18, vUv.y * 3.8 - flow)).r;
  float n2 = texture2D(tNoise, vec2(vUv.x * 3.2 - flow * 0.24, vUv.y * 2.2 - flow * 0.65)).g;
  float wisps = smoothstep(0.32, 0.82, n1 * 0.6 + n2 * 0.55);

  float pulse = 0.86 + 0.14 * sin(uTime * 3.4 - vUv.y * 8.0);
  float energy = (fresnel * 0.88 + wisps * 0.34) * wisps * endFade * pulse * uIntensity * (1.0 + uCharge * 1.35);
  if (energy < 0.008) discard;

  vec3 col = mix(uColorA, uColorB, clamp(n1 * 0.75 + uCharge * 0.35, 0.0, 1.0));
  if (uRainbow > 0.5) {
    float ph = vUv.y * 5.2 - uTime * 2.4 + n1 * 2.0;
    vec3 prism = vec3(
      1.35 + 1.1 * sin(ph),
      1.35 + 1.1 * sin(ph + 2.094),
      1.35 + 1.1 * sin(ph + 4.188)
    );
    col = mix(col, prism, 0.65);
  }
  float cover = uDarkCore > 0.5 ? clamp(endFade * (1.0 - fresnel) * 0.32 * wisps, 0.0, 0.42) : 0.0;
  gl_FragColor = vec4(col * energy, cover);
}
`;

export interface CueRuntimeAnimState {
  auraMats: THREE.ShaderMaterial[];
  runeMats: THREE.ShaderMaterial[];
  orbiters: Array<{
    obj: THREE.Object3D;
    axis: 'x' | 'y' | 'z';
    speed: number;
    bobAmp?: number;
    bobFreq?: number;
    baseY?: number;
    baseX?: number;
    phase?: number;
  }>;
  shaftBolts: Array<{
    line: THREE.Line;
    positions: Float32Array;
    startX: number;
    endX: number;
    radius: number;
    angleOffset: number;
    timer: number;
    regen: number;
  }>;
  motes?: {
    points: THREE.Points;
    positions: Float32Array;
    seeds: Float32Array;
    count: number;
    inward: boolean;
    speed: number;
    baseOpacity: number;
    mat: THREE.PointsMaterial;
  };
  chargeGlowMeshes: Array<{
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
    baseEmissive: number;
    boostEmissive: number;
  }>;
  transmissionMats?: Array<{
    mat: THREE.MeshPhysicalMaterial;
    baseTransmission: number;
    baseOpacity: number;
  }>;
  glitchShards?: {
    mesh: THREE.InstancedMesh;
    count: number;
    /** Stride 8 floats per shard: baseX, baseAngle, baseRadius, sx, sy, sz, phase, glitchRate */
    seeds: Float32Array;
    dummy: THREE.Object3D;
    mat: THREE.MeshBasicMaterial;
  };
  serpentRig?: GoldenEmperorSerpentRig;
}

function getShaftStyle(def: CueDefinition) {
  switch (def.id) {
    case 'cyberstrike':
      return { style: 'carbon' as const, base: '#1E2530', rough: 0.22, metal: 0.28 };
    case 'frostbite':
      return { style: 'ice' as const, base: '#CBE7F8', rough: 0.14, metal: 0.12 };
    case 'diamond_phantom':
      return { style: 'crystal' as const, base: '#E4EEF9', rough: 0.07, metal: 0.22 };
    case 'dragons_wrath':
      return { style: 'obsidian' as const, base: '#211C1D', rough: 0.24, metal: 0.56 };
    case 'soul_reaper':
      return { style: 'obsidian' as const, base: '#1A2422', rough: 0.24, metal: 0.54 };
    case 'voidwalker':
      return { style: 'celestial' as const, base: '#241D38', rough: 0.18, metal: 0.34 };
    case 'solaris_sovereign':
      return { style: 'solar' as const, base: '#DFBE86', rough: 0.14, metal: 0.18 };
    case 'emerald_serpent':
      return { style: 'obsidian' as const, base: '#0E2D22', rough: 0.16, metal: 0.32 };
    case 'stormbringer':
      return { style: 'storm' as const, base: '#152238', rough: 0.2, metal: 0.44 };
    case 'sakura_katana':
      return { style: 'maple' as const, base: '#F5DBE3', rough: 0.14, metal: 0.1 };
    case 'abyssal_leviathan':
      return { style: 'ice' as const, base: '#0B3544', rough: 0.14, metal: 0.36 };
    case 'chronos_celestial':
      return { style: 'celestial' as const, base: '#161E40', rough: 0.14, metal: 0.32 };
    case 'eclipse_singularity':
      return { style: 'eclipse' as const, base: '#0B0910', rough: 0.18, metal: 0.48 };
    case 'astral_hypernova':
      return { style: 'crystal' as const, base: '#F4F7FC', rough: 0.06, metal: 0.26 };
    default:
      return { style: 'maple' as const, base: '#E8CFA8', rough: 0.18, metal: 0.04 };
  }
}

function getWrapStyle(def: CueDefinition): {
  kind: 'linen' | 'leather' | 'knurl' | 'silk';
  base: string;
  fleck: string;
} {
  switch (def.id) {
    case 'cyberstrike':
    case 'stormbringer':
      return { kind: 'knurl', base: '#151B24', fleck: def.accentColor };
    case 'diamond_phantom':
      return { kind: 'knurl', base: '#2B3544', fleck: '#E2E8F0' };
    case 'chronos_celestial':
    case 'voidwalker':
    case 'eclipse_singularity':
      return { kind: 'silk', base: '#110E1A', fleck: def.accentColor };
    case 'sakura_katana':
      return { kind: 'silk', base: '#2A0F1D', fleck: '#F9A8D4' };
    case 'astral_hypernova':
      return { kind: 'silk', base: '#E2E8F0', fleck: '#FDE047' };
    case 'emerald_serpent':
      return { kind: 'leather', base: '#092017', fleck: '#34D399' };
    case 'abyssal_leviathan':
      return { kind: 'leather', base: '#061B24', fleck: '#22D3EE' };
    case 'solaris_sovereign':
    case 'phoenix':
      return { kind: 'leather', base: '#2A140E', fleck: def.accentColor };
    case 'frostbite':
      return { kind: 'leather', base: '#1C3144', fleck: '#BAE6FD' };
    case 'dragons_wrath':
    case 'soul_reaper':
      return { kind: 'leather', base: '#141618', fleck: def.accentColor };
    default:
      return { kind: 'linen', base: '#1A1613', fleck: '#D8B572' };
  }
}

function getInlayMotif(
  def: CueDefinition
): 'classic' | 'cyber' | 'flame' | 'frost' | 'solar' | 'storm' | 'celestial' | 'eclipse' {
  switch (def.effectStyle) {
    case 'cyber':
      return 'cyber';
    case 'flame':
    case 'phoenix':
      return 'flame';
    case 'frost':
    case 'diamond':
    case 'abyss':
      return 'frost';
    case 'solar':
    case 'venom':
      return 'solar';
    case 'storm':
      return 'storm';
    case 'celestial':
    case 'void':
    case 'sakura':
    case 'nova':
      return 'celestial';
    case 'eclipse':
      return 'eclipse';
    default:
      return 'classic';
  }
}

/**
 * Deterministic hash helper for zero-allocation stepped glitch fragment snaps.
 */
function glitchHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Builds the bespoke multi-layer GLITCH MONARCH crystal-prism cue:
 * 1. Solid opaque obsidian-indigo inner core shaft (always visible & legible over any felt)
 * 2. Two separate transparent MeshPhysicalMaterial crystal outer shells with controlled transmission
 * 3. Custom GLSL emissive chromatic distortion & quantized glitch scanline prism sheath
 * 4. Helical glowing cyan-magenta holographic ribbon + twin tilted orbiting prism halo rings
 * 5. 34 instanced floating digital glitch fragments (1 draw call, stepped glitch animation)
 * 6. Faceted octagonal crystal butt housing with dual glowing 3-point Crown emblems & reactor cap
 */
function buildGlitchMonarchCue(
  root: THREE.Group,
  anim: CueRuntimeAnimState
): THREE.Group {
  const totalLength = 1.46;

  const addSeg = (
    startDist: number,
    endDist: number,
    rTip: number,
    rButt: number,
    mat: THREE.Material,
    radialSegs = 20,
    opts?: {
      castShadow?: boolean;
      renderOrder?: number;
      openEnded?: boolean;
      name?: string;
      layerTag?: string;
    }
  ): THREE.Mesh => {
    const len = endDist - startDist;
    const geo = new THREE.CylinderGeometry(
      rTip,
      rButt,
      len,
      radialSegs,
      1,
      Boolean(opts?.openEnded)
    );
    geo.rotateZ(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.x = -(startDist + len * 0.5);
    mesh.castShadow = opts?.castShadow ?? false;
    if (opts?.renderOrder !== undefined) mesh.renderOrder = opts.renderOrder;
    if (opts?.name) mesh.name = opts.name;
    if (opts?.layerTag) mesh.userData.glitchLayer = opts.layerTag;
    root.add(mesh);
    return mesh;
  };

  const addRing = (
    xDist: number,
    radius: number,
    tube: number,
    mat: THREE.Material,
    segs = 24,
    renderOrder = 2
  ): THREE.Mesh => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, segs), mat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = -xDist;
    ring.renderOrder = renderOrder;
    root.add(ring);
    return ring;
  };

  // =========================================================================
  // LAYER 1: SOLID INNER CORE SHAFT (Opaque, High-Contrast — Always Visible!)
  // =========================================================================
  const coreTex = createGlitchCoreTexture();
  const solidCoreMat = new THREE.MeshPhysicalMaterial({
    map: coreTex.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: coreTex.emissiveMap,
    emissiveIntensity: 0.84,
    roughness: 0.24,
    metalness: 0.44,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
  });
  anim.chargeGlowMeshes.push({
    mat: solidCoreMat,
    baseEmissive: 0.84,
    boostEmissive: 1.65,
  });

  // Deeper obsidian structural wrap waist so the silhouette keeps crisp mid-lower contrast
  const solidGripCoreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x090717),
    map: coreTex.map,
    emissive: new THREE.Color(0x7c3aed),
    emissiveMap: coreTex.emissiveMap,
    emissiveIntensity: 0.52,
    roughness: 0.34,
    metalness: 0.52,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
  });
  anim.chargeGlowMeshes.push({
    mat: solidGripCoreMat,
    baseEmissive: 0.52,
    boostEmissive: 1.25,
  });

  // Luminous electric-cyan strike tip, frosted pearl ferrule & twin collar rings
  const cyanTipMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x7cfbff),
    emissive: new THREE.Color(0x00e5ff),
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.08,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });
  anim.chargeGlowMeshes.push({ mat: cyanTipMat, baseEmissive: 1.35, boostEmissive: 2.5 });

  const frostedFerruleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xe6fbff),
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.58,
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  anim.chargeGlowMeshes.push({ mat: frostedFerruleMat, baseEmissive: 0.58, boostEmissive: 1.2 });

  const obsidianCollarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x0b0a1b),
    roughness: 0.24,
    metalness: 0.82,
  });

  const brightCollarRingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xf0fdff),
    emissive: new THREE.Color(0x22d3ee),
    emissiveIntensity: 1.15,
    roughness: 0.08,
    metalness: 0.45,
    clearcoat: 1.0,
  });
  anim.chargeGlowMeshes.push({ mat: brightCollarRingMat, baseEmissive: 1.15, boostEmissive: 2.2 });

  // Domed cyan tip (0..0.009)
  const tipDomeGeo = new THREE.SphereGeometry(0.0063, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  tipDomeGeo.rotateZ(-Math.PI / 2);
  const tipDome = new THREE.Mesh(tipDomeGeo, cyanTipMat);
  tipDome.position.x = -0.0042;
  tipDome.name = 'GlitchTipDome';
  root.add(tipDome);
  addSeg(0.0038, 0.0095, 0.0062, 0.0064, cyanTipMat, 18, { castShadow: true, layerTag: 'solidCore' });
  // Frosted pearl-cyan ferrule band (0.0095..0.021)
  addSeg(0.0095, 0.021, 0.0064, 0.0066, frostedFerruleMat, 20, { castShadow: true, layerTag: 'solidCore' });
  // Dark recessed neck ring + twin glowing collar bands (0.021..0.039)
  addSeg(0.021, 0.0285, 0.00645, 0.0066, obsidianCollarMat, 20, { castShadow: true, layerTag: 'solidCore' });
  addRing(0.0295, 0.0069, 0.00075, brightCollarRingMat, 22, 2);
  addRing(0.0365, 0.00705, 0.0007, brightCollarRingMat, 22, 2);

  // Continuous solid tapered inner core shaft -> forearm -> dark grip -> octagonal butt core
  addSeg(0.0285, 0.722, 0.0058, 0.0095, solidCoreMat, 20, {
    castShadow: true,
    name: 'GlitchSolidCoreShaft',
    layerTag: 'solidCore',
  });
  addSeg(0.722, 0.985, 0.0097, 0.0114, solidCoreMat, 16, {
    castShadow: true,
    name: 'GlitchSolidCoreForearm',
    layerTag: 'solidCore',
  });
  addSeg(0.985, 1.265, 0.0115, 0.0128, solidGripCoreMat, 16, {
    castShadow: true,
    name: 'GlitchSolidCoreGrip',
    layerTag: 'solidCore',
  });
  addSeg(1.265, 1.426, 0.0132, 0.0141, solidCoreMat, 8, {
    castShadow: true,
    name: 'GlitchSolidCoreButt',
    layerTag: 'solidCore',
  });

  // =========================================================================
  // LAYER 2: SEPARATE TRANSPARENT MeshPhysicalMaterial CRYSTAL SHELLS
  //          (Controlled transmission + iridescence over solid core)
  // =========================================================================
  const crystalOuterShellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xdcf6ff),
    transparent: true,
    opacity: 0.56,
    transmission: 0.52,
    ior: 1.48,
    thickness: 0.016,
    attenuationColor: new THREE.Color(0x5b21b6),
    attenuationDistance: 0.078,
    roughness: 0.055,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.9,
    iridescenceIOR: 1.38,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 480,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const crystalPrismAccentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xf0d5ff),
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.14,
    transparent: true,
    opacity: 0.36,
    transmission: 0.36,
    ior: 1.54,
    thickness: 0.011,
    attenuationColor: new THREE.Color(0x06b6d4),
    attenuationDistance: 0.06,
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 1.0,
    iridescenceIOR: 1.46,
    iridescenceThicknessMinimum: 240,
    iridescenceThicknessMaximum: 560,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  anim.transmissionMats = [
    { mat: crystalOuterShellMat, baseTransmission: 0.52, baseOpacity: 0.56 },
    { mat: crystalPrismAccentMat, baseTransmission: 0.36, baseOpacity: 0.36 },
  ];
  anim.chargeGlowMeshes.push({
    mat: crystalPrismAccentMat,
    baseEmissive: 0.14,
    boostEmissive: 0.42,
  });

  // Outer transparent crystal sleeve wrapping upper shaft, mid-forearm, and faceted octagonal butt
  addSeg(0.028, 0.722, 0.0072, 0.0111, crystalOuterShellMat, 16, {
    renderOrder: 2,
    name: 'GlitchCrystalShellShaft',
    layerTag: 'crystalOuterShell',
  });
  addSeg(0.722, 0.985, 0.0114, 0.0133, crystalOuterShellMat, 12, {
    renderOrder: 2,
    name: 'GlitchCrystalShellForearm',
    layerTag: 'crystalOuterShell',
  });
  addSeg(1.265, 1.430, 0.0155, 0.0165, crystalOuterShellMat, 8, {
    renderOrder: 2,
    name: 'GlitchCrystalShellButt',
    layerTag: 'crystalOuterShell',
  });

  // Second separate translucent prism layer: tip collar shroud, faceted grip casing & joint bevels
  addSeg(0.022, 0.056, 0.0076, 0.0079, crystalPrismAccentMat, 12, {
    renderOrder: 3,
    name: 'GlitchPrismCollarShroud',
    layerTag: 'crystalPrismAccent',
  });
  addSeg(0.985, 1.265, 0.0135, 0.0150, crystalPrismAccentMat, 10, {
    renderOrder: 3,
    name: 'GlitchPrismGripSleeve',
    layerTag: 'crystalPrismAccent',
  });
  addSeg(0.714, 0.734, 0.0124, 0.0128, crystalPrismAccentMat, 8, {
    renderOrder: 3,
    layerTag: 'crystalPrismAccent',
  });
  addSeg(1.258, 1.274, 0.0158, 0.0163, crystalPrismAccentMat, 8, {
    renderOrder: 3,
    layerTag: 'crystalPrismAccent',
  });

  // =========================================================================
  // LAYER 3: EMISSIVE CHROMATIC DISTORTION & GLITCH SCANLINE GLSL SHEATH
  // =========================================================================
  const chromaticSheathMat = createGlitchChromaticSheathMaterial({
    intensity: 0.62,
    chromaStrength: 1.0,
  });
  addSeg(0.036, 1.428, 0.0078, 0.0174, chromaticSheathMat, 20, {
    openEnded: true,
    renderOrder: 4,
    name: 'GlitchChromaticSheath',
    layerTag: 'chromaticShader',
  });
  anim.auraMats.push(chromaticSheathMat);

  // =========================================================================
  // LAYER 4: SPIRAL HOLOGRAPHIC RIBBON + TWIN TILTED ORBITING HALO RINGS
  // =========================================================================
  const spiralPts: THREE.Vector3[] = [];
  const spiralTurns = 3.65;
  const spiralSteps = 76;
  for (let i = 0; i <= spiralSteps; i++) {
    const t = i / spiralSteps; // 0 near tip -> 1 near butt
    const dist = 0.11 + t * 1.27;
    const angle = t * spiralTurns * Math.PI * 2;
    const radius = 0.0082 + t * 0.0094;
    spiralPts.push(new THREE.Vector3(-dist, Math.sin(angle) * radius, Math.cos(angle) * radius));
  }
  const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
  const spiralRibbonMat = createGlitchRibbonMaterial({ intensity: 0.9, isHalo: false });
  const spiralRibbon = new THREE.Mesh(
    new THREE.TubeGeometry(spiralCurve, 96, 0.0012, 6, false),
    spiralRibbonMat
  );
  spiralRibbon.name = 'GlitchSpiralRibbon';
  spiralRibbon.renderOrder = 5;
  spiralRibbon.userData.isAuraVfx = true;
  root.add(spiralRibbon);
  anim.auraMats.push(spiralRibbonMat);

  // Primary tilted orbiting faceted holographic halo ring around mid-lower joint (x = -0.82m)
  const primaryHaloPivot = new THREE.Group();
  primaryHaloPivot.position.x = -0.82;
  primaryHaloPivot.rotation.set(0.0, 0.24, 0.44);
  primaryHaloPivot.name = 'GlitchOrbitHaloPrimary';
  root.add(primaryHaloPivot);

  const primaryHaloMat = createGlitchRibbonMaterial({ intensity: 1.05, isHalo: true });
  const haloBandGeo = new THREE.CylinderGeometry(0.0195, 0.0195, 0.0072, 28, 1, true);
  haloBandGeo.rotateZ(-Math.PI / 2);
  const haloBand = new THREE.Mesh(haloBandGeo, primaryHaloMat);
  haloBand.renderOrder = 5;
  haloBand.userData.isAuraVfx = true;
  primaryHaloPivot.add(haloBand);
  anim.auraMats.push(primaryHaloMat);

  const haloCrystalRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.0194, 0.00095, 8, 28),
    crystalPrismAccentMat
  );
  haloCrystalRim.rotation.y = Math.PI / 2;
  haloCrystalRim.renderOrder = 4;
  primaryHaloPivot.add(haloCrystalRim);
  anim.orbiters.push({ obj: haloBand, axis: 'x', speed: 1.55 });
  anim.orbiters.push({ obj: haloCrystalRim, axis: 'x', speed: -1.1 });

  // Secondary upper shaft micro-halo ring (x = -0.44m)
  const upperHaloPivot = new THREE.Group();
  upperHaloPivot.position.x = -0.44;
  upperHaloPivot.rotation.set(0.0, -0.22, -0.36);
  upperHaloPivot.name = 'GlitchOrbitHaloSecondary';
  root.add(upperHaloPivot);

  const upperHaloMat = createGlitchRibbonMaterial({ intensity: 0.85, isHalo: true });
  const upperBandGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.0044, 24, 1, true);
  upperBandGeo.rotateZ(-Math.PI / 2);
  const upperBand = new THREE.Mesh(upperBandGeo, upperHaloMat);
  upperBand.renderOrder = 5;
  upperBand.userData.isAuraVfx = true;
  upperHaloPivot.add(upperBand);
  anim.auraMats.push(upperHaloMat);
  anim.orbiters.push({ obj: upperBand, axis: 'x', speed: -1.85 });

  // =========================================================================
  // LAYER 5: 34 ANIMATED FLOATING GLITCH FRAGMENTS (Single Instanced Draw Call)
  // =========================================================================
  const shardCount = 34;
  const shardGeo = new THREE.BoxGeometry(1, 1, 1);
  const shardMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  shardMesh.name = 'GlitchFragmentsInstanced';
  shardMesh.frustumCulled = false;
  shardMesh.renderOrder = 6;
  shardMesh.userData.isAuraVfx = true;
  shardMesh.userData.glitchLayer = 'glitchFragments';

  const shardPalette = [
    new THREE.Color(0x00f5ff), // Electric Cyan
    new THREE.Color(0x38bdf8), // Neon Sky Blue
    new THREE.Color(0xf038ff), // Vibrant Magenta
    new THREE.Color(0xa855f7), // Ultraviolet
    new THREE.Color(0x9efaff), // Ice Glitch Highlight
  ];

  // Deterministic placement clustered along shaft, tip collar, primary halo, and faceted butt
  const seeds = new Float32Array(shardCount * 8);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < shardCount; i++) {
    let dist: number;
    if (i < 5) {
      // Near luminous cyan tip & ferrule collar
      dist = 0.045 + i * 0.024;
    } else if (i < 13) {
      // Clustered dynamically around primary orbiting halo ring
      dist = 0.74 + ((i - 5) / 7) * 0.17;
    } else if (i < 19) {
      // Around faceted crystal Crown butt housing
      dist = 1.27 + ((i - 13) / 5) * 0.15;
    } else {
      // Distributed gracefully along the shaft & wrap
      const u = (i - 19 + 0.5) / (shardCount - 19);
      dist = 0.16 + u * 1.08;
    }

    const baseX = -dist;
    const baseAngle = i * 2.399963; // Golden angle spread around shaft
    const shaftR = 0.0075 + (dist / totalLength) * 0.0096;
    const radialOffset = 0.0032 + (i % 4) * 0.0014;
    const baseRadius = shaftR + radialOffset;

    // Rectangular pixel-slice shard dimensions (mix of slim bars & crisp glitch pixels)
    const sx = i % 3 === 0 ? 0.018 + (i % 4) * 0.004 : 0.007 + (i % 3) * 0.0035;
    const sy = 0.0016 + (i % 3) * 0.0011;
    const sz = 0.0009 + (i % 2) * 0.0007;
    const phase = i * 1.73 + 0.4;
    const glitchRate = 6.5 + (i % 5) * 1.4;

    const o = i * 8;
    seeds[o] = baseX;
    seeds[o + 1] = baseAngle;
    seeds[o + 2] = baseRadius;
    seeds[o + 3] = sx;
    seeds[o + 4] = sy;
    seeds[o + 5] = sz;
    seeds[o + 6] = phase;
    seeds[o + 7] = glitchRate;

    dummy.position.set(baseX, Math.sin(baseAngle) * baseRadius, Math.cos(baseAngle) * baseRadius);
    dummy.rotation.set(baseAngle, 0, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    shardMesh.setMatrixAt(i, dummy.matrix);
    shardMesh.setColorAt(i, shardPalette[i % shardPalette.length]);
  }
  shardMesh.instanceMatrix.needsUpdate = true;
  if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
  root.add(shardMesh);

  anim.glitchShards = {
    mesh: shardMesh,
    count: shardCount,
    seeds,
    dummy,
    mat: shardMat,
  };

  // =========================================================================
  // LAYER 6: DUAL GLOWING 3-POINT CROWN EMBLEMS & RECESSED REACTOR BUMPER
  // =========================================================================
  const crownTex = createCrownEmblemTexture();
  const crownMat = new THREE.MeshBasicMaterial({
    map: crownTex,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const crownBackingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x090717),
    roughness: 0.2,
    metalness: 0.6,
  });

  // Front (+Z) and Back (-Z) luminous Crown emblems nestled right beneath the octagonal crystal butt shell
  const crownX = -1.348;
  const crownFaceZ = 0.0144;

  // Front Crown (+Z)
  const frontBacking = new THREE.Mesh(new THREE.PlaneGeometry(0.0135, 0.021), crownBackingMat);
  frontBacking.position.set(crownX, 0, crownFaceZ - 0.0005);
  frontBacking.rotation.z = -Math.PI / 2;
  root.add(frontBacking);

  const crownFront = new THREE.Mesh(new THREE.PlaneGeometry(0.0155, 0.0205), crownMat);
  crownFront.position.set(crownX, 0, crownFaceZ);
  crownFront.rotation.z = -Math.PI / 2;
  crownFront.renderOrder = 4;
  crownFront.name = 'GlitchCrownEmblemFront';
  root.add(crownFront);

  // Back Crown (-Z), upright toward tip (+X) & facing outward (-Z)
  const backBacking = new THREE.Mesh(new THREE.PlaneGeometry(0.0135, 0.021), crownBackingMat);
  backBacking.position.set(crownX, 0, -(crownFaceZ - 0.0005));
  backBacking.rotation.set(Math.PI, 0, -Math.PI / 2);
  root.add(backBacking);

  const crownBack = new THREE.Mesh(new THREE.PlaneGeometry(0.0155, 0.0205), crownMat);
  crownBack.position.set(crownX, 0, -crownFaceZ);
  crownBack.rotation.set(Math.PI, 0, -Math.PI / 2);
  crownBack.renderOrder = 4;
  crownBack.name = 'GlitchCrownEmblemBack';
  root.add(crownBack);

  // Recessed glowing cyan-violet circular reactor bumper at butt base (1.426..1.460)
  addSeg(1.426, 1.441, 0.0156, 0.0148, obsidianCollarMat, 20, { castShadow: true });
  addRing(1.441, 0.0143, 0.0011, cyanTipMat, 24, 3);
  addSeg(1.441, totalLength, 0.0140, 0.0118, obsidianCollarMat, 20, { castShadow: true });

  const reactorLensMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xc4b5fd),
    emissive: new THREE.Color(0x8b5cf6),
    emissiveIntensity: 1.25,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
  });
  anim.chargeGlowMeshes.push({ mat: reactorLensMat, baseEmissive: 1.25, boostEmissive: 2.5 });

  const reactorLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0086, 0.0086, 0.003, 20),
    reactorLensMat
  );
  reactorLens.rotation.z = -Math.PI / 2;
  reactorLens.position.x = -totalLength - 0.0005;
  root.add(reactorLens);
  addRing(totalLength - 0.001, 0.0094, 0.00085, brightCollarRingMat, 22, 3);

  return root;
}

/**
 * Builds the bespoke GOLDEN EMPEROR – SERPENT CUE:
 * - Polished obsidian-black metallic shaft inlaid with imperial gold diamond filigree
 * - Ivory dome tip, pearl ferrule, twin brushed 24K gold collar bands
 * - Sculpted Gothic-gold imperial butt housing with 4-way & end-cap glowing Crown medallions
 * - Separate living 3D articulated GoldenEmperorSerpentRig coiled seamlessly around the cue
 */
function buildGoldenEmperorCue(
  root: THREE.Group,
  anim: CueRuntimeAnimState
): THREE.Group {
  const totalLength = 1.46;

  const addSeg = (
    startDist: number,
    endDist: number,
    rTip: number,
    rButt: number,
    mat: THREE.Material,
    radialSegs = 24,
    name?: string
  ): THREE.Mesh => {
    const len = endDist - startDist;
    const geo = new THREE.CylinderGeometry(rTip, rButt, len, radialSegs);
    geo.rotateZ(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.x = -(startDist + len * 0.5);
    mesh.castShadow = true;
    if (name) mesh.name = name;
    root.add(mesh);
    return mesh;
  };

  const addRing = (
    xDist: number,
    radius: number,
    tube: number,
    mat: THREE.Material,
    segs = 26
  ): THREE.Mesh => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, segs), mat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = -xDist;
    root.add(ring);
    return ring;
  };

  // 1. Premium PBR Materials (MeshPhysicalMaterial — polished obsidian metal, ivory & 24K gold)
  const ivoryTipMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xf7f2e6),
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.88,
    clearcoatRoughness: 0.1,
  });

  const pearlFerruleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xfaf6ee),
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const obsidianCollarMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x0b0c10),
    roughness: 0.14,
    metalness: 0.82,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const imperialGoldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xf2c24b),
    roughness: 0.15,
    metalness: 0.95,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    emissive: new THREE.Color(0xc48214),
    emissiveIntensity: 0.22,
  });
  anim.chargeGlowMeshes.push({
    mat: imperialGoldMat,
    baseEmissive: 0.22,
    boostEmissive: 0.85,
  });

  const radiantGoldRingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xffe696),
    emissive: new THREE.Color(0xffb82e),
    emissiveIntensity: 1.25,
    roughness: 0.1,
    metalness: 0.82,
    clearcoat: 1.0,
  });
  anim.chargeGlowMeshes.push({
    mat: radiantGoldRingMat,
    baseEmissive: 1.25,
    boostEmissive: 2.35,
  });

  const shaftTex = createGoldenEmperorShaftTexture();
  shaftTex.map.repeat.set(1, 3.2);
  shaftTex.emissiveMap.repeat.set(1, 3.2);

  const blackMetallicShaftMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xffffff),
    map: shaftTex.map,
    emissive: new THREE.Color(0xffc342),
    emissiveMap: shaftTex.emissiveMap,
    emissiveIntensity: 0.42,
    roughness: 0.16,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  anim.chargeGlowMeshes.push({
    mat: blackMetallicShaftMat,
    baseEmissive: 0.42,
    boostEmissive: 1.15,
  });

  // 2. Tip, Pearl Ferrule & Twin Gold Collar Rings (0..0.046m)
  const tipDomeGeo = new THREE.SphereGeometry(0.0063, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  tipDomeGeo.rotateZ(-Math.PI / 2);
  const tipDome = new THREE.Mesh(tipDomeGeo, ivoryTipMat);
  tipDome.position.x = -0.0042;
  tipDome.name = 'EmperorTipDome';
  root.add(tipDome);
  addSeg(0.0038, 0.009, 0.0062, 0.00635, ivoryTipMat, 18);
  addSeg(0.009, 0.024, 0.00635, 0.00655, pearlFerruleMat, 20);
  addRing(0.0245, 0.00665, 0.00075, imperialGoldMat, 22);
  addSeg(0.025, 0.036, 0.00655, 0.0067, obsidianCollarMat, 20);
  addRing(0.0365, 0.00685, 0.0009, radiantGoldRingMat, 22);
  addSeg(0.037, 0.044, 0.0067, 0.00675, obsidianCollarMat, 20);
  addRing(0.044, 0.0069, 0.00075, imperialGoldMat, 22);

  // 3. Continuous Polished Black Metallic Shaft with Gold Diamond Filigree (0.044..1.318m)
  addSeg(
    0.044,
    0.725,
    getGoldenEmperorShaftRadiusAt(0.044),
    getGoldenEmperorShaftRadiusAt(0.725),
    blackMetallicShaftMat,
    24,
    'EmperorShaftUpper'
  );
  addRing(0.725, getGoldenEmperorShaftRadiusAt(0.725) + 0.00045, 0.00085, imperialGoldMat, 24);
  addSeg(
    0.725,
    1.318,
    getGoldenEmperorShaftRadiusAt(0.725),
    getGoldenEmperorShaftRadiusAt(1.318),
    blackMetallicShaftMat,
    24,
    'EmperorShaftLower'
  );

  // 4. Imperial Butt Housing, Gold Spear Trim, 4-Way Emperor Crowns & Glowing Butt Cap (1.318..1.460m)
  addRing(1.318, getGoldenEmperorShaftRadiusAt(1.318) + 0.0006, 0.001, imperialGoldMat, 26);
  addSeg(
    1.318,
    1.425,
    getGoldenEmperorShaftRadiusAt(1.318),
    getGoldenEmperorShaftRadiusAt(1.425),
    obsidianCollarMat,
    24,
    'EmperorButtSleeve'
  );

  // 4 sculpted Gothic gold pointed arch ribs framing the Crown bays (matching BUTT DETAIL!)
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const spear = new THREE.Mesh(new THREE.ConeGeometry(0.0024, 0.104, 4), imperialGoldMat);
    spear.rotation.z = -Math.PI / 2;
    spear.position.set(-1.372, Math.sin(a) * 0.0156, Math.cos(a) * 0.0156);
    root.add(spear);
  }

  // Glowing 3-point Emperor Crown emblems on all 4 cardinal sides (+Z, -Z, +Y, -Y)
  const crownTex = createGoldenEmperorCrownTexture();
  const crownEmblemMat = new THREE.MeshBasicMaterial({
    map: crownTex,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const crownX = -1.374;
  const crownFaceR = 0.0159;
  const cardinalSpecs: Array<{
    name: string;
    pos: [number, number, number];
    rot: [number, number, number];
  }> = [
    { name: 'EmperorCrownFront', pos: [crownX, 0, crownFaceR], rot: [0, 0, -Math.PI / 2] },
    { name: 'EmperorCrownBack', pos: [crownX, 0, -crownFaceR], rot: [Math.PI, 0, -Math.PI / 2] },
    {
      name: 'EmperorCrownTop',
      pos: [crownX, crownFaceR, 0],
      rot: [-Math.PI / 2, 0, -Math.PI / 2],
    },
    {
      name: 'EmperorCrownBottom',
      pos: [crownX, -crownFaceR, 0],
      rot: [Math.PI / 2, 0, -Math.PI / 2],
    },
  ];
  for (const cs of cardinalSpecs) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.0148, 0.019), crownEmblemMat);
    plate.position.set(...cs.pos);
    plate.rotation.set(...cs.rot);
    plate.renderOrder = 3;
    plate.name = cs.name;
    root.add(plate);
  }

  // Stepped gold butt cap + twin glowing golden halo rings + glowing Crown end-cap medallion
  addRing(1.425, 0.0161, 0.0012, imperialGoldMat, 26);
  addSeg(1.425, 1.448, 0.0158, 0.0154, imperialGoldMat, 24, 'EmperorButtCap');
  addRing(1.434, 0.016, 0.001, radiantGoldRingMat, 26);
  addRing(1.446, 0.0157, 0.001, radiantGoldRingMat, 26);
  addSeg(1.448, totalLength, 0.0148, 0.0132, obsidianCollarMat, 24);

  const endCapMedallion = new THREE.Mesh(new THREE.CircleGeometry(0.0112, 24), crownEmblemMat);
  endCapMedallion.rotation.y = -Math.PI / 2;
  endCapMedallion.position.x = -totalLength - 0.0008;
  endCapMedallion.renderOrder = 3;
  endCapMedallion.name = 'EmperorButtEndCrown';
  root.add(endCapMedallion);

  // 5. ATTACH SEPARATE LIVING 3D ARTICULATED GOLDEN SERPENT RIG
  const serpentRig = new GoldenEmperorSerpentRig();
  root.add(serpentRig.group);
  anim.serpentRig = serpentRig;

  return root;
}

/**
 * Builds museum-grade, multi-part 3D billiard cue sticks with clearcoat lacquer textures,
 * domed layered tips, precision ring joints, bespoke sculpted silhouettes, and live VFX aura rigs.
 *
 * Coordinate convention: cue runs along local -X (tip at x = 0, butt end at x = -1.46m).
 */
export function buildCueStick3D(cueId: string): THREE.Group {
  const def = getCueDef(cueId);
  const root = new THREE.Group();
  root.name = `Cue_${def.id}`;

  const anim: CueRuntimeAnimState = {
    auraMats: [],
    runeMats: [],
    orbiters: [],
    shaftBolts: [],
    chargeGlowMeshes: [],
  };
  root.userData.cueAnim = anim;
  root.userData.cueId = def.id;
  root.userData.cueRarity = def.rarity;
  root.userData.cueEffect = def.effectStyle;

  if (def.id === 'glitch_monarch') {
    return buildGlitchMonarchCue(root, anim);
  }
  if (def.id === 'golden_emperor') {
    return buildGoldenEmperorCue(root, anim);
  }

  const totalLength = 1.46; // Official 57.5-inch tournament cue

  const addSegment = (
    startDist: number,
    endDist: number,
    rTip: number,
    rButt: number,
    mat: THREE.Material,
    radialSegs = 24
  ): THREE.Mesh => {
    const len = endDist - startDist;
    const geo = new THREE.CylinderGeometry(rTip, rButt, len, radialSegs);
    geo.rotateZ(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.x = -(startDist + len * 0.5);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };

  const addTrimRing = (
    xDist: number,
    radius: number,
    tube: number,
    mat: THREE.Material,
    segs = 24
  ): THREE.Mesh => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, segs), mat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = -xDist;
    root.add(ring);
    return ring;
  };

  // =========================================================================
  // PREMIUM PBR MATERIALS (CLEARCOAT LACQUER + PROCEDURAL CRAFT TEXTURES)
  // =========================================================================
  const tipLeatherMat = new THREE.MeshStandardMaterial({
    color: def.id === 'eclipse_singularity' ? 0x3b1b2b : 0x264673, // Chalked Kamui blue-gray leather
    roughness: 0.86,
    metalness: 0.0,
  });

  const tipPadMat = new THREE.MeshStandardMaterial({
    color:
      def.id === 'golden_monarch' || def.id === 'solaris_sovereign'
        ? 0xb91c1c
        : def.id === 'eclipse_singularity'
          ? 0xf43f5e
          : 0x111318,
    roughness: 0.45,
    metalness: 0.1,
  });

  const ferruleMat = new THREE.MeshPhysicalMaterial({
    color:
      def.id === 'cyberstrike' || def.id === 'dragons_wrath' || def.id === 'eclipse_singularity'
        ? 0x161920
        : def.id === 'stormbringer'
          ? 0x26354d
          : def.id === 'diamond_phantom'
            ? 0xeef6ff
            : 0xf6f1e7,
    roughness: def.id === 'diamond_phantom' ? 0.08 : 0.18,
    metalness: def.id === 'stormbringer' ? 0.45 : 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  const shaftSpec = getShaftStyle(def);
  const shaftTex = createCueShaftTexture(shaftSpec.style, shaftSpec.base, def.accentColor);
  const shaftMat = new THREE.MeshPhysicalMaterial({
    map: shaftTex,
    roughness: shaftSpec.rough,
    metalness: shaftSpec.metal,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });

  const inlay = createCueInlayTexture(
    def.primaryColor,
    def.secondaryColor,
    def.accentColor,
    getInlayMotif(def)
  );
  const isGlowingInlay = Boolean(inlay.emissiveMap);
  const buttMat = new THREE.MeshPhysicalMaterial({
    map: inlay.map,
    emissive: isGlowingInlay ? new THREE.Color(def.accentColor) : new THREE.Color(0x000000),
    ...(inlay.emissiveMap ? { emissiveMap: inlay.emissiveMap } : {}),
    emissiveIntensity:
      def.rarity === 'Secret' || def.rarity === 'Mythic'
        ? 0.9
        : def.rarity === 'Legend' || def.rarity === 'Extraordinary'
          ? 0.78
          : isGlowingInlay
            ? 0.55
            : 0,
    roughness: 0.14,
    metalness: def.id === 'dragons_wrath' || def.id === 'soul_reaper' || def.id === 'stormbringer' ? 0.52 : 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  if (isGlowingInlay) {
    anim.chargeGlowMeshes.push({
      mat: buttMat,
      baseEmissive: buttMat.emissiveIntensity,
      boostEmissive: buttMat.emissiveIntensity + 0.95,
    });
  }

  const wrapSpec = getWrapStyle(def);
  const wrapTex = createCueWrapTexture(wrapSpec.kind, wrapSpec.base, wrapSpec.fleck);
  const gripMat = new THREE.MeshStandardMaterial({
    map: wrapTex,
    roughness: wrapSpec.kind === 'knurl' ? 0.42 : 0.76,
    metalness: wrapSpec.kind === 'knurl' ? 0.55 : 0.12,
  });

  const highTierGlow =
    def.rarity === 'Secret' ||
    def.rarity === 'Mythic' ||
    def.rarity === 'Legend' ||
    def.rarity === 'Extraordinary' ||
    def.rarity === 'Elite' ||
    def.id === 'cyberstrike' ||
    def.id === 'phoenix';

  const accentMetalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(def.accentColor),
    roughness: 0.16,
    metalness: 0.9,
    clearcoat: 0.65,
    clearcoatRoughness: 0.1,
    emissive: highTierGlow ? new THREE.Color(def.accentColor) : new THREE.Color(0x000000),
    emissiveIntensity:
      def.rarity === 'Secret'
        ? 1.05
        : def.rarity === 'Mythic' || def.rarity === 'Legend' || def.rarity === 'Extraordinary'
          ? 0.72
          : highTierGlow
            ? 0.42
            : 0,
  });
  if (highTierGlow) {
    anim.chargeGlowMeshes.push({
      mat: accentMetalMat,
      baseEmissive: accentMetalMat.emissiveIntensity,
      boostEmissive: accentMetalMat.emissiveIntensity + 0.9,
    });
  }

  const chromeTrimMat = new THREE.MeshStandardMaterial({
    color: def.id === 'golden_monarch' || def.id === 'solaris_sovereign' || def.id === 'chronos_celestial' ? 0xf2d38b : 0xdbe5f0,
    roughness: 0.14,
    metalness: 0.94,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1c2028,
    roughness: 0.24,
    metalness: 0.88,
  });

  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0x101114,
    roughness: 0.88,
    metalness: 0.04,
  });

  // =========================================================================
  // 1. CHAMPIONSHIP MULTI-PART CUE ANATOMY (Tip -> Butt Medallion)
  // =========================================================================
  // Rounded chalked leather tip dome (0..0.0085)
  const tipDomeGeo = new THREE.SphereGeometry(0.0062, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  tipDomeGeo.rotateZ(-Math.PI / 2);
  const tipDome = new THREE.Mesh(tipDomeGeo, tipLeatherMat);
  tipDome.position.x = -0.0042;
  root.add(tipDome);
  addSegment(0.0038, 0.0085, 0.0061, 0.0063, tipLeatherMat, 18);
  // Thin layered leather fiber pad (0.0085..0.011)
  addSegment(0.0085, 0.011, 0.0063, 0.00635, tipPadMat, 18);
  // Precision ferrule (0.011..0.034)
  addSegment(0.011, 0.034, 0.00635, 0.00655, ferruleMat, 20);
  // Pro-taper clearcoat shaft (0.034..0.715)
  addSegment(0.034, 0.715, 0.00655, 0.0108, shaftMat, 24);

  // Joint collar (0.715..0.768) — Eclipse Singularity & Astral Hypernova use HOLLOW SPLIT-JOINT CAGES!
  if (def.id === 'eclipse_singularity' || def.id === 'astral_hypernova') {
    const isNova = def.id === 'astral_hypernova';
    const cageMat = isNova ? chromeTrimMat : darkSteelMat;
    addSegment(0.712, 0.726, 0.0112, 0.0124, cageMat, 20);
    addTrimRing(0.725, 0.0125, 0.0012, accentMetalMat);
    addSegment(0.782, 0.798, 0.0128, 0.0122, cageMat, 20);
    addTrimRing(0.783, 0.0129, 0.0012, accentMetalMat);
    const strutCount = isNova ? 4 : 3;
    for (let k = 0; k < strutCount; k++) {
      const a = (k / strutCount) * Math.PI * 2;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.0022, 0.0026), cageMat);
      strut.position.set(-0.754, Math.sin(a) * 0.016, Math.cos(a) * 0.016);
      strut.rotation.x = a;
      root.add(strut);
    }
    addSegment(0.798, 0.985, 0.012, 0.0134, buttMat, 24);
  } else {
    addTrimRing(0.716, 0.011, 0.001, chromeTrimMat);
    addSegment(0.716, 0.764, 0.0112, 0.0116, accentMetalMat, 24);
    addTrimRing(0.732, 0.0117, 0.0009, darkSteelMat);
    addTrimRing(0.748, 0.0118, 0.0009, darkSteelMat);
    addTrimRing(0.764, 0.0117, 0.001, chromeTrimMat);
    // Custom inlaid forearm (0.764..0.985)
    addSegment(0.764, 0.985, 0.0115, 0.0134, buttMat, 24);
  }

  // Twin recessed decorative stitch rings framing the tactile wrap channel (0.985..1.285)
  addTrimRing(0.985, 0.0135, 0.0011, chromeTrimMat);
  addSegment(0.985, 1.285, 0.0133, 0.0148, gripMat, 24);
  addTrimRing(1.285, 0.0149, 0.0011, chromeTrimMat);

  // Carved butt sleeve (1.285..1.422)
  addSegment(1.285, 1.422, 0.0149, 0.016, buttMat, 24);
  // Machined butt cap + decorative ring + contoured bumper + end medallion (1.422..1.46)
  addTrimRing(1.422, 0.0161, 0.0011, chromeTrimMat);
  addSegment(1.422, 1.447, 0.016, 0.0161, accentMetalMat, 24);
  addSegment(1.447, totalLength, 0.0146, 0.0128, bumperMat, 20);
  const buttMedallion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0085, 0.003, 18),
    chromeTrimMat
  );
  buttMedallion.rotation.z = -Math.PI / 2;
  buttMedallion.position.x = -totalLength - 0.001;
  root.add(buttMedallion);

  // =========================================================================
  // 2. HELPER: ATTACH FLOWING GLSL AURA SHEATH & ORBITING MICRO-MOTES
  // =========================================================================
  const attachAuraSheath = (opts: {
    startDist: number;
    endDist: number;
    rStart: number;
    rEnd: number;
    colorA: [number, number, number];
    colorB: [number, number, number];
    speed: number;
    intensity: number;
    darkCore?: boolean;
    rainbow?: boolean;
  }) => {
    const len = opts.endDist - opts.startDist;
    const geo = new THREE.CylinderGeometry(opts.rStart, opts.rEnd, len, 20, 1, true);
    geo.rotateZ(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: AURA_VERT,
      fragmentShader: AURA_FRAG,
      uniforms: {
        tNoise: { value: getSharedVfxNoiseTexture() },
        uColorA: { value: new THREE.Vector3(...opts.colorA) },
        uColorB: { value: new THREE.Vector3(...opts.colorB) },
        uTime: { value: 0 },
        uSpeed: { value: opts.speed },
        uIntensity: { value: opts.intensity },
        uCharge: { value: 0 },
        uDarkCore: { value: opts.darkCore ? 1 : 0 },
        uRainbow: { value: opts.rainbow ? 1 : 0 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.x = -(opts.startDist + len * 0.5);
    mesh.renderOrder = 4;
    mesh.userData.isAuraVfx = true;
    root.add(mesh);
    anim.auraMats.push(mat);
  };

  const attachOrbitingMotes = (opts: {
    count: number;
    colorHex: number;
    size: number;
    inward?: boolean;
    speed?: number;
    opacity?: number;
  }) => {
    const positions = new Float32Array(opts.count * 3);
    const seeds = new Float32Array(opts.count * 4);
    for (let i = 0; i < opts.count; i++) {
      // Deterministic distribution along shaft & forearm
      const t = (i + 0.5) / opts.count;
      const angle = i * 2.39996; // Golden angle
      const radius = 0.017 + (i % 5) * 0.0045;
      const spanX = -0.14 - t * 1.18;
      seeds[i * 4] = spanX;
      seeds[i * 4 + 1] = angle;
      seeds[i * 4 + 2] = radius;
      seeds[i * 4 + 3] = 0.7 + (i % 4) * 0.28;

      positions[i * 3] = spanX;
      positions[i * 3 + 1] = Math.sin(angle) * radius;
      positions[i * 3 + 2] = Math.cos(angle) * radius;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: opts.colorHex,
      size: opts.size,
      transparent: true,
      opacity: opts.opacity ?? 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 6;
    points.userData.isAuraVfx = true;
    root.add(points);

    anim.motes = {
      points,
      positions,
      seeds,
      count: opts.count,
      inward: Boolean(opts.inward),
      speed: opts.speed ?? 1.4,
      baseOpacity: opts.opacity ?? 0.72,
      mat,
    };
  };

  // =========================================================================
  // 3. BESPOKE 3D SCULPTURE & SIGNATURE VFX AURAS FOR ALL 12 CUES
  // =========================================================================
  if (def.id === 'golden_monarch') {
    for (const cx of [0.705, 0.775, 0.972, 1.298, 1.41]) {
      addTrimRing(cx, 0.0114 + (cx - 0.7) * 0.0064, 0.0013, accentMetalMat);
    }
    // 4 sculpted 24k brushed gold billiard spears inlaid flush on forearm
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.0026, 0.15, 4), accentMetalMat);
      spear.rotation.z = -Math.PI / 2;
      spear.position.set(-0.88, Math.sin(a) * 0.0124, Math.cos(a) * 0.0124);
      root.add(spear);
    }
  } else if (def.id === 'cyberstrike') {
    const hexCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0138, 0.0138, 0.056, 6),
      darkSteelMat
    );
    hexCollar.rotation.z = -Math.PI / 2;
    hexCollar.position.x = -0.74;
    root.add(hexCollar);

    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.0022, 0.0022), accentMetalMat);
      strip.position.set(-0.875, Math.sin(a) * 0.0132, Math.cos(a) * 0.0132);
      root.add(strip);
    }
    for (let r = 0; r < 8; r++) {
      addTrimRing(1.01 + r * 0.034, 0.0144, 0.0009, darkSteelMat, 20);
    }
  } else if (def.id === 'frostbite') {
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xc2ebff,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.42,
    });
    for (const cx of [0.74, 0.975, 1.292]) {
      const crystal = new THREE.Mesh(new THREE.CylinderGeometry(0.0146, 0.0146, 0.024, 6), crystalMat);
      crystal.rotation.z = -Math.PI / 2;
      crystal.position.x = -cx;
      root.add(crystal);
    }
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.0036, 0.042, 4), crystalMat);
      const a = (i / 4) * Math.PI * 2;
      shard.rotation.z = Math.PI / 2;
      shard.position.set(-0.86, Math.sin(a) * 0.0136, Math.cos(a) * 0.0136);
      root.add(shard);
    }
    attachAuraSheath({
      startDist: 0.22,
      endDist: 1.02,
      rStart: 0.0108,
      rEnd: 0.0172,
      colorA: [0.45, 1.15, 1.8],
      colorB: [1.1, 1.7, 2.2],
      speed: 0.55,
      intensity: 0.42,
    });
    attachOrbitingMotes({ count: 14, colorHex: 0xbae6fd, size: 0.012, speed: 0.75, opacity: 0.55 });
  } else if (def.id === 'phoenix') {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.0028, 0.0085), accentMetalMat);
      wing.position.set(-0.79, Math.sin(a) * 0.0148, Math.cos(a) * 0.0148);
      wing.rotation.x = a;
      root.add(wing);
    }
    for (const cx of [0.98, 1.28, 1.36]) {
      addTrimRing(cx, 0.0154, 0.0015, accentMetalMat, 20);
    }
    attachAuraSheath({
      startDist: 0.25,
      endDist: 1.05,
      rStart: 0.011,
      rEnd: 0.0175,
      colorA: [1.9, 0.72, 0.16],
      colorB: [2.4, 1.35, 0.35],
      speed: 1.05,
      intensity: 0.46,
    });
    attachOrbitingMotes({ count: 16, colorHex: 0xfb923c, size: 0.013, speed: 1.2, opacity: 0.65 });
  } else if (def.id === 'dragons_wrath') {
    for (let i = 0; i < 6; i++) {
      const scaleRing = addTrimRing(0.775 + i * 0.032, 0.0126 + i * 0.0003, 0.0018, accentMetalMat, 8);
      scaleRing.rotation.x = i * 0.45;
    }
    for (let k = 0; k < 4; k++) {
      const angle = (k / 4) * Math.PI * 2;
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.004, 0.004), accentMetalMat);
      ridge.position.set(-1.35, Math.sin(angle) * 0.0168, Math.cos(angle) * 0.0168);
      root.add(ridge);
    }
    attachAuraSheath({
      startDist: 0.16,
      endDist: 1.36,
      rStart: 0.0105,
      rEnd: 0.0195,
      colorA: [1.95, 0.35, 0.12],
      colorB: [2.5, 1.05, 0.25],
      speed: 1.25,
      intensity: 0.58,
    });
    attachOrbitingMotes({ count: 20, colorHex: 0xf97316, size: 0.014, speed: 1.5, opacity: 0.72 });
  } else if (def.id === 'soul_reaper') {
    for (let k = 0; k < 2; k++) {
      const sign = k === 0 ? 1 : -1;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.0125, 0.0026), darkSteelMat);
      fin.position.set(-0.78, sign * 0.0148, 0);
      fin.rotation.z = sign * 0.14;
      root.add(fin);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.0022, 0.003), accentMetalMat);
      edge.position.set(-0.78, sign * 0.0205, 0);
      edge.rotation.z = sign * 0.14;
      root.add(edge);
    }
    for (const cx of [0.73, 0.84, 1.32, 1.4]) {
      addTrimRing(cx, 0.0135 + (cx > 1 ? 0.0025 : 0), 0.0014, accentMetalMat, 20);
    }
    attachAuraSheath({
      startDist: 0.16,
      endDist: 1.34,
      rStart: 0.0108,
      rEnd: 0.0192,
      colorA: [0.18, 1.45, 0.95],
      colorB: [0.75, 2.2, 1.55],
      speed: 0.9,
      intensity: 0.56,
    });
    attachOrbitingMotes({ count: 20, colorHex: 0x34d399, size: 0.014, speed: 1.05, opacity: 0.7 });
  } else if (def.id === 'solaris_sovereign') {
    // EXTRAORDINARY: Orbiting twin sunforged solar corona rings + gilded sunburst crests + sunstone pommel
    const coronaGroup = new THREE.Group();
    coronaGroup.position.x = -0.742;
    root.add(coronaGroup);

    const coronaA = new THREE.Mesh(new THREE.TorusGeometry(0.0205, 0.0017, 10, 28), accentMetalMat);
    coronaA.rotation.set(0.35, Math.PI / 2, 0);
    coronaGroup.add(coronaA);
    anim.orbiters.push({ obj: coronaA, axis: 'x', speed: 1.65 });

    const coronaB = new THREE.Mesh(new THREE.TorusGeometry(0.0172, 0.0013, 10, 24), chromeTrimMat);
    coronaB.rotation.set(-0.42, Math.PI / 2, 0.25);
    coronaGroup.add(coronaB);
    anim.orbiters.push({ obj: coronaB, axis: 'z', speed: -1.25 });

    // Sculpted gilded sunburst wing-crests on forearm
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.0034, 0.095, 4), accentMetalMat);
      ray.rotation.z = -Math.PI / 2;
      ray.position.set(-0.85, Math.sin(a) * 0.0142, Math.cos(a) * 0.0142);
      root.add(ray);
    }

    // Incandescent sunstone jewel set into butt cap
    const sunGemMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff1c2,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      roughness: 0.05,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    const sunGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.009, 0), sunGemMat);
    sunGem.position.x = -totalLength - 0.005;
    root.add(sunGem);
    anim.orbiters.push({ obj: sunGem, axis: 'x', speed: 1.8 });
    anim.chargeGlowMeshes.push({ mat: sunGemMat, baseEmissive: 1.35, boostEmissive: 2.6 });

    attachAuraSheath({
      startDist: 0.09,
      endDist: 1.4,
      rStart: 0.0102,
      rEnd: 0.0205,
      colorA: [2.35, 1.35, 0.35],
      colorB: [2.75, 1.95, 0.85],
      speed: 1.35,
      intensity: 0.72,
    });
    attachOrbitingMotes({ count: 28, colorHex: 0xfde047, size: 0.016, speed: 1.6, opacity: 0.8 });
  } else if (def.id === 'stormbringer') {
    // LEGEND: Twin Tesla conductor coils + LIVE crackling branching lightning arcs along the shaft!
    const coilPositions = [0.68, 0.74, 0.8, 0.96, 1.31];
    for (const cx of coilPositions) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.014 + (cx > 1 ? 0.0028 : 0), 0.0022, 8, 18),
        darkSteelMat
      );
      coil.rotation.y = Math.PI / 2;
      coil.position.x = -cx;
      root.add(coil);
      addTrimRing(cx, 0.0155 + (cx > 1 ? 0.0028 : 0), 0.001, accentMetalMat, 20);
    }

    // Twin elevated Tesla electrode prongs bridging the joint
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.0028, 0.0028), chromeTrimMat);
      prong.position.set(-0.74, Math.sin(a) * 0.0175, Math.cos(a) * 0.0175);
      root.add(prong);
    }

    // 3 LIVE procedural lightning arc filaments snapping continuously along shaft & coils
    const boltSegments = 14;
    for (let b = 0; b < 3; b++) {
      const positions = new Float32Array((boltSegments + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: b === 0 ? 0xe0f2fe : 0x38bdf8,
        transparent: true,
        opacity: b === 0 ? 0.95 : 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.renderOrder = 7;
      line.userData.isAuraVfx = true;
      root.add(line);
      anim.shaftBolts.push({
        line,
        positions,
        startX: b === 2 ? -0.96 : -0.18 - b * 0.14,
        endX: b === 2 ? -1.36 : -0.82 - b * 0.08,
        radius: 0.0145 + b * 0.0032,
        angleOffset: (b / 3) * Math.PI * 2,
        timer: b * 0.025,
        regen: 0.055 + b * 0.018,
      });
    }

    attachAuraSheath({
      startDist: 0.08,
      endDist: 1.42,
      rStart: 0.0102,
      rEnd: 0.0205,
      colorA: [0.35, 1.35, 2.65],
      colorB: [1.65, 2.25, 2.95],
      speed: 2.1,
      intensity: 0.72,
    });
    attachOrbitingMotes({ count: 28, colorHex: 0x93c5fd, size: 0.015, speed: 2.2, opacity: 0.82 });
  } else if (def.id === 'voidwalker') {
    for (let i = 0; i < 3; i++) {
      const halo = addTrimRing(0.725 + i * 0.024, 0.0175 + i * 0.0022, 0.0014, accentMetalMat, 26);
      halo.rotation.x = i * 0.4;
      anim.orbiters.push({ obj: halo, axis: 'x', speed: (i + 1) * 1.15 * (i % 2 === 0 ? 1 : -1) });
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.0032, 0), accentMetalMat);
      gem.position.set(-1.35, Math.sin(a) * 0.0165, Math.cos(a) * 0.0165);
      root.add(gem);
    }
    attachAuraSheath({
      startDist: 0.1,
      endDist: 1.4,
      rStart: 0.0104,
      rEnd: 0.0202,
      colorA: [1.05, 0.45, 2.35],
      colorB: [1.85, 1.15, 2.75],
      speed: 1.15,
      intensity: 0.68,
    });
    attachOrbitingMotes({ count: 26, colorHex: 0xc4b5fd, size: 0.015, speed: 1.35, opacity: 0.78 });
  } else if (def.id === 'diamond_phantom') {
    const prismMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f7ff,
      roughness: 0.04,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.22,
    });
    const prismSection = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.0136, 0.2, 8), prismMat);
    prismSection.rotation.z = -Math.PI / 2;
    prismSection.position.x = -0.87;
    root.add(prismSection);

    const buttPrism = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0165, 0.13, 8), prismMat);
    buttPrism.rotation.z = -Math.PI / 2;
    buttPrism.position.x = -1.35;
    root.add(buttPrism);

    const crownGroup = new THREE.Group();
    crownGroup.position.x = -0.74;
    root.add(crownGroup);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.0036, 0), accentMetalMat);
      diamond.position.set(0, Math.sin(a) * 0.0152, Math.cos(a) * 0.0152);
      crownGroup.add(diamond);
    }
    anim.orbiters.push({ obj: crownGroup, axis: 'x', speed: 0.95 });

    attachAuraSheath({
      startDist: 0.12,
      endDist: 1.4,
      rStart: 0.0102,
      rEnd: 0.02,
      colorA: [1.45, 1.85, 2.35],
      colorB: [2.15, 2.2, 2.45],
      speed: 0.9,
      intensity: 0.56,
    });
    attachOrbitingMotes({ count: 24, colorHex: 0xf8fafc, size: 0.015, speed: 1.15, opacity: 0.78 });
  } else if (def.id === 'chronos_celestial') {
    // MYTHIC: 3 counter-rotating brushed rose-gold Armillary Astrolabe rings + floating Rune Halo + Hourglass gem!
    const astrolabe = new THREE.Group();
    astrolabe.position.x = -0.74;
    root.add(astrolabe);

    const ringSpecs = [
      { r: 0.0185, tube: 0.0013, mat: accentMetalMat, axis: 'x' as const, speed: 1.4, tilt: 0.25 },
      { r: 0.0218, tube: 0.0011, mat: chromeTrimMat, axis: 'y' as const, speed: -1.1, tilt: -0.45 },
      { r: 0.0245, tube: 0.001, mat: accentMetalMat, axis: 'z' as const, speed: 0.85, tilt: 0.55 },
    ];
    for (const rs of ringSpecs) {
      const rMesh = new THREE.Mesh(new THREE.TorusGeometry(rs.r, rs.tube, 8, 30), rs.mat);
      rMesh.rotation.set(rs.tilt, Math.PI / 2, rs.tilt * 0.5);
      astrolabe.add(rMesh);
      anim.orbiters.push({ obj: rMesh, axis: rs.axis, speed: rs.speed });
    }

    // Floating holographic celestial rune circle around the joint!
    const runeMat = createRuneRingMaterial({
      color: [1.2, 0.85, 2.4],
      hot: [2.6, 2.15, 1.35],
      style: 1,
    });
    const runeDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.088), runeMat);
    runeDisc.rotation.y = Math.PI / 2;
    runeDisc.position.x = -0.74;
    runeDisc.renderOrder = 7;
    runeDisc.userData.isAuraVfx = true;
    root.add(runeDisc);
    anim.runeMats.push(runeMat);
    anim.orbiters.push({ obj: runeDisc, axis: 'x', speed: 0.7 });

    // Suspended golden hourglass twin-crystal pommel at butt end
    const chronoGemMat = new THREE.MeshPhysicalMaterial({
      color: 0xfef3c7,
      emissive: 0x818cf8,
      emissiveIntensity: 1.25,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.0095, 0), chronoGemMat);
    gem.position.x = -totalLength - 0.008;
    root.add(gem);
    anim.orbiters.push({ obj: gem, axis: 'x', speed: -1.6 });
    anim.chargeGlowMeshes.push({ mat: chronoGemMat, baseEmissive: 1.25, boostEmissive: 2.5 });

    attachAuraSheath({
      startDist: 0.08,
      endDist: 1.42,
      rStart: 0.0104,
      rEnd: 0.0212,
      colorA: [0.95, 0.8, 2.35],
      colorB: [2.45, 1.95, 1.05],
      speed: 1.0,
      intensity: 0.72,
    });
    attachOrbitingMotes({ count: 32, colorHex: 0xfde68a, size: 0.016, speed: 1.25, opacity: 0.84 });
  } else if (def.id === 'eclipse_singularity') {
    // SECRET: Hovering pitch-black Event-Horizon Singularity Core inside the split-open joint,
    // encircled by a tilted glowing crimson-violet Accretion Disk + 6 orbiting fractured obsidian shards!
    const riftCenterX = -0.754;

    // Pure-black singularity core (CRAFT.md: contrast beats brightness!)
    const voidCoreMat = new THREE.MeshBasicMaterial({ color: 0x020105 });
    const voidCore = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 18, 14), voidCoreMat);
    voidCore.position.x = riftCenterX;
    root.add(voidCore);

    // Glowing crimson-violet accretion halo disc around the black-hole core
    const accretionMat = createRuneRingMaterial({
      color: [2.35, 0.28, 0.65],
      hot: [2.95, 1.35, 1.75],
      style: 2,
    });
    const accretionDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.072), accretionMat);
    accretionDisc.position.x = riftCenterX;
    accretionDisc.rotation.set(0.5, Math.PI / 2 - 0.25, 0.3);
    accretionDisc.renderOrder = 8;
    accretionDisc.userData.isAuraVfx = true;
    root.add(accretionDisc);
    anim.runeMats.push(accretionMat);
    anim.orbiters.push({ obj: accretionDisc, axis: 'x', speed: 2.1 });

    // 6 levitating fractured obsidian shards orbiting the gravitational rift
    const shardPivot = new THREE.Group();
    shardPivot.position.x = riftCenterX;
    root.add(shardPivot);
    const shardMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b0811,
      roughness: 0.14,
      metalness: 0.72,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.65,
      clearcoat: 1.0,
    });
    anim.chargeGlowMeshes.push({ mat: shardMat, baseEmissive: 0.65, boostEmissive: 2.0 });

    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.0038 + (k % 2) * 0.0014, 0), shardMat);
      shard.scale.set(1.9, 0.75, 0.75);
      const r = 0.02 + (k % 3) * 0.0024;
      const bx = ((k % 3) - 1) * 0.016;
      shard.position.set(bx, Math.sin(a) * r, Math.cos(a) * r);
      shardPivot.add(shard);
      anim.orbiters.push({
        obj: shard,
        axis: 'x',
        speed: 2.4,
        bobAmp: 0.003,
        bobFreq: 3.1,
        baseX: bx,
        phase: k * 1.05,
      });
    }
    anim.orbiters.push({ obj: shardPivot, axis: 'x', speed: 1.35 });

    // Secondary crimson gravitational ring near butt sleeve
    const buttRing = addTrimRing(1.36, 0.0195, 0.0013, accentMetalMat, 26);
    buttRing.rotation.x = 0.35;
    anim.orbiters.push({ obj: buttRing, axis: 'x', speed: -1.7 });

    attachAuraSheath({
      startDist: 0.07,
      endDist: 1.43,
      rStart: 0.0108,
      rEnd: 0.022,
      colorA: [2.2, 0.22, 0.58],
      colorB: [1.35, 0.25, 2.25],
      speed: 1.55,
      intensity: 0.85,
      darkCore: true,
    });
    attachOrbitingMotes({
      count: 34,
      colorHex: 0xfb7185,
      size: 0.016,
      inward: true,
      speed: 1.9,
      opacity: 0.88,
    });
  } else if (def.id === 'emerald_serpent') {
    // EXTRAORDINARY: Sculpted 3D helical golden serpent coiling the forearm + twin fang guards + clawed jade orb!
    const helixPts: THREE.Vector3[] = [];
    const turns = 2.6;
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = -0.72 - t * 0.27;
      const a = t * turns * Math.PI * 2;
      const r = 0.0138 + t * 0.0022;
      helixPts.push(new THREE.Vector3(x, Math.sin(a) * r, Math.cos(a) * r));
    }
    const serpentCurve = new THREE.CatmullRomCurve3(helixPts);
    const serpentCoil = new THREE.Mesh(
      new THREE.TubeGeometry(serpentCurve, 44, 0.0023, 8, false),
      accentMetalMat
    );
    root.add(serpentCoil);

    // Twin curved emerald fang guards flanking the joint
    const jadeMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.15,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
    });
    anim.chargeGlowMeshes.push({ mat: jadeMat, baseEmissive: 1.15, boostEmissive: 2.5 });

    for (let k = 0; k < 2; k++) {
      const sign = k === 0 ? 1 : -1;
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.0032, 0.068, 6), jadeMat);
      fang.rotation.z = Math.PI / 2 - sign * 0.14;
      fang.position.set(-0.74, sign * 0.0148, 0);
      root.add(fang);
    }

    // Clawed pommel cradling a glowing jade venom orb
    const jadeOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.0092, 1), jadeMat);
    jadeOrb.position.x = -totalLength - 0.008;
    root.add(jadeOrb);
    anim.orbiters.push({ obj: jadeOrb, axis: 'x', speed: 1.55 });

    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.0022, 0.024, 5), accentMetalMat);
      claw.rotation.z = Math.PI / 2;
      claw.position.set(-totalLength - 0.002, Math.sin(a) * 0.0098, Math.cos(a) * 0.0098);
      root.add(claw);
    }

    attachAuraSheath({
      startDist: 0.1,
      endDist: 1.42,
      rStart: 0.0102,
      rEnd: 0.0206,
      colorA: [0.18, 2.25, 1.15],
      colorB: [1.85, 2.15, 0.45],
      speed: 1.25,
      intensity: 0.68,
    });
    attachOrbitingMotes({ count: 28, colorHex: 0x34d399, size: 0.0155, speed: 1.45, opacity: 0.82 });
  } else if (def.id === 'sakura_katana') {
    // LEGEND: Sculpted brass & obsidian Tsuba sword guard + diamond Tsuka-ito handle bands + sakura blossom halo!
    const tsubaGroup = new THREE.Group();
    tsubaGroup.position.x = -0.74;
    root.add(tsubaGroup);

    // Octagonal obsidian guard plate
    const tsubaPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0235, 0.0235, 0.006, 8),
      darkSteelMat
    );
    tsubaPlate.rotation.z = Math.PI / 2;
    tsubaGroup.add(tsubaPlate);

    // Engraved rose-brass outer Tsuba rim
    const tsubaRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.0238, 0.0018, 8, 24),
      accentMetalMat
    );
    tsubaRim.rotation.y = Math.PI / 2;
    tsubaGroup.add(tsubaRim);

    // Twin sculpted Habaki blade collars forward of the Tsuba
    addTrimRing(0.718, 0.0148, 0.0022, accentMetalMat, 22);
    addTrimRing(0.695, 0.0138, 0.0014, chromeTrimMat, 22);

    // Subtle criss-cross gold Menuki diamond bands along the Tsuka-ito wrap
    for (let i = 0; i < 6; i++) {
      const d = 0.99 + i * 0.052;
      const ring = addTrimRing(d, 0.0161 + i * 0.00018, 0.0011, accentMetalMat, 20);
      ring.rotation.x = i % 2 === 0 ? 0.36 : -0.36;
    }

    // Floating holographic cherry-blossom rune aura behind the Tsuba
    const sakuraHaloMat = createRuneRingMaterial({
      color: [2.45, 0.72, 1.38],
      hot: [2.9, 2.05, 2.25],
      style: 1,
    });
    const sakuraHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.084, 0.084), sakuraHaloMat);
    sakuraHalo.rotation.y = Math.PI / 2;
    sakuraHalo.position.x = -0.742;
    sakuraHalo.renderOrder = 7;
    sakuraHalo.userData.isAuraVfx = true;
    root.add(sakuraHalo);
    anim.runeMats.push(sakuraHaloMat);
    anim.orbiters.push({ obj: sakuraHalo, axis: 'x', speed: -0.95 });

    // Rose-quartz Kashira pommel jewel
    const kashiraMat = new THREE.MeshPhysicalMaterial({
      color: 0xfce7f3,
      emissive: 0xf472b6,
      emissiveIntensity: 1.15,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    const kashira = new THREE.Mesh(new THREE.OctahedronGeometry(0.0085, 0), kashiraMat);
    kashira.position.x = -totalLength - 0.005;
    root.add(kashira);
    anim.orbiters.push({ obj: kashira, axis: 'x', speed: 1.2 });
    anim.chargeGlowMeshes.push({ mat: kashiraMat, baseEmissive: 1.15, boostEmissive: 2.4 });

    attachAuraSheath({
      startDist: 0.08,
      endDist: 1.42,
      rStart: 0.0102,
      rEnd: 0.0205,
      colorA: [2.4, 0.65, 1.35],
      colorB: [2.8, 1.75, 1.95],
      speed: 1.1,
      intensity: 0.72,
    });
    attachOrbitingMotes({ count: 32, colorHex: 0xf9a8d4, size: 0.0165, speed: 1.15, opacity: 0.86 });
  } else if (def.id === 'abyssal_leviathan') {
    // MYTHIC: 3-prong sculpted trident fin blades + glowing aqua coral ribs + caged levitating Abyssal Pearl!
    const aquaMat = new THREE.MeshPhysicalMaterial({
      color: 0xa5f3fc,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.35,
      roughness: 0.06,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    anim.chargeGlowMeshes.push({ mat: aquaMat, baseEmissive: 1.35, boostEmissive: 2.8 });

    // 3 swept bioluminescent trident crest blades around the joint
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.0044, 0.125, 4), accentMetalMat);
      fin.rotation.z = -Math.PI / 2;
      fin.scale.set(1, 1, 0.45);
      fin.position.set(-0.77, Math.sin(a) * 0.0175, Math.cos(a) * 0.0175);
      fin.rotation.x = a;
      root.add(fin);

      const coreRib = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.0022, 0.0022), aquaMat);
      coreRib.position.set(-0.77, Math.sin(a) * 0.0156, Math.cos(a) * 0.0156);
      root.add(coreRib);
    }

    // Bioluminescent tidal ring rotating around forearm
    const tidalRing = addTrimRing(0.84, 0.0195, 0.0014, aquaMat, 26);
    tidalRing.rotation.x = 0.42;
    anim.orbiters.push({ obj: tidalRing, axis: 'x', speed: 1.65 });

    // Floating holographic deep-sea rune halo
    const abyssHaloMat = createRuneRingMaterial({
      color: [0.18, 1.95, 2.55],
      hot: [1.35, 2.75, 2.95],
      style: 0,
    });
    const abyssHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.088), abyssHaloMat);
    abyssHalo.rotation.y = Math.PI / 2;
    abyssHalo.position.x = -0.74;
    abyssHalo.renderOrder = 7;
    abyssHalo.userData.isAuraVfx = true;
    root.add(abyssHalo);
    anim.runeMats.push(abyssHaloMat);
    anim.orbiters.push({ obj: abyssHalo, axis: 'x', speed: 1.05 });

    // Levitating Abyssal Pearl caged inside 3 curved silver trident prongs at butt cap
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 18, 14), aquaMat);
    pearl.position.x = -totalLength - 0.011;
    root.add(pearl);
    anim.orbiters.push({
      obj: pearl,
      axis: 'x',
      speed: -1.4,
      bobAmp: 0.0026,
      bobFreq: 2.8,
      baseX: -totalLength - 0.011,
      phase: 0,
    });

    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.0024, 0.032, 5), chromeTrimMat);
      prong.rotation.z = Math.PI / 2;
      prong.position.set(-totalLength - 0.006, Math.sin(a) * 0.0115, Math.cos(a) * 0.0115);
      root.add(prong);
    }

    attachAuraSheath({
      startDist: 0.08,
      endDist: 1.43,
      rStart: 0.0104,
      rEnd: 0.0215,
      colorA: [0.15, 1.85, 2.5],
      colorB: [0.45, 2.65, 2.2],
      speed: 1.35,
      intensity: 0.78,
    });
    attachOrbitingMotes({ count: 32, colorHex: 0x67e8f9, size: 0.016, speed: 1.45, opacity: 0.85 });
  } else if (def.id === 'astral_hypernova') {
    // SECRET: Pulsing miniature White-Gold Star Core inside split-joint cage + 4 platinum starlight blades
    // + orbiting diamond prism satellites + full Prismatic Rainbow-Gold Fresnel Aura!
    const coreX = -0.754;

    const starCoreMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0xfff3c4,
      emissiveIntensity: 2.1,
      roughness: 0.04,
      metalness: 0.0,
      clearcoat: 1.0,
    });
    const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.0095, 1), starCoreMat);
    starCore.position.x = coreX;
    root.add(starCore);
    anim.orbiters.push({ obj: starCore, axis: 'x', speed: 2.3 });
    anim.chargeGlowMeshes.push({ mat: starCoreMat, baseEmissive: 2.1, boostEmissive: 3.6 });

    // Radiant golden-prismatic supernova halo around the core
    const novaHaloMat = createRuneRingMaterial({
      color: [2.6, 1.95, 0.75],
      hot: [2.95, 2.85, 2.65],
      style: 1,
    });
    const novaHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.092), novaHaloMat);
    novaHalo.position.x = coreX;
    novaHalo.rotation.set(0.38, Math.PI / 2 - 0.18, 0.25);
    novaHalo.renderOrder = 8;
    novaHalo.userData.isAuraVfx = true;
    root.add(novaHalo);
    anim.runeMats.push(novaHaloMat);
    anim.orbiters.push({ obj: novaHalo, axis: 'x', speed: 1.9 });

    // 4 sweeping platinum energy wings flanking the forearm
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.0036, 0.115, 4), chromeTrimMat);
      blade.rotation.z = -Math.PI / 2;
      blade.position.set(-0.855, Math.sin(a) * 0.0165, Math.cos(a) * 0.0165);
      root.add(blade);
    }

    // Twin orbiting prismatic diamond satellites circling the butt sleeve
    const satPivot = new THREE.Group();
    satPivot.position.x = -1.35;
    root.add(satPivot);
    const satMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.45,
      roughness: 0.05,
      metalness: 0.2,
      clearcoat: 1.0,
    });
    anim.chargeGlowMeshes.push({ mat: satMat, baseEmissive: 1.45, boostEmissive: 2.9 });

    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.0044, 0), satMat);
      sat.position.set((k % 2 === 0 ? 1 : -1) * 0.016, Math.sin(a) * 0.023, Math.cos(a) * 0.023);
      satPivot.add(sat);
      anim.orbiters.push({ obj: sat, axis: 'y', speed: 3.1 });
    }
    anim.orbiters.push({ obj: satPivot, axis: 'x', speed: -1.65 });

    // Glowing counter-rotating starlight ring
    const novaRing = addTrimRing(0.754, 0.0225, 0.0012, accentMetalMat, 28);
    novaRing.rotation.x = -0.45;
    anim.orbiters.push({ obj: novaRing, axis: 'x', speed: -2.2 });

    attachAuraSheath({
      startDist: 0.06,
      endDist: 1.44,
      rStart: 0.0108,
      rEnd: 0.0226,
      colorA: [2.5, 2.0, 0.9],
      colorB: [1.3, 2.35, 2.85],
      speed: 1.65,
      intensity: 0.88,
      rainbow: true,
    });
    attachOrbitingMotes({ count: 36, colorHex: 0xfef08a, size: 0.017, speed: 1.75, opacity: 0.9 });
  }

  return root;
}

/**
 * Animates a cue stick's live VFX aura sheaths, rotating astrolabe/corona/void rings,
 * crackling Tesla shaft lightning bolts, orbiting micro-motes, and power-charge emissive surge.
 * Zero per-frame heap allocations!
 */
export function updateCueVisuals(
  cueRoot: THREE.Object3D | null,
  dt: number,
  elapsedTime: number,
  charge01: number,
  quality: QualityPreset
): void {
  if (!cueRoot) return;

  // Locate the inner Cue group (Showroom wraps it inside a centering wrapper)
  let anim = cueRoot.userData.cueAnim as CueRuntimeAnimState | undefined;
  if (!anim && cueRoot.children.length > 0) {
    anim = cueRoot.children[0].userData.cueAnim as CueRuntimeAnimState | undefined;
  }
  if (!anim) return;

  const isLow = quality === 'performance';
  const chargeBoost = 1 + charge01 * 2.4;

  // 1. Flowing GLSL aura sheaths
  for (let i = 0; i < anim.auraMats.length; i++) {
    const m = anim.auraMats[i];
    m.uniforms.uTime.value = elapsedTime;
    m.uniforms.uCharge.value = charge01;
  }

  // 2. Holographic rune circles / eclipse accretion discs
  for (let i = 0; i < anim.runeMats.length; i++) {
    const m = anim.runeMats[i];
    m.uniforms.uTime.value = elapsedTime;
    m.uniforms.uAlpha.value = (isLow ? 0.5 : 0.88) + charge01 * 0.22;
  }

  // 3. Orbiting rings, astrolabes, shards & pommel gems
  for (let i = 0; i < anim.orbiters.length; i++) {
    const o = anim.orbiters[i];
    const delta = dt * o.speed * chargeBoost;
    if (o.axis === 'x') o.obj.rotation.x += delta;
    else if (o.axis === 'y') o.obj.rotation.y += delta;
    else o.obj.rotation.z += delta;

    if (o.bobAmp && o.bobFreq && o.baseX !== undefined) {
      o.obj.position.x = o.baseX + Math.sin(elapsedTime * o.bobFreq + (o.phase ?? 0)) * o.bobAmp;
    }
  }

  // 4. Live Tesla shaft lightning arcs (Stormbringer EX)
  for (let i = 0; i < anim.shaftBolts.length; i++) {
    const b = anim.shaftBolts[i];
    b.line.visible = !isLow || i === 0;
    if (!b.line.visible) continue;

    b.timer -= dt * (1 + charge01 * 1.8);
    if (b.timer <= 0) {
      b.timer = b.regen;
      const ptsCount = b.positions.length / 3;
      const jitterAmp = 0.0055 + charge01 * 0.0085;
      const baseAngle = b.angleOffset + elapsedTime * 1.4;
      for (let k = 0; k < ptsCount; k++) {
        const u = k / (ptsCount - 1);
        const x = b.startX + (b.endX - b.startX) * u;
        const env = Math.sin(u * Math.PI); // Anchored neatly to coils at ends, wild in middle
        const ang = baseAngle + u * 5.2 + (Math.random() - 0.5) * 0.75 * env;
        const rad = b.radius + (Math.random() - 0.35) * jitterAmp * env;
        b.positions[k * 3] = x;
        b.positions[k * 3 + 1] = Math.sin(ang) * rad;
        b.positions[k * 3 + 2] = Math.cos(ang) * rad;
      }
      b.line.geometry.attributes.position.needsUpdate = true;
    }
  }

  // 5. Spiraling aura micro-motes
  if (anim.motes) {
    const m = anim.motes;
    m.points.visible = !isLow;
    if (m.points.visible) {
      const pos = m.positions;
      const seeds = m.seeds;
      const spd = m.speed * (1 + charge01 * 1.8);
      for (let i = 0; i < m.count; i++) {
        const baseX = seeds[i * 4];
        const baseA = seeds[i * 4 + 1];
        const baseR = seeds[i * 4 + 2];
        const rate = seeds[i * 4 + 3];

        const ang = baseA + elapsedTime * spd * rate;
        const drift = ((elapsedTime * 0.22 * rate + i * 0.17) % 1.0);
        const rad = m.inward
          ? Math.max(0.011, baseR * (1.35 - drift * 0.75))
          : baseR + Math.sin(elapsedTime * 2.2 * rate + i) * 0.004;
        const x = baseX + (m.inward ? (0.5 - drift) * 0.08 : (drift - 0.5) * 0.12);

        pos[i * 3] = x;
        pos[i * 3 + 1] = Math.sin(ang) * rad;
        pos[i * 3 + 2] = Math.cos(ang) * rad;
      }
      m.points.geometry.attributes.position.needsUpdate = true;
      m.mat.opacity = Math.min(1, m.baseOpacity + charge01 * 0.22);
    }
  }

  // 6. Emissive surge when pulling back power
  for (let i = 0; i < anim.chargeGlowMeshes.length; i++) {
    const g = anim.chargeGlowMeshes[i];
    g.mat.emissiveIntensity = g.baseEmissive + (g.boostEmissive - g.baseEmissive) * charge01;
  }

  // 7. Quality-aware controlled transmission for refractive crystal shells (zero-recompile guard)
  if (anim.transmissionMats) {
    for (let i = 0; i < anim.transmissionMats.length; i++) {
      const tm = anim.transmissionMats[i];
      const targetTrans = isLow ? 0 : tm.baseTransmission;
      const targetOpacity = isLow ? tm.baseOpacity * 0.78 : tm.baseOpacity;
      if (Math.abs(tm.mat.transmission - targetTrans) > 0.001) {
        tm.mat.transmission = targetTrans;
        tm.mat.needsUpdate = true;
      }
      tm.mat.opacity = targetOpacity;
    }
  }

  // 8. Animated floating digital glitch fragments (stepped glitch snaps + charge expansion)
  if (anim.glitchShards) {
    const gs = anim.glitchShards;
    const activeCount = isLow ? Math.min(12, gs.count) : gs.count;
    const dummy = gs.dummy;
    const seeds = gs.seeds;
    const cadenceMul = 1 + charge01 * 1.4;

    for (let i = 0; i < gs.count; i++) {
      if (i >= activeCount) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        gs.mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const o = i * 8;
      const baseX = seeds[o];
      const baseAngle = seeds[o + 1];
      const baseRadius = seeds[o + 2];
      const sx = seeds[o + 3];
      const sy = seeds[o + 4];
      const sz = seeds[o + 5];
      const phase = seeds[o + 6];
      const rate = seeds[o + 7];

      // Quantized stepped glitch clock so fragments snap like crisp holographic packet drops
      const stepIdx = Math.floor(elapsedTime * rate * cadenceMul + phase);
      const hA = glitchHash(stepIdx * 1.37 + i * 19.1);
      const hB = glitchHash(stepIdx * 2.91 + i * 7.3);
      const isBurst = hA > 0.72 - charge01 * 0.22;

      // Calm orbital drift + crisp quantized jump during glitch bursts
      const ang = baseAngle + elapsedTime * (0.48 + (i % 4) * 0.16) * (i % 2 === 0 ? 1 : -1) + (isBurst ? (hB - 0.5) * 0.45 : 0);
      const xSnap = isBurst ? (hA - 0.5) * (0.022 + charge01 * 0.018) : Math.sin(elapsedTime * 1.8 + phase) * 0.004;
      const rSnap = isBurst ? 0.0022 + hB * (0.0032 + charge01 * 0.0028) : Math.sin(elapsedTime * 2.4 + phase) * 0.0009;
      const rad = baseRadius + rSnap + charge01 * 0.0022;

      // Occasional crisp blink-out/pulse scale for authentic digital glitch rhythm (never harsh strobing)
      const scaleMul = hB < 0.11 ? 0.0 : isBurst ? 1.15 + charge01 * 0.35 : 0.92 + 0.12 * Math.sin(elapsedTime * 4.0 + phase);

      dummy.position.set(baseX + xSnap, Math.sin(ang) * rad, Math.cos(ang) * rad);
      dummy.rotation.set(ang, 0, isBurst ? (hB - 0.5) * 0.22 : 0);
      dummy.scale.set(sx * scaleMul, sy * scaleMul, sz * scaleMul);
      dummy.updateMatrix();
      gs.mesh.setMatrixAt(i, dummy.matrix);
    }
    gs.mesh.instanceMatrix.needsUpdate = true;
    gs.mat.opacity = Math.min(1, 0.84 + charge01 * 0.16);
  }

  // 9. Living 3D articulated Golden Emperor Serpent procedural animation
  if (anim.serpentRig) {
    anim.serpentRig.update(dt, elapsedTime, charge01, quality);
  }
}

function resolveCueAnim(cueRoot: THREE.Object3D | null): CueRuntimeAnimState | undefined {
  if (!cueRoot) return undefined;
  let anim = cueRoot.userData.cueAnim as CueRuntimeAnimState | undefined;
  if (!anim && cueRoot.children.length > 0) {
    anim = cueRoot.children[0].userData.cueAnim as CueRuntimeAnimState | undefined;
  }
  return anim;
}

/**
 * Fires the cue's equip wake-up animation (e.g. Golden Emperor serpent raises head,
 * opens jaws, and sends a golden energy pulse from tail to head along its scales).
 */
export function triggerCueEquipAnimation(cueRoot: THREE.Object3D | null): void {
  const anim = resolveCueAnim(cueRoot);
  if (anim?.serpentRig) {
    anim.serpentRig.triggerEquipWake();
  }
}

/**
 * Fires the cue's shot reaction animation (e.g. Golden Emperor serpent briefly recoils
 * its head and flashes golden energy along its scales before smoothly returning to idle).
 */
export function triggerCueShotReaction(cueRoot: THREE.Object3D | null, power01 = 0.8): void {
  const anim = resolveCueAnim(cueRoot);
  if (anim?.serpentRig) {
    anim.serpentRig.triggerShotReaction(power01);
  }
}

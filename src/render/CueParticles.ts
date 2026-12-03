import * as THREE from 'three';
import type { QualityPreset } from '../core/types';

export type CueParticleMotion =
  | 'monarch_glint'
  | 'cyber_pulse'
  | 'frost_drift'
  | 'phoenix_rise'
  | 'magma_churn'
  | 'spectral_haunt'
  | 'solar_flare'
  | 'venom_coil'
  | 'storm_crackle'
  | 'sakura_flutter'
  | 'void_spiral'
  | 'diamond_prism'
  | 'abyss_bubble'
  | 'celestial_clock'
  | 'eclipse_pull'
  | 'hypernova_bloom'
  | 'glitch_packet'
  | 'emperor_aura'
  | 'hallow_haunt';

export interface CueParticleProfile {
  cueId: string;
  textureFile: string;
  motif: string;
  motion: CueParticleMotion;
  count: number;
  lowCount: number;
  colorA: number;
  colorB: number;
  sizeMin: number;
  sizeMax: number;
  opacity: number;
  speed: number;
  spinSpeed: number;
  spanStart: number;
  spanEnd: number;
  radialMin: number;
  radialMax: number;
  rainbow?: boolean;
  chromaSplit?: boolean;
  additive?: boolean;
}

/**
 * 18 unique per-cue particle blueprints — every cue gets its own silhouette texture
 * from the downloaded itch.io particle packs, a custom dual-tone HDR palette, and a
 * bespoke motion archetype tailored to its 3D craftsmanship.
 */
export const CUE_PARTICLE_PROFILES: Record<string, CueParticleProfile> = {
  golden_monarch: {
    cueId: 'golden_monarch',
    textureFile: 'fx/particles/golden_monarch.webp',
    motif: '4-Point Royal Gold Glint',
    motion: 'monarch_glint',
    count: 20,
    lowCount: 10,
    colorA: 0xfff0be,
    colorB: 0xd8a84e,
    sizeMin: 0.022,
    sizeMax: 0.038,
    opacity: 0.78,
    speed: 0.62,
    spinSpeed: 0.55,
    spanStart: 0.22,
    spanEnd: 1.38,
    radialMin: 0.015,
    radialMax: 0.026,
    additive: true,
  },
  cyberstrike: {
    cueId: 'cyberstrike',
    textureFile: 'fx/particles/cyberstrike.webp',
    motif: 'Glowing Hexagonal Telemetry Cell',
    motion: 'cyber_pulse',
    count: 22,
    lowCount: 10,
    colorA: 0xbae6fd,
    colorB: 0x0ea5e9,
    sizeMin: 0.021,
    sizeMax: 0.034,
    opacity: 0.82,
    speed: 1.05,
    spinSpeed: 0.35,
    spanStart: 0.16,
    spanEnd: 1.36,
    radialMin: 0.016,
    radialMax: 0.027,
    additive: true,
  },
  frostbite: {
    cueId: 'frostbite',
    textureFile: 'fx/particles/frostbite.webp',
    motif: 'Crystalline Filigree Snowflake',
    motion: 'frost_drift',
    count: 26,
    lowCount: 12,
    colorA: 0xe0f7ff,
    colorB: 0x38bdf8,
    sizeMin: 0.024,
    sizeMax: 0.042,
    opacity: 0.86,
    speed: 0.65,
    spinSpeed: 0.85,
    spanStart: 0.16,
    spanEnd: 1.34,
    radialMin: 0.016,
    radialMax: 0.032,
    additive: true,
  },
  phoenix: {
    cueId: 'phoenix',
    textureFile: 'fx/particles/phoenix.webp',
    motif: 'Blazing Phoenix Fire Plume',
    motion: 'phoenix_rise',
    count: 28,
    lowCount: 12,
    colorA: 0xfef08a,
    colorB: 0xf97316,
    sizeMin: 0.028,
    sizeMax: 0.048,
    opacity: 0.88,
    speed: 1.32,
    spinSpeed: 0.4,
    spanStart: 0.15,
    spanEnd: 1.36,
    radialMin: 0.016,
    radialMax: 0.032,
    additive: true,
  },
  dragons_wrath: {
    cueId: 'dragons_wrath',
    textureFile: 'fx/particles/dragons_wrath.webp',
    motif: 'Molten Dragon Magma Ember',
    motion: 'magma_churn',
    count: 30,
    lowCount: 14,
    colorA: 0xff8a3d,
    colorB: 0xdc2626,
    sizeMin: 0.024,
    sizeMax: 0.044,
    opacity: 0.88,
    speed: 1.35,
    spinSpeed: 1.15,
    spanStart: 0.16,
    spanEnd: 1.38,
    radialMin: 0.015,
    radialMax: 0.033,
    additive: true,
  },
  soul_reaper: {
    cueId: 'soul_reaper',
    textureFile: 'fx/particles/soul_reaper.webp',
    motif: 'Spectral Scythe Crescent',
    motion: 'spectral_haunt',
    count: 26,
    lowCount: 12,
    colorA: 0xa7f3d0,
    colorB: 0x059669,
    sizeMin: 0.026,
    sizeMax: 0.044,
    opacity: 0.86,
    speed: 0.92,
    spinSpeed: 1.45,
    spanStart: 0.14,
    spanEnd: 1.38,
    radialMin: 0.017,
    radialMax: 0.034,
    additive: true,
  },
  solaris_sovereign: {
    cueId: 'solaris_sovereign',
    textureFile: 'fx/particles/solaris_sovereign.webp',
    motif: 'Radiant Solar Corona Starburst',
    motion: 'solar_flare',
    count: 30,
    lowCount: 14,
    colorA: 0xfef9c3,
    colorB: 0xf59e0b,
    sizeMin: 0.025,
    sizeMax: 0.046,
    opacity: 0.9,
    speed: 1.25,
    spinSpeed: 1.3,
    spanStart: 0.14,
    spanEnd: 1.4,
    radialMin: 0.017,
    radialMax: 0.034,
    additive: true,
  },
  emerald_serpent: {
    cueId: 'emerald_serpent',
    textureFile: 'fx/particles/emerald_serpent.webp',
    motif: 'Clustered Venom Droplet Spores',
    motion: 'venom_coil',
    count: 30,
    lowCount: 14,
    colorA: 0xbef264,
    colorB: 0x10b981,
    sizeMin: 0.024,
    sizeMax: 0.042,
    opacity: 0.86,
    speed: 1.35,
    spinSpeed: 0.9,
    spanStart: 0.16,
    spanEnd: 1.38,
    radialMin: 0.016,
    radialMax: 0.03,
    additive: true,
  },
  stormbringer: {
    cueId: 'stormbringer',
    textureFile: 'fx/particles/stormbringer.webp',
    motif: 'Jagged High-Voltage Lightning Arc',
    motion: 'storm_crackle',
    count: 30,
    lowCount: 14,
    colorA: 0xe0f2fe,
    colorB: 0x2563eb,
    sizeMin: 0.026,
    sizeMax: 0.046,
    opacity: 0.92,
    speed: 2.25,
    spinSpeed: 0.0,
    spanStart: 0.14,
    spanEnd: 1.36,
    radialMin: 0.016,
    radialMax: 0.032,
    additive: true,
  },
  sakura_katana: {
    cueId: 'sakura_katana',
    textureFile: 'fx/particles/sakura_katana.webp',
    motif: 'Translucent Cherry Blossom Petals',
    motion: 'sakura_flutter',
    count: 32,
    lowCount: 14,
    colorA: 0xfce7f3,
    colorB: 0xf472b6,
    sizeMin: 0.024,
    sizeMax: 0.04,
    opacity: 0.88,
    speed: 0.85,
    spinSpeed: 1.15,
    spanStart: 0.14,
    spanEnd: 1.38,
    radialMin: 0.017,
    radialMax: 0.036,
    additive: true,
  },
  voidwalker: {
    cueId: 'voidwalker',
    textureFile: 'fx/particles/voidwalker.webp',
    motif: 'Swirling Arcane Void Vortex',
    motion: 'void_spiral',
    count: 28,
    lowCount: 12,
    colorA: 0xe9d5ff,
    colorB: 0x7c3aed,
    sizeMin: 0.026,
    sizeMax: 0.045,
    opacity: 0.88,
    speed: 1.18,
    spinSpeed: 2.35,
    spanStart: 0.15,
    spanEnd: 1.38,
    radialMin: 0.018,
    radialMax: 0.035,
    additive: true,
  },
  diamond_phantom: {
    cueId: 'diamond_phantom',
    textureFile: 'fx/particles/diamond_phantom.webp',
    motif: 'Faceted Refractive Diamond Prism',
    motion: 'diamond_prism',
    count: 28,
    lowCount: 12,
    colorA: 0xffffff,
    colorB: 0x93c5fd,
    sizeMin: 0.023,
    sizeMax: 0.04,
    opacity: 0.9,
    speed: 0.95,
    spinSpeed: 0.25,
    spanStart: 0.14,
    spanEnd: 1.38,
    radialMin: 0.017,
    radialMax: 0.033,
    additive: true,
  },
  abyssal_leviathan: {
    cueId: 'abyssal_leviathan',
    textureFile: 'fx/particles/abyssal_leviathan.webp',
    motif: 'Bioluminescent Deep-Sea Sonar Bubble',
    motion: 'abyss_bubble',
    count: 32,
    lowCount: 14,
    colorA: 0xa5f3fc,
    colorB: 0x0891b2,
    sizeMin: 0.022,
    sizeMax: 0.042,
    opacity: 0.86,
    speed: 1.05,
    spinSpeed: 0.4,
    spanStart: 0.14,
    spanEnd: 1.4,
    radialMin: 0.017,
    radialMax: 0.036,
    additive: true,
  },
  chronos_celestial: {
    cueId: 'chronos_celestial',
    textureFile: 'fx/particles/chronos_celestial.webp',
    motif: '8-Point Celestial Astrolabe Dial',
    motion: 'celestial_clock',
    count: 30,
    lowCount: 14,
    colorA: 0xfef3c7,
    colorB: 0x818cf8,
    sizeMin: 0.025,
    sizeMax: 0.044,
    opacity: 0.88,
    speed: 1.0,
    spinSpeed: 1.6,
    spanStart: 0.14,
    spanEnd: 1.4,
    radialMin: 0.018,
    radialMax: 0.035,
    additive: true,
  },
  eclipse_singularity: {
    cueId: 'eclipse_singularity',
    textureFile: 'fx/particles/eclipse_singularity.webp',
    motif: 'Event-Horizon Eclipse Corona Ring',
    motion: 'eclipse_pull',
    count: 34,
    lowCount: 15,
    colorA: 0xfda4af,
    colorB: 0x9333ea,
    sizeMin: 0.024,
    sizeMax: 0.046,
    opacity: 0.92,
    speed: 1.45,
    spinSpeed: 1.85,
    spanStart: 0.12,
    spanEnd: 1.4,
    radialMin: 0.015,
    radialMax: 0.038,
    additive: true,
  },
  astral_hypernova: {
    cueId: 'astral_hypernova',
    textureFile: 'fx/particles/astral_hypernova.webp',
    motif: '8-Ray Supernova Star Flare',
    motion: 'hypernova_bloom',
    count: 36,
    lowCount: 16,
    colorA: 0xfef08a,
    colorB: 0x38bdf8,
    sizeMin: 0.026,
    sizeMax: 0.05,
    opacity: 0.94,
    speed: 1.5,
    spinSpeed: 1.4,
    spanStart: 0.12,
    spanEnd: 1.42,
    radialMin: 0.017,
    radialMax: 0.038,
    rainbow: true,
    additive: true,
  },
  glitch_monarch: {
    cueId: 'glitch_monarch',
    textureFile: 'fx/particles/glitch_monarch.webp',
    motif: 'Chromatic Digital Glitch Waveform',
    motion: 'glitch_packet',
    count: 26,
    lowCount: 12,
    colorA: 0x00f5ff,
    colorB: 0xf038ff,
    sizeMin: 0.026,
    sizeMax: 0.046,
    opacity: 0.9,
    speed: 1.65,
    spinSpeed: 0.0,
    spanStart: 0.12,
    spanEnd: 1.4,
    radialMin: 0.017,
    radialMax: 0.033,
    chromaSplit: true,
    additive: true,
  },
  golden_emperor: {
    cueId: 'golden_emperor',
    textureFile: 'fx/particles/golden_emperor.webp',
    motif: 'Imperial Star-Halo Aura Spark',
    motion: 'emperor_aura',
    count: 28,
    lowCount: 12,
    colorA: 0xfff3b8,
    colorB: 0xf59e0b,
    sizeMin: 0.024,
    sizeMax: 0.044,
    opacity: 0.88,
    speed: 0.95,
    spinSpeed: 0.9,
    spanStart: 0.24,
    spanEnd: 1.38,
    radialMin: 0.019,
    radialMax: 0.034,
    additive: true,
  },
  hallow_reaper: {
    cueId: 'hallow_reaper',
    textureFile: 'fx/particles/hallow_reaper.webp',
    motif: 'Haunted Spectral Ghost Wisp',
    motion: 'hallow_haunt',
    count: 24,
    lowCount: 11,
    colorA: 0xf3e8ff,
    colorB: 0xa855f7,
    sizeMin: 0.036,
    sizeMax: 0.064,
    opacity: 0.9,
    speed: 0.72,
    spinSpeed: 0.25,
    spanStart: 0.76,
    spanEnd: 1.44,
    radialMin: 0.024,
    radialMax: 0.056,
    additive: false,
  },
};

export function getCueParticleProfile(cueId: string): CueParticleProfile {
  return CUE_PARTICLE_PROFILES[cueId] ?? CUE_PARTICLE_PROFILES.golden_monarch;
}

/* ============================================================================
 * GLSL ROTATING TEXTURED POINT-SPRITE SHADER (ESSL 1.00 / 3.00 VERIFIED)
 * ============================================================================ */
export const CUE_PARTICLE_VERT = /* glsl */ `
attribute float aSize;
attribute float aAngle;
attribute float aAlpha;
attribute float aColorMix;

uniform float uScale;
uniform float uDpr;

varying float vAngle;
varying float vAlpha;
varying float vColorMix;

void main() {
  vAngle = aAngle;
  vAlpha = aAlpha;
  vColorMix = aColorMix;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(0.16, -mvPosition.z);
  float px = aSize * (uScale / dist);
  gl_PointSize = aAlpha > 0.004 ? clamp(px, 4.0 * uDpr, 78.0 * uDpr) : 0.0;
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const CUE_PARTICLE_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uHasMap;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uTime;
uniform float uOpacity;
uniform float uRainbow;
uniform float uChromaSplit;
uniform float uSurge;

varying float vAngle;
varying float vAlpha;
varying float vColorMix;

void main() {
  if (vAlpha <= 0.004) discard;

  vec2 centered = gl_PointCoord - vec2(0.5);
  float c = cos(vAngle);
  float s = sin(vAngle);
  vec2 rotUv = vec2(
    centered.x * c - centered.y * s,
    centered.x * s + centered.y * c
  ) + vec2(0.5);

  // Discard pixels outside rotated UV bounds to prevent edge-stretch artifacts
  if (rotUv.x < 0.0 || rotUv.x > 1.0 || rotUv.y < 0.0 || rotUv.y > 1.0) {
    discard;
  }

  float maskA = 0.0;
  vec3 tintCol = mix(uColorA, uColorB, clamp(vColorMix, 0.0, 1.0));

  if (uRainbow > 0.5) {
    float ph = vColorMix * 6.28318 + uTime * 2.1;
    vec3 prism = vec3(
      0.88 + 0.42 * sin(ph),
      0.88 + 0.42 * sin(ph + 2.094),
      0.88 + 0.42 * sin(ph + 4.188)
    );
    tintCol = mix(tintCol, prism, 0.58);
  }

  if (uHasMap > 0.5) {
    if (uChromaSplit > 0.5) {
      float shift = 0.036 + uSurge * 0.028;
      float mL = texture2D(uMap, clamp(rotUv + vec2(shift, 0.0), 0.0, 1.0)).a;
      float mC = texture2D(uMap, rotUv).a;
      float mR = texture2D(uMap, clamp(rotUv - vec2(shift, 0.0), 0.0, 1.0)).a;
      maskA = max(mC, max(mL, mR) * 0.78);
      vec3 splitCol = uColorA * mL + mix(uColorA, uColorB, 0.5) * mC + uColorB * mR;
      tintCol = splitCol / max(0.001, mL + mC + mR) * 1.25;
    } else {
      vec4 tex = texture2D(uMap, rotUv);
      maskA = tex.a;
    }
  } else {
    // Soft radial star fallback while WebP streams in (or in headless tests)
    float r = length(centered) * 2.0;
    maskA = smoothstep(1.0, 0.05, r);
    maskA *= maskA;
  }

  float outAlpha = maskA * vAlpha * uOpacity;
  if (outAlpha < 0.012) discard;

  // Crisp luminous hot-core lift under ACES Filmic tone mapping
  float hotCore = pow(clamp(maskA, 0.0, 1.0), 2.1) * (0.34 + uSurge * 0.25);
  vec3 finalCol = mix(tintCol, vec3(1.18, 1.16, 1.12), hotCore) * (1.05 + uSurge * 0.48);

  gl_FragColor = vec4(finalCol, clamp(outAlpha, 0.0, 1.0));
}
`;

/* ============================================================================
 * LAZY SHARED PARTICLE TEXTURE CACHE (ZERO DUPLICATE GPU UPLOADS)
 * ============================================================================ */
const particleTextureCache = new Map<string, THREE.Texture>();
const pendingTextureCbs = new Map<string, Array<(tex: THREE.Texture) => void>>();

// 1x1 transparent dummy texture so sampler2D uniform is always bound cleanly on frame 0
let sharedDummyTex: THREE.DataTexture | null = null;
function getDummyTexture(): THREE.DataTexture {
  if (!sharedDummyTex) {
    const data = new Uint8Array([255, 255, 255, 0]);
    sharedDummyTex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    sharedDummyTex.needsUpdate = true;
    sharedDummyTex.userData.shared = true;
  }
  return sharedDummyTex;
}

export function requestCueParticleTexture(
  cueId: string,
  onReady: (tex: THREE.Texture) => void
): THREE.Texture | null {
  const profile = getCueParticleProfile(cueId);
  const key = profile.textureFile;
  const existing = particleTextureCache.get(key);
  if (existing) {
    onReady(existing);
    return existing;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  const queued = pendingTextureCbs.get(key);
  if (queued) {
    queued.push(onReady);
    return null;
  }
  pendingTextureCbs.set(key, [onReady]);

  const cleanKey = key.replace(/^\/+/, '');
  const url =
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location?.href ?? '')
      ? new URL(cleanKey, window.location.href).href
      : `./${cleanKey}`;
  const loader = new THREE.TextureLoader();
  loader.load(
    url,
    (tex) => {
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.flipY = false; // Matches gl_PointCoord top-down UV convention!
      tex.userData.shared = true;
      particleTextureCache.set(key, tex);
      const cbs = pendingTextureCbs.get(key) ?? [];
      pendingTextureCbs.delete(key);
      for (const cb of cbs) cb(tex);
    },
    undefined,
    () => {
      pendingTextureCbs.delete(key);
    }
  );
  return null;
}

function hash11(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface CueParticleSystem {
  readonly profile: CueParticleProfile;
  readonly points: THREE.Points;
  readonly material: THREE.ShaderMaterial;
  readonly positions: Float32Array;
  readonly sizes: Float32Array;
  readonly angles: Float32Array;
  readonly alphas: Float32Array;
  readonly colorMixes: Float32Array;
  /** Per-particle deterministic seeds: [baseX, baseAngle, baseRadius, rate, phase, baseSize] */
  readonly seeds: Float32Array;
  readonly count: number;
}

/**
 * Builds a single-draw-call textured & rotating floating particle system tailored
 * uniquely to the given cue ID.
 */
export function createCueParticleSystem(cueId: string): CueParticleSystem {
  const profile = getCueParticleProfile(cueId);
  const count = profile.count;

  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const angles = new Float32Array(count);
  const alphas = new Float32Array(count);
  const colorMixes = new Float32Array(count);
  const seeds = new Float32Array(count * 6);

  const spanLen = profile.spanEnd - profile.spanStart;
  const radSpan = profile.radialMax - profile.radialMin;
  const sizeSpan = profile.sizeMax - profile.sizeMin;

  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const hA = hash11(i * 1.91 + 0.37);
    const hB = hash11(i * 3.17 + 1.13);
    const hC = hash11(i * 5.43 + 2.71);

    const baseX = -(profile.spanStart + t * spanLen);
    const baseAngle = i * 2.3999632 + hA * 0.6;
    const baseRadius = profile.radialMin + hB * radSpan;
    const rate = 0.68 + hC * 0.66;
    const phase = i * 1.6180339 + hA * 6.28318;
    const baseSize = profile.sizeMin + hC * sizeSpan;

    const o = i * 6;
    seeds[o] = baseX;
    seeds[o + 1] = baseAngle;
    seeds[o + 2] = baseRadius;
    seeds[o + 3] = rate;
    seeds[o + 4] = phase;
    seeds[o + 5] = baseSize;

    positions[i * 3] = baseX;
    positions[i * 3 + 1] = Math.sin(baseAngle) * baseRadius;
    positions[i * 3 + 2] = Math.cos(baseAngle) * baseRadius;
    sizes[i] = baseSize;
    angles[i] = phase;
    alphas[i] = 0.85;
    colorMixes[i] = hB;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geo.setAttribute('aColorMix', new THREE.BufferAttribute(colorMixes, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: CUE_PARTICLE_VERT,
    fragmentShader: CUE_PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: profile.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: getDummyTexture() },
      uHasMap: { value: 0.0 },
      uColorA: { value: new THREE.Color(profile.colorA) },
      uColorB: { value: new THREE.Color(profile.colorB) },
      uTime: { value: 0.0 },
      uOpacity: { value: profile.opacity },
      uRainbow: { value: profile.rainbow ? 1.0 : 0.0 },
      uChromaSplit: { value: profile.chromaSplit ? 1.0 : 0.0 },
      uSurge: { value: 0.0 },
      uScale: { value: 740.0 },
      uDpr: { value: 1.5 },
    },
  });

  // Bind unique WebP sprite asynchronously (or synchronously if cached)
  requestCueParticleTexture(cueId, (tex) => {
    material.uniforms.uMap.value = tex;
    material.uniforms.uHasMap.value = 1.0;
  });

  const points = new THREE.Points(geo, material);
  points.name = `CueParticles_${profile.cueId}`;
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.userData.isAuraVfx = true;
  points.userData.particleMotif = profile.motif;
  points.userData.particleTexture = profile.textureFile;

  const sys: CueParticleSystem = {
    profile,
    points,
    material,
    positions,
    sizes,
    angles,
    alphas,
    colorMixes,
    seeds,
    count,
  };

  // Populate crisp initial frame immediately
  updateCueParticleSystem(sys, 0.016, 0, 0, 'high', 0);
  return sys;
}

/**
 * Animates a cue's unique floating particle system with zero per-frame allocations.
 * `surgeBoost` lets special events (like Golden Emperor's Equip Wake-Up or Shot Flash)
 * amplify orbital energy, brightness, and particle expansion smoothly.
 */
export function updateCueParticleSystem(
  sys: CueParticleSystem,
  _dt: number,
  elapsedTime: number,
  charge01: number,
  quality: QualityPreset,
  surgeBoost = 0
): void {
  const p = sys.profile;
  const isLow = quality === 'performance';
  const activeCount = isLow ? Math.min(p.lowCount, sys.count) : sys.count;
  const surge = Math.max(0, Math.min(2.0, charge01 + surgeBoost));
  const spd = p.speed * (1 + surge * 1.15);

  // Sync perspective scale cleanly to viewport height + DPR without DOM layout thrash
  let dpr = 1.5;
  let scale = 740.0;
  if (typeof window !== 'undefined') {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const h = Math.max(360, window.innerHeight || 720);
    scale = Math.max(460, Math.min(2200, h * dpr * 0.92));
  }

  const u = sys.material.uniforms;
  u.uTime.value = elapsedTime;
  u.uOpacity.value = Math.min(1.0, p.opacity * (isLow ? 0.82 : 1.0) + surge * 0.14);
  u.uSurge.value = surge;
  u.uScale.value = scale;
  u.uDpr.value = dpr;

  const pos = sys.positions;
  const sizes = sys.sizes;
  const angles = sys.angles;
  const alphas = sys.alphas;
  const mixArr = sys.colorMixes;
  const seeds = sys.seeds;

  const t = elapsedTime;
  const motion = p.motion;

  for (let i = 0; i < sys.count; i++) {
    if (i >= activeCount) {
      alphas[i] = 0.0;
      sizes[i] = 0.0;
      continue;
    }

    const o = i * 6;
    const baseX = seeds[o];
    const baseA = seeds[o + 1];
    const baseR = seeds[o + 2];
    const rate = seeds[o + 3];
    const phase = seeds[o + 4];
    const baseSize = seeds[o + 5];
    const dir = i % 2 === 0 ? 1 : -1;

    let x = baseX;
    let y = 0;
    let z = 0;
    let size = baseSize;
    let angle = phase + t * p.spinSpeed * dir * rate;
    let alpha = 0.85;
    let cmix = 0.5 + 0.5 * Math.sin(t * 1.4 * rate + phase);

    switch (motion) {
      case 'monarch_glint': {
        // Regal 4-point champagne diamond glints breathing into periodic cross-twinkles
        const ang = baseA + t * spd * 0.55 * rate * dir;
        const rad = baseR + Math.sin(t * 1.4 * rate + phase) * 0.0028 + surge * 0.003;
        x = baseX + Math.sin(t * 0.9 * rate + phase) * 0.032;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        const twinkle = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 * rate + phase), 2.4);
        size = baseSize * (0.62 + twinkle * 0.72 + surge * 0.25);
        angle = Math.sin(t * 0.65 + phase) * 0.35;
        alpha = 0.28 + twinkle * 0.72;
        cmix = 1.0 - twinkle;
        break;
      }

      case 'cyber_pulse': {
        // Crisp hexagonal telemetry cells stepping along quantized longitudinal rings
        const tick = t * 1.85 * rate + phase;
        const step = Math.floor(tick) + smoothstep(0.0, 0.28, tick - Math.floor(tick));
        const ang = baseA + step * 0.52 * dir;
        const life = (t * 0.28 * rate + i * 0.13) % 1.0;
        const env = smoothstep(0.0, 0.14, life) * (1 - smoothstep(0.82, 1.0, life));
        const rad = baseR + (i % 3 === 0 ? 0.004 : 0) + surge * 0.0035;
        x = -p.spanStart - life * (p.spanEnd - p.spanStart);
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        size = baseSize * (0.8 + 0.35 * Math.sin(t * 4.2 + phase) + surge * 0.2);
        angle = Math.round((t * 0.4 + phase) * 3.0) * (Math.PI / 3); // Hexagonal 60deg snap!
        alpha = env * (0.65 + 0.35 * Math.sin(t * 6.0 + phase));
        cmix = life;
        break;
      }

      case 'frost_drift': {
        // Weightless filigree ice snowflakes slowly spiraling & tumbling in cold mist
        const life = (t * 0.16 * rate + i * 0.17) % 1.0;
        const env = smoothstep(0.0, 0.16, life) * (1 - smoothstep(0.76, 1.0, life));
        const ang = baseA + t * spd * 0.7 * rate * dir + Math.sin(t * 0.8 + phase) * 0.45;
        const rad = baseR + Math.sin(t * 1.15 * rate + phase) * 0.0055;
        x = baseX + (life - 0.5) * 0.14;
        y = Math.sin(ang) * rad - (life - 0.4) * 0.012;
        z = Math.cos(ang) * rad;
        const crystalFlash = 0.75 + 0.25 * Math.sin(t * 3.1 * rate + phase);
        size = baseSize * (0.72 + env * 0.48 + surge * 0.22);
        angle = phase + t * p.spinSpeed * rate * dir;
        alpha = env * crystalFlash;
        cmix = 0.5 + 0.5 * Math.cos(t * 1.9 + phase);
        break;
      }

      case 'phoenix_rise': {
        // Blazing feathered fire plumes sweeping helically forward & upward from wings
        const life = (t * 0.42 * rate * (1 + surge * 0.8) + i * 0.11) % 1.0;
        const env = smoothstep(0.0, 0.14, life) * (1 - smoothstep(0.66, 1.0, life));
        const ang = baseA + life * 3.8 * dir + t * spd * 0.45;
        const rad = baseR * (0.78 + life * 0.72) + surge * 0.005;
        x = baseX + (life - 0.35) * 0.19;
        y = Math.sin(ang) * rad + life * 0.016;
        z = Math.cos(ang) * rad;
        const flicker = 0.82 + 0.18 * Math.sin(t * 11.0 * rate + phase);
        size = baseSize * (0.65 + (1 - life * 0.55) * 0.65 + surge * 0.3);
        // Align plume slightly along helical motion
        angle = Math.atan2(Math.cos(ang) * dir, 0.85) + Math.sin(t * 5.0 + phase) * 0.18;
        alpha = env * flicker;
        cmix = life; // Hot yellow-gold at birth -> blazing crimson-orange at tail!
        break;
      }

      case 'magma_churn': {
        // Surging volcanic magma embers erupting outward from dragon scale vents
        const life = (t * 0.38 * rate * (1 + surge * 0.9) + i * 0.19) % 1.0;
        const env = smoothstep(0.0, 0.1, life) * (1 - smoothstep(0.58, 1.0, life));
        const ang = baseA + t * spd * 0.9 * rate * dir;
        const rad = p.radialMin * 0.8 + life * (p.radialMax - p.radialMin + 0.016) + surge * 0.005;
        x = baseX + Math.sin(life * 4.0 + phase) * 0.036 + life * 0.05;
        y = Math.sin(ang) * rad + life * 0.011;
        z = Math.cos(ang) * rad;
        size = baseSize * (1.15 - life * 0.55 + surge * 0.28);
        angle = phase + t * p.spinSpeed * dir * (1 + life);
        alpha = env * (0.78 + 0.22 * Math.sin(t * 9.0 + phase));
        cmix = Math.min(1, life * 1.25); // White-orange core cooling to deep magma crimson
        break;
      }

      case 'spectral_haunt': {
        // Eerie jade scythe crescents phasing silently in/out like ghostly blades
        const ghostWave = 0.5 + 0.5 * Math.sin(t * 1.35 * rate + phase);
        const ghostAlpha = smoothstep(0.18, 0.82, ghostWave);
        const ang = baseA + t * spd * 0.85 * rate * dir + Math.sin(t * 0.9 + phase) * 0.65;
        const rad = baseR + Math.cos(t * 1.4 * rate + phase) * 0.006 + surge * 0.004;
        x = baseX + Math.sin(t * 0.72 * rate + phase) * 0.085;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        size = baseSize * (0.75 + ghostAlpha * 0.45 + surge * 0.25);
        angle = ang + t * p.spinSpeed * 0.7 * dir;
        alpha = ghostAlpha * (0.85 + surge * 0.15);
        cmix = 1.0 - ghostAlpha;
        break;
      }

      case 'solar_flare': {
        // Pulsing radiant sun starbursts rippling in coronal waves
        const wave = 0.5 + 0.5 * Math.sin(t * 2.8 - baseX * 4.5);
        const ang = baseA + t * spd * 0.95 * rate * dir;
        const rad = baseR + wave * 0.0075 + surge * 0.006;
        x = baseX + Math.sin(t * 1.2 * rate + phase) * 0.045;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        const flare = Math.pow(0.5 + 0.5 * Math.sin(t * 3.4 * rate + phase), 1.6);
        size = baseSize * (0.7 + flare * 0.65 + wave * 0.25 + surge * 0.32);
        angle = phase + t * p.spinSpeed * dir;
        alpha = 0.48 + flare * 0.52;
        cmix = 1.0 - flare * 0.85;
        break;
      }

      case 'venom_coil': {
        // Counter-wound serpentine double helix of glowing venom droplet spores
        const strand = i % 2 === 0 ? 0 : Math.PI;
        const life = (t * 0.26 * rate + i / sys.count) % 1.0;
        const env = smoothstep(0.0, 0.12, life) * (1 - smoothstep(0.84, 1.0, life));
        const dist = p.spanStart + life * (p.spanEnd - p.spanStart);
        const ang = strand + life * Math.PI * 6.5 - t * spd * 1.15;
        const rad = 0.014 + (dist / 1.45) * 0.011 + Math.sin(t * 3.2 * rate + phase) * 0.0035 + surge * 0.004;
        x = -dist;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        const bubble = 0.5 + 0.5 * Math.sin(t * 4.4 * rate + phase);
        size = baseSize * (0.72 + bubble * 0.52 + surge * 0.24);
        angle = phase + t * p.spinSpeed * dir;
        alpha = env * (0.68 + bubble * 0.32);
        cmix = bubble;
        break;
      }

      case 'storm_crackle': {
        // High-frequency snapping lightning arcs crackling between Tesla coils
        const stepClock = Math.floor(t * (7.5 + surge * 5.0) * rate + phase);
        const h1 = hash11(stepClock * 1.73 + i * 11.3);
        const h2 = hash11(stepClock * 2.91 + i * 7.1);
        const h3 = hash11(stepClock * 4.17 + i * 3.7);
        const isArcing = h1 > 0.26 - surge * 0.18;
        const ang = baseA + t * spd * 0.65 * dir + (h2 - 0.5) * 1.35;
        const rad = baseR + (h3 - 0.3) * 0.012 + surge * 0.006;
        x = baseX + (h1 - 0.5) * 0.12;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        size = isArcing ? baseSize * (0.78 + h2 * 0.68 + surge * 0.35) : 0.0;
        angle = h3 * Math.PI * 2.0; // Instant bolt orientation jump!
        alpha = isArcing ? 0.55 + h1 * 0.45 : 0.0;
        cmix = h2;
        break;
      }

      case 'sakura_flutter': {
        // Gentle breeze-carried cherry blossom petals swaying in soft figure-eight drift
        const life = (t * 0.18 * rate + i * 0.13) % 1.0;
        const env = smoothstep(0.0, 0.14, life) * (1 - smoothstep(0.78, 1.0, life));
        const sway = Math.sin(t * 2.1 * rate + phase);
        const sway2 = Math.cos(t * 1.35 * rate + phase * 1.4);
        const ang = baseA + t * spd * 0.65 * rate + sway * 0.55;
        const rad = baseR + sway2 * 0.007 + surge * 0.005;
        x = baseX + (life - 0.5) * 0.2 + sway * 0.025;
        y = Math.sin(ang) * rad + sway2 * 0.006;
        z = Math.cos(ang) * rad;
        size = baseSize * (0.75 + 0.32 * (0.5 + 0.5 * sway) + surge * 0.2);
        angle = phase + t * p.spinSpeed * dir + sway * 0.75;
        alpha = env * (0.75 + 0.25 * (0.5 + 0.5 * sway2));
        cmix = 0.5 + 0.5 * sway;
        break;
      }

      case 'void_spiral': {
        // Spinning miniature arcane void portals curving around gravity rings
        const life = (t * 0.28 * rate + i * 0.17) % 1.0;
        const env = smoothstep(0.0, 0.14, life) * (1 - smoothstep(0.8, 1.0, life));
        const ang = baseA + t * spd * 1.1 * rate * dir + life * 2.6;
        const rad = baseR * (1.25 - life * 0.48) + surge * 0.005;
        x = baseX + Math.sin(life * Math.PI * 2 + phase) * 0.055;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        size = baseSize * (0.68 + Math.sin(life * Math.PI) * 0.58 + surge * 0.25);
        angle = phase + t * p.spinSpeed * (1 + surge * 0.8) * dir;
        alpha = env * 0.92;
        cmix = life;
        break;
      }

      case 'diamond_prism': {
        // Upright faceted crystalline diamonds hovering with sharp specular glint flashes
        const ang = baseA + t * spd * 0.75 * rate * dir;
        const rad = baseR + Math.sin(t * 1.7 * rate + phase) * 0.0038 + surge * 0.004;
        x = baseX + Math.cos(t * 1.1 * rate + phase) * 0.036;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        const glint = Math.pow(0.5 + 0.5 * Math.sin(t * 3.8 * rate + phase), 3.0);
        size = baseSize * (0.76 + glint * 0.55 + surge * 0.26);
        // Keep faceted prisms elegantly poised with gentle harmonic tilt
        angle = Math.sin(t * 1.2 * rate + phase) * 0.24;
        alpha = 0.42 + glint * 0.58;
        cmix = 1.0 - glint;
        break;
      }

      case 'abyss_bubble': {
        // Buoyant bioluminescent deep-sea bubbles rising & expanding with fluid wobble
        const life = (t * 0.26 * rate + i * 0.15) % 1.0;
        const env = smoothstep(0.0, 0.12, life) * (1 - smoothstep(0.82, 1.0, life));
        const wobble = Math.sin(t * 3.2 * rate + phase);
        const ang = baseA + t * spd * 0.7 * rate * dir + wobble * 0.3;
        const rad = baseR + life * 0.011 + wobble * 0.003 + surge * 0.004;
        x = baseX + (life - 0.45) * 0.15;
        y = Math.sin(ang) * rad + life * 0.014;
        z = Math.cos(ang) * rad;
        // Bubbles expand subtly as they rise like sonar pulses
        size = baseSize * (0.58 + life * 0.78 + surge * 0.24);
        angle = phase + wobble * 0.35;
        alpha = env * (0.66 + 0.34 * Math.sin(t * 2.5 + phase));
        cmix = life;
        break;
      }

      case 'celestial_clock': {
        // Synchronized 8-point astrolabe dials rotating with crisp clockwork ticks
        const clockTick = t * 1.35 * rate + phase;
        const tickPhase = Math.floor(clockTick) + smoothstep(0.0, 0.22, clockTick - Math.floor(clockTick));
        const ang = baseA + tickPhase * 0.45 * dir;
        const rad = baseR + Math.sin(t * 1.6 + phase) * 0.003 + surge * 0.0045;
        x = baseX + Math.sin(t * 0.8 * rate + phase) * 0.03;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        const chime = 0.5 + 0.5 * Math.cos(t * 2.7 * rate + phase);
        size = baseSize * (0.78 + chime * 0.42 + surge * 0.25);
        angle = tickPhase * (Math.PI / 4) * dir; // Crisp 45-deg astrolabe ticks!
        alpha = 0.55 + chime * 0.45;
        cmix = chime;
        break;
      }

      case 'eclipse_pull': {
        // Event-horizon eclipse rings spiraling relentlessly INWARD into the singularity core (-0.754m)
        const life = (t * 0.34 * rate * (1 + surge * 0.75) + i * 0.13) % 1.0;
        const env = smoothstep(0.0, 0.16, life) * (1 - smoothstep(0.84, 1.0, life));
        const coreX = -0.754;
        const pull = life * life; // Gravitational acceleration toward core!
        const ang = baseA + t * spd * 1.15 * rate + pull * 5.2 * dir;
        const rad = Math.max(0.012, baseR * (1.52 - pull * 0.92)) + surge * 0.003;
        x = baseX + (coreX - baseX) * pull * 0.78;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        size = baseSize * (1.12 - pull * 0.42 + surge * 0.28);
        angle = phase + t * p.spinSpeed * (1 + pull * 1.5) * dir;
        alpha = env * (0.78 + 0.22 * Math.sin(t * 4.0 + phase));
        cmix = pull; // Crimson outer halo -> violet event-horizon core!
        break;
      }

      case 'hypernova_bloom': {
        // Dazzling 8-ray supernova cross-flares bursting outward with prismatic rainbow bloom
        const life = (t * 0.34 * rate * (1 + surge * 0.7) + i * 0.11) % 1.0;
        const env = smoothstep(0.0, 0.12, life) * (1 - smoothstep(0.72, 1.0, life));
        const ang = baseA + t * spd * 1.05 * rate * dir;
        const rad = p.radialMin + life * (p.radialMax - p.radialMin + 0.014) + surge * 0.006;
        x = baseX + (life - 0.5) * 0.12;
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        const burst = Math.pow(Math.sin(life * Math.PI), 0.75);
        size = baseSize * (0.55 + burst * 0.9 + surge * 0.36);
        angle = phase + t * p.spinSpeed * dir;
        alpha = env * (0.75 + 0.25 * Math.sin(t * 5.5 + phase));
        cmix = (i / sys.count + t * 0.22) % 1.0;
        break;
      }

      case 'glitch_packet': {
        // Stepped chromatic digital glitch waveforms jumping on quantized packet cadence
        const stepIdx = Math.floor(t * (5.5 + surge * 4.5) * rate + phase);
        const h1 = hash11(stepIdx * 1.39 + i * 17.3);
        const h2 = hash11(stepIdx * 2.83 + i * 5.9);
        const isBurst = h1 > 0.65 - surge * 0.2;
        const ang = baseA + t * spd * 0.52 * dir + (isBurst ? (h2 - 0.5) * 0.65 : 0);
        const rad = baseR + (isBurst ? 0.0055 * h2 : Math.sin(t * 2.2 + phase) * 0.002) + surge * 0.004;
        x = baseX + (isBurst ? (h1 - 0.5) * 0.055 : Math.sin(t * 1.5 + phase) * 0.012);
        y = Math.sin(ang) * rad;
        z = Math.cos(ang) * rad;
        const visible = h2 > 0.16;
        size = visible ? baseSize * (isBurst ? 1.24 + surge * 0.3 : 0.84) : 0.0;
        // Keep waveforms crisp horizontal/slight-tilt signal bars
        angle = isBurst ? (h2 - 0.5) * 0.45 : 0.0;
        alpha = visible ? (isBurst ? 0.98 : 0.64) : 0.0;
        cmix = h1;
        break;
      }

      case 'emperor_aura': {
        // Imperial star-halo aura sparks rising gracefully around the living 3D serpent
        const life = (t * 0.24 * rate * (1 + surge * 0.95) + i * 0.17) % 1.0;
        const env = smoothstep(0.0, 0.15, life) * (1 - smoothstep(0.76, 1.0, life));
        const ang = baseA + t * spd * 0.85 * rate * dir;
        const rad = baseR + Math.sin(t * 2.0 * rate + phase) * 0.0038 + surge * 0.007;
        x = baseX + (life - 0.42) * 0.12;
        y = Math.sin(ang) * rad + life * 0.008;
        z = Math.cos(ang) * rad;
        const pulse = 0.7 + 0.3 * Math.sin(t * 3.1 * rate + phase);
        size = baseSize * (0.72 + pulse * 0.48 + surge * 0.42);
        angle = phase + t * p.spinSpeed * dir;
        alpha = env * (0.7 + 0.3 * pulse + surge * 0.22);
        cmix = 1.0 - pulse * 0.7;
        break;
      }

      case 'hallow_haunt': {
        // Translucent spectral ghost wisps emerging upright out of the purple mist & floating gently upward
        const life = (t * 0.21 * rate * (1 + surge * 0.85) + i * 0.147) % 1.0;
        const env = smoothstep(0.0, 0.18, life) * (1 - smoothstep(0.74, 1.0, life));
        const sway = Math.sin(t * 2.1 * rate + phase) * 0.012;
        const ang = baseA + t * spd * 0.55 * rate * dir + Math.sin(life * Math.PI * 2 + phase) * 0.35;
        const rad = baseR * (0.76 + life * 0.72) + surge * 0.008;
        x = baseX + (life - 0.38) * 0.11 + sway;
        y = Math.sin(ang) * rad + life * 0.028;
        z = Math.cos(ang) * rad + Math.cos(t * 1.7 * rate + phase) * 0.006;
        // Keep ghosts mostly upright with an eerie gentle tilt (matching the concept sheet spirits!)
        angle = Math.sin(t * 1.9 * rate + phase) * 0.26;
        const breathe = 0.82 + 0.18 * Math.sin(t * 3.2 + phase);
        size = baseSize * (0.64 + Math.sin(life * Math.PI) * 0.56 + surge * 0.32) * breathe;
        alpha = env * (0.78 + 0.22 * breathe + surge * 0.18);
        cmix = 0.18 + life * 0.74; // Ghostly pale lavender -> deep haunted amethyst as it fades
        break;
      }
    }

    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    sizes[i] = size;
    angles[i] = angle;
    alphas[i] = Math.max(0, Math.min(1, alpha));
    mixArr[i] = Math.max(0, Math.min(1, cmix));
  }

  const geo = sys.points.geometry;
  geo.attributes.position.needsUpdate = true;
  geo.attributes.aSize.needsUpdate = true;
  geo.attributes.aAngle.needsUpdate = true;
  geo.attributes.aAlpha.needsUpdate = true;
  geo.attributes.aColorMix.needsUpdate = true;
}

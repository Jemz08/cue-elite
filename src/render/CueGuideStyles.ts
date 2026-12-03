import * as THREE from 'three';

export interface CueGuideStyle {
  readonly cueId: string;
  readonly styleName: string;
  /** Shader pattern ID 0..17 — one bespoke animated motif per cue */
  readonly patternId: number;
  readonly coreColor: number;
  readonly accentColor: number;
  readonly outlineColor: number;
  readonly ghostRingColor: number;
  readonly widthScale: number;
}

/**
 * 18 distinct aim-guideline visual identities — one tailored to every cue in CUES_CATALOG.
 * Every style preserves a razor-sharp centered aiming axis + dark contrast outline so
 * precision remains tournament-grade on every table felt color.
 */
export const CUE_GUIDE_STYLES: Record<string, CueGuideStyle> = {
  golden_monarch: {
    cueId: 'golden_monarch',
    styleName: 'Royal Gold Diamond Filigree',
    patternId: 0,
    coreColor: 0xfff5d6,
    accentColor: 0xe6b856,
    outlineColor: 0x161108,
    ghostRingColor: 0xf4cf76,
    widthScale: 1.0,
  },
  cyberstrike: {
    cueId: 'cyberstrike',
    styleName: 'Cyan Telemetry Laser',
    patternId: 1,
    coreColor: 0xe0f7ff,
    accentColor: 0x22d3ee,
    outlineColor: 0x06131f,
    ghostRingColor: 0x38bdf8,
    widthScale: 1.02,
  },
  frostbite: {
    cueId: 'frostbite',
    styleName: 'Cryo-Crystal Ice Facets',
    patternId: 2,
    coreColor: 0xf0fbff,
    accentColor: 0x7dd3fc,
    outlineColor: 0x071926,
    ghostRingColor: 0xbae6fd,
    widthScale: 1.04,
  },
  phoenix: {
    cueId: 'phoenix',
    styleName: 'Blazing Flame Chevrons',
    patternId: 3,
    coreColor: 0xfff3b0,
    accentColor: 0xf97316,
    outlineColor: 0x210a04,
    ghostRingColor: 0xfb923c,
    widthScale: 1.08,
  },
  dragons_wrath: {
    cueId: 'dragons_wrath',
    styleName: 'Molten Magma Vein',
    patternId: 4,
    coreColor: 0xffd7b5,
    accentColor: 0xef4444,
    outlineColor: 0x1a0608,
    ghostRingColor: 0xf87171,
    widthScale: 1.08,
  },
  soul_reaper: {
    cueId: 'soul_reaper',
    styleName: 'Spectral Jade Wisps',
    patternId: 5,
    coreColor: 0xd1fae5,
    accentColor: 0x10b981,
    outlineColor: 0x051812,
    ghostRingColor: 0x34d399,
    widthScale: 1.05,
  },
  solaris_sovereign: {
    cueId: 'solaris_sovereign',
    styleName: 'Sunforged Corona Pulses',
    patternId: 6,
    coreColor: 0xfffce0,
    accentColor: 0xf59e0b,
    outlineColor: 0x1f1204,
    ghostRingColor: 0xfbbf24,
    widthScale: 1.08,
  },
  emerald_serpent: {
    cueId: 'emerald_serpent',
    styleName: 'Venom Double-Helix Wave',
    patternId: 7,
    coreColor: 0xecfccb,
    accentColor: 0x22c55e,
    outlineColor: 0x051a10,
    ghostRingColor: 0x84cc16,
    widthScale: 1.12,
  },
  stormbringer: {
    cueId: 'stormbringer',
    styleName: 'High-Voltage Lightning Rail',
    patternId: 8,
    coreColor: 0xeff6ff,
    accentColor: 0x3b82f6,
    outlineColor: 0x071024,
    ghostRingColor: 0x60a5fa,
    widthScale: 1.12,
  },
  sakura_katana: {
    cueId: 'sakura_katana',
    styleName: 'Rose-Silk Blossom Stroke',
    patternId: 9,
    coreColor: 0xfff0f7,
    accentColor: 0xf472b6,
    outlineColor: 0x210814,
    ghostRingColor: 0xf9a8d4,
    widthScale: 1.05,
  },
  voidwalker: {
    cueId: 'voidwalker',
    styleName: 'Arcane Nebula Gravity Pulses',
    patternId: 10,
    coreColor: 0xf3e8ff,
    accentColor: 0x9333ea,
    outlineColor: 0x110722,
    ghostRingColor: 0xc084fc,
    widthScale: 1.08,
  },
  diamond_phantom: {
    cueId: 'diamond_phantom',
    styleName: 'Prismatic Diamond Glint',
    patternId: 11,
    coreColor: 0xffffff,
    accentColor: 0xbae6fd,
    outlineColor: 0x0c131d,
    ghostRingColor: 0xf1f5f9,
    widthScale: 1.02,
  },
  abyssal_leviathan: {
    cueId: 'abyssal_leviathan',
    styleName: 'Bioluminescent Sonar Current',
    patternId: 12,
    coreColor: 0xe0fefe,
    accentColor: 0x06b6d4,
    outlineColor: 0x04161e,
    ghostRingColor: 0x22d3ee,
    widthScale: 1.08,
  },
  chronos_celestial: {
    cueId: 'chronos_celestial',
    styleName: 'Celestial Astrolabe Graduations',
    patternId: 13,
    coreColor: 0xfef3c7,
    accentColor: 0x818cf8,
    outlineColor: 0x0b0f26,
    ghostRingColor: 0xf5d08a,
    widthScale: 1.1,
  },
  eclipse_singularity: {
    cueId: 'eclipse_singularity',
    styleName: 'Event-Horizon Accretion Beam',
    patternId: 14,
    coreColor: 0xfda4af,
    accentColor: 0xa855f7,
    outlineColor: 0x09040e,
    ghostRingColor: 0xf43f5e,
    widthScale: 1.16,
  },
  astral_hypernova: {
    cueId: 'astral_hypernova',
    styleName: 'Prismatic Supernova Aurora',
    patternId: 15,
    coreColor: 0xffffff,
    accentColor: 0xfde047,
    outlineColor: 0x0e101c,
    ghostRingColor: 0xfef08a,
    widthScale: 1.12,
  },
  glitch_monarch: {
    cueId: 'glitch_monarch',
    styleName: 'Chromatic Glitch Scanline',
    patternId: 16,
    coreColor: 0x00f5ff,
    accentColor: 0xf038ff,
    outlineColor: 0x0b0618,
    ghostRingColor: 0x00f5ff,
    widthScale: 1.14,
  },
  golden_emperor: {
    cueId: 'golden_emperor',
    styleName: 'Imperial Dragon-Scale Gold',
    patternId: 17,
    coreColor: 0xfff8e1,
    accentColor: 0xf5b82e,
    outlineColor: 0x120d05,
    ghostRingColor: 0xffd15c,
    widthScale: 1.14,
  },
  hallow_reaper: {
    cueId: 'hallow_reaper',
    styleName: 'Hallow Spectral Flame',
    patternId: 18,
    coreColor: 0xffbe3b,
    accentColor: 0xa855f7,
    outlineColor: 0x16081f,
    ghostRingColor: 0xff8a1e,
    widthScale: 1.16,
  },
};

export function getCueGuideStyle(cueId: string): CueGuideStyle {
  return CUE_GUIDE_STYLES[cueId] ?? CUE_GUIDE_STYLES.golden_monarch;
}

/* ============================================================================
 * GLSL PER-CUE STYLED AIM RIBBON SHADER (ESSL 1.00 / 3.00 VERIFIED)
 * ============================================================================ */
export const CUE_GUIDE_RIBBON_VERT = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const CUE_GUIDE_RIBBON_FRAG = /* glsl */ `
uniform vec3 uColorCore;
uniform vec3 uColorAccent;
uniform float uTime;
uniform float uLength;
uniform float uOpacity;
uniform float uPatternId;
uniform float uIllegal;
uniform float uIsDeflect;

varying vec2 vUv;

float hash1(float p) {
  return fract(sin(p * 127.1 + 311.7) * 43758.5453123);
}

void main() {
  // vUv.x = 0..1 along shot direction; vUv.y = 0..1 across ribbon width (center = 0.5)
  float s = vUv.x * max(0.05, uLength);
  float ny = (vUv.y - 0.5) * 2.0; // -1..+1 across width
  float dy = abs(ny);

  // Soft end fade on deflection lines so cue-ball deflection trails elegantly
  float endFade = uIsDeflect > 0.5 ? smoothstep(1.0, 0.72, vUv.x) : 1.0;

  if (uIllegal > 0.5) {
    float warnPulse = 0.85 + 0.15 * sin(uTime * 10.0 - s * 24.0);
    float warnAlpha = smoothstep(1.0, 0.2, dy) * uOpacity * endFade;
    gl_FragColor = vec4(vec3(1.0, 0.28, 0.34) * warnPulse, warnAlpha);
    return;
  }

  // Always preserve a crisp centered aiming spine so accuracy is never compromised
  float spine = smoothstep(0.62, 0.14, dy);
  float edgeGlow = smoothstep(1.0, 0.45, dy);
  vec3 col = mix(uColorAccent, uColorCore, spine);
  float alpha = edgeGlow;

  int pid = int(floor(uPatternId + 0.5));

  if (pid == 0) {
    // GOLDEN MONARCH: royal champagne diamond filigree beads traveling smoothly
    float cell = fract(s * 14.0 - uTime * 1.15) - 0.5;
    float diamond = smoothstep(0.32, 0.08, abs(cell) + dy * 0.45);
    col = mix(uColorAccent, uColorCore * 1.12, clamp(spine * 0.75 + diamond * 0.65, 0.0, 1.0));
    alpha = clamp(spine * 0.92 + diamond * 0.55, 0.0, 1.0);
  } else if (pid == 1) {
    // CYBERSTRIKE: precision cyan telemetry laser with dual rails & stepped data dashes
    float dash = smoothstep(0.18, 0.24, fract(s * 18.0 - uTime * 3.2)) * smoothstep(0.92, 0.86, fract(s * 18.0 - uTime * 3.2));
    float rails = smoothstep(0.14, 0.02, abs(dy - 0.76));
    col = mix(uColorAccent, uColorCore, clamp(spine * dash + rails * 0.55, 0.0, 1.0));
    alpha = clamp(spine * (0.45 + 0.55 * dash) + rails * 0.78, 0.0, 1.0);
  } else if (pid == 2) {
    // FROSTBITE: cryo-crystalline ice facets glistening along glacial beam
    float facet = smoothstep(0.36, 0.06, abs(fract(s * 16.0 - uTime * 0.9) - 0.5) + dy * 0.55);
    float shimmer = 0.8 + 0.2 * sin(s * 34.0 + uTime * 4.5);
    col = mix(uColorAccent, uColorCore * 1.15, clamp(facet * 0.85 + spine * 0.5, 0.0, 1.0)) * shimmer;
    alpha = clamp(spine * 0.85 + facet * 0.65, 0.0, 1.0);
  } else if (pid == 3) {
    // PHOENIX: sweeping blazing flame chevrons (>>>) rushing toward target
    float chev = fract(s * 15.0 - dy * 0.55 - uTime * 3.4);
    float band = smoothstep(0.08, 0.25, chev) * smoothstep(0.68, 0.42, chev);
    col = mix(uColorAccent, uColorCore * 1.15, clamp(band * 0.85 + spine * 0.55, 0.0, 1.0));
    alpha = clamp(spine * 0.78 + band * edgeGlow * 0.75, 0.0, 1.0);
  } else if (pid == 4) {
    // DRAGONS WRATH: forged magma vein with pulsing molten lava fissures
    float crack = sin(s * 26.0 - uTime * 2.6 + sin(ny * 4.5) * 1.4);
    float molten = smoothstep(-0.15, 0.75, crack);
    col = mix(uColorAccent * 0.78, uColorCore * 1.12, clamp(molten * spine + molten * 0.35, 0.0, 1.0));
    alpha = clamp(spine * 0.9 + molten * edgeGlow * 0.55, 0.0, 1.0);
  } else if (pid == 5) {
    // SOUL REAPER: ethereal jade spectral wisps phasing along obsidian edge
    float wisp = 0.5 + 0.5 * sin(s * 12.0 - uTime * 2.4 + ny * 2.8);
    float edgeWisp = smoothstep(0.98, 0.22, dy) * (0.55 + 0.45 * wisp);
    col = mix(uColorAccent, uColorCore, clamp(spine * 0.72 + wisp * 0.35, 0.0, 1.0));
    alpha = clamp(spine * 0.84 + edgeWisp * 0.62, 0.0, 1.0);
  } else if (pid == 6) {
    // SOLARIS SOVEREIGN: sunforged golden corona flare nodes pulsing down the shaft line
    float node = pow(0.5 + 0.5 * sin(s * 18.0 - uTime * 3.6), 3.0);
    col = mix(uColorAccent, uColorCore * 1.18, clamp(spine * 0.7 + node * 0.65, 0.0, 1.0));
    alpha = clamp(spine * 0.88 + node * edgeGlow * 0.68, 0.0, 1.0);
  } else if (pid == 7) {
    // EMERALD SERPENT: sinuous double-helix venom wave coiling down the aim line
    float waveA = sin(s * 24.0 - uTime * 3.8) * 0.58;
    float waveB = -waveA;
    float helixA = smoothstep(0.32, 0.05, abs(ny - waveA));
    float helixB = smoothstep(0.32, 0.05, abs(ny - waveB));
    float helix = max(helixA, helixB);
    col = mix(uColorAccent, uColorCore * 1.12, clamp(helix * 0.8 + spine * 0.45, 0.0, 1.0));
    alpha = clamp(spine * 0.56 + helix * 0.92, 0.0, 1.0);
  } else if (pid == 8) {
    // STORMBRINGER EX: crackling high-voltage electric arc filament jumping down the beam
    float stepT = floor(uTime * 14.0);
    float seg = floor(s * 28.0);
    float zA = (hash1(seg + stepT * 13.7) - 0.5) * 1.05;
    float zB = (hash1(seg + 1.0 + stepT * 13.7) - 0.5) * 1.05;
    float zig = mix(zA, zB, fract(s * 28.0));
    float bolt = smoothstep(0.34, 0.05, abs(ny - zig));
    col = mix(uColorAccent, uColorCore * 1.2, clamp(bolt * 0.9 + spine * 0.45, 0.0, 1.0));
    alpha = clamp(spine * 0.58 + bolt * 0.96, 0.0, 1.0);
  } else if (pid == 9) {
    // SAKURA KATANA: delicate rose-gold silk brushstroke with drifting blossom dots
    float petalS = fract(s * 11.0 - uTime * 1.25) - 0.5;
    float petalY = sin(s * 11.0 + uTime * 1.8) * 0.42;
    float petal = smoothstep(0.28, 0.06, length(vec2(petalS * 1.35, ny - petalY)));
    col = mix(uColorAccent, uColorCore * 1.08, clamp(spine * 0.72 + petal * 0.65, 0.0, 1.0));
    alpha = clamp(spine * 0.84 + petal * 0.72, 0.0, 1.0);
  } else if (pid == 10) {
    // VOIDWALKER: deep nebula laser with inward-pulling arcane gravity pulses
    float pull = fract(s * 14.0 + uTime * 2.5); // Moves inward toward cue/void
    float ring = smoothstep(0.05, 0.22, pull) * smoothstep(0.55, 0.26, pull);
    col = mix(uColorAccent, uColorCore, clamp(spine * 0.68 + ring * 0.62, 0.0, 1.0));
    alpha = clamp(spine * 0.82 + ring * edgeGlow * 0.65, 0.0, 1.0);
  } else if (pid == 11) {
    // DIAMOND PHANTOM: ultra-pure platinum beam with traveling crystalline specular glints
    float glint = pow(0.5 + 0.5 * cos(s * 22.0 - uTime * 3.4), 6.0);
    float facetEdge = smoothstep(0.88, 0.35, dy);
    col = mix(uColorAccent, vec3(1.15), clamp(spine * 0.8 + glint * 0.75, 0.0, 1.0));
    alpha = clamp(spine * 0.9 + glint * facetEdge * 0.75, 0.0, 1.0);
  } else if (pid == 12) {
    // ABYSSAL LEVIATHAN: bioluminescent aqua current with flowing sonar pulse rings
    float bubble = fract(s * 12.0 - uTime * 1.9) - 0.5;
    float r = length(vec2(bubble * 1.5, ny * 0.85));
    float sonarRing = smoothstep(0.14, 0.02, abs(r - 0.36));
    col = mix(uColorAccent, uColorCore * 1.12, clamp(spine * 0.65 + sonarRing * 0.85, 0.0, 1.0));
    alpha = clamp(spine * 0.74 + sonarRing * 0.88, 0.0, 1.0);
  } else if (pid == 13) {
    // CHRONOS CELESTIAL: rose-gold & sapphire astrolabe beam with ticking compass graduations
    float tick = fract(s * 24.0 - floor(uTime * 2.0) * 0.25);
    float minorMark = smoothstep(0.14, 0.04, abs(tick - 0.5)) * smoothstep(0.95, 0.25, dy);
    float majorMark = smoothstep(0.12, 0.03, abs(fract(s * 6.0 - uTime * 0.35) - 0.5));
    col = mix(uColorAccent, uColorCore * 1.12, clamp(spine * 0.72 + majorMark * 0.75 + minorMark * 0.35, 0.0, 1.0));
    alpha = clamp(spine * 0.8 + minorMark * 0.55 + majorMark * 0.78, 0.0, 1.0);
  } else if (pid == 14) {
    // ECLIPSE SINGULARITY: dark event-horizon void core framed by twin blazing crimson-violet rails
    float darkCore = smoothstep(0.46, 0.12, dy);
    float rails = smoothstep(0.24, 0.04, abs(dy - 0.62));
    float corona = 0.5 + 0.5 * sin(s * 20.0 + uTime * 3.8);
    vec3 rimCol = mix(uColorCore, uColorAccent, corona);
    col = mix(rimCol * 1.15, vec3(0.06, 0.02, 0.1), darkCore * 0.86);
    alpha = clamp(rails * 0.98 + darkCore * 0.88, 0.0, 1.0);
  } else if (pid == 15) {
    // ASTRAL HYPERNOVA: brilliant starlight center with flowing prismatic rainbow aurora edges
    float ph = s * 10.0 - uTime * 3.4;
    vec3 prism = vec3(
      0.72 + 0.38 * sin(ph),
      0.72 + 0.38 * sin(ph + 2.094),
      0.72 + 0.38 * sin(ph + 4.188)
    );
    float starNode = pow(0.5 + 0.5 * sin(s * 16.0 - uTime * 3.0), 4.0);
    col = mix(prism * 1.15, vec3(1.18), clamp(spine * 0.72 + starNode * 0.55, 0.0, 1.0));
    alpha = clamp(edgeGlow * 0.86 + starNode * 0.45, 0.0, 1.0);
  } else if (pid == 16) {
    // GLITCH MONARCH: chromatic cyan/magenta holographic scanline with stepped glitch packet shifts
    float stepT = floor(uTime * 11.0);
    float blk = floor(s * 22.0);
    float h = hash1(blk + stepT * 7.3);
    float shift = (h > 0.72 ? (h - 0.85) * 0.55 : 0.0);
    float leftCh = smoothstep(0.55, 0.12, abs(ny - 0.24 - shift));
    float rightCh = smoothstep(0.55, 0.12, abs(ny + 0.24 - shift));
    float scan = h < 0.08 ? 0.32 : 1.0;
    vec3 chroma = uColorCore * leftCh + uColorAccent * rightCh;
    col = mix(chroma, vec3(0.95, 0.99, 1.0), spine * 0.65);
    alpha = clamp(max(spine * 0.82, max(leftCh, rightCh) * 0.88) * scan, 0.0, 1.0);
  } else if (pid == 17) {
    // GOLDEN EMPEROR (17): imperial obsidian-framed 24K gold beam with scrolling ivory-gold dragon scales
    float chev = fract(s * 16.0 - dy * 0.48 - uTime * 2.2);
    float scaleWave = smoothstep(0.12, 0.28, chev) * smoothstep(0.62, 0.4, chev);
    float goldTrim = smoothstep(0.16, 0.03, abs(dy - 0.74));
    col = mix(uColorAccent, uColorCore * 1.15, clamp(scaleWave * 0.8 + spine * 0.6, 0.0, 1.0));
    col = mix(col, uColorAccent * 1.18, goldTrim * 0.85);
    alpha = clamp(spine * 0.88 + scaleWave * edgeGlow * 0.62 + goldTrim * 0.82, 0.0, 1.0);
  } else {
    // HALLOW REAPER (18 - LIMITED EDITION): molten pumpkin-gold flame core wrapped in twisting spectral violet ghost-mist tendrils!
    float ghostWaveA = sin(s * 18.0 - uTime * 3.1) * 0.64;
    float ghostWaveB = sin(s * 18.0 - uTime * 3.1 + 3.14159) * 0.64;
    float tendril = max(
      smoothstep(0.32, 0.04, abs(ny - ghostWaveA)),
      smoothstep(0.32, 0.04, abs(ny - ghostWaveB))
    );
    float ember = pow(0.5 + 0.5 * sin(s * 24.0 - uTime * 4.8 + ny * 2.2), 3.0);
    float furnaceCore = smoothstep(0.42, 0.08, dy);
    vec3 flameCol = mix(vec3(1.0, 0.42, 0.05), vec3(1.18, 0.94, 0.52), clamp(furnaceCore * 0.72 + ember * 0.55, 0.0, 1.0));
    vec3 mistCol = mix(uColorAccent, vec3(0.92, 0.68, 1.15), tendril * 0.65);
    col = mix(mistCol, flameCol, clamp(furnaceCore * 0.85 + ember * 0.35, 0.0, 1.0));
    alpha = clamp(furnaceCore * 0.94 + tendril * 0.88 + ember * edgeGlow * 0.45, 0.0, 1.0);
  }

  gl_FragColor = vec4(col, clamp(alpha * uOpacity * endFade, 0.0, 1.0));
}
`;

/* ============================================================================
 * GLSL PER-CUE STYLED GHOST-BALL IMPACT RING SHADER (ESSL 1.00 / 3.00)
 * ============================================================================ */
export const CUE_GUIDE_RING_VERT = /* glsl */ `
varying vec2 vLocalPos;

void main() {
  // RingGeometry was rotatedX(-PI/2), so XZ lies on table plane
  vLocalPos = vec2(position.x, position.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const CUE_GUIDE_RING_FRAG = /* glsl */ `
uniform vec3 uColorCore;
uniform vec3 uColorAccent;
uniform float uTime;
uniform float uOpacity;
uniform float uPatternId;
uniform float uIllegal;

varying vec2 vLocalPos;

void main() {
  if (uIllegal > 0.5) {
    gl_FragColor = vec4(1.0, 0.28, 0.34, uOpacity);
    return;
  }

  float ang = atan(vLocalPos.y, vLocalPos.x); // -PI..PI
  int pid = int(floor(uPatternId + 0.5));
  vec3 col = uColorCore;
  float alpha = 1.0;

  if (pid == 1 || pid == 16) {
    // Cyberstrike / Glitch Monarch: crisp segmented holographic reticle brackets
    float seg = sin(ang * (pid == 1 ? 6.0 : 4.0) - uTime * (pid == 1 ? 1.8 : 2.8));
    float lit = smoothstep(-0.35, 0.2, seg);
    col = mix(uColorAccent, uColorCore, lit);
    alpha = 0.55 + 0.45 * lit;
  } else if (pid == 13 || pid == 0 || pid == 17) {
    // Chronos / Golden Monarch / Golden Emperor: compass/imperial crown notches
    float notches = pow(0.5 + 0.5 * cos(ang * 8.0 - uTime * 1.4), 3.0);
    col = mix(uColorAccent, uColorCore * 1.15, 0.45 + 0.55 * notches);
  } else if (pid == 15) {
    // Astral Hypernova: prismatic rainbow halo
    float ph = ang * 2.0 - uTime * 3.0;
    col = vec3(
      0.78 + 0.32 * sin(ph),
      0.78 + 0.32 * sin(ph + 2.094),
      0.78 + 0.32 * sin(ph + 4.188)
    );
  } else if (pid == 14) {
    // Eclipse Singularity: crimson-violet rotating accretion corona
    float rot = 0.5 + 0.5 * sin(ang * 3.0 + uTime * 3.2);
    col = mix(uColorCore, uColorAccent, rot);
  } else {
    // Smooth signature dual-tone shimmer around ghost circle
    float shimmer = 0.5 + 0.5 * sin(ang * 4.0 - uTime * 2.4);
    col = mix(uColorAccent, uColorCore, 0.4 + 0.6 * shimmer);
  }

  gl_FragColor = vec4(col, clamp(alpha * uOpacity, 0.0, 1.0));
}
`;

export function createCueGuideRibbonMaterial(isDeflect = false): THREE.ShaderMaterial {
  const def = CUE_GUIDE_STYLES.golden_monarch;
  return new THREE.ShaderMaterial({
    vertexShader: CUE_GUIDE_RIBBON_VERT,
    fragmentShader: CUE_GUIDE_RIBBON_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColorCore: { value: new THREE.Color(def.coreColor) },
      uColorAccent: { value: new THREE.Color(def.accentColor) },
      uTime: { value: 0 },
      uLength: { value: 0.5 },
      uOpacity: { value: isDeflect ? 0.92 : 0.98 },
      uPatternId: { value: def.patternId },
      uIllegal: { value: 0 },
      uIsDeflect: { value: isDeflect ? 1 : 0 },
    },
  });
}

export function createCueGuideRingMaterial(): THREE.ShaderMaterial {
  const def = CUE_GUIDE_STYLES.golden_monarch;
  return new THREE.ShaderMaterial({
    vertexShader: CUE_GUIDE_RING_VERT,
    fragmentShader: CUE_GUIDE_RING_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColorCore: { value: new THREE.Color(def.coreColor) },
      uColorAccent: { value: new THREE.Color(def.accentColor) },
      uTime: { value: 0 },
      uOpacity: { value: 0.98 },
      uPatternId: { value: def.patternId },
      uIllegal: { value: 0 },
    },
  });
}

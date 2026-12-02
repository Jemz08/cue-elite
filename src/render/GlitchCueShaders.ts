import * as THREE from 'three';
import { getSharedVfxNoiseTexture } from './ProceduralTextures';

/**
 * Custom Emissive Chromatic Distortion & Quantized Glitch Shaders for the GLITCH MONARCH cue.
 *
 * Shader craft guarantees:
 * - Unified view-space normals & view vectors (normalized in fragment stage)
 * - Strict smoothstep(e0, e1, x) with e0 < e1
 * - Zero `discard` on tiled mobile GPUs (branchless additive/premultiplied energy falloff)
 * - ACES-calibrated HDR chromatic split (electric cyan vs neon magenta stay vivid, never flat white)
 * - Subtle chromatic distortion & quantized glitch bands that intensify smoothly with pull-back `uCharge`
 */

export const GLITCH_CHROMATIC_SHEATH_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDirV;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vLocalPos = position;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDirV = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const GLITCH_CHROMATIC_SHEATH_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D tNoise;
uniform float uTime;
uniform float uCharge;
uniform float uIntensity;
uniform float uChromaStrength;

varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDirV;
varying vec3 vLocalPos;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 nV = normalize(vNormalV);
  vec3 vV = normalize(vViewDirV);

  // Soft tip & butt fade so prism sheath never terminates with a hard geometric seam
  float endFade = smoothstep(0.0, 0.055, vUv.y) * (1.0 - smoothstep(0.935, 1.0, vUv.y));

  // Grazing Fresnel rim preserves clear sight through the center onto the solid dark core
  float ndotv = clamp(abs(dot(nV, vV)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.15);

  // Quantized stepped glitch clock (calm crisp micro-glitches at idle, tighter on pull charge)
  float glitchHz = 6.0 + uCharge * 7.5;
  float qTime = floor(uTime * glitchHz);
  float bandIdx = floor(vUv.y * 26.0);
  float bandRand = hash12(vec2(bandIdx, qTime * 0.37));
  float bandActive = smoothstep(0.82 - uCharge * 0.16, 0.96, bandRand);

  // Horizontal micro-slice UV offset on active glitch bands
  float sliceDir = (hash12(vec2(bandIdx + 17.0, qTime)) - 0.5) * 2.0;
  float sliceShift = sliceDir * bandActive * (0.045 + uCharge * 0.075);

  // Subtle view-dependent RGB chromatic dispersion offset
  float chromaSpread = uChromaStrength * (0.012 + fresnel * 0.024 + bandActive * 0.022 + uCharge * 0.014);
  float flowY = uTime * (0.28 + uCharge * 0.45);

  vec2 baseUv = vec2(vUv.x * 1.65 + sliceShift, vUv.y * 3.4 - flowY);
  float nCyan = texture2D(tNoise, baseUv + vec2(-chromaSpread, chromaSpread * 0.4)).r;
  float nMid  = texture2D(tNoise, baseUv * 1.35 + vec2(0.0, flowY * 0.35)).g;
  float nMag  = texture2D(tNoise, baseUv + vec2(chromaSpread, -chromaSpread * 0.4)).b;

  // Crisp micro scanlines + faceted longitudinal crystalline ridges
  float scanline = 0.84 + 0.16 * sin(vUv.y * 210.0 - uTime * 5.5);
  float facetWave = smoothstep(0.56, 0.96, abs(sin(vUv.x * 18.84955 + vUv.y * 6.0)));

  // Chromatic split: left/grazing edge leans electric cyan, opposite leans neon magenta-violet
  float viewSide = clamp(nV.x * 0.5 + 0.5, 0.0, 1.0);
  float cyanEnergy = smoothstep(0.28, 0.85, nCyan * 0.72 + facetWave * 0.38) * (0.65 + 0.55 * (1.0 - viewSide));
  float magEnergy  = smoothstep(0.30, 0.86, nMag * 0.74 + (1.0 - facetWave) * 0.34) * (0.62 + 0.58 * viewSide);

  vec3 colCyan    = vec3(0.08, 1.38, 1.95);
  vec3 colCobalt  = vec3(0.24, 0.65, 1.85);
  vec3 colMagenta = vec3(1.52, 0.24, 1.68);
  vec3 colIce     = vec3(1.35, 1.85, 2.15);

  vec3 prismCol = colCyan * cyanEnergy + colMagenta * magEnergy + colCobalt * (nMid * 0.42);
  // Crisp bright highlight on active glitch bands
  prismCol += mix(colCyan, colIce, 0.45) * (bandActive * (0.55 + nMid * 0.5));

  float envelope = (fresnel * 0.92 + bandActive * 0.42 + facetWave * 0.12) * endFade * scanline;
  float energy = envelope * uIntensity * (1.0 + uCharge * 0.95);

  vec3 finalRgb = prismCol * energy;
  float alpha = clamp(energy * 0.48, 0.0, 0.85);
  gl_FragColor = vec4(finalRgb, alpha);
}
`;

export const GLITCH_RIBBON_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDirV;

void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDirV = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const GLITCH_RIBBON_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uCharge;
uniform float uIntensity;
uniform float uIsHalo;

varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDirV;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

void main() {
  vec3 nV = normalize(vNormalV);
  vec3 vV = normalize(vViewDirV);
  float ndotv = clamp(abs(dot(nV, vV)), 0.0, 1.0);
  float rimBoost = 0.68 + 0.52 * pow(1.0 - ndotv, 1.65);

  // Traveling chromatic wave from electric cyan -> neon violet -> vibrant magenta
  float flow = vUv.x * (uIsHalo > 0.5 ? 2.0 : 4.2) - uTime * (0.65 + uCharge * 0.85);
  float phase = 0.5 + 0.5 * sin(flow * 6.28318);

  // Subtle stepped chromatic glitch ticks along ribbon length
  float qClock = floor(uTime * (8.0 + uCharge * 7.0));
  float cell = floor(vUv.x * (uIsHalo > 0.5 ? 18.0 : 44.0));
  float glitchTick = smoothstep(0.84 - uCharge * 0.14, 0.96, hash11(cell + qClock * 13.7));

  // Separate cyan and magenta channel phases for subtle chromatic edge separation
  float cyanBand = 0.5 + 0.5 * sin((flow + 0.045) * 6.28318);
  float magBand  = 0.5 + 0.5 * sin((flow - 0.045) * 6.28318 + 2.6);

  vec3 colCyan    = vec3(0.08, 1.55, 2.05);
  vec3 colViolet  = vec3(0.68, 0.34, 1.88);
  vec3 colMagenta = vec3(1.62, 0.28, 1.72);
  vec3 colCore    = vec3(1.55, 2.05, 2.25);

  vec3 grad = mix(colCyan, colViolet, smoothstep(0.15, 0.62, phase));
  grad = mix(grad, colMagenta, smoothstep(0.52, 0.94, magBand));
  grad += colCyan * (cyanBand * 0.25);
  grad = mix(grad, colCore, glitchTick * 0.55);

  // Soft longitudinal end fade for spiral ribbon; full 360 loop for halo ring
  float ribbonEnds = mix(
    smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x)),
    1.0,
    uIsHalo
  );

  // Crisp glowing centerline across tube/band cross-section
  float bandProfile = 0.72 + 0.28 * sin(vUv.y * 3.14159);
  float energy = ribbonEnds * bandProfile * rimBoost * uIntensity * (1.0 + uCharge * 0.8 + glitchTick * 0.45);

  gl_FragColor = vec4(grad * energy, clamp(energy * 0.78, 0.0, 0.96));
}
`;

export function createGlitchChromaticSheathMaterial(opts?: {
  intensity?: number;
  chromaStrength?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: GLITCH_CHROMATIC_SHEATH_VERT,
    fragmentShader: GLITCH_CHROMATIC_SHEATH_FRAG,
    uniforms: {
      tNoise: { value: getSharedVfxNoiseTexture() },
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uIntensity: { value: opts?.intensity ?? 0.62 },
      uChromaStrength: { value: opts?.chromaStrength ?? 1.0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

export function createGlitchRibbonMaterial(opts?: {
  intensity?: number;
  isHalo?: boolean;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: GLITCH_RIBBON_VERT,
    fragmentShader: GLITCH_RIBBON_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uIntensity: { value: opts?.intensity ?? 0.95 },
      uIsHalo: { value: opts?.isHalo ? 1.0 : 0.0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

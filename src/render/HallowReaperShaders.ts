import * as THREE from 'three';
import { getSharedVfxNoiseTexture } from './ProceduralTextures';

/* ============================================================================
 * 1. DUAL-ZONE SPECTRAL VIOLET MIST & PUMPKIN-FIRE AURA SHEATH SHADER
 *    Forearm/Shaft: Blazing molten pumpkin-orange flames
 *    Wrap/Butt:     Billowing royal amethyst & lavender ghostly spectral mist
 * ============================================================================ */
export const HALLOW_DUAL_AURA_VERT = /* glsl */ `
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

export const HALLOW_DUAL_AURA_FRAG = /* glsl */ `
uniform sampler2D tNoise;
uniform float uTime;
uniform float uCharge;
uniform float uPulse;
uniform float uPulsePos;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;

void main() {
  // vUv.y runs 0 (butt end) -> 1 (tip end) along rotated CylinderGeometry
  float endFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 1.75);

  float flow = uTime * (0.72 + uCharge * 1.05 + uPulse * 0.85);
  float swirlA = texture2D(tNoise, vec2(vUv.x * 2.2 + flow * 0.22, vUv.y * 4.2 + flow * 0.78)).r;
  float swirlB = texture2D(tNoise, vec2(vUv.x * 3.6 - flow * 0.31, vUv.y * 2.6 + flow * 0.52)).g;
  float wisp = smoothstep(0.26, 0.82, swirlA * 0.58 + swirlB * 0.56);

  // Traveling haunted surge wave (equip wake / shot reaction)
  float waveDist = abs(vUv.y - uPulsePos);
  float waveBand = exp(-waveDist * waveDist * 42.0) * uPulse;

  // Zone mask matching the concept art:
  // - vUv.y 0.00..0.09: Fiery pumpkin pommel & flame horn halo (molten amber-orange)
  // - vUv.y 0.09..0.44: Royal violet/lavender spectral ghost mist over purple mummy wrap
  // - vUv.y 0.44..1.00: Blazing pumpkin-orange ember flame licking up the gnarled forearm
  float pommelFire = smoothstep(0.14, 0.03, vUv.y);
  float forearmFire = smoothstep(0.36, 0.56, vUv.y);
  float fireMask = clamp(max(pommelFire, forearmFire), 0.0, 1.0);

  vec3 violetDeep = vec3(0.58, 0.14, 1.45);
  vec3 violetMist = vec3(0.95, 0.48, 1.75);
  vec3 flameDeep = vec3(1.85, 0.36, 0.04);
  vec3 flameGold = vec3(2.35, 1.38, 0.28);

  vec3 ghostCol = mix(violetDeep, violetMist, clamp(swirlA * 0.85 + fresnel * 0.35, 0.0, 1.0));
  vec3 fireCol = mix(flameDeep, flameGold, clamp(swirlB * 0.85 + uCharge * 0.35, 0.0, 1.0));

  // Blend subtly along the mid-joint pumpkin orb so purple mist and orange fire dance together!
  vec3 baseCol = mix(ghostCol, fireCol, clamp(fireMask + (swirlB - 0.48) * 0.28, 0.0, 1.0));
  vec3 col = mix(baseCol, vec3(2.45, 1.72, 0.65), clamp(waveBand * 0.72, 0.0, 0.85));

  float breathe = 0.86 + 0.14 * sin(uTime * 3.1 - vUv.y * 9.5);
  float energy = (fresnel * 0.92 + wisp * 0.36) * wisp * endFade * breathe * uIntensity;
  energy = energy * (1.0 + uCharge * 1.15) + waveBand * (0.48 + fresnel * 0.75) * endFade;
  if (energy < 0.008) discard;

  gl_FragColor = vec4(col * energy, 0.0);
}
`;

/* ============================================================================
 * 2. BLAZING CURVED FLAME-HORN SHADER (BUTT POMMEL CRESCENT STEM)
 * ============================================================================ */
export const HALLOW_HORN_VERT = /* glsl */ `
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

export const HALLOW_HORN_FRAG = /* glsl */ `
uniform sampler2D tNoise;
uniform float uTime;
uniform float uCharge;
uniform float uPulse;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;

void main() {
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 1.5);

  // Flame rushes from pumpkin root (vUv.x = 0) out toward hooked horn tip (vUv.x = 1)
  float flow = uTime * (1.45 + uCharge * 1.6 + uPulse * 1.2);
  float n1 = texture2D(tNoise, vec2(vUv.x * 2.4 - flow, vUv.y * 2.2 + sin(uTime * 1.8) * 0.15)).r;
  float n2 = texture2D(tNoise, vec2(vUv.x * 4.5 - flow * 1.4, vUv.y * 3.1)).g;
  float flicker = 0.82 + 0.18 * sin(uTime * 9.5 - vUv.x * 11.0 + n1 * 3.0);

  vec3 whiteHot = vec3(2.35, 2.05, 1.15);
  vec3 goldFlame = vec3(2.15, 1.12, 0.14);
  vec3 deepOrange = vec3(1.55, 0.34, 0.02);

  // White-hot furnace core at the root transitioning into blazing golden-orange flame along curve
  float heat = clamp((1.0 - vUv.x * 0.55) + n1 * 0.32 + uCharge * 0.25 + uPulse * 0.3, 0.0, 1.0);
  vec3 col = mix(deepOrange, goldFlame, smoothstep(0.18, 0.68, heat));
  col = mix(col, whiteHot, smoothstep(0.68, 1.0, heat) * (0.62 + 0.38 * n2));
  col += vec3(1.15, 0.52, 0.08) * fresnel * (0.65 + uCharge * 0.65);
  col *= flicker * (1.0 + uCharge * 0.45 + uPulse * 0.65);

  gl_FragColor = vec4(col, 1.0);
}
`;

/* ============================================================================
 * 3. HELICAL SPECTRAL RIBBON SHADER (VIOLET GHOST WISPS + FIRE TENDRILS)
 * ============================================================================ */
export const HALLOW_RIBBON_VERT = /* glsl */ `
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

export const HALLOW_RIBBON_FRAG = /* glsl */ `
uniform sampler2D tNoise;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uTime;
uniform float uSpeed;
uniform float uCharge;
uniform float uPulse;
uniform float uAlpha;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;

void main() {
  float endFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
  float edge = sin(vUv.y * 3.14159265);
  float flow = uTime * uSpeed * (1.0 + uCharge * 1.1 + uPulse * 0.9);

  float n1 = texture2D(tNoise, vec2(vUv.x * 3.4 - flow, vUv.y * 1.8 + flow * 0.22)).r;
  float n2 = texture2D(tNoise, vec2(vUv.x * 6.2 - flow * 1.35, vUv.y * 2.4 - flow * 0.18)).g;
  float streak = smoothstep(0.24, 0.84, n1 * 0.62 + n2 * 0.48);

  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float sheen = 0.62 + 0.55 * pow(1.0 - ndotv, 1.3);

  vec3 col = mix(uColorA, uColorB, clamp(n2 * 0.8 + uCharge * 0.25 + uPulse * 0.35, 0.0, 1.0));
  float a = streak * edge * endFade * sheen * uAlpha * (1.0 + uCharge * 0.85 + uPulse * 0.95);
  if (a < 0.01) discard;

  gl_FragColor = vec4(col * a, 0.0);
}
`;

/* ============================================================================
 * 4. RISING EMBER & SOUL-SPARK GPU POINT SHADER
 * ============================================================================ */
export const HALLOW_EMBER_VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute float aMix;

uniform float uPixelRatio;
uniform float uScale;

varying float vAlpha;
varying float vMix;

void main() {
  vAlpha = aAlpha;
  vMix = aMix;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(0.18, -mvPosition.z);
  gl_PointSize = clamp((aSize * uScale * uPixelRatio) / dist, 1.5, 42.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const HALLOW_EMBER_FRAG = /* glsl */ `
uniform vec3 uFlameColor;
uniform vec3 uGoldColor;
uniform vec3 uVioletColor;

varying float vAlpha;
varying float vMix;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float r = length(d) * 2.0;
  if (r > 1.0) discard;

  float core = pow(max(0.0, 1.0 - r), 2.1);
  float halo = pow(max(0.0, 1.0 - r), 4.2);

  // vMix < 0.55 => fiery pumpkin-amber spark; vMix >= 0.55 => violet haunted soul spark
  vec3 emberCol = mix(uFlameColor, uGoldColor, halo);
  vec3 col = mix(emberCol, uVioletColor * (0.95 + 0.65 * halo), smoothstep(0.45, 0.65, vMix));
  float alpha = core * vAlpha;
  if (alpha < 0.01) discard;

  gl_FragColor = vec4(col * alpha * 1.45, alpha);
}
`;

export function createHallowDualAuraMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: HALLOW_DUAL_AURA_VERT,
    fragmentShader: HALLOW_DUAL_AURA_FRAG,
    uniforms: {
      tNoise: { value: getSharedVfxNoiseTexture() },
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uPulse: { value: 0 },
      uPulsePos: { value: 0 },
      uIntensity: { value: 1.05 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide,
  });
}

export function createHallowHornMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: HALLOW_HORN_VERT,
    fragmentShader: HALLOW_HORN_FRAG,
    uniforms: {
      tNoise: { value: getSharedVfxNoiseTexture() },
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uPulse: { value: 0 },
    },
    side: THREE.FrontSide,
  });
}

export function createHallowRibbonMaterial(
  colorA: [number, number, number],
  colorB: [number, number, number],
  speed: number,
  alpha = 0.85
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: HALLOW_RIBBON_VERT,
    fragmentShader: HALLOW_RIBBON_FRAG,
    uniforms: {
      tNoise: { value: getSharedVfxNoiseTexture() },
      uColorA: { value: new THREE.Vector3(...colorA) },
      uColorB: { value: new THREE.Vector3(...colorB) },
      uTime: { value: 0 },
      uSpeed: { value: speed },
      uCharge: { value: 0 },
      uPulse: { value: 0 },
      uAlpha: { value: alpha },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide,
  });
}

export function createHallowEmberPointsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: HALLOW_EMBER_VERT,
    fragmentShader: HALLOW_EMBER_FRAG,
    uniforms: {
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2.5) : 1 },
      uScale: { value: 360 },
      uFlameColor: { value: new THREE.Color(0xff5e00) },
      uGoldColor: { value: new THREE.Color(0xffe178) },
      uVioletColor: { value: new THREE.Color(0xd878ff) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

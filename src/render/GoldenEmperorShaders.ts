import * as THREE from 'three';
import { getSharedVfxNoiseTexture } from './ProceduralTextures';

/**
 * Custom GLSL Flowing Golden Imperial Energy Aura Shader for the GOLDEN EMPEROR – SERPENT CUE.
 *
 * Craft guarantees (shader-programming + game-vfx):
 * - Unified view-space normals & view vectors (normalized in fragment stage)
 * - Strictly increasing smoothstep edges (e0 < e1)
 * - Zero `discard` calls for tiled mobile GPU efficiency
 * - ACES-calibrated warm royal gold & amber HDR values (vivid liquid gold, never blown-out flat white)
 * - Supports traveling tail-to-head Equip Wake-up energy pulse (uWavePos/uWaveStrength) & Shot flash (uShotFlash)
 */

export const EMPEROR_AURA_VERT = /* glsl */ `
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

export const EMPEROR_AURA_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D tNoise;
uniform float uTime;
uniform float uCharge;
uniform float uWavePos;
uniform float uWaveStrength;
uniform float uShotFlash;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDirV;

void main() {
  vec3 nV = normalize(vNormalV);
  vec3 vV = normalize(vViewDirV);

  // Soft fade near tip & butt caps so golden silk wisps dissolve organically
  float endFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.9, 1.0, vUv.y));

  // Grazing Fresnel silhouette keeps the obsidian shaft & ivory scales crisp through center
  float ndotv = clamp(abs(dot(nV, vV)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.05);

  // Dual-octave swirling golden silk-smoke wisp flow spiraling toward the serpent head
  float flowSpeed = 0.24 + uCharge * 0.42 + uShotFlash * 0.55;
  float tFlow = uTime * flowSpeed;
  vec2 uvA = vec2(vUv.x * 2.2 + vUv.y * 1.65 - tFlow * 0.35, vUv.y * 3.6 - tFlow);
  vec2 uvB = vec2(vUv.x * 3.4 - vUv.y * 1.1 + tFlow * 0.22, vUv.y * 2.1 - tFlow * 0.68);
  float nA = texture2D(tNoise, uvA).r;
  float nB = texture2D(tNoise, uvB).g;
  float wisps = smoothstep(0.30, 0.84, nA * 0.58 + nB * 0.54);

  // Traveling golden imperial energy pulse (tail vUv.y=0 -> head vUv.y=1 on Equip Wake-Up)
  float waveDist = abs(vUv.y - uWavePos);
  float wakeBand = (1.0 - smoothstep(0.0, 0.22, waveDist)) * uWaveStrength;

  // Breathing imperial shimmer + shot flash flare
  float shimmer = 0.85 + 0.15 * sin(uTime * 2.8 - vUv.y * 9.5 + nA * 3.0);
  float baseEnergy = (fresnel * 0.88 + wisps * 0.34) * wisps * endFade * shimmer * uIntensity;
  float surgeEnergy = (wakeBand * (0.75 + fresnel * 0.9) + uShotFlash * (0.55 + fresnel * 0.85)) * endFade;
  float totalEnergy = baseEnergy * (1.0 + uCharge * 0.9) + surgeEnergy;

  // ACES-tuned imperial gold palette (rich antique gold -> liquid amber -> hot sunlight glint)
  vec3 deepGold = vec3(1.55, 0.82, 0.14);
  vec3 royalGold = vec3(2.25, 1.52, 0.38);
  vec3 sunGlint = vec3(2.75, 2.15, 0.95);

  vec3 col = mix(deepGold, royalGold, clamp(nA * 0.72 + uCharge * 0.28, 0.0, 1.0));
  col = mix(col, sunGlint, clamp(wakeBand * 0.65 + uShotFlash * 0.55 + fresnel * 0.25, 0.0, 1.0));

  gl_FragColor = vec4(col * totalEnergy, clamp(totalEnergy * 0.52, 0.0, 0.88));
}
`;

export function createGoldenEmperorAuraMaterial(intensity = 0.56): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: EMPEROR_AURA_VERT,
    fragmentShader: EMPEROR_AURA_FRAG,
    uniforms: {
      tNoise: { value: getSharedVfxNoiseTexture() },
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uWavePos: { value: -0.5 },
      uWaveStrength: { value: 0 },
      uShotFlash: { value: 0 },
      uIntensity: { value: intensity },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

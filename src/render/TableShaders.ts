import * as THREE from 'three';

/**
 * Custom WebGL2 / GLSL ES 3.00 Shader Enhancements for CUE: ELITE.
 *
 * Follows shader-programming skill strictly:
 * - Unified coordinate space (view-space normal & viewDir for Fresnel; highp world XZ for table AO)
 * - Always normalizes interpolated normals & view vectors in fragment stage
 * - Uses smoothstep(e0, e1, x) with e0 < e1 strictly (never reversed)
 * - Zero `discard` on tiled mobile GPUs; branchless smoothstep/mix math
 * - No uniform initializers in GLSL ES 3.00 (defaults passed via uniforms object)
 */

export const FELT_WORLD_AO_AND_SHEEN_COMMON_GLSL = /* glsl */ `
varying highp vec3 vCueWorldPos;
uniform vec3 uFeltSheenColor;
uniform vec3 uLampTint;
uniform float uFeltSheenStrength;
uniform float uFeltAoStrength;
`;

export const FELT_WORLD_AO_MAP_PATCH_GLSL = /* glsl */ `
#include <map_fragment>
{
  highp vec2 wp = vCueWorldPos.xz;
  highp vec2 awp = abs(wp);

  // Analytical 3D undercut ambient occlusion along all 4 rubber cushion overhangs
  float edgeX = smoothstep(1.13, 1.275, awp.x);
  float edgeZ = smoothstep(0.51, 0.640, awp.y);
  float railAo = 1.0 - max(edgeX, edgeZ) * (0.28 * uFeltAoStrength);

  // Analytical 3D carved drop-lip AO around all 4 corner pockets and 2 side pockets
  float dCorner = length(awp - vec2(1.292, 0.657));
  float dSide = length(vec2(awp.x, awp.y - 0.678));
  float cornerLipAo = mix(0.46, 1.0, smoothstep(0.066, 0.145, dCorner));
  float sideLipAo = mix(0.50, 1.0, smoothstep(0.062, 0.132, dSide));
  float pocketAo = min(cornerLipAo, sideLipAo);

  // Subtle 3-shade overhead billiard championship lamp pool (matching lamp X = -0.62, 0, +0.62)
  float l0 = exp(-dot(wp - vec2(-0.62, 0.0), wp - vec2(-0.62, 0.0)) * 0.85);
  float l1 = exp(-dot(wp, wp) * 0.85);
  float l2 = exp(-dot(wp - vec2(0.62, 0.0), wp - vec2(0.62, 0.0)) * 0.85);
  float lampPool = clamp(0.84 + 0.22 * clamp((l0 + l1 + l2) * 0.52, 0.0, 1.0), 0.78, 1.12);

  diffuseColor.rgb *= railAo * mix(1.0, pocketAo, uFeltAoStrength) * lampPool;
}
`;

export const FELT_VELVET_SHEEN_PATCH_GLSL = /* glsl */ `
{
  // Worsted wool micro-velvet Fresnel grazing sheen in view space
  vec3 nV = normalize(geometryNormal);
  vec3 vV = normalize(geometryViewDir);
  float ndotv = clamp(dot(nV, vV), 0.0, 1.0);
  float woolFresnel = pow(1.0 - ndotv, 3.1);

  // Subtle nap micro-variation across highp world coordinates (derivative-safe smooth wave)
  highp vec2 napCoord = vCueWorldPos.xz * 42.0;
  float nap = 0.88 + 0.12 * sin(napCoord.x * 1.7 + cos(napCoord.y * 1.3));

  outgoingLight += uFeltSheenColor * uLampTint * woolFresnel * nap * uFeltSheenStrength;
}
#include <opaque_fragment>
`;

export const BALL_FRESNEL_COMMON_GLSL = /* glsl */ `
uniform vec3 uBallRimColor;
uniform float uBallRimStrength;
`;

export const BALL_FRESNEL_PATCH_GLSL = /* glsl */ `
{
  // Phenolic resin Fresnel grazing specular rim so balls read with deep glassy 3D volume
  vec3 nV = normalize(geometryNormal);
  vec3 vV = normalize(geometryViewDir);
  float ndotv = clamp(dot(nV, vV), 0.0, 1.0);
  float rim = pow(1.0 - ndotv, 3.6);
  // Subtle upward sky-reflection bias (view normal y > 0 catches overhead billiard lamp)
  float upBias = 0.55 + 0.45 * smoothstep(-0.35, 0.85, nV.y);
  outgoingLight += uBallRimColor * rim * upBias * uBallRimStrength;
}
#include <opaque_fragment>
`;

export const LAMP_CONE_VERT_GLSL = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const LAMP_CONE_FRAG_GLSL = /* glsl */ `
precision highp float;

uniform vec3 uColor;
uniform float uOpacity;

varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewDir;

void main() {
  vec3 n = normalize(vNormalV);
  vec3 v = normalize(vViewDir);
  // Soft volumetric edge falloff: brightest through the core, fades smoothly to 0 at silhouette
  float edgeFade = pow(clamp(abs(dot(n, v)), 0.0, 1.0), 2.1);
  // Smooth vertical cone falloff from shade rim (vUv.y = 1) down toward felt (vUv.y = 0)
  float bottomFade = smoothstep(0.0, 0.58, vUv.y);
  float topFade = 1.0 - smoothstep(0.86, 1.0, vUv.y);
  float alpha = edgeFade * bottomFade * topFade * uOpacity;
  gl_FragColor = vec4(uColor * alpha, alpha);
}
`;

/**
 * Enhances the pool table felt material with analytical 3D pocket/cushion undercut AO,
 * overhead 3-bulb championship spotlight modeling, and worsted-wool Fresnel grazing sheen.
 */
export function enhanceFeltMaterialWithGLSL(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  feltHex: string,
  lampHex: string,
  enableFullDetail = true
): void {
  const sheenColor = new THREE.Color(feltHex).lerp(new THREE.Color(0xffffff), 0.42);
  const lampTint = new THREE.Color(lampHex).lerp(new THREE.Color(0xffffff), 0.35);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFeltSheenColor = { value: sheenColor };
    shader.uniforms.uLampTint = { value: lampTint };
    shader.uniforms.uFeltSheenStrength = { value: enableFullDetail ? 0.24 : 0.14 };
    shader.uniforms.uFeltAoStrength = { value: 1.0 };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying highp vec3 vCueWorldPos;`)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvec4 cueFeltWp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n  cueFeltWp = instanceMatrix * cueFeltWp;\n#endif\ncueFeltWp = modelMatrix * cueFeltWp;\nvCueWorldPos = cueFeltWp.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FELT_WORLD_AO_AND_SHEEN_COMMON_GLSL}`)
      .replace('#include <map_fragment>', FELT_WORLD_AO_MAP_PATCH_GLSL)
      .replace('#include <opaque_fragment>', FELT_VELVET_SHEEN_PATCH_GLSL);
  };
  mat.customProgramCacheKey = () => `cue_elite_felt_v2_${enableFullDetail ? 'hd' : 'std'}`;
}

/**
 * Enhances phenolic pool ball materials with optically subtle Fresnel clearcoat rim lighting
 * for crisp 3D volume separation on mobile screens.
 */
export function enhanceBallMaterialWithGLSL(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  strength = 0.22
): void {
  const rimColor = new THREE.Color(0xfff6e8);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBallRimColor = { value: rimColor };
    shader.uniforms.uBallRimStrength = { value: strength };

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${BALL_FRESNEL_COMMON_GLSL}`)
      .replace('#include <opaque_fragment>', BALL_FRESNEL_PATCH_GLSL);
  };
  mat.customProgramCacheKey = () => `cue_elite_ball_v2_${strength.toFixed(2)}`;
}

/**
 * Creates a subtle additive volumetric light cone ShaderMaterial for the 3 overhead shades.
 * Auto-hidden together with OverheadLamp when switching to Top/Free/Shot views.
 */
export function createLampLightConeMaterial(lampHex: string, opacity = 0.068): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(lampHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: LAMP_CONE_VERT_GLSL,
    fragmentShader: LAMP_CONE_FRAG_GLSL,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

import * as THREE from 'three';
import { getSharedVfxNoiseTexture } from './ProceduralTextures';

export type FlipbookName =
  | 'fire-burst'
  | 'fireball-core'
  | 'lightning-burst'
  | 'frost-burst'
  | 'arcane-burst'
  | 'arcane-vortex'
  | 'plasma-orb'
  | 'smoke-burst';

export type SpriteMode = 'billboard' | 'stretch' | 'ground' | 'axis';

interface FlipbookSpec {
  cols: number;
  rows: number;
  frames: number;
  loop: boolean;
  smoke?: boolean;
}

export const FLIPBOOK_SPECS: Record<FlipbookName, FlipbookSpec> = {
  'fire-burst': { cols: 8, rows: 8, frames: 64, loop: false },
  'fireball-core': { cols: 8, rows: 8, frames: 64, loop: true },
  'lightning-burst': { cols: 8, rows: 8, frames: 64, loop: false },
  'frost-burst': { cols: 8, rows: 8, frames: 64, loop: false },
  'arcane-burst': { cols: 8, rows: 8, frames: 64, loop: false },
  'arcane-vortex': { cols: 8, rows: 8, frames: 64, loop: true },
  'plasma-orb': { cols: 8, rows: 8, frames: 64, loop: true },
  'smoke-burst': { cols: 8, rows: 8, frames: 64, loop: false, smoke: true },
};

const SPRITE_VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iColor;
attribute vec4 iShape; // x: width, y: height, z: rotation, w: frame
attribute vec4 iVel;   // xyz: velocity (stretch mode), w: stretch factor or rise
attribute float iCover;

varying vec2 vUv;
varying vec4 vColor;
varying float vFrame;
varying float vCover;

uniform int uMode;

void main() {
  vUv = uv;
  vColor = iColor;
  vFrame = iShape.w;
  vCover = iCover;

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 p = position.xy * iShape.xy;
  float c = cos(iShape.z);
  float s = sin(iShape.z);
  vec3 world;

  if (uMode == 0) {
    // Billboard facing camera
    vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
    world = iPos + camRight * q.x + camUp * q.y;
  } else if (uMode == 1) {
    // Velocity-stretched spark / plasma streak
    vec3 v = iVel.xyz;
    vec4 a = viewMatrix * vec4(iPos, 1.0);
    vec4 b = viewMatrix * vec4(iPos + v * 0.016, 1.0);
    vec2 dir = b.xy - a.xy;
    float len = length(dir);
    dir = len > 1e-5 ? dir / len : vec2(0.0, 1.0);
    vec3 along = normalize(camRight * dir.x + camUp * dir.y);
    vec3 side = normalize(camRight * -dir.y + camUp * dir.x);
    float stretch = 1.0 + length(v) * iVel.w;
    world = iPos + side * p.x + along * (p.y - iShape.y * 0.42) * stretch;
  } else if (uMode == 2) {
    // Ground-aligned horizontal disc / vortex / frost nova
    vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
    world = iPos + vec3(q.x, 0.0, q.y);
  } else {
    // Axis-aligned upright flame / pillar facing camera around Y
    vec3 toCam = cameraPosition - iPos;
    toCam.y = 0.0;
    float cl = length(toCam);
    vec3 fwd = cl > 1e-4 ? toCam / cl : vec3(0.0, 0.0, 1.0);
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
    vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
    world = iPos + side * q.x + vec3(0.0, q.y + iShape.y * 0.5 * iVel.w, 0.0);
  }

  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const SPRITE_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec3 uGrid; // cols, rows, frames
uniform float uLoop;
uniform float uSmoke;
uniform float uRound;

varying vec2 vUv;
varying vec4 vColor;
varying float vFrame;
varying float vCover;

vec4 cellTap(float f) {
  float cols = uGrid.x;
  float rows = uGrid.y;
  float col = mod(f, cols);
  float row = floor(f / cols);
  vec2 uv = vec2((col + vUv.x) / cols, 1.0 - (row + 1.0 - vUv.y) / rows);
  return texture2D(tMap, uv);
}

void main() {
  vec4 t;
  if (uGrid.z > 1.5) {
    float n = uGrid.z;
    float f = uLoop > 0.5 ? mod(vFrame, n) : clamp(vFrame, 0.0, n - 1.0);
    float f0 = floor(f);
    float f1 = uLoop > 0.5 ? mod(f0 + 1.0, n) : min(f0 + 1.0, n - 1.0);
    t = mix(cellTap(f0), cellTap(f1), f - f0);
  } else if (uRound > 0.5) {
    float d = length(vUv - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    float core = a * a;
    t = vec4(vec3(a), core);
  } else {
    t = texture2D(tMap, vUv);
  }

  float a = t.a * vColor.a;
  if (a < 0.004) discard;
  vec3 rgb = uSmoke > 0.5 ? vColor.rgb * a : t.rgb * vColor.rgb * vColor.a;
  gl_FragColor = vec4(rgb, a * vCover);
}
`;

const MODE_INDEX: Record<SpriteMode, number> = {
  billboard: 0,
  stretch: 1,
  ground: 2,
  axis: 3,
};

const PREMUL_BLENDING = {
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  side: THREE.DoubleSide,
} as const;

export interface SpriteEmitOptions {
  pos: [number, number, number] | THREE.Vector3;
  vel?: [number, number, number];
  acc?: [number, number, number];
  drag?: number;
  life?: number;
  delay?: number;
  size?: number | [number, number];
  grow?: number;
  rot?: number;
  spin?: number;
  color?: [number, number, number];
  colorEnd?: [number, number, number];
  alpha?: number;
  fadeIn?: number;
  fadeOut?: number;
  cover?: number;
  from?: number;
  ease?: number;
  fps?: number | 'life';
  stretch?: number;
  rise?: number;
  floor?: number;
  bounce?: number;
  flicker?: number;
}

interface ActiveSprite {
  active: boolean;
  t: number;
  delay: number;
  life: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  ax: number;
  ay: number;
  az: number;
  drag: number;
  sx: number;
  sy: number;
  grow: number;
  rot: number;
  spin: number;
  r0: number;
  g0: number;
  b0: number;
  r1: number;
  g1: number;
  b1: number;
  alpha: number;
  fadeIn: number;
  fadeOut: number;
  cover: number;
  from: number;
  ease: number;
  fps: number; // 0 means 'life'
  stretch: number;
  floor: number;
  bounce: number;
  flicker: number;
}

/**
 * Pooled, zero-allocation instanced flipbook / soft-dot sprite system adapted from game-vfx.
 * Draws all active particles of a given flipbook + orientation mode in a single WebGL draw call.
 */
export class FlipbookSpriteSystem {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly aPos: THREE.InstancedBufferAttribute;
  private readonly aColor: THREE.InstancedBufferAttribute;
  private readonly aShape: THREE.InstancedBufferAttribute;
  private readonly aVel: THREE.InstancedBufferAttribute;
  private readonly aCover: THREE.InstancedBufferAttribute;
  private readonly pool: ActiveSprite[] = [];
  private readonly max: number;
  private readonly frames: number;
  private nextSlot = 0;

  constructor(options: {
    map: THREE.Texture | null;
    spec?: FlipbookSpec | null;
    mode: SpriteMode;
    smoke?: boolean;
    max?: number;
    renderOrder?: number;
  }) {
    const { map, spec = null, mode, smoke = false, max = 96, renderOrder = 5 } = options;
    this.max = max;
    this.frames = spec?.frames ?? 1;

    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    this.geo.setAttribute('uv', quad.getAttribute('uv'));

    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(
      THREE.DynamicDrawUsage
    );
    this.aColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
      THREE.DynamicDrawUsage
    );
    this.aShape = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
      THREE.DynamicDrawUsage
    );
    this.aVel = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
      THREE.DynamicDrawUsage
    );
    this.aCover = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(
      THREE.DynamicDrawUsage
    );

    this.geo.setAttribute('iPos', this.aPos);
    this.geo.setAttribute('iColor', this.aColor);
    this.geo.setAttribute('iShape', this.aShape);
    this.geo.setAttribute('iVel', this.aVel);
    this.geo.setAttribute('iCover', this.aCover);
    this.geo.instanceCount = 0;

    for (let i = 0; i < max; i++) {
      this.pool.push({
        active: false,
        t: 0,
        delay: 0,
        life: 0.5,
        px: 0,
        py: -10,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        ax: 0,
        ay: 0,
        az: 0,
        drag: 0,
        sx: 0.1,
        sy: 0.1,
        grow: 1,
        rot: 0,
        spin: 0,
        r0: 1,
        g0: 1,
        b0: 1,
        r1: 1,
        g1: 1,
        b1: 1,
        alpha: 1,
        fadeIn: 0.08,
        fadeOut: 0.35,
        cover: 0,
        from: 0,
        ease: 1,
        fps: 0,
        stretch: 0,
        floor: -999,
        bounce: 0.4,
        flicker: 0,
      });
    }

    this.material = new THREE.ShaderMaterial({
      vertexShader: SPRITE_VERT,
      fragmentShader: SPRITE_FRAG,
      uniforms: {
        tMap: { value: map },
        uGrid: { value: new THREE.Vector3(spec?.cols ?? 1, spec?.rows ?? 1, spec?.frames ?? 1) },
        uLoop: { value: spec?.loop ? 1 : 0 },
        uSmoke: { value: smoke || spec?.smoke ? 1 : 0 },
        uRound: { value: map ? 0 : 1 },
        uMode: { value: MODE_INDEX[mode] },
      },
      ...PREMUL_BLENDING,
    });

    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
  }

  setMap(tex: THREE.Texture): void {
    this.material.uniforms.tMap.value = tex;
    this.material.uniforms.uRound.value = 0;
  }

  emit(o: SpriteEmitOptions): void {
    // Find first inactive slot or overwrite oldest ring-buffer slot
    let slot = this.pool[this.nextSlot];
    for (let k = 0; k < this.max; k++) {
      const idx = (this.nextSlot + k) % this.max;
      if (!this.pool[idx].active) {
        slot = this.pool[idx];
        this.nextSlot = (idx + 1) % this.max;
        break;
      }
    }
    this.nextSlot = (this.nextSlot + 1) % this.max;

    const px = Array.isArray(o.pos) ? o.pos[0] : o.pos.x;
    const py = Array.isArray(o.pos) ? o.pos[1] : o.pos.y;
    const pz = Array.isArray(o.pos) ? o.pos[2] : o.pos.z;
    const [sx, sy] = Array.isArray(o.size) ? o.size : [o.size ?? 0.18, o.size ?? 0.18];
    const c0 = o.color ?? [1.8, 1.4, 1.0];
    const c1 = o.colorEnd ?? c0;

    slot.active = true;
    slot.t = 0;
    slot.delay = o.delay ?? 0;
    slot.life = Math.max(0.04, o.life ?? 0.55);
    slot.px = px;
    slot.py = py;
    slot.pz = pz;
    slot.vx = o.vel ? o.vel[0] : 0;
    slot.vy = o.vel ? o.vel[1] : 0;
    slot.vz = o.vel ? o.vel[2] : 0;
    slot.ax = o.acc ? o.acc[0] : 0;
    slot.ay = o.acc ? o.acc[1] : 0;
    slot.az = o.acc ? o.acc[2] : 0;
    slot.drag = o.drag ?? 0;
    slot.sx = sx;
    slot.sy = sy;
    slot.grow = o.grow ?? 1;
    slot.rot = o.rot ?? 0;
    slot.spin = o.spin ?? 0;
    slot.r0 = c0[0];
    slot.g0 = c0[1];
    slot.b0 = c0[2];
    slot.r1 = c1[0];
    slot.g1 = c1[1];
    slot.b1 = c1[2];
    slot.alpha = o.alpha ?? 1;
    slot.fadeIn = o.fadeIn ?? 0.08;
    slot.fadeOut = o.fadeOut ?? 0.35;
    slot.cover = o.cover ?? 0;
    slot.from = o.from ?? 0;
    slot.ease = o.ease ?? 1;
    slot.fps = typeof o.fps === 'number' ? o.fps : 0;
    slot.stretch = o.stretch ?? o.rise ?? 0;
    slot.floor = o.floor ?? -999;
    slot.bounce = o.bounce ?? 0.4;
    slot.flicker = o.flicker ?? 0;
  }

  update(dt: number): void {
    const posArr = this.aPos.array as Float32Array;
    const colArr = this.aColor.array as Float32Array;
    const shpArr = this.aShape.array as Float32Array;
    const velArr = this.aVel.array as Float32Array;
    const covArr = this.aCover.array as Float32Array;

    let count = 0;

    for (let i = 0; i < this.max; i++) {
      const s = this.pool[i];
      if (!s.active) continue;

      if (s.delay > 0) {
        s.delay -= dt;
        continue;
      }

      s.t += dt;
      if (s.t >= s.life) {
        s.active = false;
        continue;
      }

      if (s.drag > 0) {
        const damp = Math.exp(-s.drag * dt);
        s.vx *= damp;
        s.vy *= damp;
        s.vz *= damp;
      }
      s.vx += s.ax * dt;
      s.vy += s.ay * dt;
      s.vz += s.az * dt;
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      if (s.py < s.floor) {
        s.py = s.floor;
        s.vy = Math.abs(s.vy) * s.bounce;
        s.vx *= 0.8;
        s.vz *= 0.8;
      }
      s.rot += s.spin * dt;

      const u = s.t / s.life;
      let env = 1;
      if (s.fadeIn > 0 && u < s.fadeIn) env *= u / s.fadeIn;
      if (s.fadeOut > 0 && u > 1 - s.fadeOut) env *= (1 - u) / s.fadeOut;
      if (s.flicker > 0) {
        env *= 1 - s.flicker * 0.5 * (1 + Math.sin(s.t * 48 + i * 3.7));
      }

      const scale = 1 + (s.grow - 1) * u;
      const frame =
        this.frames > 1
          ? s.fps > 0
            ? s.from + s.t * s.fps
            : s.from + Math.pow(u, s.ease) * (this.frames - 1 - s.from)
          : 0;

      const i3 = count * 3;
      const i4 = count * 4;
      posArr[i3] = s.px;
      posArr[i3 + 1] = s.py;
      posArr[i3 + 2] = s.pz;

      colArr[i4] = s.r0 + (s.r1 - s.r0) * u;
      colArr[i4 + 1] = s.g0 + (s.g1 - s.g0) * u;
      colArr[i4 + 2] = s.b0 + (s.b1 - s.b0) * u;
      colArr[i4 + 3] = Math.max(0, env * s.alpha);

      shpArr[i4] = s.sx * scale;
      shpArr[i4 + 1] = s.sy * scale;
      shpArr[i4 + 2] = s.rot;
      shpArr[i4 + 3] = frame;

      velArr[i4] = s.vx;
      velArr[i4 + 1] = s.vy;
      velArr[i4 + 2] = s.vz;
      velArr[i4 + 3] = s.stretch;

      covArr[count] = s.cover;
      count++;
    }

    this.geo.instanceCount = count;
    if (count > 0) {
      this.aPos.needsUpdate = true;
      this.aColor.needsUpdate = true;
      this.aShape.needsUpdate = true;
      this.aVel.needsUpdate = true;
      this.aCover.needsUpdate = true;
    }
  }

  clear(): void {
    for (let i = 0; i < this.max; i++) this.pool[i].active = false;
    this.geo.instanceCount = 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.material.dispose();
  }
}

/* ============================================================================
 * CAMERA-FACING ENERGY RIBBON TRAIL (FOR CUE BALL SHOT TRAILS)
 * ============================================================================ */
const TRAIL_VERT = /* glsl */ `
attribute vec3 aEdge; // x: u along trail (0 head..1 tail), y: v across (0..1), z: bright
varying vec3 vEdge;
void main() {
  vEdge = aEdge;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const TRAIL_FRAG = /* glsl */ `
uniform sampler2D tNoise;
uniform vec3 uHead;
uniform vec3 uTail;
uniform float uTime;
uniform float uAlpha;
uniform float uCover;
uniform float uBreak;
varying vec3 vEdge;

void main() {
  float u = vEdge.x;
  float v = vEdge.y;
  float across = 1.0 - abs(v * 2.0 - 1.0);
  float n1 = texture2D(tNoise, vec2(u * 2.4 - uTime * 2.8, v * 0.4 + uTime * 0.15)).r;
  float n2 = texture2D(tNoise, vec2(u * 1.2 - uTime * 1.6, v * 0.6 + 0.37)).g;
  float taper = smoothstep(0.0, 0.85, across - (1.0 - pow(1.0 - u, 1.15)) * 0.82);
  float dens = n1 * 0.62 + n2 * 0.58 + across * 0.42 - u * 0.52;
  float body = smoothstep(0.28 + uBreak * 0.2, 0.72, dens);
  float a = clamp(taper * body * uAlpha * (1.0 - u * 0.9), 0.0, 1.0);
  if (a < 0.005) discard;
  vec3 col = mix(uHead, uTail, smoothstep(0.0, 1.0, u + (0.55 - dens) * uBreak));
  gl_FragColor = vec4(col * a * vEdge.z, a * uCover);
}
`;

export class EnergyRibbonTrail {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly maxPts = 42;
  private readonly pos: Float32Array;
  private readonly edge: Float32Array;
  private readonly idx: Uint16Array;
  private readonly pts: Array<{ x: number; y: number; z: number; t: number }> = [];
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpToCam = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private t = 0;
  private life = 0.22;
  private width = 0.042;
  private active = false;

  constructor() {
    const maxVerts = this.maxPts * 2;
    this.pos = new Float32Array(maxVerts * 3);
    this.edge = new Float32Array(maxVerts * 3);
    this.idx = new Uint16Array((this.maxPts - 1) * 6);

    for (let k = 0; k < this.maxPts - 1; k++) {
      const q = k * 2;
      const o = k * 6;
      this.idx[o] = q;
      this.idx[o + 1] = q + 1;
      this.idx[o + 2] = q + 2;
      this.idx[o + 3] = q + 1;
      this.idx[o + 4] = q + 3;
      this.idx[o + 5] = q + 2;
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.geo.setAttribute(
      'aEdge',
      new THREE.BufferAttribute(this.edge, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.geo.setIndex(new THREE.BufferAttribute(this.idx, 1));
    this.geo.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      vertexShader: TRAIL_VERT,
      fragmentShader: TRAIL_FRAG,
      uniforms: {
        tNoise: { value: getSharedVfxNoiseTexture() },
        uHead: { value: new THREE.Vector3(2.4, 1.5, 0.7) },
        uTail: { value: new THREE.Vector3(1.1, 0.35, 0.08) },
        uTime: { value: 0 },
        uAlpha: { value: 0.9 },
        uCover: { value: 0.0 },
        uBreak: { value: 0.35 },
      },
      ...PREMUL_BLENDING,
    });

    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  start(opts: {
    head: [number, number, number];
    tail: [number, number, number];
    width?: number;
    life?: number;
    alpha?: number;
    cover?: number;
    breakup?: number;
  }): void {
    this.pts.length = 0;
    this.active = true;
    this.width = opts.width ?? 0.044;
    this.life = opts.life ?? 0.22;
    this.material.uniforms.uHead.value.set(opts.head[0], opts.head[1], opts.head[2]);
    this.material.uniforms.uTail.value.set(opts.tail[0], opts.tail[1], opts.tail[2]);
    this.material.uniforms.uAlpha.value = opts.alpha ?? 0.85;
    this.material.uniforms.uCover.value = opts.cover ?? 0.0;
    this.material.uniforms.uBreak.value = opts.breakup ?? 0.35;
  }

  stop(): void {
    this.active = false;
  }

  pushPoint(x: number, y: number, z: number): void {
    if (!this.active) return;
    if (this.pts.length > 0) {
      const head = this.pts[0];
      const d = Math.hypot(x - head.x, y - head.y, z - head.z);
      if (d < 0.008) return;
    }
    this.pts.unshift({ x, y, z, t: this.t });
    if (this.pts.length > this.maxPts) {
      this.pts.pop();
    }
  }

  update(dt: number, cameraPos: THREE.Vector3): void {
    this.t += dt;
    this.material.uniforms.uTime.value = this.t;

    while (this.pts.length > 0 && this.t - this.pts[this.pts.length - 1].t > this.life) {
      this.pts.pop();
    }

    const n = this.pts.length;
    if (n < 2) {
      this.geo.setDrawRange(0, 0);
      return;
    }

    let v = 0;
    for (let k = 0; k < n; k++) {
      const p = this.pts[k];
      const a = this.pts[Math.max(0, k - 1)];
      const b = this.pts[Math.min(n - 1, k + 1)];
      this.tmpTan.set(b.x - a.x, b.y - a.y, b.z - a.z);
      if (this.tmpTan.lengthSq() < 1e-8) this.tmpTan.set(1, 0, 0);
      else this.tmpTan.normalize();

      this.tmpToCam.set(cameraPos.x - p.x, cameraPos.y - p.y, cameraPos.z - p.z).normalize();
      this.tmpSide.crossVectors(this.tmpTan, this.tmpToCam);
      if (this.tmpSide.lengthSq() < 1e-6) this.tmpSide.set(0, 1, 0);
      else this.tmpSide.normalize();

      const u = Math.min(1, (this.t - p.t) / this.life);
      const halfW = this.width * 0.5 * (1 - u * 0.72);

      for (let s = 0; s < 2; s++) {
        const sg = s ? 1 : -1;
        this.pos[v * 3] = p.x + this.tmpSide.x * halfW * sg;
        this.pos[v * 3 + 1] = p.y + this.tmpSide.y * halfW * sg;
        this.pos[v * 3 + 2] = p.z + this.tmpSide.z * halfW * sg;
        this.edge[v * 3] = u;
        this.edge[v * 3 + 1] = s;
        this.edge[v * 3 + 2] = 1.0;
        v++;
      }
    }

    this.geo.setDrawRange(0, (n - 1) * 6);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aEdge.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.material.dispose();
  }
}

/* ============================================================================
 * LIVE BRANCHING 3D LIGHTNING BOLT (STORMBRINGER EX & IMPACT CHAINS)
 * ============================================================================ */
const BOLT_FRAG = /* glsl */ `
uniform vec3 uCore;
uniform vec3 uGlow;
uniform float uAlpha;
varying vec3 vEdge;

void main() {
  float x = abs(vEdge.y * 2.0 - 1.0);
  float core = smoothstep(0.24, 0.0, x);
  float glow = exp(-x * 4.2) * 0.65;
  float a = uAlpha * vEdge.z;
  vec3 c = (uCore * core + uGlow * glow) * a;
  gl_FragColor = vec4(c, 0.0);
}
`;

export class BranchingBoltPool {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly maxVerts = 512;
  private readonly pos: Float32Array;
  private readonly edge: Float32Array;
  private readonly idx: Uint16Array;
  private readonly bolts: Array<{
    from: THREE.Vector3;
    to: THREE.Vector3;
    life: number;
    t: number;
    regen: number;
    nextRegen: number;
    width: number;
    jag: number;
    lines: Array<{ pts: THREE.Vector3[]; bright: number; widthScale: number }>;
  }> = [];

  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpToCam = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();

  constructor() {
    this.pos = new Float32Array(this.maxVerts * 3);
    this.edge = new Float32Array(this.maxVerts * 3);
    this.idx = new Uint16Array(this.maxVerts * 3);

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.geo.setAttribute(
      'aEdge',
      new THREE.BufferAttribute(this.edge, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.geo.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      vertexShader: TRAIL_VERT,
      fragmentShader: BOLT_FRAG,
      uniforms: {
        uCore: { value: new THREE.Vector3(2.8, 3.2, 4.2) },
        uGlow: { value: new THREE.Vector3(0.45, 1.35, 3.2) },
        uAlpha: { value: 1.0 },
      },
      ...PREMUL_BLENDING,
    });

    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  spawn(opts: {
    from: THREE.Vector3;
    to: THREE.Vector3;
    life?: number;
    regen?: number;
    width?: number;
    jag?: number;
    core?: [number, number, number];
    glow?: [number, number, number];
  }): void {
    if (opts.core) {
      this.material.uniforms.uCore.value.set(opts.core[0], opts.core[1], opts.core[2]);
    }
    if (opts.glow) {
      this.material.uniforms.uGlow.value.set(opts.glow[0], opts.glow[1], opts.glow[2]);
    }
    const bolt = {
      from: opts.from.clone(),
      to: opts.to.clone(),
      life: opts.life ?? 0.28,
      t: 0,
      regen: opts.regen ?? 0.055,
      nextRegen: 0,
      width: opts.width ?? 0.018,
      jag: opts.jag ?? 0.18,
      lines: [] as Array<{ pts: THREE.Vector3[]; bright: number; widthScale: number }>,
    };
    this.rebuildBolt(bolt);
    if (this.bolts.length >= 10) this.bolts.shift();
    this.bolts.push(bolt);
  }

  private subdivide(a: THREE.Vector3, b: THREE.Vector3, depth: number, jag: number): THREE.Vector3[] {
    let pts = [a.clone(), b.clone()];
    let amp = a.distanceTo(b) * jag;
    for (let d = 0; d < depth; d++) {
      const next: THREE.Vector3[] = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const m = pts[i].clone().lerp(pts[i + 1], 0.5);
        m.x += (Math.random() - 0.5) * amp;
        m.y += (Math.random() - 0.35) * amp * 0.7;
        m.z += (Math.random() - 0.5) * amp;
        next.push(m, pts[i + 1]);
      }
      pts = next;
      amp *= 0.52;
    }
    return pts;
  }

  private rebuildBolt(bolt: (typeof this.bolts)[number]): void {
    const main = this.subdivide(bolt.from, bolt.to, 4, bolt.jag);
    const lines: Array<{ pts: THREE.Vector3[]; bright: number; widthScale: number }> = [
      { pts: main, bright: 1.0, widthScale: 1.0 },
    ];
    // Add 2 organic fork branches
    for (let b = 0; b < 2; b++) {
      const idx = 3 + Math.floor(Math.random() * Math.max(1, main.length - 6));
      const start = main[idx];
      const len = bolt.from.distanceTo(bolt.to) * (0.25 + Math.random() * 0.2);
      const end = start.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * len,
          Math.random() * len * 0.45,
          (Math.random() - 0.5) * len
        )
      );
      lines.push({
        pts: this.subdivide(start, end, 3, bolt.jag * 1.15),
        bright: 0.65,
        widthScale: 0.58,
      });
    }
    bolt.lines = lines;
  }

  update(dt: number, cameraPos: THREE.Vector3): void {
    let v = 0;
    let iCount = 0;

    for (let b = this.bolts.length - 1; b >= 0; b--) {
      const bolt = this.bolts[b];
      bolt.t += dt;
      if (bolt.t >= bolt.life) {
        this.bolts.splice(b, 1);
        continue;
      }
      if (bolt.t >= bolt.nextRegen) {
        bolt.nextRegen = bolt.t + bolt.regen;
        this.rebuildBolt(bolt);
      }

      const fade = 1 - Math.pow(bolt.t / bolt.life, 1.5);
      for (const L of bolt.lines) {
        const n = L.pts.length;
        if (n < 2 || v + n * 2 > this.maxVerts) continue;
        const base = v;
        for (let k = 0; k < n; k++) {
          const p = L.pts[k];
          const pa = L.pts[Math.max(0, k - 1)];
          const pb = L.pts[Math.min(n - 1, k + 1)];
          this.tmpTan.subVectors(pb, pa);
          if (this.tmpTan.lengthSq() < 1e-8) this.tmpTan.set(1, 0, 0);
          else this.tmpTan.normalize();
          this.tmpToCam.subVectors(cameraPos, p).normalize();
          this.tmpSide.crossVectors(this.tmpTan, this.tmpToCam);
          if (this.tmpSide.lengthSq() < 1e-6) this.tmpSide.set(0, 1, 0);
          else this.tmpSide.normalize();

          const u = k / (n - 1);
          const halfW = bolt.width * L.widthScale * 0.5 * (1 - u * 0.35);
          for (let s = 0; s < 2; s++) {
            const sg = s ? 1 : -1;
            this.pos[v * 3] = p.x + this.tmpSide.x * halfW * sg;
            this.pos[v * 3 + 1] = p.y + this.tmpSide.y * halfW * sg;
            this.pos[v * 3 + 2] = p.z + this.tmpSide.z * halfW * sg;
            this.edge[v * 3] = u;
            this.edge[v * 3 + 1] = s;
            this.edge[v * 3 + 2] = L.bright * fade;
            v++;
          }
          if (k < n - 1) {
            const q = base + k * 2;
            this.idx[iCount++] = q;
            this.idx[iCount++] = q + 1;
            this.idx[iCount++] = q + 2;
            this.idx[iCount++] = q + 1;
            this.idx[iCount++] = q + 3;
            this.idx[iCount++] = q + 2;
          }
        }
      }
    }

    this.geo.setDrawRange(0, iCount);
    if (iCount > 0) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aEdge.needsUpdate = true;
      this.geo.index!.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.material.dispose();
  }
}

/* ============================================================================
 * PROCEDURAL GLOWING RUNE / SHOCKWAVE RING (CHRONOS, ECLIPSE, SOLARIS, STORM)
 * ============================================================================ */
const RUNE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RUNE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTime;
uniform float uAlpha;
uniform float uStyle; // 0 = thin shockwave ring, 1 = ornate celestial magic rune circle, 2 = eclipse void halo

varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);

  float ink = 0.0;
  float darkCore = 0.0;

  if (uStyle < 0.5) {
    // Crisp thin shockwave ring (CRAFT.md: thin & refined, never a white blob)
    float ring = exp(-pow((r - 0.84) / 0.055, 2.0));
    float inner = exp(-pow((r - 0.62) / 0.035, 2.0)) * 0.35;
    ink = ring + inner;
  } else if (uStyle < 1.5) {
    // Procedural celestial astrolabe / magic rune circle (adapted from game-vfx MagicCircle)
    float outer = smoothstep(0.022, 0.005, abs(r - 0.90));
    float mid = smoothstep(0.018, 0.004, abs(r - 0.72));
    float inner = smoothstep(0.014, 0.004, abs(r - 0.44));
    float ticks = smoothstep(0.02, 0.005, abs(r - 0.81)) * step(0.15, sin(ang * 18.0 + uTime * 2.0));
    // Inscribed hexagram star
    float a1 = mod(ang + uTime * 0.55 + 3.14159, 1.0472) - 0.5236;
    float star1 = smoothstep(0.018, 0.004, abs(r * cos(a1) - 0.54));
    float a2 = mod(ang - uTime * 0.4 + 3.665, 1.0472) - 0.5236;
    float star2 = smoothstep(0.016, 0.004, abs(r * cos(a2) - 0.54));
    ink = clamp(outer + mid * 0.9 + inner * 0.75 + ticks * 0.85 + (star1 + star2) * 0.55, 0.0, 1.4);
  } else {
    // Eclipse Singularity: dark contrast void core + glowing crimson-violet accretion ring!
    darkCore = smoothstep(0.54, 0.24, r);
    float horizon = exp(-pow((r - 0.56) / 0.065, 2.0)) * 1.3;
    float swirl = exp(-pow((r - 0.78) / 0.14, 2.0)) * (0.45 + 0.55 * sin(ang * 5.0 - r * 12.0 + uTime * 5.0));
    ink = horizon + max(0.0, swirl) * 0.7;
  }

  float a = clamp((ink + darkCore * 0.85) * uAlpha, 0.0, 1.0);
  if (a < 0.004) discard;
  vec3 col = mix(uColor, uHot, clamp(ink * 0.55, 0.0, 1.0)) * ink * uAlpha;
  float cover = uStyle > 1.5 ? clamp(darkCore * 0.85 * uAlpha, 0.0, 0.88) : 0.0;
  gl_FragColor = vec4(col, cover);
}
`;

export function createRuneRingMaterial(opts: {
  color: [number, number, number];
  hot: [number, number, number];
  style: 0 | 1 | 2;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: RUNE_VERT,
    fragmentShader: RUNE_FRAG,
    uniforms: {
      uColor: { value: new THREE.Vector3(...opts.color) },
      uHot: { value: new THREE.Vector3(...opts.hot) },
      uTime: { value: 0 },
      uAlpha: { value: 0.9 },
      uStyle: { value: opts.style },
    },
    ...PREMUL_BLENDING,
  });
}

/* ============================================================================
 * LAZY FLIPBOOK TEXTURE LOADER CACHE (MOBILE VRAM DISCIPLINE)
 * ============================================================================ */
const textureCache = new Map<FlipbookName, THREE.Texture>();
const pendingCallbacks = new Map<FlipbookName, Array<(tex: THREE.Texture) => void>>();

export function requestFlipbookTexture(
  name: FlipbookName,
  onReady: (tex: THREE.Texture) => void
): THREE.Texture | null {
  const existing = textureCache.get(name);
  if (existing) {
    onReady(existing);
    return existing;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  const queued = pendingCallbacks.get(name);
  if (queued) {
    queued.push(onReady);
    return null;
  }
  pendingCallbacks.set(name, [onReady]);
  const url =
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location?.href ?? '')
      ? new URL(`fx/${name}.webp`, window.location.href).href
      : `./fx/${name}.webp`;
  const loader = new THREE.TextureLoader();
  loader.load(
    url,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.userData.shared = true;
      textureCache.set(name, tex);
      const cbs = pendingCallbacks.get(name) ?? [];
      pendingCallbacks.delete(name);
      for (const cb of cbs) cb(tex);
    },
    undefined,
    () => {
      pendingCallbacks.delete(name);
    }
  );
  return null;
}

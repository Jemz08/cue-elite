import * as THREE from 'three';
import type { QualityPreset } from '../core/types';
import {
  createHallowDualAuraMaterial,
  createHallowEmberPointsMaterial,
  createHallowHornMaterial,
  createHallowRibbonMaterial,
} from './HallowReaperShaders';
import { getSharedVfxNoiseTexture } from './ProceduralTextures';

function createCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  isColorMap = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
 * PROCEDURAL PBR TEXTURES MATCHING ALL 4 CONCEPT SHEET PANELS
 * ============================================================================ */

interface HallowTexSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Forearm + Shaft texture (x = 0.03..0.855m):
 * - UV.y = 1 at tip end (x = -0.03m), UV.y = 0 at joint end (x = -0.855m)
 * - Upper shaft (v 0.54..1.0): dark charred espresso gnarled wood
 * - Middle forearm (v 0.16..0.54): carved glowing molten orange-gold flame roots
 * - Lower forearm (v 0.00..0.18): delicate silver cobwebs + dark bat silhouettes
 */
function createHallowForearmTextures(): HallowTexSet {
  const w = 512;
  const h = 1024;

  const map = createCanvasTex(w, h, (ctx) => {
    // Base dark charred gnarled hardwood gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1e1312');
    bg.addColorStop(0.55, '#2b1815');
    bg.addColorStop(0.84, '#24171d');
    bg.addColorStop(1, '#1b131b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Gnarled longitudinal wood bark striations
    for (let i = 0; i < 110; i++) {
      const bx = (i / 110) * w + Math.sin(i * 4.3) * 3;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(8, 4, 4, 0.58)' : 'rgba(92, 56, 44, 0.24)';
      ctx.lineWidth = 1.2 + (i % 4) * 0.65;
      ctx.beginPath();
      for (let y = 0; y <= h; y += 24) {
        const wave = Math.sin(y * 0.015 + i * 0.7) * (y > h * 0.42 ? 7.5 : 2.2);
        if (y === 0) ctx.moveTo(bx + wave, y);
        else ctx.lineTo(bx + wave, y);
      }
      ctx.stroke();
    }

    // Carved molten-orange twisting root/flame filigree (y = 44%..84% from tip toward joint)
    const drawFlameVeins = (color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const baseX = (k / 7) * w + 28;
        ctx.beginPath();
        for (let step = 0; step <= 26; step++) {
          const t = step / 26;
          const y = h * (0.43 + t * 0.40);
          const curl =
            Math.sin(t * Math.PI * 3.1 + k * 1.4) * 24 +
            Math.cos(t * Math.PI * 5.2 + k * 0.9) * 9;
          const px = ((baseX + curl) % w + w) % w;
          if (step === 0) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        ctx.stroke();

        // Swirling flame curls / teardrop eddies (exact FOREARM CLOSE-UP look!)
        for (let c = 0; c < 3; c++) {
          const cy = h * (0.52 + c * 0.105 + (k % 2) * 0.03);
          const cx = ((baseX + Math.sin(k * 2.1 + c * 1.7) * 28) % w + w) % w;
          ctx.beginPath();
          ctx.arc(cx, cy, 10 + (c % 2) * 5, 0.2, Math.PI * 1.65);
          ctx.stroke();
        }
      }
    };

    // Dark charred recess outline + fiery orange fill + bright gold center
    drawFlameVeins('rgba(12, 4, 2, 0.95)', 12.5);
    drawFlameVeins('#d9480f', 7.2);
    drawFlameVeins('#ff922b', 4.0);
    drawFlameVeins('#ffe066', 1.7);

    // Silver-white cobweb zone right ahead of the mini pumpkin joint (y = 82%..99%)
    const webTop = h * 0.815;
    const webBot = h * 0.99;
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = 1.35;
    for (let anchor = 0; anchor < 4; anchor++) {
      const ax = (anchor / 4) * w + 64;
      const ay = anchor % 2 === 0 ? webBot - 8 : webTop + 14;
      const spokes = 8;
      const maxR = 86;
      for (let s = 0; s < spokes; s++) {
        const ang = -Math.PI * 0.95 + (s / (spokes - 1)) * Math.PI * 0.9;
        const dir = anchor % 2 === 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + Math.cos(ang) * maxR, ay + Math.sin(ang) * maxR * dir);
        ctx.stroke();
      }
      for (let ring = 1; ring <= 4; ring++) {
        const rr = (ring / 4) * maxR * 0.9;
        const dir = anchor % 2 === 0 ? 1 : -1;
        ctx.beginPath();
        for (let s = 0; s < spokes; s++) {
          const ang = -Math.PI * 0.95 + (s / (spokes - 1)) * Math.PI * 0.9;
          const px = ax + Math.cos(ang) * rr;
          const py = ay + Math.sin(ang) * rr * dir;
          if (s === 0) ctx.moveTo(px, py);
          else {
            const prevAng = -Math.PI * 0.95 + ((s - 1) / (spokes - 1)) * Math.PI * 0.9;
            const midAng = (ang + prevAng) * 0.5;
            const cpx = ax + Math.cos(midAng) * rr * 0.84;
            const cpy = ay + Math.sin(midAng) * rr * 0.84 * dir;
            ctx.quadraticCurveTo(cpx, cpy, px, py);
          }
        }
        ctx.stroke();
      }
    }

    // Tiny black silhouetted bats tucked into the cobweb forearm zone
    const drawBat = (bx: number, by: number, scale: number, rot: number) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rot);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#09060c';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.quadraticCurveTo(8, -11, 20, -5);
      ctx.quadraticCurveTo(13, 0, 14, 5);
      ctx.quadraticCurveTo(7, 1, 0, 5);
      ctx.quadraticCurveTo(-7, 1, -14, 5);
      ctx.quadraticCurveTo(-13, 0, -20, -5);
      ctx.quadraticCurveTo(-8, -11, 0, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawBat(118, h * 0.88, 0.95, -0.25);
    drawBat(292, h * 0.91, 0.8, 0.22);
    drawBat(420, h * 0.86, 0.72, -0.15);
    ctx.restore();
  });

  const emissiveMap = createCanvasTex(w, h, (ctx) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const drawGlow = (color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const baseX = (k / 7) * w + 28;
        ctx.beginPath();
        for (let step = 0; step <= 26; step++) {
          const t = step / 26;
          const y = h * (0.43 + t * 0.40);
          const curl =
            Math.sin(t * Math.PI * 3.1 + k * 1.4) * 24 +
            Math.cos(t * Math.PI * 5.2 + k * 0.9) * 9;
          const px = ((baseX + curl) % w + w) % w;
          if (step === 0) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        ctx.stroke();

        for (let c = 0; c < 3; c++) {
          const cy = h * (0.52 + c * 0.105 + (k % 2) * 0.03);
          const cx = ((baseX + Math.sin(k * 2.1 + c * 1.7) * 28) % w + w) % w;
          ctx.beginPath();
          ctx.arc(cx, cy, 10 + (c % 2) * 5, 0.2, Math.PI * 1.65);
          ctx.stroke();
        }
      }
    };

    drawGlow('#9c2c00', 10.5);
    drawGlow('#ff6b00', 6.2);
    drawGlow('#ffd43b', 2.4);
  });

  const bumpMap = createCanvasTex(w, h, (ctx) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) {
      const bx = (i / 110) * w;
      ctx.strokeStyle = i % 2 === 0 ? '#505050' : '#b4b4b4';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let y = 0; y <= h; y += 24) {
        const wave = Math.sin(y * 0.015 + i * 0.7) * (y > h * 0.42 ? 7.5 : 2.2);
        if (y === 0) ctx.moveTo(bx + wave, y);
        else ctx.lineTo(bx + wave, y);
      }
      ctx.stroke();
    }
  }, false);

  for (const t of [map, emissiveMap, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
  }
  return { map, emissiveMap, bumpMap };
}

/**
 * Purple Criss-Cross Mummy-Wrap Handle Texture (x = 0.915..1.352m):
 * Diagonal overlapping royal amethyst cloth bandages with incandescent molten-orange
 * fire cracks glowing out through the triangular bandage gaps!
 */
function createHallowMummyWrapTextures(): HallowTexSet {
  const w = 512;
  const h = 1024;

  const paintBaseFire = (ctx: CanvasRenderingContext2D) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#ff6d00');
    grad.addColorStop(0.5, '#ffbe0b');
    grad.addColorStop(1, '#ff5400');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  };

  const drawBandages = (
    ctx: CanvasRenderingContext2D,
    mode: 'albedo' | 'emissive' | 'bump'
  ) => {
    const bands = 16;
    const stepY = h / bands;
    for (let pass = 0; pass < 2; pass++) {
      const dir = pass === 0 ? 1 : -1;
      for (let i = -2; i <= bands + 2; i++) {
        const y0 = i * stepY;
        const bandW = stepY * 0.64;
        const skew = dir * w * 0.32;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-64, y0);
        ctx.lineTo(w + 64, y0 + skew);
        ctx.lineTo(w + 64, y0 + skew + bandW);
        ctx.lineTo(-64, y0 + bandW);
        ctx.closePath();

        if (mode === 'albedo') {
          const g = ctx.createLinearGradient(0, y0, 0, y0 + bandW);
          if (pass === 0) {
            g.addColorStop(0, '#4c1d95');
            g.addColorStop(0.22, '#7e22ce');
            g.addColorStop(0.55, '#9333ea');
            g.addColorStop(0.84, '#6b21a8');
            g.addColorStop(1, '#3b0764');
          } else {
            g.addColorStop(0, '#581c87');
            g.addColorStop(0.25, '#8b3dff');
            g.addColorStop(0.56, '#a855f7');
            g.addColorStop(0.85, '#7e22ce');
            g.addColorStop(1, '#2e1065');
          }
          ctx.fillStyle = g;
          ctx.fill();

          // Cloth fold shadow border & subtle woven linen grain
          ctx.strokeStyle = 'rgba(18, 6, 36, 0.85)';
          ctx.lineWidth = 3.2;
          ctx.stroke();

          ctx.strokeStyle = 'rgba(233, 213, 255, 0.22)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-64, y0 + bandW * 0.28);
          ctx.lineTo(w + 64, y0 + skew + bandW * 0.28);
          ctx.stroke();
        } else if (mode === 'emissive') {
          // Bandages block the inner fire EXCEPT thin glowing gaps where triangles stay uncovered!
          ctx.fillStyle = '#06020a';
          ctx.fill();
        } else {
          // Raised cloth thickness in bump map
          const g = ctx.createLinearGradient(0, y0, 0, y0 + bandW);
          g.addColorStop(0, '#383838');
          g.addColorStop(0.2, '#c8c8c8');
          g.addColorStop(0.5, '#ececec');
          g.addColorStop(0.82, '#bcbcbc');
          g.addColorStop(1, '#2a2a2a');
          ctx.fillStyle = g;
          ctx.fill();
        }
        ctx.restore();
      }
    }
  };

  const map = createCanvasTex(w, h, (ctx) => {
    paintBaseFire(ctx);
    drawBandages(ctx, 'albedo');
  });

  const emissiveMap = createCanvasTex(w, h, (ctx) => {
    paintBaseFire(ctx);
    drawBandages(ctx, 'emissive');
  });

  const bumpMap = createCanvasTex(w, h, (ctx) => {
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, w, h);
    drawBandages(ctx, 'bump');
  }, false);

  for (const t of [map, emissiveMap, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  return { map, emissiveMap, bumpMap };
}

/**
 * Carved Glowing Jack-O'-Lantern Texture (supports both bright orange mini joint pumpkin
 * and gnarled dark-bark butt pommel pumpkin — carved menacing grin duplicated on both sides!).
 */
function createJackOLanternTextures(variant: 'mini_orange' | 'butt_bark'): HallowTexSet {
  const w = 512;
  const h = 256;
  const lobes = variant === 'mini_orange' ? 12 : 14;

  const drawFacePath = (ctx: CanvasRenderingContext2D, centerX: number, scale: number) => {
    const cy = h * 0.5;
    // Left sinister triangular eye
    ctx.beginPath();
    ctx.moveTo(centerX - 38 * scale, cy - 28 * scale);
    ctx.lineTo(centerX - 10 * scale, cy - 10 * scale);
    ctx.lineTo(centerX - 44 * scale, cy + 4 * scale);
    ctx.closePath();
    ctx.fill();

    // Right sinister triangular eye
    ctx.beginPath();
    ctx.moveTo(centerX + 38 * scale, cy - 28 * scale);
    ctx.lineTo(centerX + 10 * scale, cy - 10 * scale);
    ctx.lineTo(centerX + 44 * scale, cy + 4 * scale);
    ctx.closePath();
    ctx.fill();

    // Wicked triangular nose
    ctx.beginPath();
    ctx.moveTo(centerX, cy - 2 * scale);
    ctx.lineTo(centerX - 9 * scale, cy + 13 * scale);
    ctx.lineTo(centerX + 9 * scale, cy + 13 * scale);
    ctx.closePath();
    ctx.fill();

    // Jagged grinning jack-o'-lantern mouth with sculpted fangs!
    ctx.beginPath();
    ctx.moveTo(centerX - 54 * scale, cy + 16 * scale);
    ctx.lineTo(centerX - 34 * scale, cy + 32 * scale);
    ctx.lineTo(centerX - 24 * scale, cy + 20 * scale);
    ctx.lineTo(centerX - 12 * scale, cy + 36 * scale);
    ctx.lineTo(centerX, cy + 23 * scale);
    ctx.lineTo(centerX + 12 * scale, cy + 36 * scale);
    ctx.lineTo(centerX + 24 * scale, cy + 20 * scale);
    ctx.lineTo(centerX + 34 * scale, cy + 32 * scale);
    ctx.lineTo(centerX + 54 * scale, cy + 16 * scale);
    ctx.lineTo(centerX + 38 * scale, cy + 50 * scale);
    ctx.lineTo(centerX + 16 * scale, cy + 44 * scale);
    ctx.lineTo(centerX, cy + 54 * scale);
    ctx.lineTo(centerX - 16 * scale, cy + 44 * scale);
    ctx.lineTo(centerX - 38 * scale, cy + 50 * scale);
    ctx.closePath();
    ctx.fill();
  };

  const map = createCanvasTex(w, h, (ctx) => {
    // Base pumpkin skin / gnarled haunted bark
    if (variant === 'mini_orange') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#9a3412');
      grad.addColorStop(0.5, '#ea580c');
      grad.addColorStop(1, '#7c2d12');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#2a1814');
      grad.addColorStop(0.5, '#3b2421');
      grad.addColorStop(1, '#1e1010');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Pumpkin vertical ribs & gnarled bark veins
    for (let i = 0; i < lobes; i++) {
      const rx = (i / lobes) * w;
      const rw = w / lobes;
      const rg = ctx.createLinearGradient(rx, 0, rx + rw, 0);
      if (variant === 'mini_orange') {
        rg.addColorStop(0, 'rgba(42, 12, 2, 0.72)');
        rg.addColorStop(0.25, 'rgba(251, 146, 60, 0.45)');
        rg.addColorStop(0.55, 'rgba(234, 88, 12, 0.18)');
        rg.addColorStop(1, 'rgba(42, 12, 2, 0.72)');
      } else {
        rg.addColorStop(0, 'rgba(8, 4, 6, 0.85)');
        rg.addColorStop(0.32, 'rgba(116, 78, 68, 0.42)');
        rg.addColorStop(0.62, 'rgba(62, 38, 34, 0.25)');
        rg.addColorStop(1, 'rgba(8, 4, 6, 0.85)');
      }
      ctx.fillStyle = rg;
      ctx.fillRect(rx, 0, rw, h);
    }

    // Carved molten-gold jack-o'-lantern faces on BOTH sides (u = 0.25 and u = 0.75)
    for (const cx of [w * 0.25, w * 0.75]) {
      ctx.save();
      ctx.fillStyle = '#ff9900';
      drawFacePath(ctx, cx, variant === 'mini_orange' ? 1.05 : 1.15);
      ctx.fillStyle = '#fff3b0';
      drawFacePath(ctx, cx, variant === 'mini_orange' ? 0.88 : 0.96);
      ctx.restore();
    }
  });

  const emissiveMap = createCanvasTex(w, h, (ctx) => {
    ctx.fillStyle = variant === 'mini_orange' ? '#1c0700' : '#060202';
    ctx.fillRect(0, 0, w, h);

    // Subtle fiery crease shimmer between ribs on the mini pumpkin
    if (variant === 'mini_orange') {
      for (let i = 0; i < lobes; i++) {
        const rx = (i / lobes) * w;
        ctx.strokeStyle = 'rgba(255, 110, 10, 0.28)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx, h);
        ctx.stroke();
      }
    }

    // Blazing white-hot furnace eyes & toothy grin!
    for (const cx of [w * 0.25, w * 0.75]) {
      ctx.fillStyle = '#ff6a00';
      drawFacePath(ctx, cx, variant === 'mini_orange' ? 1.12 : 1.22);
      ctx.fillStyle = '#ffcf40';
      drawFacePath(ctx, cx, variant === 'mini_orange' ? 0.96 : 1.04);
      ctx.fillStyle = '#fff9d6';
      drawFacePath(ctx, cx, variant === 'mini_orange' ? 0.74 : 0.8);
    }
  });

  const bumpMap = createCanvasTex(w, h, (ctx) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < lobes; i++) {
      const rx = (i / lobes) * w;
      const rw = w / lobes;
      const rg = ctx.createLinearGradient(rx, 0, rx + rw, 0);
      rg.addColorStop(0, '#222222');
      rg.addColorStop(0.5, '#dcdcdc');
      rg.addColorStop(1, '#222222');
      ctx.fillStyle = rg;
      ctx.fillRect(rx, 0, rw, h);
    }
    for (const cx of [w * 0.25, w * 0.75]) {
      ctx.fillStyle = '#101010';
      drawFacePath(ctx, cx, variant === 'mini_orange' ? 1.05 : 1.15);
    }
  }, false);

  for (const t of [map, emissiveMap, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
  }
  return { map, emissiveMap, bumpMap };
}

/**
 * Builds an organically ribbed 3D pumpkin geometry oriented along the cue's -X axis
 * so the carved jack-o'-lantern faces stare outward perpendicular to the cue shaft!
 */
function buildSculptedPumpkinGeometry(
  radiusRadial: number,
  radiusAxial: number,
  lobes: number,
  ribDepth: number
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 42, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const theta = Math.atan2(z, x); // angle around sphere Y axis
    const lat = Math.acos(Math.max(-1, Math.min(1, y))); // 0 at pole, pi/2 at equator
    const eqWeight = Math.sin(lat);
    // Organic ribbed pumpkin lobes + subtle stem dimple at ends
    const rib = 1.0 + ribDepth * Math.abs(Math.cos(theta * lobes * 0.5)) * eqWeight;
    const flatten = 1.0 - 0.14 * Math.pow(Math.cos(lat), 2);
    pos.setXYZ(
      i,
      x * radiusRadial * rib * flatten,
      y * radiusAxial,
      z * radiusRadial * rib * flatten
    );
  }
  // Rotate so sphere Y axis lies along cue X axis (tip-to-butt) while equatorial faces point +Z / -Z!
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a curved crescent blazing flame-horn geometry sprouting out of the butt pumpkin pommel */
function buildBlazingFlameHornGeometry(startX: number): THREE.BufferGeometry {
  // Sweeps cleanly backward (-X) and curves dramatically upward/sideways into a hooked fiery crescent
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(startX, 0.0, 0.0),
    new THREE.Vector3(startX - 0.013, 0.0022, 0.0018),
    new THREE.Vector3(startX - 0.024, 0.0082, 0.0046),
    new THREE.Vector3(startX - 0.031, 0.0155, 0.0068),
    new THREE.Vector3(startX - 0.0285, 0.0222, 0.0055),
  ]);

  const tubularSegs = 28;
  const radialSegs = 12;
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const center = curve.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Taper smoothly from stout glowing base (6.8mm) to razor-sharp hooked flame tip (0.4mm)
    const r = 0.0068 * Math.pow(1 - u, 0.82) + 0.0004;

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const ang = v * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      // Slight elliptical flame-blade cross-section
      const rx = r * (1.0 + 0.14 * Math.cos(ang * 2));
      const px = center.x + rx * (cosA * N.x + sinA * B.x);
      const py = center.y + rx * (cosA * N.y + sinA * B.y);
      const pz = center.z + rx * (cosA * N.z + sinA * B.z);
      positions.push(px, py, pz);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a smooth helical ribbon strip geometry coiling around the cue axis */
function buildHelicalAuraRibbon(
  startX: number,
  endX: number,
  radiusStart: number,
  radiusEnd: number,
  turns: number,
  phaseOffset: number,
  ribbonWidth: number,
  segments = 64
): THREE.BufferGeometry {
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const x = startX + (endX - startX) * u;
    const angle = phaseOffset + u * Math.PI * 2 * turns;
    const env = Math.sin(u * Math.PI);
    const rad = radiusStart + (radiusEnd - radiusStart) * u + env * 0.0055;
    const cy = Math.sin(angle) * rad;
    const cz = Math.cos(angle) * rad;

    // Ribbon normal points radially outward, width runs tangentially + slightly axially
    const ty = Math.cos(angle);
    const tz = -Math.sin(angle);
    const halfW = ribbonWidth * (0.45 + 0.55 * env) * 0.5;

    const v0 = i * 2;
    const v1 = v0 + 1;
    positions[v0 * 3] = x - halfW * 0.35;
    positions[v0 * 3 + 1] = cy - ty * halfW;
    positions[v0 * 3 + 2] = cz - tz * halfW;

    positions[v1 * 3] = x + halfW * 0.35;
    positions[v1 * 3 + 1] = cy + ty * halfW;
    positions[v1 * 3 + 2] = cz + tz * halfW;

    uvs[v0 * 2] = u;
    uvs[v0 * 2 + 1] = 0;
    uvs[v1 * 2] = u;
    uvs[v1 * 2 + 1] = 1;

    if (i < segments) {
      const n0 = v0 + 2;
      const n1 = v0 + 3;
      indices.push(v0, n0, v1, n0, n1, v1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ============================================================================
 * LIVE ZERO-ALLOCATION ANIMATION RIG FOR HALLOW REAPER (LIMITED EDITION)
 * ============================================================================ */

interface AnimatedBat {
  root: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  orbitR: number;
  orbitSpeed: number;
  flapSpeed: number;
  phase: number;
  spanX: number;
}

interface EmberSeed {
  x0: number;
  angle: number;
  rad: number;
  speed: number;
  phase: number;
  size: number;
  mix: number; // <0.5 orange fire, >=0.5 violet spirit
}

export class HallowReaperRig {
  readonly group = new THREE.Group();
  private dualAuraMat: THREE.ShaderMaterial;
  private hornMat: THREE.ShaderMaterial;
  private ribbonMats: THREE.ShaderMaterial[] = [];
  private ribbonMeshes: THREE.Mesh[] = [];
  private glowMaterials: Array<{
    mat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
    base: number;
    boost: number;
    flickerAmp: number;
  }> = [];
  private bats: AnimatedBat[] = [];
  private emberPoints: THREE.Points;
  private emberPosAttr: THREE.BufferAttribute;
  private emberAlphaAttr: THREE.BufferAttribute;
  private emberSeeds: EmberSeed[] = [];
  private emberCount: number;

  // Equip wake-up & shot reaction animation state
  private pulseIntensity = 0;
  private pulsePos = 0;
  private pulseDir = 1;
  private hornBaseRotZ = 0;
  private hornMesh: THREE.Mesh;

  constructor(
    root: THREE.Group,
    glowMaterials: Array<{
      mat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
      base: number;
      boost: number;
      flickerAmp: number;
    }>,
    hornMesh: THREE.Mesh,
    hornMat: THREE.ShaderMaterial
  ) {
    this.group.name = 'HallowReaperLiveRig';
    this.glowMaterials = glowMaterials;
    this.hornMesh = hornMesh;
    this.hornBaseRotZ = hornMesh.rotation.z;
    this.hornMat = hornMat;

    // 1. Dual-Zone Living Aura Sheath (violet ghost mist over wrap + orange fire over forearm & pommel)
    this.dualAuraMat = createHallowDualAuraMaterial();
    const sheathGeo = new THREE.CylinderGeometry(0.0145, 0.032, 1.38, 28, 12, true);
    sheathGeo.rotateZ(-Math.PI / 2);
    const sheathMesh = new THREE.Mesh(sheathGeo, this.dualAuraMat);
    sheathMesh.position.x = -0.76;
    sheathMesh.renderOrder = 4;
    sheathMesh.name = 'HallowDualSpectralAura';
    this.group.add(sheathMesh);

    // 2. Three Helical 3D Spectral Mist & Fire Ribbons coiling around the cue
    const ribbonSpecs: Array<{
      startX: number;
      endX: number;
      rStart: number;
      rEnd: number;
      turns: number;
      phase: number;
      width: number;
      colA: [number, number, number];
      colB: [number, number, number];
      speed: number;
      alpha: number;
    }> = [
      // Violet ghost mist ribbon #1 sweeping around purple mummy wrap & butt pommel
      {
        startX: -0.84,
        endX: -1.43,
        rStart: 0.022,
        rEnd: 0.031,
        turns: 2.1,
        phase: 0.0,
        width: 0.015,
        colA: [0.68, 0.18, 1.65],
        colB: [1.15, 0.62, 1.95],
        speed: 0.92,
        alpha: 0.82,
      },
      // Violet ghost mist ribbon #2 counter-coiling for lush volumetric depth
      {
        startX: -0.88,
        endX: -1.44,
        rStart: 0.025,
        rEnd: 0.034,
        turns: -1.75,
        phase: Math.PI * 0.85,
        width: 0.013,
        colA: [0.55, 0.14, 1.45],
        colB: [1.35, 0.82, 2.05],
        speed: 0.74,
        alpha: 0.72,
      },
      // Blazing pumpkin-orange flame tendril coiling up the gnarled forearm & mid pumpkin
      {
        startX: -0.22,
        endX: -0.94,
        rStart: 0.012,
        rEnd: 0.024,
        turns: 2.4,
        phase: 1.2,
        width: 0.011,
        colA: [1.95, 0.42, 0.04],
        colB: [2.45, 1.55, 0.32],
        speed: 1.28,
        alpha: 0.86,
      },
    ];

    for (let i = 0; i < ribbonSpecs.length; i++) {
      const s = ribbonSpecs[i];
      const mat = createHallowRibbonMaterial(s.colA, s.colB, s.speed, s.alpha);
      const geo = buildHelicalAuraRibbon(s.startX, s.endX, s.rStart, s.rEnd, s.turns, s.phase, s.width);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 4;
      mesh.name = `HallowSpectralRibbon_${i}`;
      this.group.add(mesh);
      this.ribbonMats.push(mat);
      this.ribbonMeshes.push(mesh);
    }

    // 3. Four Articulated 3D Flapping Silhouette Bats orbiting the cobweb forearm & pumpkin joint
    const batMat = new THREE.MeshStandardMaterial({
      color: 0x0b0712,
      emissive: 0x3b1368,
      emissiveIntensity: 0.45,
      roughness: 0.55,
      metalness: 0.15,
      side: THREE.DoubleSide,
    });
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.0055, 0.005, 0.013, 0.0022);
    wingShape.quadraticCurveTo(0.009, -0.001, 0.008, -0.0042);
    wingShape.quadraticCurveTo(0.004, -0.0015, 0, -0.003);
    wingShape.closePath();
    const wingGeo = new THREE.ShapeGeometry(wingShape);
    const bodyGeo = new THREE.SphereGeometry(0.0024, 8, 6);

    const batSpecs = [
      { cx: -0.68, r: 0.032, speed: 1.15, flap: 13.5, phase: 0.2, spanX: 0.08 },
      { cx: -0.82, r: 0.038, speed: -0.92, flap: 15.2, phase: 2.1, spanX: 0.11 },
      { cx: -0.56, r: 0.029, speed: 1.38, flap: 14.0, phase: 4.0, spanX: 0.07 },
      { cx: -1.04, r: 0.042, speed: -1.05, flap: 12.6, phase: 5.3, spanX: 0.09 },
    ];
    for (let i = 0; i < batSpecs.length; i++) {
      const bs = batSpecs[i];
      const batRoot = new THREE.Group();
      batRoot.name = `HallowBat_${i}`;
      const body = new THREE.Mesh(bodyGeo, batMat);
      body.scale.set(1.3, 0.9, 0.9);
      batRoot.add(body);

      const leftWing = new THREE.Mesh(wingGeo, batMat);
      const rightWing = new THREE.Mesh(wingGeo, batMat);
      rightWing.scale.x = -1;
      batRoot.add(leftWing, rightWing);
      this.group.add(batRoot);

      this.bats.push({
        root: batRoot,
        leftWing,
        rightWing,
        centerX: bs.cx,
        orbitR: bs.r,
        orbitSpeed: bs.speed,
        flapSpeed: bs.flap,
        phase: bs.phase,
        spanX: bs.spanX,
      });
    }

    // 4. Secondary GPU Rising Ember & Soul-Mote Stream (56 particles, 1 draw call!)
    this.emberCount = 56;
    const positions = new Float32Array(this.emberCount * 3);
    const sizes = new Float32Array(this.emberCount);
    const alphas = new Float32Array(this.emberCount);
    const mixes = new Float32Array(this.emberCount);

    for (let i = 0; i < this.emberCount; i++) {
      const h1 = Math.sin(i * 12.9898 + 1.3) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 78.233 + 4.7) * 43758.5453;
      const r2 = h2 - Math.floor(h2);
      const h3 = Math.sin(i * 39.425 + 9.1) * 43758.5453;
      const r3 = h3 - Math.floor(h3);

      // 65% blazing orange-gold embers along forearm/pommel horn, 35% violet sparks along purple wrap
      const isViolet = i % 3 === 0;
      const x0 = isViolet
        ? -(0.88 + r1 * 0.50)
        : i % 5 === 0
          ? -(1.36 + r1 * 0.11) // Concentrated blazing sparks around the butt pumpkin & horn!
          : -(0.22 + r1 * 0.72);
      const seed: EmberSeed = {
        x0,
        angle: r2 * Math.PI * 2,
        rad: 0.015 + r3 * 0.026,
        speed: 0.55 + r2 * 0.85,
        phase: r3 * Math.PI * 2,
        size: 0.011 + r1 * 0.014,
        mix: isViolet ? 0.85 : 0.18,
      };
      this.emberSeeds.push(seed);
      sizes[i] = seed.size;
      alphas[i] = 0.75;
      mixes[i] = seed.mix;
    }

    const emberGeo = new THREE.BufferGeometry();
    this.emberPosAttr = new THREE.BufferAttribute(positions, 3);
    this.emberAlphaAttr = new THREE.BufferAttribute(alphas, 1);
    emberGeo.setAttribute('position', this.emberPosAttr);
    emberGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    emberGeo.setAttribute('aAlpha', this.emberAlphaAttr);
    emberGeo.setAttribute('aMix', new THREE.BufferAttribute(mixes, 1));

    const emberMat = createHallowEmberPointsMaterial();
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.emberPoints.frustumCulled = false;
    this.emberPoints.renderOrder = 5;
    this.emberPoints.name = 'HallowEmberSparks';
    this.group.add(this.emberPoints);

    root.add(this.group);
  }

  /** Dramatic haunted ignition surge sweeping from curved horn -> mummy wrap -> tip on equip */
  triggerEquipWake(): void {
    this.pulseIntensity = 1.35;
    this.pulsePos = 0.0;
    this.pulseDir = 1;
  }

  /** Fiery jack-o'-lantern surge pulsing on cue strike */
  triggerShotReaction(power01 = 0.8): void {
    this.pulseIntensity = Math.min(1.6, 0.7 + power01 * 0.9);
    this.pulsePos = 0.08;
    this.pulseDir = 1;
  }

  update(dt: number, elapsedTime: number, charge01: number, quality: QualityPreset): void {
    const isLow = quality === 'performance';

    // Advance equip/shot traveling wave
    if (this.pulseIntensity > 0.005) {
      this.pulsePos += dt * 1.65 * this.pulseDir;
      this.pulseIntensity = Math.max(0, this.pulseIntensity - dt * 1.18);
    }

    // 1. Update dual-zone spectral mist & fire aura sheath
    this.dualAuraMat.uniforms.uTime.value = elapsedTime;
    this.dualAuraMat.uniforms.uCharge.value = charge01;
    this.dualAuraMat.uniforms.uPulse.value = this.pulseIntensity;
    this.dualAuraMat.uniforms.uPulsePos.value = Math.min(1.1, this.pulsePos);
    this.dualAuraMat.uniforms.uIntensity.value = isLow ? 0.72 : 1.08;

    // 2. Update blazing curved butt flame horn + subtle living heat sway
    this.hornMat.uniforms.uTime.value = elapsedTime;
    this.hornMat.uniforms.uCharge.value = charge01;
    this.hornMat.uniforms.uPulse.value = this.pulseIntensity;
    const hornScale = 1.0 + charge01 * 0.09 + this.pulseIntensity * 0.07 + Math.sin(elapsedTime * 7.2) * 0.018;
    this.hornMesh.scale.set(hornScale, hornScale, hornScale);
    this.hornMesh.rotation.z = this.hornBaseRotZ + Math.sin(elapsedTime * 4.5) * 0.025;

    // 3. Rotate & animate helical spectral violet + flame ribbons
    for (let i = 0; i < this.ribbonMats.length; i++) {
      const visible = !isLow || i !== 1;
      this.ribbonMeshes[i].visible = visible;
      if (!visible) continue;
      const rm = this.ribbonMats[i];
      rm.uniforms.uTime.value = elapsedTime;
      rm.uniforms.uCharge.value = charge01;
      rm.uniforms.uPulse.value = this.pulseIntensity;
      this.ribbonMeshes[i].rotation.x =
        elapsedTime * (i === 1 ? -0.42 : 0.52) * (1 + charge01 * 0.85);
    }

    // 4. Organic jack-o'-lantern furnace flicker + power-charge flare on carved eyes, grins & forearm veins
    const flicker =
      0.88 +
      0.08 * Math.sin(elapsedTime * 11.3) +
      0.04 * Math.sin(elapsedTime * 23.7 + 1.1);
    for (let i = 0; i < this.glowMaterials.length; i++) {
      const g = this.glowMaterials[i];
      const baseTarget = g.base + (g.boost - g.base) * Math.min(1, charge01 + this.pulseIntensity * 0.55);
      g.mat.emissiveIntensity = baseTarget * (1.0 - g.flickerAmp + g.flickerAmp * flicker);
    }

    // 5. Orbit & flap the 3D miniature silhouette bats around the cobwebbed forearm
    for (let i = 0; i < this.bats.length; i++) {
      const b = this.bats[i];
      const showBat = !isLow || i < 2;
      b.root.visible = showBat;
      if (!showBat) continue;

      const t = elapsedTime * b.orbitSpeed * (1 + charge01 * 0.9) + b.phase;
      const rad = b.orbitR * (1.0 - charge01 * 0.14) + Math.sin(t * 2.1) * 0.0045;
      const bx = b.centerX + Math.sin(t * 0.65) * b.spanX;
      const by = Math.sin(t) * rad + 0.006;
      const bz = Math.cos(t) * rad;
      b.root.position.set(bx, by, bz);

      // Bank smoothly along orbital velocity tangent
      b.root.rotation.set(t + Math.PI * 0.5, Math.cos(t * 0.65) * 0.45, Math.sin(t * 1.3) * 0.28);

      // Crisp articulated bat wing flap
      const flap = Math.sin(elapsedTime * b.flapSpeed * (1 + charge01 * 0.45) + b.phase) * 0.82;
      b.leftWing.rotation.y = flap;
      b.rightWing.rotation.y = -flap;
    }

    // 6. Animate rising blazing embers & violet soul sparks (zero allocations)
    const activeEmbers = isLow ? Math.floor(this.emberCount * 0.5) : this.emberCount;
    const posArr = this.emberPosAttr.array as Float32Array;
    const alphaArr = this.emberAlphaAttr.array as Float32Array;
    const speedMul = 1.0 + charge01 * 1.45 + this.pulseIntensity * 0.9;

    for (let i = 0; i < this.emberCount; i++) {
      if (i >= activeEmbers) {
        alphaArr[i] = 0;
        continue;
      }
      const s = this.emberSeeds[i];
      const life = (elapsedTime * s.speed * 0.58 * speedMul + s.phase) % 1;
      const env = Math.sin(life * Math.PI);
      const ang = s.angle + elapsedTime * (s.mix > 0.5 ? -0.95 : 1.15) + life * 2.2;
      const rad = s.rad * (0.78 + life * 0.82) + charge01 * 0.005;

      // Drifting gently along shaft while rising slightly outward
      posArr[i * 3] = s.x0 + (s.mix > 0.5 ? -life * 0.09 : life * 0.14);
      posArr[i * 3 + 1] = Math.sin(ang) * rad + life * 0.022;
      posArr[i * 3 + 2] = Math.cos(ang) * rad;
      alphaArr[i] = env * (0.68 + charge01 * 0.32 + this.pulseIntensity * 0.25);
    }
    this.emberPosAttr.needsUpdate = true;
    this.emberAlphaAttr.needsUpdate = true;
  }
}

/* ============================================================================
 * COMPLETE 3D HALLOW REAPER CUE BUILDER (1:1 FROM CONCEPT SHEET)
 * ============================================================================ */

export function buildHallowReaperCue(root: THREE.Group): {
  rig: HallowReaperRig;
  noiseTex: THREE.DataTexture;
} {
  const addSeg = (
    startDist: number,
    endDist: number,
    rTip: number,
    rButt: number,
    mat: THREE.Material,
    radialSegs = 28,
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
    segs = 28,
    name?: string
  ): THREE.Mesh => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, segs), mat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = -xDist;
    if (name) ring.name = name;
    root.add(ring);
    return ring;
  };

  const glowMaterials: Array<{
    mat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
    base: number;
    boost: number;
    flickerAmp: number;
  }> = [];

  // Shared metallic iron/gunmetal & emerald pumpkin-stem accent materials
  const gunmetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x525866,
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });

  const darkIronMat = new THREE.MeshPhysicalMaterial({
    color: 0x262934,
    metalness: 0.86,
    roughness: 0.3,
    clearcoat: 0.5,
  });

  const stemGreenMat = new THREE.MeshStandardMaterial({
    color: 0x2f7d32,
    emissive: 0x164a1a,
    emissiveIntensity: 0.35,
    roughness: 0.52,
    metalness: 0.12,
  });

  // 1. Tip & Brushed Gunmetal Ferrule (0.000..0.032m)
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x252d3d,
    roughness: 0.84,
    metalness: 0.0,
  });
  const tipDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.0063, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    tipMat
  );
  tipDome.rotation.z = -Math.PI / 2;
  tipDome.position.x = -0.0062;
  tipDome.name = 'HallowTip';
  root.add(tipDome);
  addSeg(0.006, 0.009, 0.0063, 0.0064, darkIronMat, 20);
  addSeg(0.009, 0.030, 0.0064, 0.0068, gunmetalMat, 24, 'HallowFerrule');
  addRing(0.030, 0.007, 0.0006, darkIronMat, 20);

  // 2. Dark Charred Gnarled Shaft + Molten Flame-Vein Forearm + Silver Cobwebs (0.030..0.856m)
  const forearmTex = createHallowForearmTextures();
  const forearmMat = new THREE.MeshPhysicalMaterial({
    map: forearmTex.map,
    emissive: new THREE.Color(0xff7700),
    emissiveMap: forearmTex.emissiveMap,
    emissiveIntensity: 1.55,
    bumpMap: forearmTex.bumpMap,
    bumpScale: 0.0018,
    roughness: 0.34,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22,
  });
  glowMaterials.push({ mat: forearmMat, base: 1.55, boost: 2.75, flickerAmp: 0.22 });
  addSeg(0.030, 0.856, 0.0068, 0.0136, forearmMat, 32, 'HallowGnarledForearm');

  // Sculpted 3D molten-orange carved flame roots winding in relief around the forearm (0.43..0.72m)
  const flameRootMat = new THREE.MeshStandardMaterial({
    color: 0xff8c1a,
    emissive: 0xff5a00,
    emissiveIntensity: 1.75,
    roughness: 0.26,
    metalness: 0.05,
  });
  glowMaterials.push({ mat: flameRootMat, base: 1.75, boost: 3.1, flickerAmp: 0.26 });

  for (let k = 0; k < 3; k++) {
    const pts: THREE.Vector3[] = [];
    const baseAng = (k / 3) * Math.PI * 2;
    for (let s = 0; s <= 18; s++) {
      const u = s / 18;
      const xDist = 0.43 + u * 0.285;
      const shaftR = 0.0068 + ((xDist - 0.03) / 0.826) * (0.0136 - 0.0068) + 0.00055;
      const ang = baseAng + u * Math.PI * 2.15 + Math.sin(u * Math.PI * 3.0) * 0.35;
      pts.push(new THREE.Vector3(-xDist, Math.sin(ang) * shaftR, Math.cos(ang) * shaftR));
    }
    const rootCurve = new THREE.CatmullRomCurve3(pts);
    const rootTube = new THREE.Mesh(
      new THREE.TubeGeometry(rootCurve, 32, 0.00082, 6, false),
      flameRootMat
    );
    rootTube.name = `HallowFlameRoot_${k}`;
    root.add(rootTube);
  }

  // 3. Carved Glowing Mini Jack-O'-Lantern Joint Orb + Gunmetal & Green-Stem Collars (0.856..0.916m)
  addRing(0.856, 0.0144, 0.0014, gunmetalMat, 28, 'HallowJointCollarFront');
  addRing(0.861, 0.0142, 0.0011, stemGreenMat, 24, 'HallowJointPumpkinStem');

  const miniPumpkinTex = createJackOLanternTextures('mini_orange');
  const miniPumpkinMat = new THREE.MeshPhysicalMaterial({
    map: miniPumpkinTex.map,
    emissive: new THREE.Color(0xff9200),
    emissiveMap: miniPumpkinTex.emissiveMap,
    emissiveIntensity: 1.85,
    bumpMap: miniPumpkinTex.bumpMap,
    bumpScale: 0.0022,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24,
  });
  glowMaterials.push({ mat: miniPumpkinMat, base: 1.85, boost: 3.25, flickerAmp: 0.24 });

  const miniPumpkinMesh = new THREE.Mesh(
    buildSculptedPumpkinGeometry(0.0196, 0.028, 12, 0.095),
    miniPumpkinMat
  );
  miniPumpkinMesh.position.x = -0.886;
  miniPumpkinMesh.castShadow = true;
  miniPumpkinMesh.name = 'HallowMiniPumpkinJoint';
  root.add(miniPumpkinMesh);
  addRing(0.915, 0.0149, 0.0015, gunmetalMat, 28, 'HallowJointCollarRear');

  // 4. Royal Amethyst Criss-Cross Mummy-Wrap Handle with Glowing Fire Cracks (0.915..1.352m)
  const wrapTex = createHallowMummyWrapTextures();
  const wrapMat = new THREE.MeshPhysicalMaterial({
    map: wrapTex.map,
    emissive: new THREE.Color(0xff7700),
    emissiveMap: wrapTex.emissiveMap,
    emissiveIntensity: 1.45,
    bumpMap: wrapTex.bumpMap,
    bumpScale: 0.0028,
    roughness: 0.56,
    metalness: 0.06,
    clearcoat: 0.18,
    clearcoatRoughness: 0.45,
  });
  glowMaterials.push({ mat: wrapMat, base: 1.45, boost: 2.55, flickerAmp: 0.18 });
  addSeg(0.915, 1.352, 0.0141, 0.0168, wrapMat, 32, 'HallowPurpleMummyWrap');

  // Physical raised 3D purple cloth wrap straps crisscrossing the handle (matches 3/4 VIEW & BUTT CLOSE-UP!)
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x8b3dff,
    emissive: 0x3b0764,
    emissiveIntensity: 0.32,
    roughness: 0.62,
    metalness: 0.04,
  });
  for (let dir of [1, -1]) {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 44; s++) {
      const u = s / 44;
      const xDist = 0.924 + u * 0.418;
      const r = 0.0141 + ((xDist - 0.915) / 0.437) * (0.0168 - 0.0141) + 0.00055;
      const ang = dir * u * Math.PI * 2 * 5.5 + (dir > 0 ? 0 : Math.PI * 0.5);
      pts.push(new THREE.Vector3(-xDist, Math.sin(ang) * r, Math.cos(ang) * r));
    }
    const strapCurve = new THREE.CatmullRomCurve3(pts);
    const strap = new THREE.Mesh(
      new THREE.TubeGeometry(strapCurve, 72, 0.00072, 6, false),
      strapMat
    );
    strap.name = dir > 0 ? 'HallowMummyStrapCW' : 'HallowMummyStrapCCW';
    root.add(strap);
  }
  addRing(1.350, 0.0174, 0.0014, darkIronMat, 28, 'HallowPommelCollar');

  // 5. Sculpted Gnarled Wood Jack-O'-Lantern Butt Pommel (1.352..1.428m — BUTT CLOSE-UP!)
  const buttPumpkinTex = createJackOLanternTextures('butt_bark');
  const buttPumpkinMat = new THREE.MeshPhysicalMaterial({
    map: buttPumpkinTex.map,
    emissive: new THREE.Color(0xff8400),
    emissiveMap: buttPumpkinTex.emissiveMap,
    emissiveIntensity: 2.05,
    bumpMap: buttPumpkinTex.bumpMap,
    bumpScale: 0.0032,
    roughness: 0.44,
    metalness: 0.08,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
  });
  glowMaterials.push({ mat: buttPumpkinMat, base: 2.05, boost: 3.5, flickerAmp: 0.26 });

  const buttPommelMesh = new THREE.Mesh(
    buildSculptedPumpkinGeometry(0.0252, 0.039, 14, 0.115),
    buttPumpkinMat
  );
  buttPommelMesh.position.x = -1.388;
  buttPommelMesh.castShadow = true;
  buttPommelMesh.name = 'HallowButtPumpkinPommel';
  root.add(buttPommelMesh);

  // 6. Blazing Curved Crescent Flame Horn Sprouting from Pommel Apex (1.422..1.458m — BUTT CLOSE-UP!)
  const hornMat = createHallowHornMaterial();
  const hornMesh = new THREE.Mesh(buildBlazingFlameHornGeometry(-1.423), hornMat);
  hornMesh.name = 'HallowBlazingFlameHorn';
  root.add(hornMesh);

  // 7. Attach Live Multi-Layer Aura, Helical Ribbons, Orbiting Flapping Bats & Ember Stream
  const rig = new HallowReaperRig(root, glowMaterials, hornMesh, hornMat);
  return { rig, noiseTex: getSharedVfxNoiseTexture() };
}

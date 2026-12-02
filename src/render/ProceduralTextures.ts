import * as THREE from 'three';
import { BALL_COLORS } from '../core/constants';
import type { BallId } from '../core/types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

/**
 * Generates crisp, memory-efficient procedural PBR color textures for all 16 balls,
 * worsted baize cloth, wood grain, carbon fiber, basalt, ice, marble, and celestial lacquer.
 */
export function createBallTexture(id: BallId): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const info = BALL_COLORS[id];

  // Base cream-white resin
  ctx.fillStyle = '#F5F2EA';
  ctx.fillRect(0, 0, 512, 256);

  if (id === 0) {
    // Pro-Cup cue ball with 6 subtle burgundy alignment dots (lets player read spin!)
    ctx.fillStyle = '#B8292F';
    const dots: Array<[number, number]> = [
      [128, 128],
      [384, 128],
      [256, 128],
      [0, 128],
      [256, 36],
      [256, 220],
    ];
    for (const [x, y] of dots) {
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (info.stripe) {
    // Classic tournament center stripe band
    ctx.fillStyle = info.primary;
    ctx.fillRect(0, 62, 512, 132);
    // Crisp dark micro-hairline at band edges for photoreal contrast
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 61, 512, 2);
    ctx.fillRect(0, 193, 512, 2);
  } else {
    // Solid ball color
    ctx.fillStyle = info.primary;
    ctx.fillRect(0, 0, 512, 256);
  }

  // Dual opposite number medallions for visibility from every angle
  if (id !== 0) {
    const centers = [128, 384];
    for (const cx of centers) {
      ctx.fillStyle = '#F7F4EC';
      ctx.beginPath();
      ctx.arc(cx, 128, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#121215';
      ctx.font = '700 36px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(id), cx, 129);

      // Tournament underline on 6 and 9
      if (id === 6 || id === 9) {
        ctx.fillRect(cx - 11, 149, 22, 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createFeltTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 512);

  // Base cloth tone with subtle overhead pool-lamp radial illumination falloff
  const grad = ctx.createRadialGradient(512, 256, 60, 512, 256, 560);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(1, secondaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle worsted wool directional weave
  ctx.fillStyle = 'rgba(255,255,255,0.022)';
  for (let y = 0; y < 512; y += 3) {
    ctx.fillRect(0, y, 1024, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.03)';
  for (let x = 0; x < 1024; x += 4) {
    ctx.fillRect(x, 0, 1, 512);
  }

  // Soft perimeter cushion shadow (ambient occlusion along rails)
  const borderW = 28;
  const topGrad = ctx.createLinearGradient(0, 0, 0, borderW);
  topGrad.addColorStop(0, 'rgba(0,0,0,0.34)');
  topGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 1024, borderW);

  const botGrad = ctx.createLinearGradient(0, 512, 0, 512 - borderW);
  botGrad.addColorStop(0, 'rgba(0,0,0,0.34)');
  botGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, 512 - borderW, 1024, borderW);

  const leftGrad = ctx.createLinearGradient(0, 0, borderW, 0);
  leftGrad.addColorStop(0, 'rgba(0,0,0,0.34)');
  leftGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, borderW, 512);

  const rightGrad = ctx.createLinearGradient(1024, 0, 1024 - borderW, 0);
  rightGrad.addColorStop(0, 'rgba(0,0,0,0.34)');
  rightGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(1024 - borderW, 0, borderW, 512);

  // Regulation Head String (Baulk Line at x = 25% of playing length)
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(256, 10);
  ctx.lineTo(256, 502);
  ctx.stroke();

  // Head spot (x = 25%) & Foot spot (x = 75%)
  for (const sx of [256, 768]) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(sx, 256, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Subtle center club medallion watermark (ultra-low contrast so ball visibility stays 100%)
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(512, 256, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 256, 44, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createSurfaceTexture(
  kind: 'wood' | 'carbon' | 'stone' | 'ice' | 'marble' | 'celestial' | 'metal' | 'felt',
  primaryHex: string,
  secondaryHex = '#111114'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 512, 512);

  if (kind === 'wood') {
    for (let y = 0; y < 512; y += 2) {
      const wave = Math.sin(y * 0.045) * 14 + Math.sin(y * 0.14) * 5;
      ctx.strokeStyle = y % 6 === 0 ? secondaryHex : 'rgba(255,220,175,0.055)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + wave, 340, y - wave, 512, y);
      ctx.stroke();
    }
  } else if (kind === 'carbon') {
    const step = 12;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        ctx.fillStyle = alt ? 'rgba(255,255,255,0.075)' : 'rgba(0,0,0,0.28)';
        ctx.fillRect(x, y, step * 0.5, step);
        ctx.fillStyle = alt ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(x + step * 0.5, y, step * 0.5, step);
      }
    }
  } else if (kind === 'stone') {
    for (let i = 0; i < 650; i++) {
      const x = (i * 97) % 512;
      const y = (i * 151) % 512;
      const r = 3 + (i % 14);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.045)';
      ctx.fillRect(x, y, r, r * 0.7);
    }
    // Subtle dark volcanic fracture lines
    ctx.strokeStyle = 'rgba(234,107,44,0.16)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.moveTo(0, 60 + k * 95);
      ctx.lineTo(180, 90 + k * 90);
      ctx.lineTo(360, 45 + k * 92);
      ctx.lineTo(512, 85 + k * 88);
      ctx.stroke();
    }
  } else if (kind === 'ice') {
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, primaryHex);
    g.addColorStop(0.5, '#CFE8F7');
    g.addColorStop(1, secondaryHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 73) % 512, 0);
      ctx.lineTo((i * 131 + 90) % 512, 512);
      ctx.stroke();
    }
  } else if (kind === 'marble') {
    ctx.strokeStyle = 'rgba(218,210,235,0.18)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 62);
      ctx.bezierCurveTo(160, i * 50 + 48, 340, i * 70 - 40, 512, i * 58 + 20);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(167,139,250,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 90, 0);
      ctx.bezierCurveTo(i * 80 + 50, 180, i * 95 - 40, 360, i * 85 + 30, 512);
      ctx.stroke();
    }
  } else if (kind === 'celestial') {
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, primaryHex);
    g.addColorStop(0.5, secondaryHex);
    g.addColorStop(1, '#0F1326');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 120; i++) {
      const x = (i * 197 + 23) % 512;
      const y = (i * 313 + 71) % 512;
      const r = i % 7 === 0 ? 1.8 : 0.9;
      ctx.fillStyle = i % 5 === 0 ? 'rgba(226,201,138,0.55)' : 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-craft procedural billiard shaft texture (fine birdseye Canadian maple, 3K aerospace carbon,
 * frosted cryo grain, forged Damascus obsidian, gilded solar maple, celestial sapphire, or dark matter).
 */
export function createCueShaftTexture(
  style: 'maple' | 'carbon' | 'ice' | 'obsidian' | 'solar' | 'storm' | 'celestial' | 'eclipse' | 'crystal',
  baseHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);

  if (style === 'maple' || style === 'solar') {
    // Rich birdseye maple longitudinal wood grain with subtle satin warmth
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.5, style === 'solar' ? '#F6DFAF' : '#F0D9B5');
    grad.addColorStop(1, baseHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    for (let y = 0; y < 256; y += 3) {
      const wave = Math.sin(y * 0.09) * 8 + Math.cos(y * 0.21) * 3;
      ctx.strokeStyle =
        y % 9 === 0
          ? style === 'solar'
            ? 'rgba(180,120,30,0.22)'
            : 'rgba(130,90,45,0.18)'
          : 'rgba(255,245,220,0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + wave, 340, y - wave, 512, y);
      ctx.stroke();
    }
    // Delicate birdseye figure flecks
    for (let i = 0; i < 36; i++) {
      const bx = (i * 137 + 19) % 512;
      const by = (i * 71 + 11) % 256;
      ctx.strokeStyle = 'rgba(125,82,36,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, by, 2.5 + (i % 3), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (style === 'carbon' || style === 'storm') {
    // Tight 3K directional twill carbon weave
    const step = 8;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 512; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        ctx.fillStyle = alt ? 'rgba(255,255,255,0.085)' : 'rgba(0,0,0,0.34)';
        ctx.fillRect(x, y, step * 0.55, step);
        ctx.fillStyle = alt ? 'rgba(0,0,0,0.26)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(x + step * 0.55, y, step * 0.45, step);
      }
    }
    if (style === 'storm') {
      // Hairline ionized cobalt power traces running along the shaft
      ctx.strokeStyle = accentHex;
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 4; k++) {
        const y = 32 + k * 64;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(180, y + 4);
        ctx.lineTo(340, y - 4);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  } else if (style === 'ice' || style === 'crystal') {
    const g = ctx.createLinearGradient(0, 0, 512, 256);
    g.addColorStop(0, baseHex);
    g.addColorStop(0.5, '#F4FAFF');
    g.addColorStop(1, accentHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 61) % 512, 0);
      ctx.lineTo((i * 113 + 70) % 512, 256);
      ctx.stroke();
    }
  } else {
    // Forged Damascus / Obsidian / Celestial / Eclipse dark-matter shaft
    for (let y = 0; y < 256; y += 3) {
      const wave = Math.sin(y * 0.08) * 16 + Math.sin(y * 0.22) * 5;
      ctx.strokeStyle =
        y % 12 === 0
          ? style === 'eclipse'
            ? 'rgba(244,63,94,0.18)'
            : style === 'celestial'
              ? 'rgba(245,208,138,0.18)'
              : 'rgba(255,255,255,0.07)'
          : 'rgba(255,255,255,0.03)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + wave, 340, y - wave, 512, y);
      ctx.stroke();
    }
    if (style === 'celestial' || style === 'eclipse') {
      for (let i = 0; i < 70; i++) {
        const sx = (i * 193 + 17) % 512;
        const sy = (i * 89 + 31) % 256;
        ctx.fillStyle =
          style === 'eclipse'
            ? i % 3 === 0
              ? 'rgba(244,63,94,0.45)'
              : 'rgba(167,139,250,0.35)'
            : i % 4 === 0
              ? 'rgba(245,208,138,0.58)'
              : 'rgba(255,255,255,0.42)';
        ctx.beginPath();
        ctx.arc(sx, sy, i % 7 === 0 ? 1.7 : 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tactile cue handle wrap texture: authentic double-pressed Irish linen, pebbled leather,
 * CNC diamond knurling, or braided silk cord.
 */
export function createCueWrapTexture(
  kind: 'linen' | 'leather' | 'knurl' | 'silk',
  baseHex: string,
  fleckHex: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (kind === 'linen') {
    // Tightly wound Irish linen thread grooves + subtle contrasting speckling
    for (let x = 0; x < 256; x += 2) {
      ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, 0, 1, 256);
    }
    ctx.fillStyle = fleckHex;
    ctx.globalAlpha = 0.28;
    for (let i = 0; i < 240; i++) {
      const fx = (i * 53) % 256;
      const fy = (i * 97 + 13) % 256;
      ctx.fillRect(fx, fy, 2, 5);
    }
    ctx.globalAlpha = 1;
  } else if (kind === 'knurl') {
    // Precision machined cross-hatched diamond grip knurling
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.2;
    for (let i = -256; i < 512; i += 10) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 256, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }
  } else if (kind === 'silk') {
    // Braided dark ceremonial silk wrap with subtle metallic thread glint
    for (let x = 0; x < 256; x += 6) {
      ctx.strokeStyle = x % 12 === 0 ? fleckHex : 'rgba(255,255,255,0.08)';
      ctx.globalAlpha = x % 12 === 0 ? 0.35 : 0.6;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let y = 0; y <= 256; y += 16) {
        const dx = Math.sin(y * 0.16 + x) * 2.5;
        if (y === 0) ctx.moveTo(x + dx, y);
        else ctx.lineTo(x + dx, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else {
    // Pebbled genuine calfskin leather grain
    for (let i = 0; i < 520; i++) {
      const lx = (i * 73) % 256;
      const ly = (i * 131 + 17) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Handcrafted tournament forearm & butt inlay texture with sharp splice points,
 * decorative trim rings, filigree diamonds, or glowing elemental runes.
 */
export function createCueInlayTexture(
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  motif: 'classic' | 'cyber' | 'flame' | 'frost' | 'solar' | 'storm' | 'celestial' | 'eclipse'
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture | null } {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [emCanvas, emCtx] = makeCanvas(512, 512);
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 512, 512);

  // Rich lacquered base gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(0.5, secondaryHex);
  grad.addColorStop(1, primaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle depth sheen lines along the circumference
  for (let y = 0; y < 512; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y, 512, 2);
  }

  // Twin precision metallic band trim rings near top and bottom of cylinder UV (v = 0.06 & v = 0.94)
  for (const ry of [24, 42, 470, 488]) {
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, ry, 512, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, ry, 512, 1.5);
  }

  let hasEmissive = false;

  // 4-point or 6-point classic tournament veneer spear points around circumference (u = 0..512)
  const points = motif === 'celestial' || motif === 'solar' || motif === 'eclipse' ? 6 : 4;
  const span = 512 / points;

  for (let i = 0; i < points; i++) {
    const cx = (i + 0.5) * span;

    // Outer dark veneer miter border
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.moveTo(cx, 68);
    ctx.lineTo(cx + span * 0.34, 446);
    ctx.lineTo(cx - span * 0.34, 446);
    ctx.closePath();
    ctx.fill();

    // Inner bright inlay spear
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(cx, 88);
    ctx.lineTo(cx + span * 0.24, 442);
    ctx.lineTo(cx - span * 0.24, 442);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Center dark core spear with diamond / rune emblem inside
    ctx.fillStyle = primaryHex;
    ctx.beginPath();
    ctx.moveTo(cx, 128);
    ctx.lineTo(cx + span * 0.14, 438);
    ctx.lineTo(cx - span * 0.14, 438);
    ctx.closePath();
    ctx.fill();

    // Central diamond jewel / glyph inlay
    ctx.fillStyle = '#FFF7E8';
    ctx.beginPath();
    ctx.moveTo(cx, 224);
    ctx.lineTo(cx + 12, 260);
    ctx.lineTo(cx, 296);
    ctx.lineTo(cx - 12, 260);
    ctx.closePath();
    ctx.fill();

    if (
      motif === 'flame' ||
      motif === 'solar' ||
      motif === 'storm' ||
      motif === 'celestial' ||
      motif === 'eclipse' ||
      motif === 'cyber'
    ) {
      hasEmissive = true;
      emCtx.strokeStyle = accentHex;
      emCtx.lineWidth = motif === 'storm' ? 4 : 3;
      emCtx.beginPath();
      emCtx.moveTo(cx, 88);
      emCtx.lineTo(cx + span * 0.22, 438);
      emCtx.moveTo(cx, 88);
      emCtx.lineTo(cx - span * 0.22, 438);
      emCtx.stroke();

      emCtx.fillStyle = accentHex;
      emCtx.beginPath();
      emCtx.moveTo(cx, 228);
      emCtx.lineTo(cx + 9, 260);
      emCtx.lineTo(cx, 292);
      emCtx.lineTo(cx - 9, 260);
      emCtx.closePath();
      emCtx.fill();
    }
  }

  if (motif === 'storm' || motif === 'eclipse') {
    // Crackling conduits / event-horizon veins around circumference
    hasEmissive = true;
    emCtx.strokeStyle = accentHex;
    emCtx.lineWidth = 2.5;
    for (let k = 0; k < 3; k++) {
      const yBase = 150 + k * 110;
      emCtx.beginPath();
      emCtx.moveTo(0, yBase);
      for (let x = 32; x <= 512; x += 32) {
        emCtx.lineTo(x, yBase + Math.sin(x * 0.08 + k * 2.1) * 14);
      }
      emCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  let emissiveMap: THREE.CanvasTexture | null = null;
  if (hasEmissive) {
    emissiveMap = new THREE.CanvasTexture(emCanvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
    emissiveMap.needsUpdate = true;
  }

  return { map, emissiveMap };
}

let cachedVfxNoise: THREE.DataTexture | null = null;

/**
 * Tiling 128×128 RGBA fbm noise texture adapted from game-vfx runtime (shared singleton, zero leaks).
 * Used by flowing aura sheaths, energy ribbons, and rune circle shaders.
 */
export function getSharedVfxNoiseTexture(): THREE.DataTexture {
  if (cachedVfxNoise) return cachedVfxNoise;
  const N = 128;
  const data = new Uint8Array(N * N * 4);
  let seed = 0x51a7c3d9;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(N * N);
    let amp = 1;
    let total = 0;
    for (let o = 0; o < 5; o++) {
      const cells = 4 << o;
      const lat = new Float32Array(cells * cells);
      for (let k = 0; k < lat.length; k++) lat[k] = rand();
      const step = N / cells;
      for (let y = 0; y < N; y++) {
        const fy = y / step;
        const y0 = Math.floor(fy);
        const ty = fy - y0;
        const sy = ty * ty * (3 - 2 * ty);
        const row0 = (y0 % cells) * cells;
        const row1 = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < N; x++) {
          const fx = x / step;
          const x0 = Math.floor(fx);
          const tx = fx - x0;
          const sx = tx * tx * (3 - 2 * tx);
          const c0 = x0 % cells;
          const c1 = (x0 + 1) % cells;
          const v0 = lat[row0 + c0] * (1 - sx) + lat[row0 + c1] * sx;
          const v1 = lat[row1 + c0] * (1 - sx) + lat[row1 + c1] * sx;
          acc[y * N + x] += (v0 * (1 - sy) + v1 * sy) * amp;
        }
      }
      total += amp;
      amp *= 0.5;
    }
    for (let i = 0; i < N * N; i++) {
      const v = Math.min(1, Math.max(0, (acc[i] / total - 0.5) * 1.65 + 0.5));
      data[i * 4 + ch] = Math.round(v * 255);
    }
  }

  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  cachedVfxNoise = tex;
  return tex;
}

/** Soft radial shadow disc placed directly under each pool ball on the felt */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as unknown as Record<string, unknown>;
        for (const key of Object.keys(std)) {
          const val = std[key];
          if (val && typeof val === 'object' && 'isTexture' in val) {
            const tex = val as THREE.Texture;
            if (!tex.userData?.shared) {
              tex.dispose();
            }
          }
        }
        mat.dispose();
      }
    }
  });
  root.removeFromParent();
}

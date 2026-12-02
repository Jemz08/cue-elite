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
 * Generates crisp procedural PBR color textures for all 16 balls (512x256 std, 1024x512 High/Ultra),
 * worsted baize cloth, wood grain, carbon fiber, basalt, ice, marble, and celestial lacquer.
 */
export function createBallTexture(id: BallId, highRes = true): THREE.CanvasTexture {
  const scale = highRes ? 2 : 1;
  const W = 512 * scale;
  const H = 256 * scale;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.scale(scale, scale);
  const info = BALL_COLORS[id];

  // Rich ivory-cream phenolic resin base with subtle micro-warmth
  ctx.fillStyle = '#F6F3EB';
  ctx.fillRect(0, 0, 512, 256);

  if (id === 0) {
    // Aramith Pro-Cup cue ball with 6 crisp burgundy spin-tracking dots (ringed for readability)
    const dots: Array<[number, number]> = [
      [128, 128],
      [384, 128],
      [256, 128],
      [0, 128],
      [256, 36],
      [256, 220],
    ];
    for (const [x, y] of dots) {
      ctx.fillStyle = '#B8292F';
      ctx.beginPath();
      ctx.arc(x, y, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(85,12,16,0.38)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  } else if (info.stripe) {
    // Classic tournament center stripe band with subtle vertical resin sheen gradient
    const bandGrad = ctx.createLinearGradient(0, 62, 0, 194);
    bandGrad.addColorStop(0, info.primary);
    bandGrad.addColorStop(0.5, info.primary);
    bandGrad.addColorStop(1, info.primary);
    ctx.fillStyle = bandGrad;
    ctx.fillRect(0, 62, 512, 132);
    // Crisp dark micro-hairline at band edges for photoreal contrast
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 61, 512, 2);
    ctx.fillRect(0, 193, 512, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, 63, 512, 1.2);
    ctx.fillRect(0, 191.8, 512, 1.2);
  } else {
    // Solid ball color
    ctx.fillStyle = info.primary;
    ctx.fillRect(0, 0, 512, 256);
  }

  // Dual opposite number medallions for crisp visibility from every angle
  if (id !== 0) {
    const centers = [128, 384];
    for (const cx of centers) {
      // Subtle outer drop ring
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(cx, 128, 36.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F8F5EE';
      ctx.beginPath();
      ctx.arc(cx, 128, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Fine inner tournament hairline ring
      ctx.strokeStyle = 'rgba(0,0,0,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, 128, 30.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#101014';
      ctx.font = '800 35px "Barlow", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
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
  tex.anisotropy = highRes ? 8 : 4;
  tex.needsUpdate = true;
  return tex;
}

export function createFeltTexture(
  primaryHex: string,
  secondaryHex: string,
  highRes = true
): THREE.CanvasTexture {
  const scale = highRes ? 2 : 1;
  const [canvas, ctx] = makeCanvas(1024 * scale, 512 * scale);
  ctx.scale(scale, scale);

  // Base cloth tone with overhead 3-bulb championship pool-lamp illumination falloff
  const grad = ctx.createRadialGradient(512, 256, 70, 512, 256, 575);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(0.75, primaryHex);
  grad.addColorStop(1, secondaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Fine worsted Simonis-style diagonal twill weave + organic wool nap mottling
  ctx.fillStyle = 'rgba(255,255,255,0.026)';
  for (let y = 0; y < 512; y += 2) {
    ctx.fillRect(0, y, 1024, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.032)';
  for (let x = 0; x < 1024; x += 3) {
    ctx.fillRect(x, 0, 1, 512);
  }
  // Subtle organic felt nap tonal micro-dappled variation
  for (let i = 0; i < 420; i++) {
    const fx = (i * 197 + 31) % 1024;
    const fy = (i * 113 + 17) % 512;
    const r = 10 + (i % 18);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.016)';
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle chalk-dust micro-wear near break line (x = 256) and foot spot (x = 768)
  for (const [cx, cy, rad] of [
    [256, 256, 46],
    [768, 256, 62],
  ] as const) {
    const wear = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    wear.addColorStop(0, 'rgba(255,255,255,0.045)');
    wear.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = wear;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft perimeter cushion shadow (baked AO along rails)
  const borderW = 30;
  const topGrad = ctx.createLinearGradient(0, 0, 0, borderW);
  topGrad.addColorStop(0, 'rgba(0,0,0,0.38)');
  topGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 1024, borderW);

  const botGrad = ctx.createLinearGradient(0, 512, 0, 512 - borderW);
  botGrad.addColorStop(0, 'rgba(0,0,0,0.38)');
  botGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, 512 - borderW, 1024, borderW);

  const leftGrad = ctx.createLinearGradient(0, 0, borderW, 0);
  leftGrad.addColorStop(0, 'rgba(0,0,0,0.38)');
  leftGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, borderW, 512);

  const rightGrad = ctx.createLinearGradient(1024, 0, 1024 - borderW, 0);
  rightGrad.addColorStop(0, 'rgba(0,0,0,0.38)');
  rightGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(1024 - borderW, 0, borderW, 512);

  // Regulation Head String (Baulk Line at x = 25% of playing length)
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(256, 10);
  ctx.lineTo(256, 502);
  ctx.stroke();

  // Head spot (x = 25%) & Foot spot (x = 75%)
  for (const sx of [256, 768]) {
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.beginPath();
    ctx.arc(sx, 256, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.38)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Subtle center club medallion watermark (ultra-low contrast so ball visibility stays 100%)
  ctx.strokeStyle = 'rgba(255,255,255,0.065)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(512, 256, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 256, 44, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = highRes ? 8 : 4;
  tex.needsUpdate = true;
  return tex;
}

export function createSurfaceTexture(
  kind: 'wood' | 'carbon' | 'stone' | 'ice' | 'marble' | 'celestial' | 'metal' | 'felt',
  primaryHex: string,
  secondaryHex = '#111114',
  highRes = true
): THREE.CanvasTexture {
  const scale = highRes ? 2 : 1;
  const [canvas, ctx] = makeCanvas(512 * scale, 512 * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 512, 512);

  if (kind === 'wood') {
    // Rich hand-rubbed walnut/mahogany/oak planks with cathedral grain + fine dark pores
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0, primaryHex);
    baseGrad.addColorStop(0.5, primaryHex);
    baseGrad.addColorStop(1, secondaryHex);
    ctx.fillStyle = baseGrad;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = 1;

    for (let y = 0; y < 512; y += 1.8) {
      const wave = Math.sin(y * 0.045) * 15 + Math.sin(y * 0.14) * 5;
      ctx.strokeStyle =
        Math.round(y) % 6 === 0
          ? secondaryHex
          : Math.round(y) % 4 === 0
            ? 'rgba(0,0,0,0.16)'
            : 'rgba(255,222,176,0.075)';
      ctx.lineWidth = Math.round(y) % 6 === 0 ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + wave, 340, y - wave, 512, y);
      ctx.stroke();
    }
    // Fine open-pore streaks for photoreal wood close-ups
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < 360; i++) {
      const px = (i * 139 + 17) % 512;
      const py = (i * 83 + 29) % 512;
      ctx.fillRect(px, py, 6 + (i % 14), 1);
    }
  } else if (kind === 'carbon') {
    const step = 12;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        ctx.fillStyle = alt ? 'rgba(255,255,255,0.095)' : 'rgba(0,0,0,0.32)';
        ctx.fillRect(x, y, step * 0.5, step);
        ctx.fillStyle = alt ? 'rgba(0,0,0,0.26)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(x + step * 0.5, y, step * 0.5, step);
      }
    }
  } else if (kind === 'stone') {
    for (let i = 0; i < 820; i++) {
      const x = (i * 97) % 512;
      const y = (i * 151) % 512;
      const r = 3 + (i % 14);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.055)';
      ctx.fillRect(x, y, r, r * 0.7);
    }
    ctx.strokeStyle = 'rgba(234,107,44,0.2)';
    ctx.lineWidth = 1.6;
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
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 22; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 73) % 512, 0);
      ctx.lineTo((i * 131 + 90) % 512, 512);
      ctx.stroke();
    }
  } else if (kind === 'marble') {
    ctx.strokeStyle = 'rgba(218,210,235,0.22)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 56);
      ctx.bezierCurveTo(160, i * 50 + 48, 340, i * 70 - 40, 512, i * 58 + 20);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(167,139,250,0.14)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 80, 0);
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
    for (let i = 0; i < 150; i++) {
      const x = (i * 197 + 23) % 512;
      const y = (i * 313 + 71) % 512;
      const r = i % 7 === 0 ? 1.9 : 0.9;
      ctx.fillStyle = i % 5 === 0 ? 'rgba(226,201,138,0.62)' : 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'metal') {
    for (let y = 0; y < 512; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.065)';
      ctx.fillRect(0, y, 512, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = highRes ? 8 : 4;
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

/** Grounded dual-falloff phenolic contact ambient occlusion disc under each pool ball */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  g.addColorStop(0.0, 'rgba(0,0,0,0.82)');
  g.addColorStop(0.28, 'rgba(0,0,0,0.58)');
  g.addColorStop(0.58, 'rgba(0,0,0,0.22)');
  g.addColorStop(0.84, 'rgba(0,0,0,0.06)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
   3D TANGENT-SPACE PBR NORMAL + ROUGHNESS MAP GENERATORS (SOBEL + MIMPAPPED)
   ============================================================================ */

export interface PBRDetailMaps {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

function tileHash(x: number, y: number, period: number, seed: number): number {
  const wx = ((x % period) + period) % period;
  const wy = ((y % period) + period) % period;
  let h = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function tileValueNoise(u: number, v: number, cells: number, seed: number): number {
  const fx = u * cells;
  const fy = v * cells;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const v00 = tileHash(x0, y0, cells, seed);
  const v10 = tileHash(x0 + 1, y0, cells, seed);
  const v01 = tileHash(x0, y0 + 1, cells, seed);
  const v11 = tileHash(x0 + 1, y0 + 1, cells, seed);
  return (v00 * (1 - sx) + v10 * sx) * (1 - sy) + (v01 * (1 - sx) + v11 * sx) * sy;
}

function tileFbm(u: number, v: number, baseCells: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += tileValueNoise(u, v, baseCells << o, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

/** Converts a seamless tileable heightfield into a linear tangent-space RGB normal map */
function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const mask = size - 1;

  const hAt = (x: number, y: number) => height[(y & mask) * size + (x & mask)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 3x3 Sobel filter for crisp, artifact-free tangent-space slopes
      const tl = hAt(x - 1, y - 1);
      const t = hAt(x, y - 1);
      const tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y);
      const r = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1);
      const b = hAt(x, y + 1);
      const br = hAt(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  return tex;
}

/** Converts a seamless roughness field (0..1) into a linear mipmapped DataTexture */
function buildRoughnessTex(
  rough: Float32Array,
  size: number,
  repeatX: number,
  repeatY: number
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(Math.max(0.04, Math.min(1.0, rough[i])) * 255);
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  return tex;
}

let cachedFeltPBR: PBRDetailMaps | null = null;
const cachedSurfacePBR = new Map<string, PBRDetailMaps>();
let cachedMetalPBR: PBRDetailMaps | null = null;
let cachedLeatherPBR: PBRDetailMaps | null = null;

/** Worsted tournament wool twill weave normal + micro-nap roughness maps */
export function getFeltPBRMaps(): PBRDetailMaps {
  if (cachedFeltPBR) return cachedFeltPBR;
  const N = 256;
  const h = new Float32Array(N * N);
  const r = new Float32Array(N * N);

  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      // Fine worsted diagonal twill + subtle cross-thread + organic wool fuzz
      const twill = Math.sin((u * 48 + v * 48) * Math.PI * 2) * 0.28;
      const warp = Math.sin(u * 64 * Math.PI * 2) * 0.18;
      const weft = Math.sin(v * 64 * Math.PI * 2) * 0.14;
      const fuzz = tileFbm(u, v, 16, 3, 17);
      const hv = 0.5 + (twill + warp + weft) * 0.35 + (fuzz - 0.5) * 0.65;
      h[y * N + x] = hv;
      // Soft matte worsted wool (0.78..0.94)
      r[y * N + x] = 0.8 + (1 - hv) * 0.14;
    }
  }

  cachedFeltPBR = {
    normalMap: buildNormalFromHeight(h, N, 1.35, 22, 11),
    roughnessMap: buildRoughnessTex(r, N, 22, 11),
  };
  return cachedFeltPBR;
}

/** Tactile 3D surface normal + roughness maps for wood, carbon, basalt, ice, marble, celestial rails */
export function getSurfacePBRMaps(
  kind: 'wood' | 'carbon' | 'stone' | 'ice' | 'marble' | 'celestial' | 'metal' | 'felt'
): PBRDetailMaps {
  if (kind === 'felt') return getFeltPBRMaps();
  if (kind === 'metal') return getBrushedMetalPBRMaps();

  const existing = cachedSurfacePBR.get(kind);
  if (existing) return existing;

  const N = 256;
  const h = new Float32Array(N * N);
  const r = new Float32Array(N * N);

  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      let hv = 0.5;
      let rv = 0.45;

      if (kind === 'wood') {
        // Long hardwood cathedral grain + open wood pores
        const warp = tileFbm(u, v, 4, 3, 41) * 0.38;
        const ring = Math.sin((v * 14 + warp * 5.2) * Math.PI * 2);
        const fineFiber = tileValueNoise(u, v * 4, 64, 73) * 0.25;
        const pore = tileValueNoise(u * 2, v * 8, 32, 97);
        const poreDip = pore < 0.18 ? -0.35 : 0;
        hv = 0.5 + ring * 0.28 + fineFiber + poreDip;
        rv = 0.28 + (pore < 0.18 ? 0.34 : 0) + (0.5 - ring * 0.12) * 0.18;
      } else if (kind === 'carbon') {
        // Crisp 3K 2x2 diagonal herringbone twill weave
        const cellX = Math.floor(u * 32);
        const cellY = Math.floor(v * 32);
        const phase = (cellX + cellY) % 4;
        const fx = (u * 32) % 1;
        const fy = (v * 32) % 1;
        const isWarp = phase < 2;
        const ridge = isWarp
          ? Math.sin(fx * Math.PI) * (0.75 + 0.25 * Math.sin(fy * Math.PI))
          : Math.sin(fy * Math.PI) * (0.75 + 0.25 * Math.sin(fx * Math.PI));
        hv = ridge;
        rv = isWarp ? 0.18 + (1 - ridge) * 0.22 : 0.32 + (1 - ridge) * 0.22;
      } else if (kind === 'stone') {
        // Chiseled volcanic basalt rock + rough mineral facets
        const n1 = tileFbm(u, v, 8, 4, 109);
        const crack = Math.abs(tileFbm(u, v, 4, 3, 131) - 0.5);
        const fissure = crack < 0.04 ? -0.45 : 0;
        hv = n1 * 0.85 + fissure;
        rv = 0.62 + (1 - n1) * 0.28;
      } else if (kind === 'ice') {
        // Angular crystalline facets + frost micro-scratches
        const facetA = Math.abs(Math.sin((u * 6 + v * 3) * Math.PI * 2));
        const facetB = Math.abs(Math.sin((u * 4 - v * 7) * Math.PI * 2));
        const frost = tileFbm(u, v, 12, 3, 157);
        hv = facetA * 0.35 + facetB * 0.35 + frost * 0.3;
        rv = 0.1 + frost * 0.26;
      } else if (kind === 'marble') {
        // Polished marble with subtle recessed mineral veins
        const turb = tileFbm(u, v, 6, 4, 181);
        const vein = Math.abs(Math.sin((u * 3 + v * 2 + turb * 3.4) * Math.PI));
        hv = 0.72 - Math.exp(-vein * 14) * 0.42 + turb * 0.08;
        rv = 0.14 + Math.exp(-vein * 10) * 0.28;
      } else {
        // Celestial satin cosmic lacquer with finely engraved micro-constellation relief
        const n = tileFbm(u, v, 8, 3, 211);
        const sheen = Math.sin((u * 12 - v * 12) * Math.PI * 2) * 0.1;
        hv = 0.5 + n * 0.35 + sheen;
        rv = 0.2 + (1 - n) * 0.22;
      }

      h[y * N + x] = hv;
      r[y * N + x] = rv;
    }
  }

  const strength =
    kind === 'stone' ? 2.4 : kind === 'carbon' ? 2.1 : kind === 'wood' ? 1.55 : kind === 'ice' ? 1.7 : 1.1;
  const rep = kind === 'carbon' ? 4 : 2;
  const maps: PBRDetailMaps = {
    normalMap: buildNormalFromHeight(h, N, strength, rep, rep * 0.5),
    roughnessMap: buildRoughnessTex(r, N, rep, rep * 0.5),
  };
  cachedSurfacePBR.set(kind, maps);
  return maps;
}

/** Directional brushed-brass / machined-metal micro-groove normal + roughness maps */
export function getBrushedMetalPBRMaps(): PBRDetailMaps {
  if (cachedMetalPBR) return cachedMetalPBR;
  const N = 256;
  const h = new Float32Array(N * N);
  const r = new Float32Array(N * N);

  for (let y = 0; y < N; y++) {
    const v = y / N;
    const rowStreak = tileValueNoise(0.25, v, 128, 307);
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const micro = tileValueNoise(u, v, 32, 311) * 0.35;
      const patina = tileFbm(u, v, 6, 3, 313) * 0.25;
      const hv = rowStreak * 0.55 + micro + patina * 0.3;
      h[y * N + x] = hv;
      // Satin brushed metallic roughness (0.20..0.44)
      r[y * N + x] = 0.2 + (1 - rowStreak) * 0.16 + patina * 0.18;
    }
  }

  cachedMetalPBR = {
    normalMap: buildNormalFromHeight(h, N, 1.15, 3, 3),
    roughnessMap: buildRoughnessTex(r, N, 3, 3),
  };
  return cachedMetalPBR;
}

/** Pebbled genuine saddle-leather normal + roughness maps for pocket liners & hoods */
export function getLeatherPBRMaps(): PBRDetailMaps {
  if (cachedLeatherPBR) return cachedLeatherPBR;
  const N = 256;
  const h = new Float32Array(N * N);
  const r = new Float32Array(N * N);

  // Tileable cellular Worley pebble grain (18x18 cells)
  const cells = 18;
  const ptsX = new Float32Array(cells * cells);
  const ptsY = new Float32Array(cells * cells);
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const idx = cy * cells + cx;
      ptsX[idx] = cx + 0.18 + tileHash(cx, cy, cells, 401) * 0.64;
      ptsY[idx] = cy + 0.18 + tileHash(cx, cy, cells, 409) * 0.64;
    }
  }

  for (let y = 0; y < N; y++) {
    const fy = (y / N) * cells;
    const baseY = Math.floor(fy);
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * cells;
      const baseX = Math.floor(fx);
      let d1 = 99;
      let d2 = 99;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ((baseX + ox) % cells + cells) % cells;
          const cy = ((baseY + oy) % cells + cells) % cells;
          const idx = cy * cells + cx;
          const px = ptsX[idx] + (baseX + ox - cx);
          const py = ptsY[idx] + (baseY + oy - cy);
          const dist = Math.hypot(fx - px, fy - py);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }
      // Dome-shaped leather pebble ridge with crisp dark crease between pebbles
      const edge = Math.min(1, (d2 - d1) * 3.4);
      const micro = tileValueNoise(x / N, y / N, 64, 419) * 0.12;
      const hv = Math.pow(edge, 0.55) * 0.88 + micro;
      h[y * N + x] = hv;
      // Subtle glossy pebble tops, matte creases
      r[y * N + x] = 0.36 + (1 - edge) * 0.38;
    }
  }

  cachedLeatherPBR = {
    normalMap: buildNormalFromHeight(h, N, 2.25, 4, 4),
    roughnessMap: buildRoughnessTex(r, N, 4, 4),
  };
  return cachedLeatherPBR;
}

/**
 * High-contrast solid obsidian-indigo inner core texture + emissive fracture map for GLITCH MONARCH.
 * Engineered so the cue's main inner shaft stays 100% solid and unmistakable over any felt color
 * while shining cleanly through separate transparent MeshPhysicalMaterial crystal outer shells.
 */
export function createGlitchCoreTexture(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [emCanvas, emCtx] = makeCanvas(512, 512);

  // Solid deep obsidian-indigo core base (high contrast against emerald, blue, crimson, or slate felt)
  const bg = ctx.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#0a081c');
  bg.addColorStop(0.5, '#130e32');
  bg.addColorStop(1, '#09071a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 512, 512);

  // Faceted internal obsidian-glass geometric planes
  for (let i = 0; i < 18; i++) {
    const x0 = (i * 79 + 13) % 512;
    const y0 = (i * 113 + 29) % 512;
    const w = 36 + (i % 4) * 28;
    const h = 44 + (i % 5) * 34;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 27, 75, 0.55)' : 'rgba(6, 182, 212, 0.14)';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + w, y0 + 18);
    ctx.lineTo(x0 + w * 0.72, y0 + h);
    ctx.lineTo(x0 - 14, y0 + h * 0.8);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp luminous longitudinal cyan & magenta refractive energy channels
  const channels = [
    { x: 54, col: '#00e5ff', em: '#00e5ff', w: 5.5 },
    { x: 138, col: '#8b5cf6', em: '#a855f7', w: 4.0 },
    { x: 214, col: '#d946ef', em: '#ec4899', w: 5.0 },
    { x: 306, col: '#00e5ff', em: '#00f0ff', w: 6.0 },
    { x: 392, col: '#6366f1', em: '#818cf8', w: 4.0 },
    { x: 458, col: '#ec4899', em: '#f43fe0', w: 5.0 },
  ];

  for (let c = 0; c < channels.length; c++) {
    const ch = channels[c];
    for (const [target, strokeCol, widthScale] of [
      [ctx, ch.col, 1.0],
      [emCtx, ch.em, 0.9],
    ] as const) {
      target.strokeStyle = strokeCol;
      target.lineWidth = ch.w * widthScale;
      target.beginPath();
      target.moveTo(ch.x, 0);
      for (let step = 1; step <= 8; step++) {
        const yy = (step / 8) * 512;
        const jag = ((step + c) % 3 === 0 ? 18 : (step + c) % 2 === 0 ? -14 : 6);
        target.lineTo(ch.x + jag, yy);
      }
      target.stroke();
    }
  }

  // Diagonal crystal fracture veins & stepped holographic glitch micro-blocks
  for (let i = 0; i < 34; i++) {
    const gx = (i * 97 + 19) % 484;
    const gy = (i * 61 + 11) % 496;
    const gw = 10 + (i % 5) * 9;
    const gh = 3 + (i % 3) * 3;
    const isCyan = i % 3 !== 1;
    const hex = isCyan ? (i % 2 === 0 ? '#00f2ff' : '#38bdf8') : '#e879f9';

    ctx.fillStyle = hex;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.globalAlpha = 1;

    emCtx.fillStyle = hex;
    emCtx.globalAlpha = 0.92;
    emCtx.fillRect(gx, gy, gw, gh);
    emCtx.globalAlpha = 1;
  }

  // Subtle horizontal structural micro-banding so shaft silhouette reads crisply at distance
  for (let y = 0; y < 512; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(0, 229, 255, 0.08)' : 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(0, y, 512, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 4;
  emissiveMap.needsUpdate = true;

  return { map, emissiveMap };
}

/**
 * Glowing 3-point geometric Monarch Crown emblem decal for the faceted crystal butt housing
 * (front & back faces), matching the luminous white-core + neon magenta-violet aura silhouette.
 */
export function createCrownEmblemTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);

  // Soft neon magenta-violet radial halo behind the crown
  const glow = ctx.createRadialGradient(128, 128, 14, 128, 128, 118);
  glow.addColorStop(0, 'rgba(232, 121, 249, 0.62)');
  glow.addColorStop(0.45, 'rgba(168, 85, 247, 0.26)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  const traceCrownPath = () => {
    ctx.beginPath();
    // Base left -> Left outer spire -> Left valley -> Tall central royal spire -> Right valley -> Right outer spire -> Base right
    ctx.moveTo(58, 168);
    ctx.lineTo(38, 78);
    ctx.lineTo(94, 118);
    ctx.lineTo(128, 52);
    ctx.lineTo(162, 118);
    ctx.lineTo(218, 78);
    ctx.lineTo(198, 168);
    ctx.closePath();
  };

  // Outer vibrant magenta bloom outline
  traceCrownPath();
  ctx.strokeStyle = 'rgba(217, 70, 239, 0.92)';
  ctx.lineWidth = 22;
  ctx.stroke();

  // Mid electric cyan-violet chromatic edge
  traceCrownPath();
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.96)';
  ctx.lineWidth = 12;
  ctx.stroke();

  // Dark obsidian interior cutout matching the crisp hollow crown style in reference close-up
  traceCrownPath();
  ctx.fillStyle = 'rgba(12, 8, 28, 0.88)';
  ctx.fill();

  // Razor-sharp glowing pure white-ice crown outline
  traceCrownPath();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Sharp glowing central base bar beneath the 3 peaks
  ctx.fillStyle = 'rgba(217, 70, 239, 0.72)';
  ctx.fillRect(54, 181, 148, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(60, 186, 136, 12);

  // Tiny glowing cyan diamond crest dot at the center of the crown
  ctx.fillStyle = '#00f2ff';
  ctx.beginPath();
  ctx.moveTo(128, 122);
  ctx.lineTo(138, 136);
  ctx.lineTo(128, 150);
  ctx.lineTo(118, 136);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Polished obsidian-black metallic shaft texture inlaid with sharp imperial gold diamond filigree
 * and subtle luminous golden accent veins (matching the Golden Emperor Serpent Cue reference).
 */
export function createGoldenEmperorShaftTexture(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [emCanvas, emCtx] = makeCanvas(512, 512);

  // Mirror-deep obsidian metallic black lacquer base
  const bg = ctx.createLinearGradient(0, 0, 512, 0);
  bg.addColorStop(0, '#0a0b0f');
  bg.addColorStop(0.35, '#14161e');
  bg.addColorStop(0.65, '#0d0e13');
  bg.addColorStop(1, '#090a0e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 512, 512);

  // Subtle brushed dark metal micro-lines along shaft length
  for (let x = 0; x < 512; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 0, 1, 512);
  }

  // Crisp imperial gold diamond-lozenge filigree lattice (4 columns around circumference)
  const cols = 4;
  const rows = 4;
  const cw = 512 / cols;
  const rh = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * cw;
      const cy = (r + 0.5) * rh;

      // Outer elongated diamond gold filigree frame
      for (const [target, col, lw] of [
        [ctx, '#d4a138', 3.2],
        [emCtx, '#f5b83d', 2.0],
      ] as const) {
        target.strokeStyle = col;
        target.lineWidth = lw;
        target.beginPath();
        target.moveTo(cx, cy - rh * 0.48);
        target.lineTo(cx + cw * 0.42, cy);
        target.lineTo(cx, cy + rh * 0.48);
        target.lineTo(cx - cw * 0.42, cy);
        target.closePath();
        target.stroke();
      }

      // Inner recessed gold lozenge border
      ctx.strokeStyle = '#9e721f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - rh * 0.34);
      ctx.lineTo(cx + cw * 0.28, cy);
      ctx.lineTo(cx, cy + rh * 0.34);
      ctx.lineTo(cx - cw * 0.28, cy);
      ctx.closePath();
      ctx.stroke();

      // Glowing imperial gold diamond centerpiece (visible in MID SECTION close-up!)
      for (const [target, fill] of [
        [ctx, '#f8d474'],
        [emCtx, '#ffbe3d'],
      ] as const) {
        target.fillStyle = fill;
        target.beginPath();
        target.moveTo(cx, cy - 13);
        target.lineTo(cx + 9, cy);
        target.lineTo(cx, cy + 13);
        target.lineTo(cx - 9, cy);
        target.closePath();
        target.fill();
      }

      // Dark jewel core dot inside gold diamond
      ctx.fillStyle = '#181410';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4.5);
      ctx.lineTo(cx + 3.2, cy);
      ctx.lineTo(cx, cy + 4.5);
      ctx.lineTo(cx - 3.2, cy);
      ctx.closePath();
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 4;
  emissiveMap.needsUpdate = true;

  return { map, emissiveMap };
}

/**
 * Glowing royal gold 3-point Emperor Crown emblem texture for the butt housing & butt cap medallion
 * of the GOLDEN EMPEROR – SERPENT CUE.
 */
export function createGoldenEmperorCrownTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);

  // Warm radiant imperial amber-gold aura behind the crown
  const glow = ctx.createRadialGradient(128, 128, 12, 128, 128, 114);
  glow.addColorStop(0, 'rgba(255, 208, 92, 0.62)');
  glow.addColorStop(0.45, 'rgba(217, 148, 30, 0.28)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  const traceCrown = () => {
    ctx.beginPath();
    ctx.moveTo(56, 166);
    ctx.lineTo(36, 78);
    ctx.lineTo(94, 116);
    ctx.lineTo(128, 48);
    ctx.lineTo(162, 116);
    ctx.lineTo(220, 78);
    ctx.lineTo(200, 166);
    ctx.closePath();
  };

  // Outer molten amber glow stroke
  traceCrown();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
  ctx.lineWidth = 22;
  ctx.stroke();

  // Deep obsidian recessed interior matching BUTT DETAIL
  traceCrown();
  ctx.fillStyle = 'rgba(12, 10, 8, 0.92)';
  ctx.fill();

  // Sharp polished gold-white imperial crown outline
  traceCrown();
  ctx.strokeStyle = '#fff1be';
  ctx.lineWidth = 9;
  ctx.stroke();

  // Royal golden base bar beneath the crown spires
  ctx.fillStyle = 'rgba(245, 158, 11, 0.78)';
  ctx.fillRect(52, 180, 152, 22);
  ctx.fillStyle = '#fff5cc';
  ctx.fillRect(58, 185, 140, 12);

  // Small bright central gold diamond gem inside the crown
  ctx.fillStyle = '#ffd56a';
  ctx.beginPath();
  ctx.moveTo(128, 118);
  ctx.lineTo(139, 134);
  ctx.lineTo(128, 150);
  ctx.lineTo(117, 134);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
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

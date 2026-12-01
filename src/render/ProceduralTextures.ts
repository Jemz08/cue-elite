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
            (val as THREE.Texture).dispose();
          }
        }
        mat.dispose();
      }
    }
  });
  root.removeFromParent();
}

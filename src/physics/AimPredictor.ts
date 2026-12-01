import { BALL_RADIUS } from '../core/constants';
import type { BallId, BallState, SpinInput, Vec2 } from '../core/types';
import type { TableGeometry } from './TableGeometry';

export interface AimPrediction {
  cueStart: Vec2;
  ghostBall: Vec2;
  hitKind: 'ball' | 'rail' | 'none';
  targetBallId: BallId | null;
  targetStart: Vec2 | null;
  targetEnd: Vec2 | null;
  cueDeflectEnd: Vec2 | null;
  isIllegalTarget: boolean;
}

/**
 * Geometric ray/sphere sweep for real-time aiming reticle & trajectory preview.
 */
export function predictAim(
  balls: readonly BallState[],
  table: TableGeometry,
  angle: number,
  spin: SpinInput,
  aimStatLengthFactor: number, // 0.35..0.85m based on cue Aim stat (fairly bounded)
  legalTargets: Set<BallId> | null
): AimPrediction | null {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed || cue.dropping) return null;

  const dirX = Math.cos(angle);
  const dirZ = Math.sin(angle);
  const R = BALL_RADIUS;
  const diam = R * 2;
  const diamSq = diam * diam;

  let bestT = Infinity;
  let hitKind: 'ball' | 'rail' | 'none' = 'none';
  let hitBall: BallState | null = null;
  let hitRailNormal: Vec2 | null = null;

  // 1. Check sphere sweep against all active object balls
  for (const b of balls) {
    if (b.id === 0 || b.pocketed || b.dropping) continue;
    const ocX = b.x - cue.x;
    const ocZ = b.z - cue.z;
    const proj = ocX * dirX + ocZ * dirZ;
    if (proj <= 0) continue;

    const perpSq = ocX * ocX + ocZ * ocZ - proj * proj;
    if (perpSq >= diamSq) continue;

    const thc = Math.sqrt(Math.max(0, diamSq - perpSq));
    const t = proj - thc;
    if (t >= 0 && t < bestT) {
      bestT = t;
      hitKind = 'ball';
      hitBall = b;
    }
  }

  // 2. Check sweep against table cushions (inner playable rectangle)
  const minX = -table.halfLength + R;
  const maxX = table.halfLength - R;
  const minZ = -table.halfWidth + R;
  const maxZ = table.halfWidth - R;

  if (Math.abs(dirX) > 1e-6) {
    const tRailX = dirX > 0 ? (maxX - cue.x) / dirX : (minX - cue.x) / dirX;
    if (tRailX > 0 && tRailX < bestT) {
      bestT = tRailX;
      hitKind = 'rail';
      hitBall = null;
      hitRailNormal = { x: dirX > 0 ? -1 : 1, z: 0 };
    }
  }

  if (Math.abs(dirZ) > 1e-6) {
    const tRailZ = dirZ > 0 ? (maxZ - cue.z) / dirZ : (minZ - cue.z) / dirZ;
    if (tRailZ > 0 && tRailZ < bestT) {
      bestT = tRailZ;
      hitKind = 'rail';
      hitBall = null;
      hitRailNormal = { x: 0, z: dirZ > 0 ? -1 : 1 };
    }
  }

  if (!Number.isFinite(bestT)) {
    return null;
  }

  const ghostBall: Vec2 = {
    x: cue.x + dirX * bestT,
    z: cue.z + dirZ * bestT,
  };

  if (hitKind === 'ball' && hitBall) {
    // Target ball travels along line from ghost ball center -> target ball center
    const nx = hitBall.x - ghostBall.x;
    const nz = hitBall.z - ghostBall.z;
    const nLen = Math.hypot(nx, nz) || 1;
    const tDirX = nx / nLen;
    const tDirZ = nz / nLen;

    const targetPreviewLen = 0.28 + 0.52 * aimStatLengthFactor;
    const targetEnd: Vec2 = {
      x: hitBall.x + tDirX * targetPreviewLen,
      z: hitBall.z + tDirZ * targetPreviewLen,
    };

    // Cue ball tangent deflection (90 deg to target line) + follow/draw bias
    const dot = dirX * tDirX + dirZ * tDirZ;
    let cDirX = dirX - dot * tDirX;
    let cDirZ = dirZ - dot * tDirZ;
    // Apply visual follow/draw hint along impact normal
    cDirX += spin.top * 0.42 * dot * tDirX;
    cDirZ += spin.top * 0.42 * dot * tDirZ;

    const cLen = Math.hypot(cDirX, cDirZ);
    const cuePreviewLen = 0.16 + 0.24 * aimStatLengthFactor;
    const cueDeflectEnd: Vec2 | null =
      cLen > 0.04
        ? {
            x: ghostBall.x + (cDirX / cLen) * cuePreviewLen,
            z: ghostBall.z + (cDirZ / cLen) * cuePreviewLen,
          }
        : null;

    const isIllegalTarget =
      legalTargets !== null && !legalTargets.has(hitBall.id);

    return {
      cueStart: { x: cue.x, z: cue.z },
      ghostBall,
      hitKind: 'ball',
      targetBallId: hitBall.id,
      targetStart: { x: hitBall.x, z: hitBall.z },
      targetEnd,
      cueDeflectEnd,
      isIllegalTarget,
    };
  }

  // Rail reflection hint
  let cueDeflectEnd: Vec2 | null = null;
  if (hitKind === 'rail' && hitRailNormal) {
    const dot = dirX * hitRailNormal.x + dirZ * hitRailNormal.z;
    const refX = dirX - 2 * dot * hitRailNormal.x;
    const refZ = dirZ - 2 * dot * hitRailNormal.z;
    const refLen = 0.18 + 0.25 * aimStatLengthFactor;
    cueDeflectEnd = {
      x: ghostBall.x + refX * refLen,
      z: ghostBall.z + refZ * refLen,
    };
  }

  return {
    cueStart: { x: cue.x, z: cue.z },
    ghostBall,
    hitKind,
    targetBallId: null,
    targetStart: null,
    targetEnd: null,
    cueDeflectEnd,
    isIllegalTarget: false,
  };
}

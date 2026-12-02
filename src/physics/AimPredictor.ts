import { BALL_RADIUS } from '../core/constants';
import type { BallId, BallState, SpinInput, Vec2 } from '../core/types';
import { DEFAULT_PHYSICS_CONFIG } from './PhysicsConfig';
import type { CushionSegment, JawKnuckle, PocketDef, TableGeometry } from './TableGeometry';

export interface AimPrediction {
  cueStart: Vec2;
  ghostBall: Vec2;
  hitKind: 'ball' | 'rail' | 'pocket' | 'none';
  targetBallId: BallId | null;
  targetStart: Vec2 | null;
  targetEnd: Vec2 | null;
  cueDeflectEnd: Vec2 | null;
  isIllegalTarget: boolean;
}

/**
 * Exact swept-sphere collision query against a straight trimmed cushion segment.
 * Mirrors `BilliardsPhysics.computeBallCushionTOI` 1:1 so aim guides match actual physics!
 */
function sweepCushion(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  seg: CushionSegment,
  R: number
): number | null {
  if (seg.axis === 'x') {
    const vn = dx * seg.nx;
    if (vn >= -1e-9) return null;
    const contactX = seg.plane + seg.nx * R;
    const dist = (ox - contactX) * seg.nx;
    if (dist < -R * 0.4) return null;
    const t = dist <= 0 ? 0 : -dist / vn;
    if (t < 0) return null;
    const zAtHit = oz + dz * t;
    return zAtHit >= seg.minSpan && zAtHit <= seg.maxSpan ? t : null;
  } else {
    const vn = dz * seg.nz;
    if (vn >= -1e-9) return null;
    const contactZ = seg.plane + seg.nz * R;
    const dist = (oz - contactZ) * seg.nz;
    if (dist < -R * 0.4) return null;
    const t = dist <= 0 ? 0 : -dist / vn;
    if (t < 0) return null;
    const xAtHit = ox + dx * t;
    return xAtHit >= seg.minSpan && xAtHit <= seg.maxSpan ? t : null;
  }
}

/**
 * Exact swept-sphere collision query against a circular pocket jaw knuckle.
 * Mirrors `BilliardsPhysics.computeBallKnuckleTOI` 1:1.
 */
function sweepKnuckle(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  kn: JawKnuckle,
  R: number
): { t: number; nx: number; nz: number } | null {
  const dpx = ox - kn.x;
  const dpz = oz - kn.z;
  const bDot = dpx * dx + dpz * dz;
  if (bDot >= 0) return null;

  const sumR = R + kn.radius;
  const c = dpx * dpx + dpz * dpz - sumR * sumR;
  if (c <= 0) {
    const len = Math.hypot(dpx, dpz) || 1;
    return { t: 0, nx: dpx / len, nz: dpz / len };
  }

  const disc = bDot * bDot - c; // |dir| = 1
  if (disc < 0) return null;

  const t = -bDot - Math.sqrt(disc);
  if (t < 0) return null;
  const hx = ox + dx * t - kn.x;
  const hz = oz + dz * t - kn.z;
  const len = Math.hypot(hx, hz) || 1;
  return { t, nx: hx / len, nz: hz / len };
}

/** Exact swept entry into a pocket capture circle */
function sweepPocket(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  pocket: PocketDef
): number | null {
  const dpx = ox - pocket.x;
  const dpz = oz - pocket.z;
  const bDot = dpx * dx + dpz * dz;
  if (bDot >= 0) return null;
  const capR = pocket.captureRadius;
  const c = dpx * dpx + dpz * dpz - capR * capR;
  if (c <= 0) return 0;
  const disc = bDot * bDot - c;
  if (disc < 0) return null;
  const t = -bDot - Math.sqrt(disc);
  return t >= 0 ? t : null;
}

/**
 * Computes how far a moving ball travels along `(dirX, dirZ)` before hitting another ball,
 * pocket, cushion, or knuckle — capped by `maxDist`. Used to clamp target-ball guide line cleanly!
 */
function traceSecondaryRay(
  startX: number,
  startZ: number,
  dirX: number,
  dirZ: number,
  balls: readonly BallState[],
  table: TableGeometry,
  ignoreIds: Set<number>,
  maxDist: number
): number {
  const R = BALL_RADIUS;
  const diamSq = (R * 2) ** 2;
  let best = maxDist;

  for (const b of balls) {
    if (ignoreIds.has(b.id) || b.pocketed || b.dropping) continue;
    const ocX = b.x - startX;
    const ocZ = b.z - startZ;
    const proj = ocX * dirX + ocZ * dirZ;
    if (proj <= 0 || proj >= best + R * 2) continue;
    const perpSq = ocX * ocX + ocZ * ocZ - proj * proj;
    if (perpSq >= diamSq) continue;
    const t = proj - Math.sqrt(Math.max(0, diamSq - perpSq));
    if (t >= 0 && t < best) best = t;
  }

  for (const p of table.pockets) {
    const tp = sweepPocket(startX, startZ, dirX, dirZ, p);
    if (tp !== null && tp < best) best = tp;
  }

  for (const seg of table.cushions) {
    const tc = sweepCushion(startX, startZ, dirX, dirZ, seg, R);
    if (tc !== null && tc < best) best = tc;
  }

  for (const kn of table.knuckles) {
    const tk = sweepKnuckle(startX, startZ, dirX, dirZ, kn, R);
    if (tk !== null && tk.t < best) best = tk.t;
  }

  return best;
}

/**
 * Physics-matched geometric ray/sphere sweep for real-time aiming guidelines.
 * Uses the exact same 6 trimmed cushions, 12 jaw knuckles, 6 pockets, and ball-to-ball
 * restitution + tangential friction impulse as `BilliardsPhysics` so every straight and
 * cut shot travels dead-true along the displayed bright guideline!
 */
export function predictAim(
  balls: readonly BallState[],
  table: TableGeometry,
  angle: number,
  spin: SpinInput,
  aimStatLengthFactor: number, // 0.35..0.90 based on cue Aim stat (fairly bounded)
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
  let hitKind: 'ball' | 'rail' | 'pocket' | 'none' = 'none';
  let hitBall: BallState | null = null;
  let hitNormal: Vec2 | null = null;

  // 1. Check exact sphere sweep against all active object balls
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
      hitNormal = null;
    }
  }

  // 2. Check exact sweep against the 6 trimmed cushions
  for (const seg of table.cushions) {
    const t = sweepCushion(cue.x, cue.z, dirX, dirZ, seg, R);
    if (t !== null && t < bestT) {
      bestT = t;
      hitKind = 'rail';
      hitBall = null;
      hitNormal = { x: seg.nx, z: seg.nz };
    }
  }

  // 3. Check exact sweep against the 12 rounded jaw knuckles
  for (const kn of table.knuckles) {
    const hit = sweepKnuckle(cue.x, cue.z, dirX, dirZ, kn, R);
    if (hit !== null && hit.t < bestT) {
      bestT = hit.t;
      hitKind = 'rail';
      hitBall = null;
      hitNormal = { x: hit.nx, z: hit.nz };
    }
  }

  // 4. Check exact sweep into the 6 pocket mouths
  for (const p of table.pockets) {
    const tp = sweepPocket(cue.x, cue.z, dirX, dirZ, p);
    if (tp !== null && tp < bestT) {
      bestT = tp;
      hitKind = 'pocket';
      hitBall = null;
      hitNormal = null;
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
    // Compute EXACT physics impulse matching BilliardsPhysics.resolveBallBallCollision!
    const nx = hitBall.x - ghostBall.x;
    const nz = hitBall.z - ghostBall.z;
    const nLen = Math.hypot(nx, nz) || 1;
    const ux = nx / nLen;
    const uz = nz / nLen;

    const vn = Math.max(0, dirX * ux + dirZ * uz);
    const e = DEFAULT_PHYSICS_CONFIG.ballRestitution;
    const j = 0.5 * (1 + e) * vn;

    // Exact tangential throw matching DEFAULT_PHYSICS_CONFIG.ballBallFriction
    const tx = -uz;
    const tz = ux;
    const vt = dirX * tx + dirZ * tz;
    const maxJt = DEFAULT_PHYSICS_CONFIG.ballBallFriction * j;
    const jt = Math.max(-maxJt, Math.min(maxJt, vt / 7));

    // Exact post-impact target velocity vector (normalized)
    const bVx = j * ux + jt * tx;
    const bVz = j * uz + jt * tz;
    const bLen = Math.hypot(bVx, bVz) || 1;
    const tDirX = bVx / bLen;
    const tDirZ = bVz / bLen;

    // Generous, clear target trajectory clamped cleanly at pocket/rail/next ball
    const maxTargetLen = 0.44 + 0.68 * aimStatLengthFactor;
    const targetLen = traceSecondaryRay(
      hitBall.x,
      hitBall.z,
      tDirX,
      tDirZ,
      balls,
      table,
      new Set([0, hitBall.id]),
      maxTargetLen
    );
    const targetEnd: Vec2 = {
      x: hitBall.x + tDirX * targetLen,
      z: hitBall.z + tDirZ * targetLen,
    };

    // Exact post-impact cue ball deflection vector + top/draw follow hint
    let cDirX = dirX - j * ux - jt * tx;
    let cDirZ = dirZ - j * uz - jt * tz;
    cDirX += spin.top * 0.42 * vn * ux;
    cDirZ += spin.top * 0.42 * vn * uz;

    const cLen = Math.hypot(cDirX, cDirZ);
    const maxCueLen = 0.2 + 0.28 * aimStatLengthFactor;
    let cueDeflectEnd: Vec2 | null = null;
    if (cLen > 0.04) {
      const cdx = cDirX / cLen;
      const cdz = cDirZ / cLen;
      const deflectLen = traceSecondaryRay(
        ghostBall.x,
        ghostBall.z,
        cdx,
        cdz,
        balls,
        table,
        new Set([0, hitBall.id]),
        maxCueLen
      );
      cueDeflectEnd = {
        x: ghostBall.x + cdx * deflectLen,
        z: ghostBall.z + cdz * deflectLen,
      };
    }

    const isIllegalTarget = legalTargets !== null && !legalTargets.has(hitBall.id);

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

  // Cushion / knuckle reflection hint (accounting for rail restitution & side english!)
  let cueDeflectEnd: Vec2 | null = null;
  if (hitKind === 'rail' && hitNormal) {
    const dot = dirX * hitNormal.x + dirZ * hitNormal.z;
    const eRail = DEFAULT_PHYSICS_CONFIG.railRestitution;
    let refX = dirX - (1 + eRail) * dot * hitNormal.x;
    let refZ = dirZ - (1 + eRail) * dot * hitNormal.z;
    // Subtle english deflection hint along rail tangent
    const tx = -hitNormal.z;
    const tz = hitNormal.x;
    refX -= spin.side * 0.22 * tx;
    refZ -= spin.side * 0.22 * tz;

    const rLen = Math.hypot(refX, refZ) || 1;
    const rdx = refX / rLen;
    const rdz = refZ / rLen;
    const refDist = Math.min(
      0.24 + 0.34 * aimStatLengthFactor,
      traceSecondaryRay(ghostBall.x, ghostBall.z, rdx, rdz, balls, table, new Set([0]), 0.65)
    );
    cueDeflectEnd = {
      x: ghostBall.x + rdx * refDist,
      z: ghostBall.z + rdz * refDist,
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

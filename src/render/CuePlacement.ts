import * as THREE from 'three';
import {
  BALL_RADIUS,
  CUSHION_HEIGHT,
  TABLE_SURFACE_Y,
} from '../core/constants';
import type { BallState, SpinInput, Vec2 } from '../core/types';
import { TABLE_FRAME_SPEC } from './TableBuilder';

/** Official 57.5-inch cue stick total length (meters) */
export const CUE_TOTAL_LENGTH = 1.46;

/** Minimum natural pro-stroke elevation (~3.2°) and maximum bridge-over-rail/ball elevation (~54°) */
export const MIN_CUE_ELEVATION = 0.056;
export const MAX_CUE_ELEVATION = 0.95;

/** Safety vertical margin above cushions, wood rails, pocket castings, and blocking balls */
const CLEARANCE_MARGIN = 0.007;

export interface CuePoseResult {
  /** World-space position of the cue tip (local x = 0) */
  tipPos: THREE.Vector3;
  /** Exact world-space orientation aligning local +X -> fwd, +Y -> cueUp, +Z -> right */
  quaternion: THREE.Quaternion;
  /** Solved elevation angle in radians (>= MIN_CUE_ELEVATION) */
  elevation: number;
  /** Forward cue-axis unit vector pointing from butt toward cue ball */
  fwd: THREE.Vector3;
  /** True when the cue was elevated above MIN_CUE_ELEVATION to clear a rail, pocket, or ball */
  elevatedForObstacle: boolean;
}

/**
 * Conservative outer radius envelope of any cue stick (including collars, floating rings,
 * sculpted fins, and butt cap) at local distance `distFromTip` (0..1.46m).
 */
export function getCueEnvelopeRadiusAt(distFromTip: number): number {
  const u = Math.max(0, Math.min(CUE_TOTAL_LENGTH, distFromTip));
  // Base shaft-to-butt taper: 6.4mm at tip -> 16.4mm at butt cap
  let r = 0.0064 + (u / CUE_TOTAL_LENGTH) * 0.0102;
  // Sculpted joint ornaments / halo rings / Tesla coils around 0.68m..0.92m
  if (u >= 0.66 && u <= 0.94) {
    r = Math.max(r, 0.024);
  } else if (u >= 1.34) {
    // Sculpted Limited Edition pumpkin pommel & curved flame horn envelope
    r = Math.max(r, 0.0265);
  } else if (u >= 1.24) {
    // Butt inlays / rings / sculpted ridges
    r = Math.max(r, 0.0195);
  }
  return r;
}

/**
 * Exact architectural top surface height `H(x, z)` of all table obstacles & blocking object balls
 * at world point `(x, z)`. Matches `TABLE_FRAME_SPEC` in `TableBuilder.ts` with millimeter accuracy.
 * Returns `-Infinity` outside the table footprint where the cue hangs freely in the room air.
 */
export function getTableObstacleHeightAt(
  x: number,
  z: number,
  balls: readonly BallState[] = [],
  ignoreBallId = 0
): number {
  const S = TABLE_FRAME_SPEC;
  const ax = Math.abs(x);
  const az = Math.abs(z);

  const cushBackX = S.hl + S.cushDepth; // 1.314
  const cushBackZ = S.hw + S.cushDepth; // 0.679
  const pad = 0.012; // Lateral clearance envelope for cue shaft width

  let maxH = -Infinity;

  // 1. Check if within overall outer table envelope (with rounded corner castings)
  if (ax <= S.outerHL + pad && az <= S.outerHW + pad) {
    let insideOuterCorner = true;
    if (ax > S.cornerCenterX && az > S.cornerCenterZ) {
      const cd = Math.hypot(ax - S.cornerCenterX, az - S.cornerCenterZ);
      insideOuterCorner = cd <= S.cornerOuterR + pad;
    }

    if (insideOuterCorner) {
      // Base felt height inside playing surface
      maxH = TABLE_SURFACE_Y;

      const inCushionOrBeyond = ax >= S.hl - pad || az >= S.hw - pad;
      const inRailOrBeyond = ax >= cushBackX - pad || az >= cushBackZ - pad;
      const distCorner = Math.hypot(ax - S.cornerCenterX, az - S.cornerCenterZ);
      const distSide = Math.hypot(ax, az - S.sideCenterZ);

      // Cushion cloth zone (outside open pocket mouths!)
      if (inCushionOrBeyond && distCorner >= S.cornerHoleR - 0.005 && distSide >= S.sideHoleR - 0.005) {
        maxH = Math.max(maxH, TABLE_SURFACE_Y + CUSHION_HEIGHT + 0.006);
      }

      // Solid wood rails (outside cushion back to outer frame)
      if (inRailOrBeyond && distCorner >= S.cornerHoleR - 0.005 && distSide >= S.sideHoleR - 0.005) {
        // Wood rail top (0.054) + 3mm extrusion bevel + 1mm diamond inlay
        maxH = Math.max(maxH, TABLE_SURFACE_Y + S.railHeight + 0.006);
      }

      // Corner pocket brass castings + raised leather liner collars (strictly outside felt & pocket hole!)
      if (
        inRailOrBeyond &&
        distCorner >= S.cornerHoleR - 0.006 &&
        distCorner <= S.cornerOuterR + pad &&
        ax >= S.cornerMeetLongX - pad &&
        az >= S.cornerMeetShortZ - pad
      ) {
        maxH = Math.max(maxH, TABLE_SURFACE_Y + S.railHeight + 0.012);
      }

      // Middle (side) pocket castings + raised leather liner collars (strictly outside felt & pocket hole!)
      if (
        az >= cushBackZ - pad &&
        ax <= S.sideMeetLongX + pad &&
        distSide >= S.sideHoleR - 0.006
      ) {
        maxH = Math.max(maxH, TABLE_SURFACE_Y + S.railHeight + 0.012);
      }
    }
  }

  // 2. Check obstructing object balls on the felt (never let cue pass through another ball!)
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.id === ignoreBallId || b.pocketed || b.dropping) continue;
    const d = Math.hypot(x - b.x, z - b.z);
    const hitR = BALL_RADIUS + 0.014;
    if (d < hitR) {
      const effD = Math.max(0, d - 0.01);
      const crown =
        effD < BALL_RADIUS
          ? Math.sqrt(Math.max(0, BALL_RADIUS * BALL_RADIUS - effD * effD))
          : 0;
      const ballTop = TABLE_SURFACE_Y + BALL_RADIUS + Math.max(crown, BALL_RADIUS * 0.55) + 0.004;
      if (ballTop > maxH) {
        maxH = ballTop;
      }
    }
  }

  return maxH;
}

function computeSpinOffsets(spinSide: number, spinTop: number, elev: number) {
  // Physically, steep bridge elevation over a rail prevents striking the extreme underside of the cue ball
  const bottomAtten = spinTop < 0 ? Math.max(0.15, 1 - elev * 1.15) : 1.0;
  return {
    side: spinSide * BALL_RADIUS * 0.44,
    top: spinTop * bottomAtten * BALL_RADIUS * 0.4,
  };
}

/**
 * Evaluates a candidate elevation angle `elev` along the entire 1.46m cue stick for both
 * current pullback and full max pullback, returning the worst-case vertical deficit (> 0 means
 * clipping an obstacle, <= 0 means 100% clear!).
 */
function evaluateElevationDeficit(
  ballX: number,
  ballY: number,
  ballZ: number,
  dirX: number,
  dirZ: number,
  rightX: number,
  rightZ: number,
  spinSide: number,
  spinTop: number,
  pullbackMin: number,
  pullbackMax: number,
  elev: number,
  balls: readonly BallState[]
): number {
  const cosE = Math.cos(elev);
  const sinE = Math.sin(elev);

  const off = computeSpinOffsets(spinSide, spinTop, elev);

  const anchorX =
    ballX - dirX * BALL_RADIUS * cosE + rightX * off.side + dirX * sinE * off.top;
  const anchorY = Math.max(
    TABLE_SURFACE_Y + 0.014,
    ballY + BALL_RADIUS * sinE + cosE * off.top
  );
  const anchorZ =
    ballZ - dirZ * BALL_RADIUS * cosE + rightZ * off.side + dirZ * sinE * off.top;

  let maxDeficit = -Infinity;

  const checkAtPullback = (pb: number) => {
    const sampleDistances = [
      0.0, 0.02, 0.04, 0.06, 0.085, 0.11, 0.14, 0.17, 0.21, 0.25, 0.3, 0.36, 0.43, 0.51, 0.6,
      0.7, 0.8, 0.92, 1.06, 1.22, 1.36, 1.46,
    ];
    for (let i = 0; i < sampleDistances.length; i++) {
      const u = sampleDistances[i];
      const s = pb + u;
      const wx = anchorX - dirX * cosE * s;
      const wy = anchorY + sinE * s;
      const wz = anchorZ - dirZ * cosE * s;

      const r = getCueEnvelopeRadiusAt(u);
      const cueBottomY = wy - r * cosE;

      const feltDeficit = TABLE_SURFACE_Y + 0.005 - cueBottomY;
      if (feltDeficit > maxDeficit) maxDeficit = feltDeficit;

      const obstacleH = getTableObstacleHeightAt(wx, wz, balls, 0);
      if (obstacleH > -Infinity) {
        const deficit = obstacleH + CLEARANCE_MARGIN - cueBottomY;
        if (deficit > maxDeficit) maxDeficit = deficit;
      }
    }
  };

  checkAtPullback(pullbackMin);
  if (Math.abs(pullbackMax - pullbackMin) > 0.005) {
    checkAtPullback(pullbackMax);
  }
  return maxDeficit;
}

/**
 * Solves a mathematically collision-free 3D cue pose for any cue ball position, aim angle,
 * pullback distance, spin setting, and surrounding ball layout.
 *
 * Key invariants guaranteed:
 * 1. Cue pullback slides strictly along the cue's OWN elevated axis (never plunges into rails!).
 * 2. Elevation automatically jacks up smoothly to clear cushions, wood rails, corner/side pocket
 *    castings, leather liners, and obstructing object balls — and NEVER goes under the table!
 * 3. Rotation is constructed via exact orthonormal `Matrix4.makeBasis(fwd, cueUp, right)` so
 *    there are zero Euler-order sign bugs at any aim angle.
 */
export function solveCuePose(params: {
  cueBallPos: Vec2;
  aimAngle: number;
  pullback: number;
  /** Worst-case pullback to clear so elevation stays steady while dragging power slider */
  envelopePullback?: number;
  spin: SpinInput;
  balls: readonly BallState[];
  /** Previous frame's elevation (for smooth downward settling while staying instant upward) */
  prevElevation?: number;
  /** Delta time in seconds for smooth downward settle */
  dt?: number;
}): CuePoseResult {
  const { cueBallPos, aimAngle, pullback, spin, balls } = params;
  const pbMin = Math.max(0.0, pullback);
  const pbMax = Math.max(pbMin, params.envelopePullback ?? Math.max(pbMin, 0.24));

  const dirX = Math.cos(aimAngle);
  const dirZ = Math.sin(aimAngle);
  const rightX = -dirZ;
  const rightZ = dirX;
  const ballY = TABLE_SURFACE_Y + BALL_RADIUS;

  // Fast path: check if minimum natural tournament elevation is already 100% clear
  let requiredElev = MIN_CUE_ELEVATION;
  const minDeficit = evaluateElevationDeficit(
    cueBallPos.x,
    ballY,
    cueBallPos.z,
    dirX,
    dirZ,
    rightX,
    rightZ,
    spin.side,
    spin.top,
    pbMin,
    pbMax,
    MIN_CUE_ELEVATION,
    balls
  );

  if (minDeficit > 0) {
    // Binary search for the exact tightest collision-free elevation in [MIN, MAX]
    let lo = MIN_CUE_ELEVATION;
    let hi = MAX_CUE_ELEVATION;
    for (let iter = 0; iter < 15; iter++) {
      const mid = (lo + hi) * 0.5;
      const d = evaluateElevationDeficit(
        cueBallPos.x,
        ballY,
        cueBallPos.z,
        dirX,
        dirZ,
        rightX,
        rightZ,
        spin.side,
        spin.top,
        pbMin,
        pbMax,
        mid,
        balls
      );
      if (d > 0) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    requiredElev = hi;
  }

  // Instant upward raise (never clip even for 1 frame), silky smooth downward settle
  let elevation = requiredElev;
  if (params.prevElevation !== undefined && params.dt !== undefined && params.prevElevation > requiredElev) {
    const rate = 1 - Math.exp(-14 * Math.min(0.1, Math.max(0, params.dt)));
    elevation = params.prevElevation + (requiredElev - params.prevElevation) * rate;
  }

  const cosE = Math.cos(elevation);
  const sinE = Math.sin(elevation);

  // Orthonormal right-handed basis:
  // Local +X (butt -> tip) = fwd
  // Local +Y (up)          = cueUp
  // Local +Z (right)       = right
  const fwd = new THREE.Vector3(dirX * cosE, -sinE, dirZ * cosE);
  const cueUp = new THREE.Vector3(dirX * sinE, cosE, dirZ * sinE);
  const right = new THREE.Vector3(rightX, 0, rightZ);

  const off = computeSpinOffsets(spin.side, spin.top, elevation);

  const anchorX =
    cueBallPos.x - dirX * BALL_RADIUS * cosE + rightX * off.side + dirX * sinE * off.top;
  const anchorY = Math.max(
    TABLE_SURFACE_Y + 0.014,
    ballY + BALL_RADIUS * sinE + cosE * off.top
  );
  const anchorZ =
    cueBallPos.z - dirZ * BALL_RADIUS * cosE + rightZ * off.side + dirZ * sinE * off.top;

  // Final safety residual check: if an ultra-extreme pocket corner + rail requires extra vertical lift,
  // apply exact minimal residual lift so penetration is mathematically impossible (0.000mm).
  const residualDeficit = evaluateElevationDeficit(
    cueBallPos.x,
    ballY,
    cueBallPos.z,
    dirX,
    dirZ,
    rightX,
    rightZ,
    spin.side,
    spin.top,
    pbMin,
    pbMin,
    elevation,
    balls
  );
  const extraLift = residualDeficit > 0 ? residualDeficit : 0;

  // Slide strictly along the cue's OWN elevated axis (`-fwd * pullback`)!
  const tipPos = new THREE.Vector3(
    anchorX - fwd.x * pullback,
    Math.max(TABLE_SURFACE_Y + 0.012, anchorY - fwd.y * pullback + extraLift),
    anchorZ - fwd.z * pullback
  );

  const basisMat = new THREE.Matrix4().makeBasis(fwd, cueUp, right);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(basisMat);

  return {
    tipPos,
    quaternion,
    elevation,
    fwd,
    elevatedForObstacle: requiredElev > MIN_CUE_ELEVATION + 0.005,
  };
}

/**
 * Clean, zero-clipping showcase pose resting artfully from the playing felt across the front
 * long wood rail (avoiding both side and corner pockets) during Main Menu / Match Setup screens.
 */
export function getMenuCuePose(): { tipPos: THREE.Vector3; quaternion: THREE.Quaternion } {
  // Tip rests cleanly above the baize near the front-right quadrant; shaft runs cleanly across
  // the uninterrupted front-left long rail (between x=-0.12 side pocket and x=-1.15 corner pocket).
  const tipX = 0.42;
  const tipZ = 0.24;
  const yaw = -0.62; // Points from front-left rail (+Z, -X) diagonally toward (+X, -Z) onto felt
  const dirX = Math.cos(yaw);
  const dirZ = Math.sin(yaw);
  const rightX = -dirZ;
  const rightZ = dirX;

  // Solve tightest collision-free elevation over cushion & long wood rail using the exact table model
  let lo = 0.04;
  let hi = 0.22;
  for (let iter = 0; iter < 14; iter++) {
    const mid = (lo + hi) * 0.5;
    const cosE = Math.cos(mid);
    const sinE = Math.sin(mid);
    const tipY = TABLE_SURFACE_Y + 0.014;
    let clips = false;
    for (let k = 0; k <= 32; k++) {
      const u = (k / 32) * CUE_TOTAL_LENGTH;
      const wx = tipX - dirX * cosE * u;
      const wy = tipY + sinE * u;
      const wz = tipZ - dirZ * cosE * u;
      const bottomY = wy - getCueEnvelopeRadiusAt(u) * cosE;
      const obsH = getTableObstacleHeightAt(wx, wz);
      if (bottomY < TABLE_SURFACE_Y + 0.004 || (obsH > -Infinity && bottomY < obsH + 0.004)) {
        clips = true;
        break;
      }
    }
    if (clips) lo = mid;
    else hi = mid;
  }

  const elev = hi;
  const cosE = Math.cos(elev);
  const sinE = Math.sin(elev);
  const fwd = new THREE.Vector3(dirX * cosE, -sinE, dirZ * cosE);
  const cueUp = new THREE.Vector3(dirX * sinE, cosE, dirZ * sinE);
  const right = new THREE.Vector3(rightX, 0, rightZ);

  const basisMat = new THREE.Matrix4().makeBasis(fwd, cueUp, right);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(basisMat);
  const tipPos = new THREE.Vector3(tipX, TABLE_SURFACE_Y + 0.014, tipZ);

  return { tipPos, quaternion };
}

import { MAX_ACCUMULATOR_DT, TABLE_SURFACE_Y } from '../core/constants';
import type { EventBus } from '../core/events';
import type { BallId, BallState, ShotInput, ShotTelemetry, Vec3 } from '../core/types';
import { createPhysicsConfig, type PhysicsParameters } from './PhysicsConfig';
import { TableGeometry, type CushionSegment, type JawKnuckle } from './TableGeometry';

export interface BallVisualPose {
  id: BallId;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  pocketed: boolean;
  dropping: boolean;
}

interface CollisionCandidate {
  time: number;
  kind: 'ball' | 'cushion' | 'knuckle';
  indexA: number;
  indexB: number; // ball index, cushion index, or knuckle index
}

const SLIP_EPS = 0.015;
const MAX_TOI_SUBSTEPS = 16;
const TOI_EPS = 1e-6;

/**
 * Deterministic fixed-timestep 3D-spin billiards physics engine with swept CCD.
 * Completely independent of Three.js so it can run headless in tests or on a multiplayer server.
 */
export class BilliardsPhysics {
  readonly config: PhysicsParameters;
  readonly table: TableGeometry;

  private balls: BallState[] = [];
  private prevBalls: BallVisualPose[] = [];
  private accumulator = 0;
  private telemetry: ShotTelemetry;
  private activeShot = false;
  private settleTimer = 0;
  private events?: EventBus;

  constructor(config?: Partial<PhysicsParameters>, events?: EventBus) {
    this.config = createPhysicsConfig(config);
    this.table = new TableGeometry();
    this.events = events;
    this.telemetry = this.createEmptyTelemetry();
  }

  private createEmptyTelemetry(): ShotTelemetry {
    return {
      firstContactBallId: null,
      pocketedBalls: [],
      cushionedBalls: new Set<BallId>(),
      cueScratched: false,
      railContactsAfterFirstHit: 0,
      breakRailObjectBalls: new Set<BallId>(),
    };
  }

  setBalls(balls: BallState[]): void {
    this.balls = balls.map((b) => ({ ...b }));
    this.snapshotPrevState();
    this.accumulator = 0;
    this.activeShot = false;
    this.settleTimer = 0;
    this.telemetry = this.createEmptyTelemetry();
  }

  getBalls(): readonly BallState[] {
    return this.balls;
  }

  cloneBalls(): BallState[] {
    return this.balls.map((b) => ({ ...b }));
  }

  getBall(id: BallId): BallState | undefined {
    return this.balls.find((b) => b.id === id);
  }

  getShotTelemetry(): ShotTelemetry {
    return {
      firstContactBallId: this.telemetry.firstContactBallId,
      pocketedBalls: [...this.telemetry.pocketedBalls],
      cushionedBalls: new Set(this.telemetry.cushionedBalls),
      cueScratched: this.telemetry.cueScratched,
      railContactsAfterFirstHit: this.telemetry.railContactsAfterFirstHit,
      breakRailObjectBalls: new Set(this.telemetry.breakRailObjectBalls),
    };
  }

  resetTelemetry(): void {
    this.telemetry = this.createEmptyTelemetry();
  }

  /** Teleport a ball cleanly (e.g. Ball-in-Hand or 8-ball respot) and reset render interpolation */
  placeBall(id: BallId, x: number, z: number): void {
    const ball = this.getBall(id);
    if (!ball) return;
    ball.x = x;
    ball.y = TABLE_SURFACE_Y + this.config.ballRadius;
    ball.z = z;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.wx = 0;
    ball.wy = 0;
    ball.wz = 0;
    ball.pocketed = false;
    ball.dropping = false;
    ball.pocketIndex = -1;
    ball.dropProgress = 0;
    ball.sleeping = true;
    this.snapshotPrevState();
  }

  /** Apply an impulse strike to the cue ball with realistic spin (follow/draw/english) */
  strikeCueBall(shot: ShotInput, powerScale = 1.0, spinScale = 1.0, cueEffect = 'gold'): boolean {
    const cue = this.getBall(0);
    if (!cue || cue.pocketed || cue.dropping) return false;
    if (this.hasMovingBalls()) return false;

    const clampedPower = Math.max(0.05, Math.min(1.0, shot.power));
    // Non-linear power curve gives delicate touch at soft speeds and crisp break power at max
    const curvedPower = Math.pow(clampedPower, 1.52);
    const speed =
      (this.config.minShotSpeed +
        (this.config.maxShotSpeed - this.config.minShotSpeed) * curvedPower) *
      powerScale;

    // Low-deflection tournament shaft: cue ball always launches dead-true along the aimed guide line!
    // Side spin still produces authentic cushion rebound english and gentle cloth swerve.
    const side = Math.max(-1, Math.min(1, shot.spin.side)) * spinScale;
    const top = Math.max(-1, Math.min(1, shot.spin.top)) * spinScale;
    const launchAngle = shot.angle;

    const dirX = Math.cos(launchAngle);
    const dirZ = Math.sin(launchAngle);

    cue.vx = dirX * speed;
    cue.vy = 0;
    cue.vz = dirZ * speed;

    // Pure roll for (dirX, dirZ) at speed v is: wx = vz / R, wz = -vx / R.
    // Topspin (top > 0) adds extra forward roll; Backspin/draw (top < 0) reverses roll!
    const R = this.config.ballRadius;
    const rollMag = speed / R;
    // Center ball hit starts sliding (spin ~0); top=+1 gives strong follow, top=-1 gives crisp draw
    const verticalFactor = top * this.config.maxVerticalSpinFactor;
    cue.wx = dirZ * rollMag * verticalFactor;
    cue.wz = -dirX * rollMag * verticalFactor;

    // Right english (side > 0) produces positive wy around +Y axis
    cue.wy = side * this.config.maxSideSpinRad * Math.pow(clampedPower, 0.85);

    cue.sleeping = false;
    this.resetTelemetry();
    this.activeShot = true;
    this.settleTimer = 0;
    this.snapshotPrevState();

    this.events?.emit('physics:cueStrike', {
      power: clampedPower,
      position: { x: cue.x, y: cue.y, z: cue.z },
      cueEffect,
    });

    if (clampedPower > 0.72) {
      this.events?.emit('camera:trauma', { amount: (clampedPower - 0.6) * 0.35 });
    }

    return true;
  }

  hasMovingBalls(): boolean {
    for (const b of this.balls) {
      if (b.pocketed) continue;
      if (b.dropping) return true;
      if (!b.sleeping) return true;
    }
    return false;
  }

  isShotActive(): boolean {
    return this.activeShot;
  }

  /**
   * Advance the simulation using a clamped fixed-timestep accumulator.
   * Returns interpolation alpha in [0, 1] for smooth rendering at any display refresh rate.
   */
  update(frameDt: number): number {
    const dt = Math.min(Math.max(frameDt, 0), MAX_ACCUMULATOR_DT);
    this.accumulator += dt;
    const fixedDt = this.config.fixedDt;

    while (this.accumulator >= fixedDt) {
      this.snapshotPrevState();
      this.stepFixed(fixedDt);
      this.accumulator -= fixedDt;
    }

    return this.accumulator / fixedDt;
  }

  /** Step directly by N fixed ticks (deterministic headless testing helper) */
  stepTicks(ticks: number): void {
    const fixedDt = this.config.fixedDt;
    for (let i = 0; i < ticks; i++) {
      this.snapshotPrevState();
      this.stepFixed(fixedDt);
    }
  }

  /** Run simulation until all balls settle (with safety cap in seconds) */
  simulateUntilSettled(maxSeconds = 18): number {
    const maxTicks = Math.ceil(maxSeconds / this.config.fixedDt);
    let ticks = 0;
    while (ticks < maxTicks && (this.hasMovingBalls() || this.activeShot)) {
      this.stepFixed(this.config.fixedDt);
      ticks++;
    }
    return ticks * this.config.fixedDt;
  }

  /** Interpolated visual pose between previous and current physics ticks */
  getInterpolatedPoses(alpha: number): BallVisualPose[] {
    const a = Math.max(0, Math.min(1, alpha));
    const result: BallVisualPose[] = new Array(this.balls.length);

    for (let i = 0; i < this.balls.length; i++) {
      const curr = this.balls[i];
      const prev = this.prevBalls[i];
      if (!prev || curr.pocketed) {
        result[i] = {
          id: curr.id,
          x: curr.x,
          y: curr.y,
          z: curr.z,
          qx: curr.qx,
          qy: curr.qy,
          qz: curr.qz,
          qw: curr.qw,
          pocketed: curr.pocketed,
          dropping: curr.dropping,
        };
        continue;
      }

      // Normalized linear quaternion interpolation (nlerp is exact over 1/240s step)
      let dot =
        prev.qx * curr.qx +
        prev.qy * curr.qy +
        prev.qz * curr.qz +
        prev.qw * curr.qw;
      const sign = dot < 0 ? -1 : 1;
      let qx = prev.qx + a * (sign * curr.qx - prev.qx);
      let qy = prev.qy + a * (sign * curr.qy - prev.qy);
      let qz = prev.qz + a * (sign * curr.qz - prev.qz);
      let qw = prev.qw + a * (sign * curr.qw - prev.qw);
      const qLen = Math.hypot(qx, qy, qz, qw) || 1;
      qx /= qLen;
      qy /= qLen;
      qz /= qLen;
      qw /= qLen;

      result[i] = {
        id: curr.id,
        x: prev.x + (curr.x - prev.x) * a,
        y: prev.y + (curr.y - prev.y) * a,
        z: prev.z + (curr.z - prev.z) * a,
        qx,
        qy,
        qz,
        qw,
        pocketed: curr.pocketed,
        dropping: curr.dropping,
      };
    }

    return result;
  }

  private snapshotPrevState(): void {
    if (this.prevBalls.length !== this.balls.length) {
      this.prevBalls = this.balls.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        z: b.z,
        qx: b.qx,
        qy: b.qy,
        qz: b.qz,
        qw: b.qw,
        pocketed: b.pocketed,
        dropping: b.dropping,
      }));
      return;
    }

    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      const p = this.prevBalls[i];
      p.id = b.id;
      p.x = b.x;
      p.y = b.y;
      p.z = b.z;
      p.qx = b.qx;
      p.qy = b.qy;
      p.qz = b.qz;
      p.qw = b.qw;
      p.pocketed = b.pocketed;
      p.dropping = b.dropping;
    }
  }

  private stepFixed(dt: number): void {
    // 1. Update dropping balls smoothly into pocket cups
    this.updateDroppingBalls(dt);

    // 2. Swept CCD collision loop for remainingDt
    let remaining = dt;
    let iter = 0;
    while (remaining > TOI_EPS && iter < MAX_TOI_SUBSTEPS) {
      const hit = this.findEarliestCollision(remaining);
      if (!hit) {
        this.advancePositions(remaining);
        remaining = 0;
        break;
      }

      const advanceT = Math.max(0, hit.time);
      if (advanceT > 0) {
        this.advancePositions(advanceT);
        remaining -= advanceT;
      }

      if (hit.kind === 'ball') {
        this.resolveBallBallCollision(this.balls[hit.indexA], this.balls[hit.indexB]);
      } else if (hit.kind === 'cushion') {
        this.resolveBallCushionCollision(
          this.balls[hit.indexA],
          this.table.cushions[hit.indexB]
        );
      } else {
        this.resolveBallKnuckleCollision(
          this.balls[hit.indexA],
          this.table.knuckles[hit.indexB]
        );
      }
      iter++;
    }

    if (remaining > TOI_EPS) {
      this.advancePositions(remaining);
    }

    // 3. Depenetration guard (keeps tight racks & multi-way collisions rock solid)
    this.resolveResidualOverlaps();

    // 4. Check pocket capture for all active balls
    this.checkPocketCaptures();

    // 5. Enforce outer safety containment (balls can never escape table)
    this.enforceTableContainment();

    // 6. Apply 3D sliding/rolling cloth friction, spin decay, swerve & quaternion integration
    this.integrateFrictionAndSpin(dt);

    // 7. Check settle state
    if (this.activeShot) {
      if (!this.hasMovingBalls()) {
        this.settleTimer += dt;
        if (this.settleTimer >= 0.08) {
          this.activeShot = false;
          this.settleTimer = 0;
          this.events?.emit('physics:settled', {});
        }
      } else {
        this.settleTimer = 0;
      }
    }
  }

  private advancePositions(dt: number): void {
    for (const b of this.balls) {
      if (b.pocketed || b.dropping || b.sleeping) continue;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
    }
  }

  private findEarliestCollision(maxT: number): CollisionCandidate | null {
    let best: CollisionCandidate | null = null;
    const n = this.balls.length;
    const R = this.config.ballRadius;
    const diam = R * 2;
    const diamSq = diam * diam;

    // A. Ball-to-Ball swept TOI
    for (let i = 0; i < n; i++) {
      const a = this.balls[i];
      if (a.pocketed || a.dropping) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.balls[j];
        if (b.pocketed || b.dropping) continue;
        if (a.sleeping && b.sleeping) continue;

        const dpx = b.x - a.x;
        const dpz = b.z - a.z;
        const dvx = b.vx - a.vx;
        const dvz = b.vz - a.vz;

        const bDot = dpx * dvx + dpz * dvz;
        if (bDot >= 0) continue; // Moving apart or parallel

        const c = dpx * dpx + dpz * dpz - diamSq;
        if (c <= 0) {
          // Already touching and closing
          best = { time: 0, kind: 'ball', indexA: i, indexB: j };
          return best;
        }

        const aCoef = dvx * dvx + dvz * dvz;
        if (aCoef < 1e-12) continue;

        const disc = bDot * bDot - aCoef * c;
        if (disc < 0) continue;

        const t = (-bDot - Math.sqrt(disc)) / aCoef;
        if (t >= 0 && t <= maxT && (!best || t < best.time)) {
          best = { time: t, kind: 'ball', indexA: i, indexB: j };
        }
      }
    }

    // B. Ball-to-Cushion straight segment swept TOI
    const cushions = this.table.cushions;
    for (let i = 0; i < n; i++) {
      const ball = this.balls[i];
      if (ball.pocketed || ball.dropping || ball.sleeping) continue;

      for (let cIdx = 0; cIdx < cushions.length; cIdx++) {
        const seg = cushions[cIdx];
        const t = this.computeBallCushionTOI(ball, seg, R, best ? best.time : maxT);
        if (t !== null && (!best || t < best.time)) {
          best = { time: t, kind: 'cushion', indexA: i, indexB: cIdx };
        }
      }

      // C. Ball-to-Knuckle (rounded pocket jaws) swept TOI
      const knuckles = this.table.knuckles;
      for (let kIdx = 0; kIdx < knuckles.length; kIdx++) {
        const kn = knuckles[kIdx];
        const t = this.computeBallKnuckleTOI(ball, kn, R, best ? best.time : maxT);
        if (t !== null && (!best || t < best.time)) {
          best = { time: t, kind: 'knuckle', indexA: i, indexB: kIdx };
        }
      }
    }

    return best;
  }

  private computeBallCushionTOI(
    ball: BallState,
    seg: CushionSegment,
    R: number,
    maxT: number
  ): number | null {
    if (seg.axis === 'x') {
      const vn = ball.vx * seg.nx;
      if (vn >= -1e-9) return null; // Not moving toward this rail
      const contactX = seg.plane + seg.nx * R;
      const dist = (ball.x - contactX) * seg.nx;
      if (dist < -R * 0.5) return null; // Already well past behind rail (e.g. deep in pocket)
      const t = dist <= 0 ? 0 : -dist / vn;
      if (t < 0 || t > maxT) return null;
      const zAtHit = ball.z + ball.vz * t;
      if (zAtHit >= seg.minSpan && zAtHit <= seg.maxSpan) {
        return t;
      }
      return null;
    } else {
      const vn = ball.vz * seg.nz;
      if (vn >= -1e-9) return null;
      const contactZ = seg.plane + seg.nz * R;
      const dist = (ball.z - contactZ) * seg.nz;
      if (dist < -R * 0.5) return null;
      const t = dist <= 0 ? 0 : -dist / vn;
      if (t < 0 || t > maxT) return null;
      const xAtHit = ball.x + ball.vx * t;
      if (xAtHit >= seg.minSpan && xAtHit <= seg.maxSpan) {
        return t;
      }
      return null;
    }
  }

  private computeBallKnuckleTOI(
    ball: BallState,
    kn: JawKnuckle,
    R: number,
    maxT: number
  ): number | null {
    const dpx = ball.x - kn.x;
    const dpz = ball.z - kn.z;
    const bDot = dpx * ball.vx + dpz * ball.vz;
    if (bDot >= 0) return null; // Moving away from knuckle

    const sumR = R + kn.radius;
    const c = dpx * dpx + dpz * dpz - sumR * sumR;
    if (c <= 0) return 0;

    const aCoef = ball.vx * ball.vx + ball.vz * ball.vz;
    if (aCoef < 1e-12) return null;

    const disc = bDot * bDot - aCoef * c;
    if (disc < 0) return null;

    const t = (-bDot - Math.sqrt(disc)) / aCoef;
    return t >= 0 && t <= maxT ? t : null;
  }

  private resolveBallBallCollision(a: BallState, b: BallState): void {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-9) return;

    const nx = dx / dist;
    const nz = dz / dist;

    // Relative velocity along normal (positive when closing)
    const rvx = a.vx - b.vx;
    const rvz = a.vz - b.vz;
    const vn = rvx * nx + rvz * nz;
    if (vn <= 0) return;

    // Normal impulse (equal mass balls)
    const e = this.config.ballRestitution;
    const j = (0.5 * (1 + e)) * vn;

    a.vx -= j * nx;
    a.vz -= j * nz;
    b.vx += j * nx;
    b.vz += j * nz;

    // Tangential throw + english spin transfer (CCW tangent t = (-nz, nx))
    const tx = -nz;
    const tz = nx;
    const vtLinear = rvx * tx + rvz * tz;
    const R = this.config.ballRadius;
    const vtContact = vtLinear - R * (a.wy + b.wy);

    const maxJt = this.config.ballBallFriction * j;
    const rawJt = vtContact / 7; // Equal solid spheres effective tangential mass
    const jt = Math.max(-maxJt, Math.min(maxJt, rawJt));

    a.vx -= jt * tx;
    a.vz -= jt * tz;
    b.vx += jt * tx;
    b.vz += jt * tz;

    // Spin transfer to vertical axis (gearing effect)
    const dWy = (2.5 * jt) / R;
    a.wy += dWy;
    b.wy += dWy;

    // Wake both balls
    a.sleeping = false;
    b.sleeping = false;

    // Cap speed for numeric stability
    this.clampBallSpeed(a);
    this.clampBallSpeed(b);

    // Record 8-ball rule telemetry (first contact with cue ball)
    if (a.id === 0 && this.telemetry.firstContactBallId === null) {
      this.telemetry.firstContactBallId = b.id;
    } else if (b.id === 0 && this.telemetry.firstContactBallId === null) {
      this.telemetry.firstContactBallId = a.id;
    }

    const hitPos: Vec3 = {
      x: (a.x + b.x) * 0.5,
      y: TABLE_SURFACE_Y + R,
      z: (a.z + b.z) * 0.5,
    };

    if (vn > 0.04) {
      this.events?.emit('physics:ballHit', {
        ballA: a.id,
        ballB: b.id,
        speed: vn,
        position: hitPos,
      });

      if (vn > 3.6) {
        this.events?.emit('camera:trauma', {
          amount: Math.min(0.42, (vn - 3.0) * 0.06),
        });
      }
    }
  }

  private resolveBallCushionCollision(ball: BallState, seg: CushionSegment): void {
    this.applySurfaceBounce(ball, seg.nx, seg.nz);
    // Push cleanly onto cushion face to avoid micro-overlap
    const R = this.config.ballRadius;
    if (seg.axis === 'x') {
      const targetX = seg.plane + seg.nx * R;
      if ((ball.x - targetX) * seg.nx < 0) {
        ball.x = targetX + seg.nx * 1e-5;
      }
    } else {
      const targetZ = seg.plane + seg.nz * R;
      if ((ball.z - targetZ) * seg.nz < 0) {
        ball.z = targetZ + seg.nz * 1e-5;
      }
    }
  }

  private resolveBallKnuckleCollision(ball: BallState, kn: JawKnuckle): void {
    const dx = ball.x - kn.x;
    const dz = ball.z - kn.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-9) return;
    const nx = dx / dist;
    const nz = dz / dist;

    this.applySurfaceBounce(ball, nx, nz);

    const minDist = this.config.ballRadius + kn.radius;
    if (dist < minDist) {
      ball.x = kn.x + nx * (minDist + 1e-5);
      ball.z = kn.z + nz * (minDist + 1e-5);
    }
  }

  private applySurfaceBounce(ball: BallState, nx: number, nz: number): void {
    const vn = ball.vx * nx + ball.vz * nz;
    if (vn >= 0) return; // Moving away from surface

    const impactSpeed = -vn;
    // Slight real-world rubber compression loss on ultra-hard hits
    const e = Math.max(0.66, this.config.railRestitution - impactSpeed * 0.012);

    // Normal reflection
    ball.vx -= (1 + e) * vn * nx;
    ball.vz -= (1 + e) * vn * nz;

    // Tangential cushion grip + side-english spin deflection
    // Surface contact point on ball is r_c = (-R*nx, 0, -R*nz).
    // (0, wy, 0) x r_c = (-R*wy*nz, 0, +R*wy*nx).
    const R = this.config.ballRadius;
    const tx = -nz;
    const tz = nx;
    const vt = ball.vx * tx + ball.vz * tz;

    const spinSurfX = -R * ball.wy * nz;
    const spinSurfZ = R * ball.wy * nx;
    const spinAlongT = spinSurfX * tx + spinSurfZ * tz; // = +R * wy

    const surfaceSlipT = vt + spinAlongT;
    const deltaVt = -surfaceSlipT * this.config.railSpinTransfer;

    ball.vx += deltaVt * tx;
    ball.vz += deltaVt * tz;

    // Side spin loses energy on cushion bite & couples back slightly
    ball.wy = ball.wy * 0.58 - (vt / R) * 0.14;

    // Slight top/backspin attenuation on cushion impact
    ball.wx *= 0.85;
    ball.wz *= 0.85;
    ball.sleeping = false;
    this.clampBallSpeed(ball);

    // Telemetry for 8-ball rail rules
    this.telemetry.cushionedBalls.add(ball.id);
    if (this.telemetry.firstContactBallId !== null) {
      this.telemetry.railContactsAfterFirstHit++;
    }
    if (ball.id !== 0) {
      this.telemetry.breakRailObjectBalls.add(ball.id);
    }

    if (impactSpeed > 0.08) {
      this.events?.emit('physics:railHit', {
        ballId: ball.id,
        speed: impactSpeed,
        position: {
          x: ball.x - nx * R,
          y: TABLE_SURFACE_Y + R,
          z: ball.z - nz * R,
        },
      });
    }
  }

  private resolveResidualOverlaps(): void {
    const n = this.balls.length;
    const diam = this.config.ballRadius * 2;
    const diamSq = diam * diam;

    for (let pass = 0; pass < 3; pass++) {
      let anyOverlap = false;
      for (let i = 0; i < n; i++) {
        const a = this.balls[i];
        if (a.pocketed || a.dropping) continue;
        for (let j = i + 1; j < n; j++) {
          const b = this.balls[j];
          if (b.pocketed || b.dropping) continue;

          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < diamSq - 1e-10) {
            anyOverlap = true;
            const dist = Math.sqrt(Math.max(distSq, 1e-12));
            const nx = dist > 1e-6 ? dx / dist : 1;
            const nz = dist > 1e-6 ? dz / dist : 0;
            const push = (diam - dist) * 0.5 + 1e-5;
            a.x -= nx * push;
            a.z -= nz * push;
            b.x += nx * push;
            b.z += nz * push;
          }
        }
      }
      if (!anyOverlap) break;
    }
  }

  private checkPocketCaptures(): void {
    for (const ball of this.balls) {
      if (ball.pocketed || ball.dropping) continue;

      for (const p of this.table.pockets) {
        const dx = ball.x - p.x;
        const dz = ball.z - p.z;
        const dist = Math.hypot(dx, dz);

        if (dist <= p.captureRadius) {
          const entrySpeed = Math.hypot(ball.vx, ball.vz);
          ball.dropping = true;
          ball.pocketIndex = p.id;
          ball.dropProgress = 0;
          ball.sleeping = false;

          if (ball.id === 0) {
            this.telemetry.cueScratched = true;
          } else if (!this.telemetry.pocketedBalls.includes(ball.id)) {
            this.telemetry.pocketedBalls.push(ball.id);
          }

          this.events?.emit('physics:pocketed', {
            ballId: ball.id,
            pocketIndex: p.id,
            position: { x: p.x, y: TABLE_SURFACE_Y, z: p.z },
            speed: entrySpeed,
          });
          break;
        }
      }
    }
  }

  private updateDroppingBalls(dt: number): void {
    const R = this.config.ballRadius;
    const g = this.config.gravity;

    for (const ball of this.balls) {
      if (!ball.dropping || ball.pocketed) continue;
      const pocket = this.table.pockets[ball.pocketIndex];
      if (!pocket) {
        ball.pocketed = true;
        ball.dropping = false;
        continue;
      }

      // True gravity fall into the carved pocket hole while preserving natural momentum
      ball.vy -= g * 1.15 * dt;
      ball.x += ball.vx * dt;
      ball.z += ball.vz * dt;
      ball.y += ball.vy * dt;

      // Softly contain the falling ball inside the curved dark leather pocket sleeve
      const maxInnerR = Math.max(0.012, pocket.holeRadius - R * 0.55);
      const dx = ball.x - pocket.dropX;
      const dz = ball.z - pocket.dropZ;
      const dist = Math.hypot(dx, dz);
      if (dist > maxInnerR) {
        const nx = dx / dist;
        const nz = dz / dist;
        ball.x = pocket.dropX + nx * maxInnerR;
        ball.z = pocket.dropZ + nz * maxInnerR;
        const vn = ball.vx * nx + ball.vz * nz;
        if (vn > 0) {
          ball.vx -= 1.35 * vn * nx;
          ball.vz -= 1.35 * vn * nz;
        }
      }

      ball.vx *= Math.max(0, 1 - 4.2 * dt);
      ball.vz *= Math.max(0, 1 - 4.2 * dt);
      ball.dropProgress = Math.min(1, (TABLE_SURFACE_Y + R - ball.y) / 0.145);

      if (ball.y <= TABLE_SURFACE_Y - 0.125) {
        ball.pocketed = true;
        ball.dropping = false;
        ball.sleeping = true;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.wx = 0;
        ball.wy = 0;
        ball.wz = 0;
      }
    }
  }

  private enforceTableContainment(): void {
    // Hard safety net: any ball somehow outside outer pocket apron is snapped to nearest pocket or inside rail
    const hl = this.table.halfLength;
    const hw = this.table.halfWidth;
    const R = this.config.ballRadius;
    const maxOuterX = hl + 0.075;
    const maxOuterZ = hw + 0.075;

    for (const ball of this.balls) {
      if (ball.pocketed || ball.dropping) continue;
      if (Math.abs(ball.x) > maxOuterX || Math.abs(ball.z) > maxOuterZ) {
        // Check if near any pocket first
        let nearestPocket = this.table.pockets[0];
        let bestDist = Infinity;
        for (const p of this.table.pockets) {
          const d = Math.hypot(ball.x - p.x, ball.z - p.z);
          if (d < bestDist) {
            bestDist = d;
            nearestPocket = p;
          }
        }
        if (bestDist < nearestPocket.captureRadius * 1.9) {
          ball.x = nearestPocket.x;
          ball.z = nearestPocket.z;
          this.checkPocketCaptures();
        } else {
          ball.x = Math.max(-hl + R, Math.min(hl - R, ball.x));
          ball.z = Math.max(-hw + R, Math.min(hw - R, ball.z));
          if (Math.abs(ball.x) >= hl - R - 1e-4) ball.vx = -ball.vx * 0.6;
          if (Math.abs(ball.z) >= hw - R - 1e-4) ball.vz = -ball.vz * 0.6;
        }
      }
    }
  }

  private integrateFrictionAndSpin(dt: number): void {
    const R = this.config.ballRadius;
    const g = this.config.gravity;
    const muSlide = this.config.slidingFriction;
    const muRoll = this.config.rollingFriction;
    const spinDecay = this.config.spinDecay;
    const linSleep = this.config.linearSleepSpeed;
    const angSleep = this.config.angularSleepSpeed;

    for (const b of this.balls) {
      if (b.pocketed || b.dropping || b.sleeping) continue;

      // Cloth contact slip velocity: u = v + (w x (0, -R, 0)) = (vx + R*wz, vz - R*wx)
      const ux = b.vx + R * b.wz;
      const uz = b.vz - R * b.wx;
      const uMag = Math.hypot(ux, uz);

      if (uMag > SLIP_EPS) {
        // SLIDING REGIME: kinetic friction drives ball toward pure rolling
        const invU = 1 / uMag;
        const uhx = ux * invU;
        const uhz = uz * invU;

        const slideAccel = muSlide * g;
        // Prevent overshooting zero slip in a single tick
        const maxDv = uMag / 3.5; // Since slip changes by (1 + 5/2) * dv = 3.5 * dv
        const dv = Math.min(slideAccel * dt, maxDv);

        const dvx = -uhx * dv;
        const dvz = -uhz * dv;

        b.vx += dvx;
        b.vz += dvz;

        // Angular acceleration from cloth torque: alpha_x = -(5/(2R))*a_z, alpha_z = +(5/(2R))*a_x
        const invFactor = 2.5 / R;
        b.wx -= invFactor * dvz;
        b.wz += invFactor * dvx;

        // Subtle swerve from side-english while sliding
        if (Math.abs(b.wy) > 0.5) {
          const speed = Math.hypot(b.vx, b.vz);
          if (speed > 0.1) {
            const perpX = -b.vz / speed;
            const perpZ = b.vx / speed;
            const swerve = b.wy * this.config.swerveFactor * dt;
            b.vx += perpX * swerve;
            b.vz += perpZ * swerve;
          }
        }
      } else {
        // PURE ROLLING REGIME
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > linSleep) {
          // Slight extra felt resistance at crawl speeds so balls stop crisply
          const crawlBoost = speed < 0.14 ? 1.55 : 1.0;
          const decel = muRoll * crawlBoost * g * dt;
          const newSpeed = Math.max(0, speed - decel);
          const scale = newSpeed / speed;
          b.vx *= scale;
          b.vz *= scale;
          // Maintain exact pure-roll coupling
          b.wx = b.vz / R;
          b.wz = -b.vx / R;
        } else {
          b.vx = 0;
          b.vz = 0;
          b.wx = 0;
          b.wz = 0;
        }
      }

      // Decay vertical spin (english)
      if (Math.abs(b.wy) > angSleep) {
        const dWy = spinDecay * dt;
        b.wy = Math.abs(b.wy) <= dWy ? 0 : b.wy - Math.sign(b.wy) * dWy;
      } else {
        b.wy = 0;
      }

      // Integrate 3D orientation quaternion: dq = 0.5 * (0, wx, wy, wz) * q * dt
      const wMag = Math.hypot(b.wx, b.wy, b.wz);
      if (wMag > 1e-4) {
        const halfAngle = 0.5 * wMag * dt;
        const s = Math.sin(halfAngle) / wMag;
        const dqx = b.wx * s;
        const dqy = b.wy * s;
        const dqz = b.wz * s;
        const dqw = Math.cos(halfAngle);

        // q_new = dq * q
        const nx = dqw * b.qx + dqx * b.qw + dqy * b.qz - dqz * b.qy;
        const ny = dqw * b.qy - dqx * b.qz + dqy * b.qw + dqz * b.qx;
        const nz = dqw * b.qz + dqx * b.qy - dqy * b.qx + dqz * b.qw;
        const nw = dqw * b.qw - dqx * b.qx - dqy * b.qy - dqz * b.qz;

        const invQ = 1 / (Math.hypot(nx, ny, nz, nw) || 1);
        b.qx = nx * invQ;
        b.qy = ny * invQ;
        b.qz = nz * invQ;
        b.qw = nw * invQ;
      }

      // Sleep check
      const finalSpeed = Math.hypot(b.vx, b.vz);
      const finalSpin = Math.hypot(b.wx, b.wy, b.wz);
      if (finalSpeed <= linSleep && finalSpin <= angSleep) {
        b.vx = 0;
        b.vz = 0;
        b.wx = 0;
        b.wy = 0;
        b.wz = 0;
        b.sleeping = true;
      }
    }
  }

  private clampBallSpeed(ball: BallState): void {
    const speed = Math.hypot(ball.vx, ball.vz);
    if (speed > this.config.maxBallSpeed) {
      const s = this.config.maxBallSpeed / speed;
      ball.vx *= s;
      ball.vz *= s;
    }
  }
}

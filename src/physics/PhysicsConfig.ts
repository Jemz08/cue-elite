import {
  BALL_MASS,
  BALL_RADIUS,
  GRAVITY,
  PHYSICS_FIXED_DT,
} from '../core/constants';

export interface PhysicsParameters {
  ballRadius: number;
  ballMass: number;
  gravity: number;
  fixedDt: number;
  /** Coefficient of restitution between two phenolic balls (0.88 - 0.96) */
  ballRestitution: number;
  /** Coefficient of restitution against K-66 rubber cushion (0.72 - 0.84) */
  railRestitution: number;
  /** Sliding kinetic friction coefficient on worsted cloth (0.16 - 0.24) */
  slidingFriction: number;
  /** Rolling resistance coefficient on worsted cloth (0.010 - 0.018) */
  rollingFriction: number;
  /** Side-spin (english) decay rate in rad/s^2 */
  spinDecay: number;
  /** Ball-to-ball contact tangential friction (cut-induced throw) */
  ballBallFriction: number;
  /** Cushion tangential friction (controls english rebound angle) */
  railSpinTransfer: number;
  /** Subtle swerve/curve factor from side spin while sliding */
  swerveFactor: number;
  /** Maximum cue ball launch speed at 100% power (m/s) */
  maxShotSpeed: number;
  /** Minimum cue ball launch speed at minimum power (m/s) */
  minShotSpeed: number;
  /** Max top/bottom angular velocity ratio relative to pure roll at shot strike */
  maxVerticalSpinFactor: number;
  /** Max side english angular velocity (rad/s) at full power */
  maxSideSpinRad: number;
  /** Speed threshold below which a ball cleanly settles to rest (m/s) */
  linearSleepSpeed: number;
  /** Angular speed threshold below which spin cleanly settles (rad/s) */
  angularSleepSpeed: number;
  /** Hard speed cap for CCD safety (m/s) */
  maxBallSpeed: number;
}

export const DEFAULT_PHYSICS_CONFIG: PhysicsParameters = {
  ballRadius: BALL_RADIUS,
  ballMass: BALL_MASS,
  gravity: GRAVITY,
  fixedDt: PHYSICS_FIXED_DT,
  ballRestitution: 0.935,
  railRestitution: 0.77,
  slidingFriction: 0.23,
  rollingFriction: 0.032,
  spinDecay: 10.5,
  ballBallFriction: 0.055,
  railSpinTransfer: 0.30,
  swerveFactor: 0.0085,
  maxShotSpeed: 8.4,
  minShotSpeed: 0.38,
  maxVerticalSpinFactor: 2.45,
  maxSideSpinRad: 60.0,
  linearSleepSpeed: 0.022,
  angularSleepSpeed: 0.38,
  maxBallSpeed: 12.0,
};

export function createPhysicsConfig(
  overrides?: Partial<PhysicsParameters>
): PhysicsParameters {
  return { ...DEFAULT_PHYSICS_CONFIG, ...overrides };
}

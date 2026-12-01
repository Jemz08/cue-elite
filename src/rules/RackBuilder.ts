import {
  BALL_RADIUS,
  FOOT_SPOT_X,
  HEAD_STRING_X,
  TABLE_SURFACE_Y,
} from '../core/constants';
import { SeededRNG } from '../core/rng';
import type { BallId, BallState } from '../core/types';

function makeBall(id: BallId, x: number, z: number): BallState {
  return {
    id,
    x,
    y: TABLE_SURFACE_Y + BALL_RADIUS,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    pocketed: false,
    dropping: false,
    pocketIndex: -1,
    dropProgress: 0,
    sleeping: true,
  };
}

/**
 * Generates an official WPA 8-ball rack:
 * - Cue ball behind head string
 * - 15 object balls in tight 5-row triangle apexed at foot spot
 * - 8-ball strictly in row 3, middle slot (index 4)
 * - Bottom two corners strictly one solid and one stripe
 */
export function buildEightBallRack(seed = Date.now()): BallState[] {
  const rng = new SeededRNG(seed);
  const solids: BallId[] = [1, 2, 3, 4, 5, 6, 7];
  const stripes: BallId[] = [9, 10, 11, 12, 13, 14, 15];

  rng.shuffle(solids);
  rng.shuffle(stripes);

  // Reserve one solid and one stripe for the two back corners (indices 10 and 14)
  const cornerSolid = solids.pop()!;
  const cornerStripe = stripes.pop()!;

  // Remaining 12 balls (excluding 8-ball and the two back corners)
  const pool: BallId[] = [...solids, ...stripes];
  rng.shuffle(pool);

  // Triangle slots 0..14 (row 0: 1 ball; row 1: 2; row 2: 3; row 3: 4; row 4: 5)
  const rackIds: BallId[] = new Array(15);
  const flipCorners = rng.next() > 0.5;
  rackIds[4] = 8; // Center of row 2 (3rd row)
  rackIds[10] = flipCorners ? cornerSolid : cornerStripe;
  rackIds[14] = flipCorners ? cornerStripe : cornerSolid;

  let poolIdx = 0;
  for (let i = 0; i < 15; i++) {
    if (i === 4 || i === 10 || i === 14) continue;
    rackIds[i] = pool[poolIdx++];
  }

  const balls: BallState[] = [];

  // Cue ball positioned cleanly on head spot behind head string
  balls.push(makeBall(0, HEAD_STRING_X, 0));

  // Tight regulation spacing with tiny 0.15mm tolerance to prevent initial solver overlap
  const spacing = BALL_RADIUS * 2 + 0.00025;
  const rowStepX = spacing * Math.sqrt(3) * 0.5;

  let slot = 0;
  for (let row = 0; row < 5; row++) {
    const xBase = FOOT_SPOT_X + row * rowStepX;
    for (let col = 0; col <= row; col++) {
      const zBase = (col - row * 0.5) * spacing;
      // Microscopic deterministic break-rack imperfection (0.05mm) for authentic scatter
      const jitterX = rng.range(-0.00005, 0.00005);
      const jitterZ = rng.range(-0.00005, 0.00005);
      balls.push(makeBall(rackIds[slot], xBase + jitterX, zBase + jitterZ));
      slot++;
    }
  }

  return balls;
}

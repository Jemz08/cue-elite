import {
  BALL_RADIUS,
  FOOT_SPOT_X,
  HEAD_STRING_X,
  TABLE_SURFACE_Y,
} from '../core/constants';
import { SeededRNG } from '../core/rng';
import type { BallId, BallState, PoolRuleSet } from '../core/types';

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

/**
 * Generates an official WPA 9-Ball diamond rack (1-2-3-2-1):
 * - Cue ball on head spot
 * - 1-ball strictly at apex on the foot spot
 * - 9-ball strictly in the exact center of the diamond
 * - Balls 2..8 randomized across the remaining 7 outer diamond slots
 */
export function buildNineBallRack(seed = Date.now()): BallState[] {
  const rng = new SeededRNG(seed);
  const others: BallId[] = [2, 3, 4, 5, 6, 7, 8];
  rng.shuffle(others);

  // 1-2-3-2-1 diamond slots: index 0 = apex (1-ball), index 4 = dead center (9-ball)
  const diamondRows = [1, 2, 3, 2, 1];
  const rackIds: BallId[] = new Array(9);
  rackIds[0] = 1;
  rackIds[4] = 9;
  let oIdx = 0;
  for (let i = 0; i < 9; i++) {
    if (i === 0 || i === 4) continue;
    rackIds[i] = others[oIdx++];
  }

  const balls: BallState[] = [makeBall(0, HEAD_STRING_X, 0)];
  const spacing = BALL_RADIUS * 2 + 0.00025;
  const rowStepX = spacing * Math.sqrt(3) * 0.5;

  let slot = 0;
  for (let row = 0; row < diamondRows.length; row++) {
    const count = diamondRows[row];
    const xBase = FOOT_SPOT_X + row * rowStepX;
    for (let col = 0; col < count; col++) {
      const zBase = (col - (count - 1) * 0.5) * spacing;
      const jitterX = rng.range(-0.00005, 0.00005);
      const jitterZ = rng.range(-0.00005, 0.00005);
      balls.push(makeBall(rackIds[slot], xBase + jitterX, zBase + jitterZ));
      slot++;
    }
  }

  return balls;
}

/**
 * Generates an official WPA 10-Ball triangle rack (1-2-3-4):
 * - Cue ball on head spot
 * - 1-ball strictly at apex on the foot spot
 * - 10-ball strictly in the center of row 3 (index 4)
 * - 2-ball and 3-ball strictly on the back two corners (indices 6 & 9)
 * - Balls 4..9 randomized across the remaining 6 slots
 */
export function buildTenBallRack(seed = Date.now()): BallState[] {
  const rng = new SeededRNG(seed);
  const pool: BallId[] = [4, 5, 6, 7, 8, 9];
  rng.shuffle(pool);

  const rackIds: BallId[] = new Array(10);
  const flipBackCorners = rng.next() > 0.5;
  rackIds[0] = 1; // Row 0 apex
  rackIds[4] = 10; // Row 2 middle (exact center of 10-ball triangle)
  rackIds[6] = flipBackCorners ? 2 : 3; // Row 3 left corner
  rackIds[9] = flipBackCorners ? 3 : 2; // Row 3 right corner

  let pIdx = 0;
  for (let i = 0; i < 10; i++) {
    if (i === 0 || i === 4 || i === 6 || i === 9) continue;
    rackIds[i] = pool[pIdx++];
  }

  const balls: BallState[] = [makeBall(0, HEAD_STRING_X, 0)];
  const spacing = BALL_RADIUS * 2 + 0.00025;
  const rowStepX = spacing * Math.sqrt(3) * 0.5;

  let slot = 0;
  for (let row = 0; row < 4; row++) {
    const xBase = FOOT_SPOT_X + row * rowStepX;
    for (let col = 0; col <= row; col++) {
      const zBase = (col - row * 0.5) * spacing;
      const jitterX = rng.range(-0.00005, 0.00005);
      const jitterZ = rng.range(-0.00005, 0.00005);
      balls.push(makeBall(rackIds[slot], xBase + jitterX, zBase + jitterZ));
      slot++;
    }
  }

  return balls;
}

/** Build the official WPA rack for any supported game rule set (`8ball`, `9ball`, `10ball`). */
export function buildRackForRuleSet(ruleSet: PoolRuleSet, seed = Date.now()): BallState[] {
  if (ruleSet === '9ball') return buildNineBallRack(seed);
  if (ruleSet === '10ball') return buildTenBallRack(seed);
  return buildEightBallRack(seed);
}
